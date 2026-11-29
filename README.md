# 🚦 블로그 헬스 레이더 (Blog Health Radar)

네이버 블로그 6곳 + 블로그스팟 3곳의 **일일 발행량**, **네이버 검색 노출 상태**, **누락 제보 후보**를 한 화면에서 보는 개인용 대시보드입니다.

- 대시보드: https://ckjin86-debug.github.io/blog-health-radar/
- 원본 데이터: [`docs/data.json`](docs/data.json)
- 점검 주기: 매일 **09:00 · 15:00 · 21:00 (KST)** — GitHub Actions + 수동 실행(`workflow_dispatch`)

## 점검 대상

| 채널 | 아이디 | 주제 | 권장 |
| --- | --- | --- | --- |
| DAY | `day_of_mylife` | 여행 | 하루 1~2편 |
| IN2MAN | `in2man` | 취향 · 향수 · 주류 | 하루 1~2편 |
| BB | `bbinvest_` | 투자 · 공시 | 하루 1편 |
| CK | `ckjin86` | 가전 비교 | 하루 1편 |
| WITH | `within718` | 생활 | 회복 전까지 0편 |
| LKJ | `leejian-` | 인생 · 리빙 | 회복 전까지 0편 |
| 꼼꼼 | `www.kkomccom.com` | 공시 · 투자 해설 | 하루 1편 |
| 꼼꼼 라이프 | `life.kkomccom.com` | 리빙 · 생활 | 하루 1편 |
| K-Market Brief | `en.kkomccom.com` | 영문 · 한국 시장 | 하루 1편 |

권장 발행량과 주제는 `config/blogs.json`에서 바꿀 수 있습니다.

## 무엇을 확인하나

1. **발행량** — 네이버는 `https://rss.blog.naver.com/<id>.xml`, 블로그스팟은 `https://<host>/feeds/posts/default?alt=rss`에서 최근 10건의 제목·주소·글번호·발행시각(KST)을 읽습니다.
2. **검색 노출** — 24시간이 지난 네이버 글마다 `https://search.naver.com/search.naver?where=blog&query=<제목>`을 요청해, 응답 HTML에 그 글의 글번호(`logNo`)가 실제로 있는지 확인합니다(요청 사이 0.5~0.8초 대기, Chrome UA·Referer 사용).
3. **제보 후보** — **48시간**이 지났는데도 검색에 안 잡힌 글을 모아 대시보드 상단에 최대 3건까지 자동 선택해 줍니다. URL 복사 → [네이버 검색 노출 문의](https://help.naver.com/inquiry/input.help?categoryNo=5228&serviceNo=5626&lang=ko) 폼에 붙여넣으면 됩니다.

## 신호등 판정

| 신호 | 뜻 |
| --- | --- |
| 🟢 green | 최근 글이 모두 검색 노출 + 오늘 권장 발행량 충족 |
| 🟡 yellow | 발행은 이어지지만 오늘 권장량 미달 |
| 🟠 orange | 최근 글 일부가 검색 미노출 |
| 🔴 red | 최근 글이 전부 미노출(통누락) 또는 2일 이상 발행 중단 |
| ⚪ unknown | 네이버 검색 확인이 차단되어 판정 불가 |

- 발행 후 24시간 미만 글은 색인 대기(⏳)로 보고 판정에서 제외합니다.
- 블로그스팟은 네이버 검색 점검 대상이 아니므로 발행 주기만 봅니다.
- 검색이 일시 차단되면 직전 점검의 판정을 이어 써서 상태가 흔들리지 않게 합니다(`--no-carry-over`로 끌 수 있음).

## 로컬 실행

```bash
python3 scripts/check_blogs.py                 # 전체 점검 → docs/data.json
python3 scripts/check_blogs.py --no-search     # RSS만 빠르게 확인
python3 scripts/check_blogs.py --only ckjin86,in2man
```

표준 라이브러리만 쓰므로 별도 설치가 필요 없습니다(Python 3.9+).

## 자동화

- `.github/workflows/check.yml` — 매일 09/15/21시(KST) 점검 후 `docs/data.json` 변경분을 자동 커밋.
- `.github/workflows/deploy-pages.yml` — `docs/**`가 바뀌면 GitHub Pages로 배포.

> 현재 연결된 GitHub 앱 권한에 Workflows 쓰기가 없어 워크플로 파일은 [`ops/github-workflows/`](ops/github-workflows/README.md)에 `.yml.txt`로 보관 중입니다. 그동안의 정기 수집은 Pickle 예약 작업이 같은 스크립트로 수행합니다. 되살리는 방법은 해당 폴더의 README 참고.

## 화면

- 상단: 마지막 점검 시각, 정상/주의/부분누락/통누락·중단 채널 수, 오늘 총 발행 편수
- 📮 바로 제보 박스: 제보 후보 자동 선택(체크박스로 직접 조정) → **URL 복사** / **제보 문구 복사** / **제보 폼 열기**
- 네이버 채널 카드: 신호등 배지, `오늘 발행 / 권장 한도`, 최근 노출률, 최근 글 목록(✅ 노출 · ❌ 미노출 · ⏳ 24시간 미만 · ⚪ 확인 불가)
- 블로그스팟 카드: 오늘·어제 발행 편수와 최근 글
