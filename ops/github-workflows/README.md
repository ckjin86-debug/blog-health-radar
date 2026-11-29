# ops/github-workflows — GitHub Actions 워크플로 (보관용)

이 폴더의 `*.yml.txt` 두 개는 원래 `.github/workflows/` 에 들어가야 하는 워크플로 정의입니다.
지금 연결된 GitHub 앱(Pickle)에 **Workflows 쓰기 권한이 없어** `.github/workflows/` 로 푸시하면 403으로 거부됩니다.
그래서 확장자를 `.txt` 로 바꿔 보관만 해 둡니다.

## 되살리는 방법 (둘 중 하나)

**1) 앱에 Workflows 권한을 준 경우 — 제일 간단**
레포에 파일을 되돌리고 푸시하면 끝입니다.

```bash
mkdir -p .github/workflows
cp ops/github-workflows/check.yml.txt .github/workflows/check.yml
cp ops/github-workflows/deploy-pages.yml.txt .github/workflows/deploy-pages.yml
git add .github && git commit -m "ci: 블로그 헬스 자동 점검 워크플로 추가" && git push
```

**2) 권한을 늘리지 않는 경우 — GitHub 웹 화면에서 직접 추가**
1. https://github.com/ckjin86-debug/blog-health-radar 에서 **Add file → Create new file**
2. 파일 이름에 `.github/workflows/check.yml` 을 입력하고 `check.yml.txt` 내용을 붙여넣기 → Commit
3. 같은 방법으로 `.github/workflows/deploy-pages.yml` 도 추가
4. 레포 **Settings → Pages → Source** 를 **GitHub Actions** 로 바꾸기

## 각 워크플로가 하는 일

| 파일 | 트리거 | 하는 일 |
| --- | --- | --- |
| `check.yml` | 매일 00:00 / 06:00 / 12:00 UTC (= KST 09:00 / 15:00 / 21:00), 수동 실행 | `scripts/check_blogs.py` 실행 → `docs/data.json` 변경분 자동 커밋·푸시 |
| `deploy-pages.yml` | `docs/**` 가 바뀐 push, 수동 실행 | `docs/` 를 GitHub Pages 로 배포 |

## 그때까지의 자동 수집

GitHub Actions 없이도 **Pickle 예약 작업**이 같은 스크립트를 돌려 `docs/data.json` 을 커밋합니다.
워크플로를 되살린 뒤에는 예약 작업을 꺼서 두 번 돌지 않게 합니다.
