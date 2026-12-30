# triflux Codex 가이드

상세 운영 지시는 `CLAUDE.md`에 있다. Codex는 `@import`를 지원하지 않으므로 필요할 때 직접 읽는다.

## 핵심 규칙 (triflux 환경 특화)
- Codex 직접 호출 금지. `tfx-auto --cli codex`를 거친다. 코드 변경 병렬 작업은 작업별 worktree와 세션을 분리하고 각 세션에서 `tfx-auto`를 사용한다.
- 프롬프트는 `--` 뒤의 인자로 넘기고 표준 입력은 닫는다(`… -- "$prompt" < /dev/null`). `codex < prompt.md`는 비대화식 실행이라 실패한다.
- `config.toml`에 `approval_policy`, `sandbox_mode` 기본값을 설정한다. 가족 프로필 파일에는 `model`만 기록하고, CLI에서는 `--profile <가족>`과 `-c 'model_reasoning_effort="<effort>"'`를 지정한다. effort는 `-c model_reasoning_effort`로만 전달한다.
- Claude가 작성한 코드는 Codex로 교차 검증한다. 스스로 승인하지 않는다.
- 비대화식 결과는 작업 알림이 완료된 뒤에만 읽는다.

## 비대화식 실행 경로
- `codex exec` / `agy --dangerously-skip-permissions --print=` 를 직접 호출하지 않는다. 자동 차단 훅(headless-guard)은 2026-09-07 에 제거되었으므로 호출자가 지킨다.

## 추론 수준 예외 경로
- 기본 역할 라우팅은 가족과 별도로 `low`/`medium`/`high`/`xhigh` effort를 선택한다.
- 최난도 단일 작업만 `TFX_CODEX_PROFILE=max` (`astra` + `max`).
- `ultra`는 최상위 단독 `deep-executor`/`scientist-deep`에서만 허용하고, 팀·비대화식·워커
  내부의 `ultra` 요청은 중첩 분산 실행을 막기 위해 `astra` + `max`로 낮춘다.
- `--retry auto-escalate`의 Codex 단계도 `astra` + `max`다.

## 비대화식 결과 회수
- 완료 마커: `=== HEADLESS_COMPLETE succeeded=N failed=N total=N ===`
- 결과 색인: `$TMPDIR/triflux-<uid>/tfx-headless/{sessionName}.results.json`. 워커별 상태, exit 코드, 출력 경로는 이 파일을 읽는다(ADR-0034).
- 현재 `runId`의 `workers[].resultFile`을 쓴다. `completed`는 실행 종료다. `leadAction`은 결과 채택 권고이며 PR 승인과 구분한다.

## SSH 방식
- `hosts.json`의 `os` 필드로 셸을 판단한다 (windows=PowerShell, darwin=zsh, linux=bash).
- SSH 너머로 Codex를 직접 실행하지 않는다(`config.toml` 충돌과 TTY 문제). 원격에서 Codex가 필요하면
  `tfx-remote` → Claude Code → Claude가 내부에서 codex 호출.

## 작업 합의
- 한국어 우선, 기술 용어는 원어 유지.
- 커밋: `type(scope): 한국어 설명`. type은 소문자이며 `Co-Authored-By`와 AI 꼬리표를 넣지 않는다.
- 비밀 정보(API 키, 토큰, 세션)를 하드코딩하지 않는다.

## 코드 작성 원칙
- 주석은 한국어로 쓴다.
- 제거 여부는 해당 파일을 끝까지 직접 읽고 판단한다.

## triflux 상시 개발 기조
- **자기 설명적 코드**: 의미 있는 함수명, 변수명을 쓰고 주석은 비직관적인 이유 1%만 짧게 남긴다(기존 코드 주석 일괄 정리는 별도 PR).
- **과잉 금지**: 불필요한 추상화, 래퍼, 테스트 코드를 늘리지 않는다.
- **최신 스택**: Node 22+ 내장 API와 최신 라이브러리를 적극 사용한다. Node 22+ 등 환경 보장은 `tfx setup`, `tfx-doctor` 같은 설치와 업데이트 경로가 맡는다.
- **AI 슬롭 백로그**: 개발 중 발견한 AI 슬롭은 즉석에서 고치지 말고 `.omc/slop-backlog.md`에 위치와 내용만 간단히 적어 두었다가 작업 끝난 뒤 일괄 정리한다.
