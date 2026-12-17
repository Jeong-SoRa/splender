# splender

친구/지인이 웹 브라우저에서 실시간으로 2~4인 스플랜더 대전을 즐길 수 있는 가보용 서비스

## 명령
- 빌드: `npm run build`
- 테스트: `npm test`
- 검증 단일 진입점: `./verify.sh` (로컬 훅과 CI가 같은 스크립트 사용)

## 운영 규칙
- 자율성 수준: gated (위험 작업: 삭제/배포/계약 변경은 승인 필요)
- 확인 우회(bypass permissions): forbidden
- 금지 경로/명령은 .claude/settings.json의 deny와 PreToolUse 훅이 강제한다. 이 문서는 안내일 뿐이다.

## 하네스 소스 오브 트루스
- 결정 기록: `harness-seed.yaml` (변경 시 재인터뷰 후 갱신)
