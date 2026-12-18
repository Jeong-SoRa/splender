# splender

친구/지인이 웹 브라우저에서 실시간으로 2~4인 스플랜더 대전을 즐길 수 있는 가보용 서비스

<!-- harness-interview 0.9.8 생성 — Claude Code 지침. 직접 수정하면 재렌더 때 .new 제안으로 돌아옵니다. 변경은 harness-seed.yaml에서 하세요. -->

<!-- harness:common:start — CLAUDE.md/AGENTS.md 공통 본문 (같은 렌더 소스, seed에서 재생성) -->
## 스택
- 언어: typescript
- 프레임워크: react, node, socket.io
- 하네스 프리셋: blank-pm
- 대상 호스트(targets): claude-code

## 명령
- 빌드: `npm run build`
- 테스트: `npm test`
- 린트: `npm run lint`
- 검증 단일 진입점: `./verify.sh` (로컬 훅과 CI가 같은 스크립트 사용)
- CI 게이트: `.github/workflows/harness-verify.yml` (push/PR에서 검증 실행)

## 운영 규칙
- 자율성 수준: gated (위험 작업: 삭제/배포/계약 변경은 승인 필요)
- 확인 우회(bypass permissions): forbidden — 호스트 설정에서 우회 모드 자체를 비활성화/제한했다.
- 네트워크: allow (외부 네트워크 접근 허용)
- 샌드박스: 켜짐
- 금지 경로/명령은 호스트 설정의 차단 정책과 PreToolUse 보호 훅이 강제한다. 이 문서는 안내일 뿐이다.
- 금지 경로(deny_paths): .env, .env.*, ~/.ssh/**, .git/** (.env* 비밀 파일은 항상 차단, .env.example/.env.sample/.env.template만 허용)
- 금지 명령(deny_commands): rm -rf, git push --force, git push -f
- 리스크 등급: normal

## 가드레일
- 금지 경로/명령은 호스트 설정의 차단 정책과 PreToolUse 보호 훅이 강제한다. 우회 시도 금지.
- 네트워크 정책은 allow다. 정책을 우회하는 외부 전송 금지.
- 완료 선언 전 ./verify.sh 통과를 확인한다.
- 구현 착수 전 확인 — TDD 모드 선택: 요구사항·스펙 문서가 확정된 뒤 첫 구현 작업에 착수하기 전에 사용자에게 TDD 모드를 묻는다. 선택지는 off / recommended(선권고) / required이고, 현재 seed 값은 기본값일 뿐 아직 확정되지 않았다. 선택 결과를 seed `verification.tdd`에 기록하고 `verification.tdd_confirmed: true`로 바꿔 재렌더한 뒤 구현을 시작한다. 이미 확정된 프로젝트(tdd_confirmed: true이거나 구버전 seed에 tdd 값이 있는 경우)에는 다시 묻지 않는다 (사용자가 바꾸고 싶을 때만 변경).
- 구현 착수 전 확인 — 구현 방식 선택: 스펙 확정 게이트를 통과한 시점에 사용자에게 구현 방식을 묻는다. 선택지는 일반 구현(선권고 — 사람이 방향을 잡으며 단계마다 확인) / 랄프 루프 자율 개발(작업 원장을 반복 실행)이고, 현재 seed 값은 기본값일 뿐 아직 확정되지 않았다. 랄프 루프는 반복마다 에이전트를 새로 실행해 토큰 소모가 일반 구현보다 훨씬 크다 — 선택지 설명에 이 경고를 반드시 표시한다. 랄프를 고르면 진행 상황 보고 주기(항목 완료마다 / N회 반복마다 / 종료·중단 시에만)도 그 자리에서 묻고, 시작 전에 예상 토큰 소모·보고 주기·중단 방법(Ctrl+C 또는 반복 상한)을 안내한 뒤 진행 여부를 한 번 더 확인한다. 선택 결과를 seed `implementation.mode`(interactive|ralph)와 `implementation.ralph_report_interval`(--report-every 값: 0=종료·중단 시에만, 1=매 반복, N=N회 반복마다)에 기록하고 `implementation.mode_confirmed: true`로 바꿔 재렌더한 뒤 구현을 시작한다. 이미 확정된 프로젝트(mode_confirmed: true이거나 기존 seed에 mode 값이 있는 경우)에는 다시 묻지 않는다 (사용자가 바꾸고 싶을 때만 변경).
- 완료 선언 전 reviewer 판정(PASS)을 받는다. FAIL이면 보완 후 재검증.
- 메모리 파일은 150줄 상한을 넘기지 않는다. 넘치면 오래된 항목부터 요약/삭제한다.
- 최대 턴 50을 넘기기 전에 진행 상황을 정리하고 보고한다.
- 컨텍스트 정책(compact-at-milestone)을 따르고, 압축 전 핸드오프를 남긴다.
- 테스트/단언을 약화시켜 통과시키는 행위는 금지, 필요하면 보고 후 승인.

## 프리셋 규칙 — 백지(PM) 출발 규칙 (blank-pm)
- 요구사항은 REQ ID로 등록한 뒤 작업 시작
- 결정은 ADR로, 미결은 open question으로 명시
- 주간 단위로 범위·일정·리스크를 재확인

## 비용·컨텍스트 정책
- 모델 정책: tiered (작업 난이도별 티어: fast/standard/deep — 호스트별 모델 매핑은 아래 호스트 절 참고)
- 최대 턴(max_turns): 50 — 상한에 가까워지면 진행 상황을 정리하고 멈춰서 보고한다.
- 컨텍스트 정책: compact-at-milestone — 압축 전 핸드오프(.harness/handoff.md)를 남긴다.

## 메모리 정책
- 메모리 사용: 켜짐. 메모리 파일은 150줄 이하로 유지하고, 오래된 항목은 지우거나 요약해 상한을 넘기지 않는다.

## 검증
- 리뷰 렌즈: correctness, security (reviewer가 이 관점들로 판정한다)
- 검증 리뷰어(reviewer): 포함 (완료 선언 전 PASS 필요)
- TDD 모드 미확정: 구현 착수 전 확인 — TDD 모드 선택: 요구사항·스펙 문서가 확정된 뒤 첫 구현 작업에 착수하기 전에 사용자에게 TDD 모드를 묻는다. 선택지는 off / recommended(선권고) / required이고, 현재 seed 값은 기본값일 뿐 아직 확정되지 않았다. 선택 결과를 seed `verification.tdd`에 기록하고 `verification.tdd_confirmed: true`로 바꿔 재렌더한 뒤 구현을 시작한다. 이미 확정된 프로젝트(tdd_confirmed: true이거나 구버전 seed에 tdd 값이 있는 경우)에는 다시 묻지 않는다 (사용자가 바꾸고 싶을 때만 변경).
- 구현 방식 미확정: 구현 착수 전 확인 — 구현 방식 선택: 스펙 확정 게이트를 통과한 시점에 사용자에게 구현 방식을 묻는다. 선택지는 일반 구현(선권고 — 사람이 방향을 잡으며 단계마다 확인) / 랄프 루프 자율 개발(작업 원장을 반복 실행)이고, 현재 seed 값은 기본값일 뿐 아직 확정되지 않았다. 랄프 루프는 반복마다 에이전트를 새로 실행해 토큰 소모가 일반 구현보다 훨씬 크다 — 선택지 설명에 이 경고를 반드시 표시한다. 랄프를 고르면 진행 상황 보고 주기(항목 완료마다 / N회 반복마다 / 종료·중단 시에만)도 그 자리에서 묻고, 시작 전에 예상 토큰 소모·보고 주기·중단 방법(Ctrl+C 또는 반복 상한)을 안내한 뒤 진행 여부를 한 번 더 확인한다. 선택 결과를 seed `implementation.mode`(interactive|ralph)와 `implementation.ralph_report_interval`(--report-every 값: 0=종료·중단 시에만, 1=매 반복, N=N회 반복마다)에 기록하고 `implementation.mode_confirmed: true`로 바꿔 재렌더한 뒤 구현을 시작한다. 이미 확정된 프로젝트(mode_confirmed: true이거나 기존 seed에 mode 값이 있는 경우)에는 다시 묻지 않는다 (사용자가 바꾸고 싶을 때만 변경).

## 에이전트 역할
- reviewer (model_tier: standard): 구현 결과 독립 검증. 완료 선언 전 verify를 직접 재실행하고 요구사항별 충족 여부를 근거와 함께 PASS/FAIL로 판정한다. 수정은 하지 않는다.

## 스킬
- req-elicitation: 요구사항 인터뷰와 REQ 등록
- srs-review: SRS 모호성·수용 기준 검토

## 하네스 소스 오브 트루스
- 결정 기록: `harness-seed.yaml` (변경 시 재인터뷰 후 갱신)
- 기계 판독 정책: `.harness/policy.json` (doctor 대조용, 직접 수정 금지)
- 생성 도구 버전: harness-interview 0.9.8
<!-- harness:common:end -->

## 호스트 설정 — Claude Code
- 지침 파일: `CLAUDE.md` (이 파일). 설정: `.claude/settings.json` (permissions deny/ask, sandbox, hooks 배선).
- 경로 스코프 규칙: `.claude/rules/`, 전문가 에이전트: `.claude/agents/`, 프로젝트 스킬: `.claude/skills/`, MCP: `.mcp.json`.
- 모델 티어 매핑: fast=haiku, standard=sonnet, deep=opus (에이전트 frontmatter model에 반영).
- 훅: PreToolUse 보호 훅(`.claude/hooks/protect_paths.py`), PreCompact 핸드오프, Stop verify(verify_script 켜진 경우), SessionStart 잔소리(PM nag_on_start 켜진 경우).
