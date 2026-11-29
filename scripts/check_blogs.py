#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
블로그 헬스 레이더 수집기
--------------------------
네이버 블로그 6곳과 블로그스팟 3곳의 최근 발행 현황을 RSS로 읽고,
네이버 블로그 글은 search.naver.com 블로그 검색 결과에 실제로 노출되는지 확인한 뒤
신호등 상태와 '검색 누락 제보 후보'를 계산해 docs/data.json 에 저장한다.

표준 라이브러리만 사용한다(파이썬 3.9+).
"""

from __future__ import annotations

import argparse
import gzip
import io
import json
import os
import random
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

KST = timezone(timedelta(hours=9))

UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

NAVER_SEARCH = "https://search.naver.com/search.naver?where=blog&sort=0&query={q}"

# 네이버가 자동화 요청을 막았을 때 나오는 신호
BLOCK_MARKERS = (
    "자동화된 요청",
    "비정상적인 접근",
    "일시적으로 제한",
    "접속이 차단",
    "Access Denied",
    "captcha",
)


def log(msg: str) -> None:
    print(msg, file=sys.stderr, flush=True)


# ---------------------------------------------------------------- HTTP


def fetch(url: str, referer: str | None = None, tries: int = 3, timeout: int = 30) -> tuple[int, str]:
    """URL을 읽어 (status, body) 를 돌려준다. 네트워크 오류는 재시도한다."""
    last_err: Exception | None = None
    for attempt in range(1, tries + 1):
        headers = {
            "User-Agent": UA,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.6,en;q=0.5",
            "Accept-Encoding": "gzip, deflate",
            "Connection": "close",
        }
        if referer:
            headers["Referer"] = referer
        req = urllib.request.Request(url, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read()
                if resp.headers.get("Content-Encoding") == "gzip":
                    raw = gzip.GzipFile(fileobj=io.BytesIO(raw)).read()
                charset = resp.headers.get_content_charset() or "utf-8"
                return resp.status, raw.decode(charset, "replace")
        except urllib.error.HTTPError as err:  # 4xx/5xx
            body = ""
            try:
                body = err.read().decode("utf-8", "replace")
            except Exception:
                pass
            if err.code in (429, 500, 502, 503, 504) and attempt < tries:
                time.sleep(2 * attempt)
                last_err = err
                continue
            return err.code, body
        except Exception as err:  # 시간 초과·연결 실패 등
            last_err = err
            if attempt < tries:
                time.sleep(2 * attempt)
    raise RuntimeError(f"{url} 요청 실패: {last_err}")


def looks_blocked(status: int, body: str) -> bool:
    if status in (403, 429):
        return True
    if status >= 400:
        return True
    head = body[:4000]
    return any(marker in head for marker in BLOCK_MARKERS) and len(body) < 200_000


# ---------------------------------------------------------------- 시간


def parse_rfc822(value: str) -> datetime:
    dt = parsedate_to_datetime(value.strip())
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(KST)


def hours_since(dt: datetime, now: datetime) -> float:
    return round((now - dt).total_seconds() / 3600, 1)


def iso(dt: datetime) -> str:
    return dt.astimezone(KST).isoformat(timespec="seconds")


def fmt_published(dt: datetime) -> str:
    return dt.astimezone(KST).strftime("%Y-%m-%d %H:%M")


# ---------------------------------------------------------------- RSS


def strip_tags(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", text or "")).strip()


def read_rss(url: str, referer: str | None = None) -> tuple[str, list[dict]]:
    status, body = fetch(url, referer=referer)
    if status != 200:
        raise RuntimeError(f"RSS 응답 {status}")
    root = ET.fromstring(body)
    channel = root.find("channel")
    if channel is None:
        raise RuntimeError("channel 요소 없음")
    feed_title = strip_tags(channel.findtext("title") or "")
    items = []
    for item in channel.findall("item"):
        title = strip_tags(item.findtext("title") or "")
        link = strip_tags(item.findtext("link") or "")
        guid = strip_tags(item.findtext("guid") or "")
        pub = item.findtext("pubDate") or ""
        published = parse_rfc822(pub) if pub else None
        if not link and guid.startswith("http"):
            link = guid
        items.append({"title": title, "url": link, "guid": guid, "published": published})
    return feed_title, items


def naver_log_no(link: str) -> str:
    m = re.search(r"/(\d{6,})(?:[?#]|$)", link or "")
    return m.group(1) if m else ""


# ---------------------------------------------------------------- 제보 이력

def parse_iso(value) -> datetime | None:
    """'2026-11-29T10:57:00+09:00' / '2026-11-29' 같은 문자열을 KST datetime 으로."""
    if not value:
        return None
    text = str(value).strip().replace("Z", "+00:00")
    try:
        dt = datetime.fromisoformat(text)
    except ValueError:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=KST)
    return dt.astimezone(KST)


def load_reported(path: str) -> dict:
    """제보 완료 이력(config/reported.json)을 log_no·url 로 찾을 수 있게 읽는다.
    파일이 없으면 빈 이력으로 동작한다(제보 기능 자체는 그대로)."""
    empty = {"window_days": 7, "by_log_no": {}, "by_url": {}, "items": []}
    try:
        with open(path, encoding="utf-8") as fh:
            cfg = json.load(fh)
    except FileNotFoundError:
        return empty
    except Exception as err:
        log(f"제보 이력({path})을 읽지 못했습니다: {err}")
        return empty

    by_log_no: dict[str, dict] = {}
    by_url: dict[str, dict] = {}
    items: list[dict] = []
    for raw in cfg.get("items", []):
        if not isinstance(raw, dict) or not raw.get("url"):
            continue
        rec = dict(raw)
        rec["log_no"] = str(raw.get("log_no") or naver_log_no(rec["url"]) or "")
        rec["reported_dt"] = parse_iso(raw.get("reported_at"))
        items.append(rec)
        if rec["log_no"]:
            by_log_no[rec["log_no"]] = rec
        by_url[rec["url"]] = rec

    try:
        window = int(cfg.get("report_window_days", 7))
    except (TypeError, ValueError):
        window = 7
    return {"window_days": max(window, 0), "by_log_no": by_log_no, "by_url": by_url, "items": items}


def is_reported_waiting(rec: dict | None, now: datetime, window_days: int) -> bool:
    """제보한 지 window_days 이내면 True — 그동안은 다시 제보 대상으로 올리지 않는다."""
    if not rec or not rec.get("reported_dt"):
        return False
    return now - rec["reported_dt"] <= timedelta(days=window_days)


def annotate_reported(posts: list[dict], reported: dict, now: datetime) -> None:
    """각 글에 제보 이력(reported_at)과 '제보 후 대기 중' 여부를 붙인다."""
    window_days = reported["window_days"]
    for post in posts:
        rec = reported["by_log_no"].get(post.get("log_no") or "") or reported["by_url"].get(post.get("url") or "")
        if not rec:
            post["reported_at"] = None
            post["reported_text"] = None
            post["reported_waiting"] = False
            continue
        when = rec.get("reported_dt")
        post["reported_at"] = iso(when) if when else str(rec.get("reported_at") or "")
        post["reported_text"] = when.strftime("%m/%d %H:%M") if when else ""
        post["reported_waiting"] = is_reported_waiting(rec, now, window_days)


# ---------------------------------------------------------------- 노출 확인


def query_variants(title: str) -> list[str]:
    """검색어 후보. 긴 제목은 그대로 넣으면 결과 상위에 안 나오는 경우가 많아
    앞부분 키워드로 한 번 더 확인한다(글번호로 대조하므로 오탐 위험은 낮다)."""
    t = re.sub(r"\s+", " ", (title or "").strip())
    if not t:
        return []
    cands = [t]
    first = re.split(r"[,·\|]", t)[0].strip()
    if first and first != t:
        cands.append(first)
    words = [w for w in re.split(r"\s+", re.sub(r"[\"'“”?!:;]", "", first)) if w]
    for n in (3, 2):
        if len(words) > n:
            q = " ".join(words[:n])
            if q not in cands:
                cands.append(q)
    return cands[:3]


def search_naver_exposure(blog_id: str, post: dict) -> str:
    """'ok' | 'missing' | 'unknown' — 네이버 블로그 검색 결과에 글 번호가 있는지."""
    log_no = post["log_no"]
    queries = query_variants(post["title"])
    if not log_no or not queries:
        return "unknown"

    # 글 번호가 이 블로그의 글 주소 형태로 등장하면 노출된 것으로 본다.
    needles = (
        f"{blog_id}/{log_no}",
        f"logNo={log_no}",
        f"logNo%3D{log_no}",
        f"logNo%3d{log_no}",
    )
    saw_block = False
    for query in queries:
        url = NAVER_SEARCH.format(q=urllib.parse.quote(query))
        try:
            status, body = fetch(url, referer="https://www.naver.com/")
        except Exception as err:
            log(f"    · 검색 요청 실패({blog_id}): {err}")
            saw_block = True
            continue
        if looks_blocked(status, body):
            log(f"    · 검색 차단 의심({blog_id}): HTTP {status}")
            saw_block = True
            continue
        if any(n in body for n in needles):
            post["matched_query"] = query
            return "ok"
        # 블로그 아이디가 URL 인코딩된 형태(하이픈 없음 등)도 확인
        encoded_id = urllib.parse.quote(blog_id, safe="")
        if encoded_id != blog_id and f"{encoded_id}%2F{log_no}" in body:
            post["matched_query"] = query
            return "ok"
        time.sleep(random.uniform(0.5, 0.8))

    return "unknown" if saw_block else "missing"


# ---------------------------------------------------------------- 판정


def status_of_channel(ch: dict, posts: list[dict], count_today: int, search_blocked: bool) -> tuple[str, str]:
    checked = [p for p in posts if p["state"] in ("ok", "missing")]
    missing = [p for p in checked if p["state"] == "missing"]
    target = ch.get("daily_target", 1)
    quota = ch.get("quota_label", "")

    if not checked and search_blocked:
        return "unknown", "네이버 검색 확인이 차단되어 노출 여부를 알 수 없음"

    if len(checked) >= 2 and len(missing) == len(checked):
        return "red", f"최근 {len(checked)}건 전부 검색 미노출(통누락)"
    if missing:
        extra = ""
        if len(missing) == 1 and len(checked) >= 5:
            extra = " — 1건은 일시적일 수 있어 다음 점검에서 재확인"
        return "orange", f"최근 {len(checked)}건 중 {len(missing)}건 검색 미노출{extra}"

    if posts:
        days = posts[0]["age_hours"] / 24
        if target >= 1 and days >= 2.0 and count_today == 0:
            return "red", f"마지막 발행이 {days:.1f}일 전 — 발행 중단"
    elif target >= 1:
        return "red", "RSS에서 최근 글이 확인되지 않음"

    if target >= 1 and count_today < target:
        if count_today == 0:
            return "yellow", f"오늘 발행 0편 (권장 {quota})"
        return "yellow", f"오늘 발행 {count_today}편으로 권장({quota})보다 적음"

    if all(p["state"] == "ok" for p in checked) and checked:
        return "green", f"최근 {len(checked)}건 모두 검색 노출"
    if ch.get("rest"):
        return "green", "휴재 채널 — 발행 없음이 정상"
    return "green", "이상 없음"


def cadence_status(ch: dict, posts: list[dict], count_today: int) -> tuple[str, str]:
    target = ch.get("daily_target", 1)
    if not posts:
        return "red", "RSS에서 글이 확인되지 않음"
    age_days = posts[0]["age_hours"] / 24
    if count_today >= max(target, 1):
        return "green", f"오늘 {count_today}편 발행"
    if count_today == 0 and age_days >= 2.0:
        return "red", f"마지막 발행이 {age_days:.1f}일 전 — 발행 중단"
    if count_today == 0:
        return "yellow", "오늘 발행 아직 없음"
    return "green", f"오늘 {count_today}편 발행"


# ---------------------------------------------------------------- 수집


def load_previous(path: str) -> dict:
    """직전 data.json 의 글별 노출 결과를 log_no 로 찾을 수 있게 만든다."""
    try:
        with open(path, encoding="utf-8") as fh:
            prev = json.load(fh)
    except Exception:
        return {}
    known = {}
    for ch in prev.get("naver_channels", []):
        for post in ch.get("posts", []):
            if post.get("state") in ("ok", "missing") and post.get("log_no"):
                known[post["log_no"]] = {
                    "state": post["state"],
                    "exposed": post.get("exposed"),
                    "checked_at": prev.get("generated_at"),
                }
    return known


def collect_naver(
    cfg: dict, now: datetime, do_search: bool, prev: dict | None = None, reported: dict | None = None
) -> tuple[list[dict], dict]:
    limit = cfg.get("recent_limit", 10)
    pending_h = cfg.get("pending_hours", 24)
    search_cfg = cfg.get("search", {})
    delay = (search_cfg.get("min_delay_sec", 0.5), search_cfg.get("max_delay_sec", 0.8))

    channels = []
    search_results = {"requested": 0, "ok": 0, "missing": 0, "unknown": 0}

    for ch in cfg["channels"]:
        blog_id = ch["id"]
        entry = {
            "id": blog_id,
            "name": ch.get("name", blog_id),
            "theme": ch.get("theme", ""),
            "quota_label": ch.get("quota_label", ""),
            "daily_target": ch.get("daily_target", 1),
            "daily_max": ch.get("daily_max", ch.get("daily_target", 1)),
            "rest": bool(ch.get("rest", False)),
            "feed_title": "",
            "blog_url": f"https://blog.naver.com/{blog_id}",
            "rss_url": f"https://rss.blog.naver.com/{blog_id}.xml",
            "posts": [],
            "count_today": 0,
            "count_yesterday": 0,
            "exposure": {"checked": 0, "exposed": 0, "missing": 0, "ratio": None},
            "reported_waiting": 0,
            "last_published_at": None,
            "days_since_last": None,
            "status": "unknown",
            "status_reason": "",
            "error": None,
        }
        try:
            feed_title, items = read_rss(entry["rss_url"], referer=entry["blog_url"])
            entry["feed_title"] = feed_title
            items = [it for it in items if it["published"]][:limit]
            for it in items:
                log_no = naver_log_no(it["url"] or it["guid"])
                age = hours_since(it["published"], now)
                entry["posts"].append(
                    {
                        "title": it["title"],
                        "url": f"https://blog.naver.com/{blog_id}/{log_no}" if log_no else it["url"],
                        "log_no": log_no,
                        "published_at": iso(it["published"]),
                        "published_text": fmt_published(it["published"]),
                        "age_hours": age,
                        "state": "pending" if age < pending_h else "unknown",
                        "exposed": None,
                    }
                )
                if it["published"].date() == now.date():
                    entry["count_today"] += 1
                elif it["published"].date() == (now - timedelta(days=1)).date():
                    entry["count_yesterday"] += 1
        except Exception as err:
            entry["error"] = str(err)
            entry["status"] = "red"
            entry["status_reason"] = f"RSS를 읽지 못했습니다: {err}"
            channels.append(entry)
            log(f"[{blog_id}] RSS 실패: {err}")
            continue

        if entry["posts"]:
            entry["last_published_at"] = entry["posts"][0]["published_at"]
            entry["days_since_last"] = round(entry["posts"][0]["age_hours"] / 24, 1)

        # 제보 완료 이력(config/reported.json) — 이미 제보한 글은 다시 추천하지 않는다.
        if reported:
            annotate_reported(entry["posts"], reported, now)
        entry["reported_waiting"] = sum(1 for p in entry["posts"] if p.get("reported_waiting"))

        # 24시간이 지난 글만 검색 노출을 확인한다(그 전 글은 ⏳).
        if do_search:
            for post in entry["posts"]:
                if post["state"] != "unknown":
                    continue
                result = search_naver_exposure(blog_id, post)
                post["state"] = result
                post["exposed"] = {"ok": True, "missing": False}.get(result)
                search_results["requested"] += 1
                search_results[result] += 1
                time.sleep(random.uniform(*delay))

        # 검색이 막혔을 때는 직전 점검의 판정을 그대로 이어 쓴다(순간 차단으로 상태가 흔들리지 않게).
        if prev:
            for post in entry["posts"]:
                if post["state"] == "unknown" and post["log_no"] in prev:
                    carried = prev[post["log_no"]]
                    post["state"] = carried["state"]
                    post["exposed"] = carried["exposed"]
                    post["carried_over"] = True
                    post["checked_at"] = carried["checked_at"]

        checked = [p for p in entry["posts"] if p["state"] in ("ok", "missing")]
        missing = [p for p in checked if p["state"] == "missing"]
        entry["exposure"] = {
            "checked": len(checked),
            "exposed": len(checked) - len(missing),
            "missing": len(missing),
            "ratio": round((len(checked) - len(missing)) / len(checked), 3) if checked else None,
        }
        blocked = bool(entry["posts"]) and not checked and any(p["state"] == "unknown" for p in entry["posts"])
        entry["status"], entry["status_reason"] = status_of_channel(ch, entry["posts"], entry["count_today"], blocked)
        if entry["reported_waiting"]:
            entry["status_reason"] += f" — 제보 {entry['reported_waiting']}건 처리 대기"
        log(
            f"[{blog_id}] {entry['status']:6s} 오늘 {entry['count_today']}편 · "
            f"노출 {entry['exposure']['exposed']}/{entry['exposure']['checked']} · {entry['status_reason']}"
        )
        channels.append(entry)

    return channels, search_results


def collect_blogspot(cfg: dict, now: datetime) -> list[dict]:
    limit = cfg.get("recent_limit", 10)
    channels = []
    for ch in cfg["channels"]:
        host = ch["id"]
        entry = {
            "id": host,
            "name": ch.get("name", host),
            "theme": ch.get("theme", ""),
            "quota_label": ch.get("quota_label", ""),
            "daily_target": ch.get("daily_target", 1),
            "blog_url": f"https://{host}/",
            "feed_url": f"https://{host}/feeds/posts/default?alt=rss",
            "feed_title": "",
            "posts": [],
            "count_today": 0,
            "count_yesterday": 0,
            "last_published_at": None,
            "days_since_last": None,
            "status": "unknown",
            "status_reason": "",
            "error": None,
        }
        try:
            feed_title, items = read_rss(entry["feed_url"], referer=entry["blog_url"])
            entry["feed_title"] = feed_title
            items = [it for it in items if it["published"]][:limit]
            for it in items:
                age = hours_since(it["published"], now)
                entry["posts"].append(
                    {
                        "title": it["title"],
                        "url": it["url"],
                        "published_at": iso(it["published"]),
                        "published_text": fmt_published(it["published"]),
                        "age_hours": age,
                    }
                )
                if it["published"].date() == now.date():
                    entry["count_today"] += 1
                elif it["published"].date() == (now - timedelta(days=1)).date():
                    entry["count_yesterday"] += 1
            if entry["posts"]:
                entry["last_published_at"] = entry["posts"][0]["published_at"]
                entry["days_since_last"] = round(entry["posts"][0]["age_hours"] / 24, 1)
            entry["status"], entry["status_reason"] = cadence_status(ch, entry["posts"], entry["count_today"])
        except Exception as err:
            entry["error"] = str(err)
            entry["status"] = "red"
            entry["status_reason"] = f"RSS를 읽지 못했습니다: {err}"
        log(f"[{host}] {entry['status']:6s} 오늘 {entry['count_today']}편 · {entry['status_reason']}")
        channels.append(entry)
    return channels


def build_report_candidates(naver_channels: list[dict], min_hours: int, window_days: int = 7) -> list[dict]:
    """48시간 넘게 미노출인 글 중, 최근 window_days 안에 제보하지 않은 것만 올린다."""
    candidates = []
    for ch in naver_channels:
        for post in ch["posts"]:
            if post.get("reported_waiting"):
                continue
            if post["state"] == "missing" and post["age_hours"] >= min_hours:
                candidates.append(
                    {
                        "channel_id": ch["id"],
                        "channel_name": ch["name"],
                        "blog_url": ch["blog_url"],
                        "title": post["title"],
                        "url": post["url"],
                        "published_at": post["published_at"],
                        "published_text": post["published_text"],
                        "age_hours": post["age_hours"],
                        "age_days": round(post["age_hours"] / 24, 1),
                    }
                )
    candidates.sort(key=lambda c: c["age_hours"], reverse=True)
    return candidates


def build_reported_recent(reported: dict, naver_channels: list[dict], now: datetime) -> list[dict]:
    """제보 후 window_days 이내인 글 목록(대시보드 '제보 완료 · 대기 중' 영역)."""
    posts: dict[str, dict] = {}
    channel_names: dict[str, str] = {}
    for ch in naver_channels:
        channel_names[ch["id"]] = ch["name"]
        for post in ch["posts"]:
            posts[post.get("log_no") or ""] = post
            posts[post.get("url") or ""] = post

    recent = []
    for rec in reported["items"]:
        if not is_reported_waiting(rec, now, reported["window_days"]):
            continue
        post = posts.get(rec["log_no"]) or posts.get(rec["url"]) or {}
        when: datetime | None = rec.get("reported_dt")
        recent.append(
            {
                "blog_id": rec.get("blog_id", ""),
                "channel_name": channel_names.get(rec.get("blog_id", ""), rec.get("blog_id", "")),
                "log_no": rec["log_no"],
                "url": rec["url"],
                "title": post.get("title") or rec.get("title") or "",
                "published_text": post.get("published_text") or rec.get("published_text") or "",
                "reported_at": iso(when) if when else str(rec.get("reported_at") or ""),
                "reported_text": when.strftime("%m/%d %H:%M") if when else "",
                "days_ago": round((now - when).total_seconds() / 86400, 1) if when else None,
                "in_rss": bool(post),
                "state": post.get("state") or "missing",
            }
        )
    recent.sort(key=lambda r: r["reported_at"], reverse=True)
    return recent


def main() -> int:
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    parser = argparse.ArgumentParser(description="블로그 헬스 레이더 수집기")
    parser.add_argument("--config", default=os.path.join(here, "config", "blogs.json"))
    parser.add_argument("--out", default=os.path.join(here, "docs", "data.json"))
    parser.add_argument("--no-search", action="store_true", help="네이버 검색 노출 확인을 건너뛴다(빠른 점검용)")
    parser.add_argument("--only", default="", help="쉼표로 구분한 채널 id만 점검")
    parser.add_argument("--no-carry-over", action="store_true", help="차단 시 직전 판정을 이어 쓰지 않는다")
    parser.add_argument(
        "--reported",
        default=os.path.join(here, "config", "reported.json"),
        help="제보 완료 이력 파일(기본 config/reported.json)",
    )
    args = parser.parse_args()

    with open(args.config, encoding="utf-8") as fh:
        cfg = json.load(fh)

    only = {s.strip() for s in args.only.split(",") if s.strip()}
    if only:
        cfg["naver"]["channels"] = [c for c in cfg["naver"]["channels"] if c["id"] in only]
        cfg["blogspot"]["channels"] = [c for c in cfg["blogspot"]["channels"] if c["id"] in only]

    now = datetime.now(KST)
    log(f"■ 점검 시작 {iso(now)} (KST)")

    prev = load_previous(args.out) if not args.no_carry_over else {}
    reported = load_reported(args.reported)
    if reported["items"]:
        log(f"■ 제보 이력 {len(reported['items'])}건 (최근 {reported['window_days']}일 제외 기준)")
    naver_channels, search_results = collect_naver(
        cfg["naver"], now, do_search=not args.no_search, prev=prev, reported=reported
    )
    blogspot_channels = collect_blogspot(cfg["blogspot"], now)

    min_hours = cfg["naver"].get("report_min_hours", 48)
    report_candidates = build_report_candidates(naver_channels, min_hours, reported["window_days"])
    reported_recent = build_reported_recent(reported, naver_channels, now)

    all_channels = naver_channels + blogspot_channels
    counts = {"green": 0, "yellow": 0, "orange": 0, "red": 0, "unknown": 0}
    for ch in all_channels:
        counts[ch["status"]] = counts.get(ch["status"], 0) + 1

    search_blocked = False
    if not args.no_search and search_results["requested"] >= 5:
        search_blocked = search_results["unknown"] / search_results["requested"] > 0.5

    data = {
        "schema": 1,
        "generated_at": iso(datetime.now(KST)),
        "generated_at_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "timezone": "Asia/Seoul",
        "runner": {
            "where": os.environ.get("GITHUB_ACTIONS") == "true" and "github-actions" or "local",
            "workflow_run": os.environ.get("GITHUB_RUN_ID", ""),
            "repo": os.environ.get("GITHUB_REPOSITORY", "ckjin86-debug/blog-health-radar"),
            "search_skipped": bool(args.no_search),
        },
        "naver_search": {
            "enabled": not args.no_search,
            "requested": search_results["requested"],
            "exposed": search_results["ok"],
            "missing": search_results["missing"],
            "unknown": search_results["unknown"],
            "blocked": search_blocked,
        },
        "rules": {
            "pending_hours": cfg["naver"].get("pending_hours", 24),
            "report_min_hours": min_hours,
            "report_max_items": 3,
            "report_window_days": reported["window_days"],
        },
        "summary": {
            "channels_total": len(all_channels),
            "green": counts["green"],
            "yellow": counts["yellow"],
            "orange": counts["orange"],
            "red": counts["red"],
            "unknown": counts["unknown"],
            "problem_channels": counts["orange"] + counts["red"],
            "today_posts_naver": sum(c["count_today"] for c in naver_channels),
            "today_posts_blogspot": sum(c["count_today"] for c in blogspot_channels),
            "today_posts_total": sum(c["count_today"] for c in all_channels),
            "yesterday_posts_total": sum(c["count_yesterday"] for c in all_channels),
            "report_candidates": len(report_candidates),
            "reported_waiting": len(reported_recent),
        },
        "naver_channels": naver_channels,
        "blogspot_channels": blogspot_channels,
        "report_candidates": report_candidates,
        "reported_recent": reported_recent,
        "inquiry_url": "https://help.naver.com/inquiry/input.help?categoryNo=5228&serviceNo=5626&lang=ko",
    }

    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)
        fh.write("\n")

    log(
        "■ 완료 — 상태 "
        + " ".join(f"{k}:{v}" for k, v in counts.items())
        + f" · 오늘 발행 {data['summary']['today_posts_total']}편 · 제보 후보 {len(report_candidates)}건"
        + f" · 제보 후 대기 {len(reported_recent)}건"
    )

    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary_path:
        write_step_summary(summary_path, data)
    return 0


def write_step_summary(path: str, data: dict) -> None:
    s = data["summary"]
    icon = {"green": "🟢", "yellow": "🟡", "orange": "🟠", "red": "🔴", "unknown": "⚪"}
    lines = [
        "## 🚦 블로그 헬스 레이더 점검 결과",
        "",
        f"- 점검 시각: **{data['generated_at']}**",
        f"- 오늘 발행: **{s['today_posts_total']}편** (네이버 {s['today_posts_naver']} · 블로그스팟 {s['today_posts_blogspot']})",
        f"- 상태: 정상 {s['green']} · 주의 {s['yellow']} · 부분누락 {s['orange']} · 통누락/중단 {s['red']} · 확인불가 {s['unknown']}",
        f"- 검색 확인: 요청 {data['naver_search']['requested']}건 / 노출 {data['naver_search']['exposed']} / 미노출 {data['naver_search']['missing']} / 실패 {data['naver_search']['unknown']}",
        f"- 48시간 초과 미노출(제보 후보): **{s['report_candidates']}건** (제보 후 대기 {s.get('reported_waiting', 0)}건은 제외)",
        "",
        "| 채널 | 상태 | 오늘/권장 | 최근 노출 | 비고 |",
        "| --- | --- | --- | --- | --- |",
    ]
    for ch in data["naver_channels"]:
        ex = ch["exposure"]
        exposure = f"{ex['exposed']}/{ex['checked']}" if ex["checked"] else "—"
        lines.append(
            f"| {ch['name']} (@{ch['id']}) | {icon.get(ch['status'], '')} {ch['status']} | "
            f"{ch['count_today']} / {ch['quota_label']} | {exposure} | {ch['status_reason']} |"
        )
    for ch in data["blogspot_channels"]:
        lines.append(
            f"| {ch['name']} ({ch['id']}) | {icon.get(ch['status'], '')} {ch['status']} | "
            f"{ch['count_today']} / {ch['quota_label']} | — | {ch['status_reason']} |"
        )
    if data["report_candidates"]:
        lines += ["", "### 📩 제보 후보", ""]
        for c in data["report_candidates"][:10]:
            lines.append(f"- [{c['channel_name']}] {c['title']} — {c['url']} ({c['age_days']}일 경과)")
    if data.get("reported_recent"):
        lines += ["", "### ✅ 제보 완료 · 처리 대기", ""]
        for r in data["reported_recent"][:10]:
            lines.append(f"- [{r['channel_name']}] {r['title']} — {r['url']} ({r['reported_text']} 제보)")
    with open(path, "a", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")


if __name__ == "__main__":
    sys.exit(main())
