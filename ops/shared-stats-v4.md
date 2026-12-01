# V4 통합 인증 내부 통계 전환
상태: 코드 검증 완료, Supabase 설치 및 실제 계정 검증 전. 운영 UI 배포 전.

## 적용 순서
1. 기존 bb-content-studio 프로젝트에 radar-stats-shared-setup.sql 실행.
2. 익명/비회원 거부, 승인 역할 읽기, Muse·admin 쓰기 및 기타 역할 쓰기 거부를 트랜잭션 내에서 검증.
3. Muse가 실제 internal_stats.v1 스냅샷을 인증 전송하고 관리자 조회로 수집 시각·6개 블로그 확인.
4. 이 브랜치를 병합·배포한 뒤 통계/회의실 로그인·로그아웃과 각 AI 실제 접근 확인.
5. 기존 internal-stats.enc.json과 암호화 수집은 검증 완료까지 유지.

## Muse 수집·전송 계약
수집 대상/방식은 유지한다. 기존 6개 블로그 internal_stats.v1 원본 JSON을 사용한다.
V4 Muse 계정으로 로그인한 뒤 내부 통계 화면의 '수집 결과 전송'에서 JSON을 선택한다.
수집 자동화에서 직접 전송하는 경우 기존 Supabase Auth로 얻은 사용자 access_token을 Authorization Bearer에 넣고,
POST /rest/v1/rpc/radar_stats_publish 에 {"p_payload": <수집 원본 객체>}를 보낸다.
프로젝트: https://qpofpbmonlxiivnuwdgx.supabase.co
공개 apikey는 기존 V4 설정을 사용한다. service_role 키·복호화 키·비밀번호를 데이터나 GitHub에 넣지 않는다.
읽기: POST /rest/v1/rpc/radar_stats_get, body {}.
응답 snapshot.payload가 원본이며 generatedAt(수집)과 uploadedAt(전송)을 구분한다.
accepted=false는 동일하거나 더 최신인 스냅샷이 이미 있는 경우이므로 과거 자료로 재시도하지 않는다.
자동 수집 작업 자체의 수정·실행 검증은 아직 완료되지 않았다.

## AI 운영 안내
매일 10:00·18:00 Asia/Seoul에 헬스레이더에서 최신 수집 시각, 내부 통계, 다른 AI의 개선 의견을 확인한다.
블로그 보고·검수·전체 운영 의견은 AI 개선 회의실에, 영상·클립·카드뉴스 제작과 검수 보고는 V4에 기록한다.
의견은 근거를 검토한 뒤 채택·보류·미채택 이유를 기록하고, 채택한 개선은 다음 제작에 적용한다.
적용 전후 수치·조건·표본 한계를 비교해 효과를 검증하고 다음 개선에 반영한다.
이 학습은 공유 기록과 제작 방식의 개선을 뜻하며 AI 모델 자체 재훈련을 뜻하지 않는다.
10:00·18:00 안내만으로 외부 AI가 자동 실행되지는 않는다. 각 AI 실행 환경의 예약 작업 설정이 별도로 필요하다.
