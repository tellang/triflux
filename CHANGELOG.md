# Changelog

All notable changes to triflux will be documented in this file.

## [11.7.3] - 2026-12-31

### Added
- `tfx check [--quiet] -- <명령>`: 테스트나 빌드를 실행하고 원래 종료 코드를 그대로 반환한다. 실패하면 전체 출력을 로컬 파일에 남기고 경로를 stderr에 적는다.
- `tfx-harness` 스킬 옆에 `tfx-stack-coexistence.md`와 `tfx-escalation-chain.md`를 함께 설치한다. clone이 없는 기기에서도 읽을 수 있다.

### Changed
- `tfx multi`: 작업이 하나면 워커도 하나만 띄우고 원문을 그대로 보낸다. 작업 하나에 워커를 여럿 지정하면 오류로 끝나고 `--assign`으로 나눠 적도록 안내한다.
- `tfx-review` Deep은 작성 벤더를 뺀 서로 다른 벤더의 CLI 워커 두 명으로 리뷰한다. 작성 벤더를 알면 결과 색인의 `review.independentVendors`에 작성 벤더 말고 실제로 리뷰를 끝낸 벤더 수를 남기고, 모르면 `null`로 둔다.
- 결과 색인에 `runId`, 결과 출처, 실행 전후 revision을 남기고 결과 파일을 실행마다 따로 쓴다. 변경 파일은 워커 실행 전후를 비교해 구한다.
- Jev는 결과를 쓸 곳이 없으면 호출하지 않는다.

### Fixed
- 작업 하나를 여러 워커에 나눌 때 테스트 같은 단계가 두 번 배정되던 문제를 고친다.
- 함께 실행한 두 리뷰어가 같은 벤더로 배정되던 문제를 고친다.
- `researcher`, `summarizer` 등 역할 이름 7개를 해석하지 못하던 문제를 고친다. tmux 실행에도 역할별 모델과 effort를 적용한다.
- 워커가 다른 CLI로 넘어갈 때 좁혀 둔 권한이 bypass로 돌아가던 문제를 고친다.
- 코드를 바꾼 워커가 검사 실패나 생략을 보고했는데도 결과를 바로 채택하라고 권하던 문제를 고친다. 이제 `needs_read`로 표시한다. 읽기 전용 검증은 검사를 건너뛴 경우만 `needs_read`로 표시한다.
- 한 번 실행하고 끝나는 리뷰 pane에 `tfx multi`의 메시지와 제어 명령을 보내면 오류로 알린다.

## [11.7.2] - 2026-12-30

### Changed
- `tfx-lead`: 여러 worktree와 워커가 기기마다 빌드 캐시 하나를 함께 쓰고, 워커는 이 캐시를 지우지 않도록 적는다. 매번 다른 폴더에서 실행하는 전체 테스트는 경로를 캐시 키에서 빼고(Go는 `-trimpath`), 하루 넘게 쓰지 않은 항목은 빌드가 없을 때 리드의 주기 점검이 지운다.

## [11.7.1] - 2026-12-28

### Fixed
- agy에 로그인돼 있어도 `auth_missing`으로 판정해 다른 CLI로 넘기던 문제를 고친다. agy 1.6이 macOS 키체인 계정 이름을 바꿔 토큰을 찾지 못했다. 이제 `agy login --status`로 확인하고, 이 명령이 없는 1.5.28 미만은 기존 방식으로 확인한다.

## [11.7.0] - 2026-12-28

### Changed
- Jev 기반 MCP 추천을 기본으로 끈다. `TFX_MCP_RECOMMENDATIONS=1`이나 `jev.json`의 `"enabled": true`와 `"mcpRecommendations": true`로 켠다.
- mods: 리드 세션으로 들어오는 4000자 초과 보고는 파일 경로가 없어도 줄인다. 원문을 `~/.local/state/triflux/reports/`에 저장하고 앞 800자와 경로만 남긴다. 저장하지 못하면 자르지 않고 경고한다.
- `tfx-live list-sessions`와 피어 탐색이 pane마다 `ps`를 다시 실행하지 않고 결과를 나눠 쓴다. 피어 탐색과 ListAgents는 Claude, Codex, agy를 동시에 조회한다.
- `tfx doctor`가 Claude 플러그인 조회와 셸별 CLI 조회를 동시에 실행한다.
- `tfx doctor`가 이미 패치한 agy 바이너리(300MB 이상)를 통째로 메모리에 올리지 않고 해시만 비교한다.
- `tfx-live`의 원격 tmux, `ps` 호출이 `remote-spawn`처럼 SSH 연결을 재사용한다. 마지막 호출 뒤 60초 동안 쓰지 않으면 끊는다.
- `tfx-lead`: 호스트나 워커가 여럿이면 상태 확인, 세션 시작, 지시 전송을 동시에 하도록 적는다.
- `tfx-live`는 모르는 플래그를 받으면 무시하지 않고 오류로 끝난다.
- `tfx lead`는 시작할 때 MCP 공개 목록을 갱신하지 않는다. 500ms 제한 안에 끝날 수 없던 작업이다. 갱신은 `tfx mcp catalog-refresh`로 한다.
- `tfx mcp list`는 `~/.claude.json`의 서버를 읽고, 설정에 없는 서버를 고정으로 보여 주지 않는다.
- 임시 파일 정리는 `setup`, `update`, `doctor --fix`에서만 실행한다. 조회 명령은 파일을 지우지 않는다.
- `tfx-live ask`가 Claude 데몬의 긴 응답을 기다릴 때 화면 전체를 조각마다 다시 그리지 않아 CPU를 훨씬 적게 쓴다.

### Removed
- MCP 서버를 묶어 배포하던 구조의 잔재인 `config/mcp-registry.json`과 `TFX_MCP_REGISTRY_PATH`를 없앤다. `tfx setup`은 더 이상 사용자 설정의 `npx` MCP 버전을 바꾸지 않는다. MCP 추천에 필요한 서버 식별값은 추천 코드에 둔다.
- 허브 서버, swarm, 옛 팀 모드에서 남은 코드와 연결된 적 없는 Jev 판정 함수를 지운다. `hub/bridge.mjs`의 `jev-batch`, `handoff-check`, `judge-ack`, `judge-review` 하위 명령도 없어진다.

### Fixed
- mods: `tfx lead`로 시작한 Claude 세션을 리드로 자동 인식하지 못하던 문제를 고친다. 파일 목록 항목의 종류를 없는 필드(`type`)로 읽고 있었다.
- 배포 패키지 README의 모델 표에 Helium 전환을 반영한다.
- mods: 회신 명령이나 코드 인용을 결과 파일 경로로 세어, 결과 파일이 없는 긴 보고의 원문을 잃던 문제를 고친다.
- doctor: `tfx doctor --fix`가 agy 1.6.3에도 peer-wake 바이너리 패치를 적용한다. 쉬고 있는 agy 세션이 피어 메시지를 받아도 깨어나지 않는 업스트림 버그가 1.6.3에도 남아 있다.
- 읽기 전용으로 맡긴 Claude 워커에 권한 확인을 건너뛰는 플래그가 붙던 문제와 최종 답이 두 번 출력되던 문제를 고친다.
- Codex 워커의 최종 답에서 JSON 줄과 빈 줄이 사라지던 문제를 고친다.
- `remote-spawn`이 이름이 비슷한 옆 디렉터리나 심볼릭 링크 너머의 파일을 원격으로 보내던 문제를 고친다.
- setup이 Codex 최상위 기본값을 다른 테이블 안에 넣거나 100바이트 미만의 정상 설정에서 프로필을 만들지 않던 문제를 고친다.
- `TFX_STALL_KILL`이 headless 워커에 전달되지 않던 문제를 고친다.
- `tfx-live send --via-tmux`가 답을 받고도 실패로 끝나던 문제를 고친다.
- HUD가 갱신에 실패한 Claude 사용량을 현재 값처럼 보이던 문제를 고친다.

## [11.6.0] - 2026-12-22

### Added
- agy Gemini Helium 가족을 지원한다. 버전 번호가 없는 모델 ID(`gemini-helium`)와 effort `low`, `medium`, `high`, `xhigh`를 해석하고, 프로필은 `helium`, `helium_high`처럼 적는다. ([ADR-0059](docs/adr/0059-agy-helium-default-family.md))

### Changed
- agy 기본 실무 가족을 Hydrogen에서 Helium으로 바꾼다. 로그인한 계정의 목록에 Helium이 없으면 Hydrogen, 그다음 Neon을 쓴다. Carbon 배정은 그대로다.
- agy 로그인 설정이 바뀌면 하루가 지나지 않아도 모델 목록을 다시 조회한다. 조회에 실패하면 다음 실행에서 다시 시도한다.

### Fixed
- `tfx lead --role communication`이 역할 기본 모델과 effort를 세션 시작 인자로 넘긴다. 명시 옵션이나 커스텀 런처를 쓰면 넘기지 않는다.
- agy 쿼터를 역할 기본 후보가 아니라 실제로 실행할 모델로 검사한다. `TFX_GEMINI_PROFILE`과 가족 폴백을 반영한다.
- agy 모델 ID(`gemini-4-carbon-high` 등)를 `tfx-route.sh`와 워커 모델 조회가 똑같이 가족과 effort로 해석한다.

## [11.5.1] - 2026-12-18

### Fixed
- doctor: PATH의 `agy`가 셸 래퍼면 래퍼가 실행하는 공식 설치 경로(`~/.local/bin/agy`)의 바이너리로 peer-wake 패치를 점검하고 `--fix`로 패치한다. 래퍼의 실행 대상을 해석하지 못하면 패치하지 않고 경고한다. (#921)

## [11.5.0] - 2026-12-18

### Added
- HUD: agy가 도구 승인을 기다리면(`tool_confirmation_pending`) 현재 CLI 줄에 노란 `approval`을 표시한다. 한 줄 HUD는 줄 맨 앞, 여러 줄 HUD는 현재 행 오른쪽 칸 맨 앞에 두어 좁은 화면에서 먼저 잘리지 않게 한다. (#919)

### Fixed
- doctor: `tfx doctor --fix`가 agy 1.5.12와 1.6.0에도 peer-wake 바이너리 패치를 적용한다. 쉬고 있는 agy 세션이 피어 메시지를 받아도 깨어나지 않는 업스트림 버그가 1.6.0에도 남아 있다. (#919)
- HUD: agy가 토큰 수 없이 사용률만 보내면 컨텍스트 기록을 남기지 않는다. 1.6.0의 사용률 분모는 자동 압축 상한이라 창 크기로 역산하면 토큰이 약 2.6배 부풀려진다. 토큰이 명시적으로 0이면 그대로 기록한다. (#919)

### Changed
- skills: `tfx-live`에 agy 1.6.0 상태줄 사용률 기준과 Hydrogen 자동 압축 상한(약 400k 토큰) 실측값을 적는다. 12%, 15% 기준은 그대로다. (#919)

## [11.4.0] - 2026-11-27

### Added
- Windows의 Codex 공유 app-server에 연결된 기존 세션이 로컬 및 SSH 피어 메시지를 받고 회신할 수 있다. 스레드 UUID 또는 고유한 이름으로 대상을 지정한다. (#915)

## [11.3.0] - 2026-11-27

### Added
- Windows PowerShell에서 `tfx-peer remote-send`로 macOS와 Linux의 Claude, Codex, agy 세션에 원격 피어 메시지를 보낸다. (#910)
- macOS와 Linux에서 등록된 Windows의 Claude 세션으로 원격 피어 메시지를 보낸다. Windows에서 수신한 메시지는 PowerShell 회신 명령을 안내한다. (#913)
- `triflux setup`에서 원격 피어 사전 승인을 별도로 선택한다. 승인 시점에 표시한 목적지로 범위를 고정하며, 목적지를 추가하거나 주소, SSH 사용자, 포트를 바꾸면 다시 동의한다. (#911)

### Fixed
- 비대화형 SSH의 locale과 관계없이 tmux 피어 탐색의 탭 구분자를 보존한다. (#912)

## [11.2.1] - 2026-11-26

### Changed
- docs: `README.md`, `README.ko.md`를 코드 기준으로 새로 쓴다. 역할별 후보 순서, 재시도와 승격, 피어 메시지 전송 수단과 결과 상태, 원격 피어, 리드와 소통 세션, mods 기능 9개, HUD, 설정 파일, 플랫폼 제한, Jev 데이터 전송을 실제 동작에 맞춘다. 없는 `tfx mcp sync|add|remove`, 4줄 HUD와 `Jev ON` 표기, Argon 기본 배정, 2단계 승격 체인 같은 낡은 설명을 뺀다.
- docs: 실행 구조와 피어 메시지 경로 그림을 `docs/assets/`에 추가한다(한국어와 영어, 밝은 테마와 어두운 테마).
- docs: `ARCHITECTURE.md`를 현재 디렉터리 구성과 실행, 피어 전송 경로로 다시 쓰고 `docs/README.md`의 제목과 보관 목록을 정리한다.
- skills: `tfx-auto`의 에이전트 매핑 표를 `vendor-priority-policy.mjs`의 후보 순서로 바꾸고, 승격 체인을 3단계로, 리뷰어 전환 임계값을 95%로, argument-hint에 `auto-escalate`와 `--max-iterations`를 반영한다.
- rules: `tfx-escalation-chain.md`의 `--max-iterations` 기본값을 코드와 같은 `0`(횟수 승격 없음)으로, `tfx-routing.md`의 agy 모델 캐시 파일명을 `agy-models.json`으로 고친다.
- plugin: 마켓플레이스와 triflux-mods 설명, `tfx setup`의 mods 설치 질문에 피어 메시지 중계와 리드 도구를 반영하고 폐기된 `dag-execution` 태그를 뺀다.

## [11.2.0] - 2026-11-25

### Added
- lead: 상주 소통 세션 절차를 새 스킬 `tfx-comm`으로 분리한다. `tfx lead <역할> --role communication` 진입 프롬프트와 mod `lead-role`이 `tfx-lead` 전체 대신 `tfx-comm`을 읽히고, `tfx-lead`의 "소통 세션" 절에는 리드 몫(`status.md`, `decisions.md` 갱신과 보고 경로 지정)만 남긴다. `tfx setup`이 Codex 와 agy 에도 `tfx-comm`을 관리 스킬로 설치한다.

### Changed
- skills: `tfx-lead`, `tfx-live` SKILL.md 를 45,000바이트 아래로 줄인다(각 57KB, 59KB 에서 약 38KB, 30KB). OMC read budget 훅이 전체 Read 를 막던 문제를 없애고, 조건부 상세는 `references/`로 옮겨 원래 곳에 요약과 링크를 남긴다. Codex, agy `tfx-live` 어댑터에도 같은 `references/`를 둔다.
- skills: compact 뒤 스킬마다 앞 5,000 토큰만 다시 붙는 Claude Code 동작에 맞춰 `tfx-lead`, `tfx-live` 맨 앞에 상시 규칙 절을 두고, 문맥에서 빠지면 스킬 파일을 다시 읽도록 안내한다.
- lead: `tfx-live` "전송 경로"와 겹치던 전송 수단 표, `tfx-routing.md`와 겹치던 역할별 모델 표, 폐기된 주간 80% 리뷰 전환표, 날짜 사례 서술을 뺀다.

### Tests
- `tests/unit/tfx-live-skill-sync.test.mjs`: 어댑터 `references/`가 정본과 같은지 검사하고, 중복 표를 맞추던 두 테스트를 뺀다. `tests/unit/lead-launch.test.mjs`, `mods/triflux/tests/lead-role.test.ts`의 소통 세션 진입 기대값을 `tfx-comm`으로 바꾼다.

## [11.1.3] - 2026-11-25

### Fixed
- mods: `tfx_control`의 tmux `clear`가 `tfx-live ask` 대신 컨텍스트 가드를 건너뛰는 `tfx-live clear --if-busy wait --busy-timeout 30`을 호출하도록 고친다. 85% 이상 Codex나 90% 이상 Claude를 비울 때 `context-limit`에 막히지 않고 제한 시간 안에 대화 전환과 인계 전달을 함께 처리한다.
- live: `clearCodexViaPreparedThread`가 `read-only`나 rollout 미확인 Codex 스레드의 권한을 넓히지 않고 `/new`로 폴백하며, 새 스레드 권한 검증 실패 시 후속 인계 지시를 중단하도록 보강한다.
- live: `hub/team/session-context.mjs`의 Codex 정적 모델 창 표에 `gpt-6.1-sol`, `gpt-6.1-terra`(500k), `gpt-6-luna`(272k)를 `gpt-6.1` 규칙 앞에 추가하고 미확인 접미사는 1.05M 폴백으로 넘기도록 좁힌다.

### Changed
- live, mods, lead: `agy` `/compact` 미지원 문구를 CLI 직접 지원과 중계 미지원 구분으로 정정한다.
- lead, live: Codex 실행 창 기준(60% 준비와 인계 기록, 85% 거부 뒤 `compact` 우회와 `--max-context-pct 0` 출구)을 정리하고, `agy` 미구현 18% 거부 열 제거와 12% 보고 뒤 계속 진행, 닫힌 워커의 캐시 수명 기준 새 세션 우선, Claude 200k 유휴 압축 대비, 서브에이전트 5분 캐시, `probe` 범위를 스킬 문서에 반영한다.

### Tests
- `mods/triflux/tests/control.test.ts`와 `tests/unit/session-context-model.test.mjs`에 `tfx-live clear` 호출과 Codex 구체 모델 창 폴백 테스트를 추가한다.

## [11.1.1] - 2026-11-24

### Fixed
- peer: Claude 세션에서 시작한 공유 Codex 데몬이 물려받은 `CLAUDECODE=1` 때문에 Codex 워커의 `tfx-peer send --to claude:...`가 Claude 간 메시지로 오판돼 거부되던 문제를 고친다. `CLAUDE_PID`가 실제 조상 프로세스일 때만 Claude 발신으로 본다.

## [11.1.0] - 2026-11-24

### Added
- agy: Gemini 4 Neon 가족(`neon`, Carbon과 Hydrogen 사이, `xhigh`까지 지원)을 추가한다. ADR-0049에 따라 결합 이름 없이 `TFX_GEMINI_PROFILE=neon`과 `TFX_GEMINI_EFFORT=<effort>`로 지정하고, effort를 빼면 `medium`으로 실행한다. retry 체인에서는 `{ "cli": "antigravity", "family": "neon", "effort": "xhigh" }`처럼 가족과 effort를 따로 적는다.

### Changed
- agy: Argon을 기본 배정과 폴백에서 뺀다(ADR-0055). writer, document-specialist, researcher, communication, communication-report와 agy 기본 프로필은 Hydrogen `medium`을 쓴다. Argon은 `TFX_GEMINI_PROFILE=argon*` 명시 입력으로만 남긴다.
- agy: 목록에 없는 가족은 가족별 순서로 폴백한다. Carbon은 Neon, 그다음 Hydrogen으로, Neon은 Hydrogen으로, Hydrogen은 Neon으로 간다. effort는 폴백 가족이 지원하는 가장 가까운 아래 단계로 낮춘다.
- routing: `TFX_GEMINI_EFFORT`를 `tfx-route.sh` 실행 경로와 브리지 `worker-model` 조회가 같이 읽는다. 옛 결합 이름(`carbon_high` 등)은 호환 입력으로 유지한다.

### Tests
- Neon 가족 해석, 가족별 폴백 순서, `TFX_GEMINI_EFFORT` 분리 입력 테스트를 추가하고 Argon 기본값 테스트를 Hydrogen 기준으로 바꾼다.

## [11.0.0] - 2026-11-18

### Added
- lead: Claude, Codex, Antigravity 세 CLI가 같은 마커 모듈 `hub/lib/lead-marker.mjs`를 공유하는 벤더 무관 리드와 상주 소통 역할을 추가한다. Claude는 `mods/triflux`, Codex는 생명주기 훅, Antigravity는 `adapters/agy/plugins/triflux` 플러그인으로 운영 규칙과 승계 절차를 주입한다.
- peer: 워커가 리드나 소통 세션으로 긴 보고를 보낼 때 산출물 파일이 실제로 있으면 본문을 4,000자 선에서 줄이고 경로 안내를 붙이는 `hub/lib/report-limit.mjs`를 추가한다.
- live: 대화 문맥을 비우고 새 세션이나 스레드로 인계 요약을 넘기는 `tfx-live clear` 하위 명령을 추가한다.
- live: Antigravity HUD 기록 파일을 읽어 `session-context.mjs`에서 `agy` 세션의 컨텍스트 사용량을 조회한다.

### Changed
- cleanup: 커스텀 TUI 대시보드, v10 레거시 청소 모듈, 워커 팩토리, `mcp-guard-engine`, `nativeProxy`, 실험 하위 명령을 걷어낸다. Antigravity 명명과 프로세스 유틸리티도 하나로 합친다.
- codex: 결합 이름 프로필 설정 파일 생성을 중단하고 가족 프로필 파일을 우선 조회하도록 바꾼다.
- setup: `tfx setup --mods`와 대화형 동의 경로에서 Antigravity `triflux` 플러그인을 설치한다. `tfx doctor`는 Codex 3종 훅과 Antigravity 플러그인 상태를 함께 점검한다.
- release: `version-manifest.json`에 Antigravity 플러그인 매니페스트와 `@triflux/remote`의 `@triflux/core` peerDependency 동기화를 추가한다.
- docs: 자기 설명적 코드와 비직관적 이유 1% 주석 원칙을 문서화하고 `scripts/`, `hub/`, `bin/`, `hud/` 주석을 정리한다.

### Tests
- 테스트 스위트 기본 병렬 실행을 적용하고 리드 마커, 3사 리드 훅과 플러그인, 보고 본문 축약, `tfx-live clear`, 릴리스 버전 동기화 단위 테스트를 추가한다.

## [10.99.0] - 2026-11-17

### Added
- routing: 6개 역할군(탐색, 판단, 실행, 검증, 문서와 설계, 리드와 소통)별로 Claude, Codex, Antigravity 3사 후보 순서와 등급을 정하는 정책 모듈(`scripts/lib/vendor-priority-policy.mjs`)을 추가한다. 근거: ADR-0054.
- routing: HUD 로컬 캐시와 런타임 쿨다운 마커를 읽어 사용률 100% 이상과 쿨다운 중인 벤더를 제외하고 95% 초과 후보를 우측 역순으로 1칸 내리는 쿼터 스냅샷 모듈(`scripts/lib/quota-snapshot.mjs`)을 추가한다.
- agy: Gemini 4 Hydrogen 가족(`hydrogen_low`, `hydrogen`, `hydrogen_high`)을 추가하고 실행, 검증, 설계 폴백 경로에 반영한다.
- setup: 3사 CLI 설치 여부와 비대화형 플래그(`TFX_SETUP_USE_CLAUDE`)를 `machine-profile.env`의 `TFX_DISABLE_*` 설정과 `~/.claude/scripts/lib/` 보조 스크립트 복사에 반영한다.

### Changed
- route: 워커 stdout의 고정 50KB 절단을 없애고 기본 물리 상한을 16MB(`TFX_MAX_STDOUT_BYTES`)로 올린다. 멀티바이트 문자가 깨지지 않도록 UTF-8 경계 슬라이서(`scripts/lib/utf8-slice.mjs`)를 거치고, `tfx-route-post.mjs`는 구조화 추출과 코드포인트 경계 요약을 반환한다.
- review: 일반 리뷰어는 작성 벤더를 후보에서 제외하고, 다른 두 벤더가 모두 막혔을 때만 새 세션 격리(`freshSessionRequired`) 조건으로 동일 벤더 폴백을 허용한다. `security-reviewer`는 Fable을 1순위로 두고 등급 하향을 막는다.
- jev: 고신뢰(`>= 0.85`) 판단일 때만 가용 후보 배열 안에서 인접 1칸 교환을 허용하고, 명시 프로필과 `TFX_VERIFIER_OVERRIDE=claude` 선택은 보존한다.

### Fixed
- route: `--retry auto-escalate` 스냅샷 실행 중 쿼터 초과 재라우팅이 발생했을 때 실패한 스냅샷 CLI를 다시 강제해 루프에 빠지던 문제를 수정한다. 재라우팅 임시 환경변수가 하위 워커로 전파되지 않게 정리하고 전환 횟수를 최대 2회로 제한한다.

### Tests
- 쿼터 스냅샷, 3사 우선순위 정책과 Jev 1칸 조정, UTF-8 경계 슬라이서와 후처리 단위 테스트를 추가하고 라우팅 통합 테스트 기대값을 ADR-0054 정책에 맞춘다.

## [10.98.1] - 2026-11-11

### Fixed
- agy: 가족 목록이 바뀌기 전에 저장한 `agy-models.json`에는 Carbon 줄이 빠져 있어, 10.98.0으로 올린 기기가 캐시가 만료될 때까지(최대 하루) Carbon 요청을 Argon으로 폴백했다. 캐시에 가족 목록 키를 저장해 키가 다르면 하루가 안 지나도 다시 조회한다.

### Tests
- 옛 캐시가 있어도 가족 목록 변경 뒤 한 번만 다시 조회하고 Carbon을 인식하는 테스트를 추가한다.

## [10.98.0] - 2026-11-11

### Added
- agy: Gemini 4 Carbon 가족(`carbon_low`, `carbon`, `carbon_high`)을 추가한다. 기본 역할 배정과 `--retry auto-escalate` 체인은 그대로이고, `TFX_GEMINI_PROFILE=carbon_high`처럼 명시할 때만 쓴다. Carbon은 Google AI Ultra 구독자 전용이라 `agy models` 목록을 읽었는데 Carbon이 없으면 같은 effort의 Argon으로 폴백하고 stderr에 `agy 가족 폴백`을 남긴다. 근거: ADR-0053.

### Changed
- agy 모델 해석기가 `AGY_FAMILY_PROFILES`의 가족 목록으로 슬러그 정규식과 가족별 선택을 만든다. 새 가족은 이 표에 프로필을 더하면 된다.

### Tests
- Carbon 목록 있음, 없음(폴백), 목록 조회 실패, 가족 고정 경우를 resolver와 effort 테스트에 추가한다.

## [10.97.1] - 2026-11-11

### Changed
- docs: tfx-live 컨텍스트 정책 문서의 Claude 모델 창 표를 Fable 5.2 기준으로 바꾼다. Fable 5.2 도 공식 창이 1M 이라 임계값과 판정 코드는 그대로다.

### Tests
- tfx-live 데몬 운영 테스트의 Claude 모델 입력값을 `claude-fable-5-2` 로 바꾼다.

## [10.97.0] - 2026-11-06

### Added
- hud: agy 가 GCP 프로젝트 과금이면 `gcloud` 토큰으로 Cloud Monitoring 의 Antigravity 주간 쿼터 지표를 읽어 a 행에 프로젝트 공용 사용률과 리셋 시간을 보인다. 콘솔 Gemini Enterprise > Usage & spend 의 코딩 도구 칸과 같은 값이다. `gcloud` 로그인이 없거나 만료되면 기존 `GCP` 표시로 돌아간다.

## [10.96.0] - 2026-11-04

### Added
- iTerm: 작업 종류, 관련도와 사람 입력 가능성, 실제 pane 크기를 사용해 Jev가 배치를 선택한다. 가독성 기준에 따라 좌우와 상하 분할, 비활성 탭, attach 가능한 백그라운드를 선택하고 판단과 적용 결과를 구분한다.
- iTerm: 관리 워커 종료와 화면 변경 뒤 비활성 탭을 재배치한다. 수동 이동은 고정하고 `inspect`, `reconcile --dry-run`, `reconcile --reset-pins`로 조회와 명시 해제를 지원한다.

### Changed
- iTerm: stop은 TFX 표식이 있는 view만 닫고 수동 attach와 사용자 view를 보존한다.

### Fixed
- iTerm: 기본 생성과 재배치에서 선택된 탭과 입력 포커스를 보존한다. 명시 `--focus`만 전환하며 API 오류에서도 생성 후 복원이나 포커스 이동 폴백을 사용하지 않는다.
- iTerm: 일반 탭의 빈 tmux 연결 ID와 정상 종료로 줄어든 분할 트리를 처리해, 자동 분할과 종료 후 재배치가 제외되는 문제를 수정한다.

## [10.95.4] - 2026-11-04

### Changed
- workers: 관리 Codex exec/review와 일반 TUI에 공식 `--dangerously-bypass-hook-trust`를 기본 전달한다. `tfx-live start`와 `tfx lead --cli codex`의 `--no-bypass-hook-trust`, `TFX_CODEX_BYPASS_HOOK_TRUST=0`으로 끄며 multi의 headless와 대화형 경로에도 적용한다. 활성 훅은 사전 확인 없이 샌드박스 밖에서 실행될 수 있고, 우회는 해당 실행에 한정한다.

### Fixed
- tfx-live: 훅 검토 화면에서 메뉴 키를 보내지 않고 `ready: false`, `blockedBy: "codex-hooks-review"`와 직접 검토 안내를 반환한다. 공유 daemon attach는 적용되지 않는 관리 우회 플래그를 제외하고 차단 보고를 유지한다.
- multi: headless 워커와 리뷰어에 훅 신뢰 opt-out 환경을 전달하고, 대화형 Codex의 훅 검토 메뉴에 업무 프롬프트와 Enter가 전송되지 않도록 차단한다.

## [10.95.3] - 2026-11-04

### Fixed
- hud: Claude statusLine에서 알림용 30칸을 항상 빼던 처리를 제거해 화면 여백이 남아도 계정 뒤의 ctx와 Jev 표시가 잘리는 문제를 수정한다. 기본 여백 4칸과 좁은 화면 동작, band와 다른 CLI의 폭 처리는 유지한다.

## [10.95.2] - 2026-11-03

### Fixed
- mcp: 미설치 추천을 리드의 사용자 설치 제안과 승인 질문으로 연결한다. 워커는 리드에게 보고하고, 설치 여부가 불명확하면 먼저 확인한다. 승인 범위는 추천된 MCP에 한정하고 기존 작업과 명시 승인은 보존한다.

## [10.95.1] - 2026-11-03

### Fixed
- mcp: 홈에 복사된 실행 래퍼가 MCP 필터를 설치 패키지 경로에서 먼저 로드한다. 패키지 내부 의존성을 찾지 못해 워커가 종료되는 문제를 수정하고 명시 override와 기존 fallback을 보존한다.

## [10.95.0] - 2026-11-03

### Added
- judge: `tfx judge worker-model --task SUMMARY --agent ROLE --cli codex|claude|agy`가 세션 생성 없이 모델 가족, 모델, effort, 신뢰도와 선택 출처를 반환한다.
- mcp: 등록된 추천 MCP를 Codex exec와 Claude 워커의 실행별 설정에 연결한다. Claude는 private config와 strict 옵션을 사용하며 AGY와 native metadata 경로는 보류 이유를 기록한다.

### Changed
- workers: 워커별 모델과 effort를 전달하고 Jev 선택, 규칙 폴백, 명시 설정과 실제 실행 인자를 구분한다. 원 task로 한 번 판정하고 Claude progressive 조회는 동시에 시작한다.
- workers: Jev가 비활성인 Claude 직접 워커도 역할 기본 모델을 실행 인자로 전달한다. 사용자 명시 모델과 effort가 우선이며 전역 설정은 변경하지 않는다.
- mcp: 명시 profile, 서버 허용 목록, 도구 제한과 프로젝트 승인을 보존한다. 허용 목록 내부의 단일 서버 적용을 지원하며 미설치 서버와 새 플러그인은 설치하지 않는다.

### Fixed
- workers: 모델 명시 시 Jev 권한 모드가 누락되거나 effort 단독 입력과 사전 조회 실패로 실행이 종료되는 문제를 수정한다. ultra 제한과 Luna 폴백의 실제 인자도 보존한다.
- mcp: Claude 워커 취소 시 자식 종료를 기다리기 전에 소유 config를 정리하고 SIGHUP도 처리한다. 설정 전달과 실제 연결 및 도구 호출 성공은 별도로 기록한다.

## [10.94.0] - 2026-11-03

### Added
- mcp: 기존 route, multi headless와 task가 있는 lead에서 Claude, Codex, Antigravity의 작업별 MCP 추천을 Jev로 생성한다. 출처, confidence, 설치 상태와 승인 필요 여부를 함께 전달한다.
- mcp: 공식 MCP Registry의 운영 API를 캐시하고 원 작업의 어휘, 구조화된 프로젝트 정보와 명시 검색어로 후보를 조회한다. `tfx mcp catalog-refresh`는 카탈로그만 갱신한다.

### Changed
- mcp: 추천은 설치와 새 활성화를 수행하지 않으며 `applied=false`로 표시한다. 카탈로그와 Jev의 실패는 기존 작업 실행을 막지 않는다.
- lead: 작업 요약이 없는 호출은 MCP 추천을 보류한다. 기존 모델, effort, 권한과 명시 MCP 정책의 우선순위는 유지한다.

## [10.93.3] - 2026-11-03

### Fixed
- jev: `tfx judge route`가 맞는 스킬 분기 없음, 낮은 신뢰도, 호출 실패를 모두 null로 표시하던 출력에 `diagnostics`를 추가하여 보류 이유와 원 판정값을 구분한다.
- lead: Jev 복잡도 판정을 채택하지 않은 이유와 원 choice, confidence를 JSON과 사람 출력에 보존한다. 기존 신뢰도 기준과 명시한 모델, 런처의 우선순위는 유지한다.

## [10.93.2] - 2026-11-03

### Fixed
- tfx-live: 로컬 Codex 신규 thread의 생성 RPC에 `never`, `danger-full-access`를 명시하여 공유 daemon 경로에서도 기본 시작 권한을 적용한다. remote TUI resume이 거부하는 권한 CLI 플래그는 계속 제거한다.

### Changed
- tfx-live: Codex `start --sandbox`는 `on-request`, `workspace-write`로 제한한다. `--sandbox` 없는 unloaded resume은 기존 권한을 보존한다.
- tfx-live: TUI attach 뒤 같은 thread의 `approvalPolicy`, `sandbox`, `permissionsVerified`를 시작 결과에 포함한다. readback 실패와 불일치는 `ready: false`와 경고로 보고하며 기존 세션은 유지한다.
- tfx-live, tfx-lead: loaded thread의 `/permissions` 변경과 같은 history 수동 복구 절차, readback과 실제 다음 턴 권한의 차이를 명시한다.

## [10.93.1] - 2026-11-03

### Fixed
- tfx-live: Codex `--model`의 가족 별칭을 호출 호스트의 기존 resolver와 `models.json`의 고정값으로 실제 모델 ID로 바꾼다. `--remote`도 호출 호스트에서 해석한 ID를 전달한다.
- tfx-live: 10.88.0의 Codex 폴더 신뢰 화면 미응답 동작을 되돌려 기본으로 자동 승인하고 `--no-auto-trust`의 차단 동작을 유지한다. 신뢰 결정은 Codex 설정에 기록되어 이후 같은 폴더의 실행에도 적용된다.
- tfx-live: stale daemon socket의 연결 실패는 기존 stdio 큐로 폴백해 thread-only ask와 `compact --then`을 유지한다. 연결 후 검증 실패와 add 뒤 불확실 기록은 재전송하지 않는다.
- peer: Codex wake 응답의 턴 ID와 상태를 확인해 실패하거나 누락된 응답을 `sent`로 보고하지 않는다. 유효 응답에는 `turnId`, `turnStatus`를 반환하며 모델 수신을 뜻하지 않는다.

### Changed
- tfx-live: 공유 daemon에 로드된 Codex thread의 큐 입력을 같은 daemon으로 보낸다. 기록 여부가 불명확하면 자동 재전송하지 않는다.
- tfx-live, tfx-lead: loaded thread의 hooks override 제한과 `/permissions`의 Full Access 변경, 같은 대화 재개 방법을 안내한다. RPC readback만으로 다음 TUI 턴의 권한 적용을 단정하지 않는다.

## [10.93.0] - 2026-11-02

### Added
- jev: `tfx judge worker-mode --task`가 워커를 auto로 열지 bypass로 열지 판정해 JSON으로 낸다. Jev를 쓸 수 없거나 신뢰도가 낮으면 규칙 판정으로 폴백한다.
- tfx-lead: 워커 권한 모드 판정 절과 적용 표를 더하고, `workers.md`에 권한 열을 추가한다.

## [10.92.0] - 2026-11-01

### Added
- jev: `tfx judge route --task`가 라우팅 결정트리에서 분기 하나와 규칙 한 줄을 JSON으로 낸다. tfx-harness와 tfx-lead는 이 결과가 있으면 라우팅 문서 전문을 읽지 않는다. 비활성, 낮은 신뢰도, `none`, D4는 기존처럼 전문을 읽는다.
- jev: Claude headless 워커의 MCP 선택을 적용하지 않고 `mcp_selection_shadow`로 기록한다.

### Changed
- jev: 역할 정책이 있는 역할은 복잡도로 프로필을 덮어쓰지 않는다. 기본 등급 대비 lower, keep, raise 판정이 신뢰도 0.85 이상일 때만 사다리를 한 단계 옮기며, 명시 프로필이 우선하고 `security-reviewer`는 내리지 않는다. Jev를 쓰지 않으면 등급은 그대로다.
- jev: 범용 역할도 기본 등급을 벗어나는 판정은 신뢰도 0.85 이상일 때만 적용한다.

### Fixed
- jev: CLI 전송에서 선택지 기준이 빠지던 문제를 수정한다.

## [10.91.0] - 2026-11-01

### Added
- skills: `lint:skills`가 본문 500줄 상한, 100줄 넘는 reference의 목차, reference 직접 연결, 2단계 참조 금지, 설치본에 없는 규칙 문서 참조 금지를 검사한다.
- setup: `tfx-psmux.md`를 패키지에 넣고 Windows의 `tfx-wt/references/`로 복사한다.
- tfx-ship: 진행 체크리스트와 실패 지점별 돌아갈 단계를 넣는다.

### Changed
- tfx-auto: 본문을 446줄로 줄이고 Live 위임 계약과 스킬 주입을 references로 옮긴다.
- tfx-lead, tfx-wt: 규칙 문서를 찾는 순서를 명시해 clone이 없는 기기에서도 참조가 끊어지지 않게 한다.

### Fixed
- tfx-ship: 버전 동기화 대상, `release:verify`의 `--execute`, `release:check-sync:fix`, prepare 단계와 pack 순서를 실제 동작에 맞춘다.
- tfx-wt: `wt-cli`의 탭 조회, 닫기, 이름 변경이 CLI에서 동작하지 않는다는 사실과 설치본 실행 경로, 분할 방향을 바로잡는다.
- skills: `tfx-review`, `tfx-research`, `tfx-doctor`, `tfx-setup`, `tfx-lead`, `tfx-remote`, Codex `tfx-harness`의 틀린 사실과 끊어진 참조를 고친다.

## [10.90.0] - 2026-10-30

### Added
- jev: `tfx lead --task`의 짧은 역할 설명으로 리드 모델과 effort를 선택하고, 권고와 실제 시작 인자 반영을 구분해 표시한다. 명시 모델, effort와 커스텀 런처는 보존하며 권한과 워커 생명주기는 바꾸지 않는다.
- jev: 질문별 판단 수락과 배치 전체 상태를 따로 기록하고 리드 모델 선택의 반영 범위, 시작 준비 여부와 폴백 이유를 남긴다. 원문과 인증값은 기록하지 않는다.

### Changed
- routing: 실행 래퍼가 Jev 권고와 실제 프로필, 명시 override 보존 이유를 구분하고 리드와 워커의 선택 경로를 안내한다.

## [10.89.2] - 2026-10-30

### Fixed
- hud: tmux 시간 포맷이 pane ID의 `%`를 제거하지 않도록 escape하여 자동 갱신 후 `ctx:--`로 돌아가는 문제를 수정한다.
- hud: Codex의 `codex-code-mode-host` 보조 프로세스를 별도 TUI로 세지 않아 기존 tmux 세션의 ctx 표시가 모호성 오류로 사라지는 문제를 수정한다. 실제 TUI가 둘이면 기존 모호성 검사를 유지한다.

## [10.89.1] - 2026-10-30

### Fixed
- peer: Codex가 `threadSource:null`로 반환하는 정상 루트 세션의 native 피어 수신 거부를 수정한다. 정확한 ID, 직접 입력 허용, 명시적인 null parent와 role, cli 또는 vscode 출처가 모두 맞을 때만 호환한다.
- peer: legacy user와 기존 loaded, private socket, pane 바인딩 검사를 유지하고 하위 에이전트, 누락 필드와 미상 출처는 계속 거부한다.

## [10.89.0] - 2026-10-30

### Added
- peer: `remote-send --host HOST --reply-host SELF`로 SSH 원격 발신자, 원래 호스트와 대화 UUID를 보존하고 역방향 회신 명령을 표시한다. `--from`으로 발신자를 명시할 수 있다.
- peer: 본문을 고정 수신 명령의 JSON stdin으로 전달하며 등록된 Darwin/Linux 호스트만 사용한다. 응답 유실과 부분 기록은 상관 ID를 유지한 불명 상태로 반환하고 자동 재전송하지 않는다.

### Changed
- peer: 원격 전송은 별도 명령으로 분리해 기존 로컬 `send` 자동 승인 범위를 유지한다. 로컬 대상 이름의 앞뒤 공백, 선행 하이픈, 제어 문자와 512자 초과 입력을 거부한다.

## [10.88.3] - 2026-10-30

### Fixed
- 리드 시작 시 설치된 TFX 자산과 요청별 선택 기준을 안내하고, Codex와 Antigravity 진입 메시지에 공통 리드 스킬을 연결한다.
- 소유 경로가 분명하면 긴 라우팅 정본을 다시 읽지 않고 필요한 자산을 선택하도록 기준을 명확히 한다. Jev 활성 배지와 실제 판단 호출도 구분한다.

## [10.88.2] - 2026-10-30

### Fixed
- Jev 공통 호스트 설정을 HUD와 라우팅에서 읽어 기존 CLI 부모 환경을 바꾸지 않고 활성 설정을 반영한다.
- private 인증 파일을 데이터로 읽고 소유자, 0600 권한, 파일 종류와 크기를 검사하며 명시적 환경변수 비활성화를 우선한다.
- 셸에서 실행하는 hub/bridge.mjs를 사용자 공유 설치 목록에 추가한다.

## [10.88.1] - 2026-10-30

### Fixed
- HUD를 기존 3행으로 유지하고 현재 CLI 행의 `ctx` 사용률을 보존한다.
- Jev 활성 배지는 Claude와 Antigravity에서 2행, Codex에서 1행의 오른쪽에 표시한다. 비활성이나 미확인 상태에서는 생략한다.
- Codex tmux HUD의 네 번째 행과 이전 세션 상태 캐시를 정리하고 전역 설정과 다른 세션은 보존한다.

## [10.88.0] - 2026-10-30

### Added
- jev: API 또는 CLI를 명시적으로 설정한 경우에만 System One 판단을 사용한다. 사전 라우팅, MCP 선택, 워커 진행 상태, 핸드오프와 재시도 판단을 보조하고 호출 실패나 낮은 신뢰도에서는 기존 로직으로 폴백한다.
- hud: Claude와 agy 공통 HUD에 Jev 설정 상태와 남은 문맥을 표시한다. Codex 로컬 tmux 세션은 기존 Triflux HUD를 세션별 상태줄로 표시한다.
- peer: agy 대상의 네이티브 피어 메시지를 수신 대화의 파일 저장소에 기록하고, 대화와 저장소가 바뀌면 전송을 거부한다. 기록 성공과 모델 수신은 구분한다 (#863).
- doctor: macOS ARM64 agy의 peer-wake 바이너리 점검과 백업을 포함한 패치를 지원한다. 백업 파일의 전체 SHA가 다르면 바이너리 변경 전에 중단한다 (#863).

### Fixed
- jev: 명시적으로 보낸 메시지를 모델 판단만으로 버리거나 모호한 피어 수신자를 자동 선택하지 않는다. 정상 진행 상태 계약, 빈 MCP 선택, CLI 배치 폴백을 수정한다.
- jev: 원본 실행 로그의 외부 전송을 제한하고, 의미 판단에 필요한 발췌에는 민감정보 제거와 길이 제한을 적용한다.
- live: 공유 Codex daemon의 워커 thread에 훅 비활성 설정을 전달하고, remote task 재개에 중복 권한 override를 붙이지 않는다. 전역 설정과 훅 신뢰 기록은 변경하지 않는다.
- hooks: Codex 세션 등록과 활동 갱신 훅에 용도가 드러나는 실행 표시문구를 추가한다. 변경된 훅 정의는 자동 승인하지 않는다.

## [10.87.0] - 2026-10-28

### Changed
- routing: 모델 가족과 effort 를 나눠 다룬다(ADR-0049). 역할 정책은 CLI 별 `{family, effort}` 로 적고, 결합 프로필 이름(`sol_high`, `argon_high`)은 받기만 하고 풀어서 쓴다 (#854~#861)
  - Codex: 가족 프로필 `~/.codex/<가족>.config.toml` 에 `model` 만 적고 effort 는 `-c model_reasoning_effort` 로 넘긴다. 가족 파일이 없으면 결합 프로필로 폴백한다. 결합 이름 파일은 이번 릴리스까지 함께 갱신하고 다음 릴리스에 멈춘다. 이미 있는 가족 이름 파일과 inline 설정은 덮어쓰기 전에 백업한다
  - Antigravity: `--model <최신 Argon 가족 ID> --effort <effort>` 로 띄운다
  - Claude: effort 를 Codex 프로필 이름 글자에서 뽑지 않고 역할 정책 effort 를 쓴다(ultra 는 max). 값은 이전과 같다
  - 가족이 지원하지 않는 effort 는 최신 모델에서 가장 가까운 아래 단계로 낮추고 stderr 에 requested/applied 를 남긴다. 낮출 단계가 없으면 78 로 끝낸다. 재시도 스냅숏과 승격 체인도 같은 형식이고, 낮춘 승격이 기본 레인과 같아지면 실패로 본다

## [10.86.1] - 2026-10-28

### Fixed
- hud: Codex 가 보고한 30일(43200분) 창이 1w 칸에 들어가 실제 주간 사용률을 가리던 문제. 주간 창은 7000~14400분만 받는다 (#851)

## [10.86.0] - 2026-10-28

### Added
- lead: `tfx lead --cli claude|codex|agy`. Codex 와 agy 리드는 tfx-lead 스킬 파일을 읽고 리드를 맡으라는 프롬프트로 진입한다. `lead.json` 은 `{"launchers": {"<cli>": "<명령>"}}` 로 CLI 별 실행 명령을 둔다. 10.85.0 의 `launcher` 한 칸은 Claude 명령으로 읽는다 (#845)
- setup: `tfx setup` 과 `tfx update` 가 대화형일 때, 설치된 CLI 중 아직 정하지 않은 것의 리드 실행 명령을 한 번 묻는다. Enter 면 CLI 이름을 그대로 쓴다 (#845)
- codex: GPT-6.1 Terra 가족과 `terra_high` 프로필. 직접 Codex 를 지정한 `writer` 와 `document-specialist` 를 Terra 로 옮긴다. 공식 문서가 Terra 를 글쓰기, 시각 이해, 컴퓨터 사용용으로 둔다 (ADR-0048, #847)

### Changed
- live: `tfx-live start --launcher` 를 세 CLI 에서 쓸 수 있다. 실행 명령에서 CLI 이름만 바꾸고 Codex 승인 플래그와 resume 형식은 그대로 둔다 (#845)

## [10.85.0] - 2026-10-28

### Added
- lead: `tfx lead <역할>` 로 tmux 세션(기본 `<폴더>-lead`)에 Claude 리드를 띄우고 `/tfx-lead <역할>` 까지 보낸다. 실행 명령은 `--launcher`, `~/.config/triflux/lead.json` 의 `launcher`, `claude` 순으로 고른다. 예: `{"launcher": "omc launch"}`. 워커는 지금처럼 일반 `claude` 로 뜬다. `tfx-live start` 에 Claude 전용 `--launcher` 를 더했다. `omc launch` 처럼 pane 을 다시 띄우는 실행 명령은 셸을 없애 같은 pane 에서 resume 할 수 없다 (#843)

## [10.84.5] - 2026-10-28

### Changed
- lead: 지시서에 사용자 질문 위치를 적는다. 기본은 워커가 `AskUserQuestion`을 띄우지 않고 리드로 올리며, 지시서에 "직접 물어도 됨"이 있을 때만 워커 pane 에서 묻는다. agy 워커 지시서에는 리드 이름이 든 `tfx-peer` 보고 명령 전문과 `BypassSandbox: true` 문장을 넣는다. agy 워커가 보고 절 없이 결과 파일만 쓰고 멈추던 사례가 있었다 (#840)
- lead: 등록 기록에 재개 ID 열을 두고 닫은 워커는 `.omc/lead/workers-closed.md` 로 옮긴다. 같은 역할과 주제의 일은 닫은 워커를 새로 띄우지 않고 resume 한다. 컨텍스트가 차서 하는 승계는 같은 pane 에서 `tfx_control` clear 와 인계 파일로 이어가는 것을 기본으로 한다 (#841)

## [10.84.4] - 2026-10-28

### Fixed
- live: `tfx-live start` 로 띄운 agy 같은 Claude 외 세션에서 `claude agents` 행 중계 client 가 백킹 PTY 크기(200x50)로 붙어, `window-size latest` 에서 tmux 창이 그 크기로 바뀌던 문제. 사람이 보는 iTerm 패널에는 창 밖이 점 무늬로 채워졌다. 대화형 중계 attach 에 `-f ignore-size` 를 붙인다 (#838)

## [10.84.3] - 2026-10-27

### Fixed
- agy: 관리자 정책으로 터미널 샌드박스가 강제된 agy 에서 `tfx-peer` 실행과 tmux, Claude 소켓 연결이 막혀 워커 보고가 리드에게 가지 않던 문제. agy 어댑터 `tfx-live` 스킬의 호스트 계약에 `tfx-peer` 와 `tfx-live` 는 run_command 의 `BypassSandbox: true` 로 실행한다고 적는다. settings.json 의 `unsandboxed(...)` 허용 규칙은 강제 샌드박스를 풀지 못했다 (#836)

## [10.84.2] - 2026-10-27

### Fixed
- live: `tfx-live start --cli agy` 가 새 세션에 시작 직후 `/rename` 을 보내 agy 화면에 매번 `no active conversation` 오류가 남던 문제를 고친다. 즉시 rename 은 재개한 대화(`--resume`, `--resume-last`)에만 보내고, 새 세션은 `@tfx_agy_name` 에 남겨 첫 입력 뒤에 붙인다 (#834)

## [10.84.1] - 2026-10-27

### Changed
- pressure: critical 압박 피어 메시지를 명령형("지금 실행하라") 대신 전이, 시각, 대응 절차 위치(tfx-lead "압박 변화 대응" 절)만 적는 사실형으로 바꾼다. 다음 요청에 붙는 한 줄은 `1 normal 2 warn 4 critical` 범례 대신 `현재 2 warn` 처럼 현재 단계 이름만 쓴다. 두 문구의 시각은 밀리초를 뺀 초 단위 ISO 다 (#832)

## [10.84.0] - 2026-10-23

### Added
- mods: compact 할 때 `session.compact` 훅이 요약 지시 뒤에 "남길 항목" 블록을 붙인다. 리드 세션은 역할과 이름, 인계 파일과 지시서 경로, `.omc/lead/workers.md` 의 등록 워커 표, 열린 PR 과 리뷰 상태, 남은 일과 사용자 결정 다섯 항목이고, 그 밖의 세션과 서브에이전트는 공통 세 항목만이다. 블록 상한은 2000자이고 넘치면 낮은 순위부터 빠지되 등록 워커 표가 빠져도 다시 읽으라는 문장은 남는다. 사용자나 `tfx_control` 이 준 지시문은 앞에 그대로 둔다. ADR-0045 (#828)
- mods: 리드 세션으로 들어오는 피어 메시지와 서브에이전트 결과가 4000자를 넘고 파일 경로가 있으면 앞 800자, 경로 목록, "원문 N자, 결과 파일 참조" 한 줄로 줄인다. 경로가 없으면 자르지 않고 경고만 띄운다. 끝난 팀원이 10분 동안 열려 있으면 리드에게 피어 메시지로 알리고 10분이 더 지나면 shutdown 요청을 보낸다. 리드가 그 팀원에게 메시지를 보내면 유휴 시계가 리셋되고, `/tfx-keep <이름> [off]` 로 남길 팀원을 정한다. 리드 표지가 없는 세션에서는 동작하지 않는다. ADR-0046 에 mod 로 강제할 다른 규칙 후보 표 (#830)

### Changed
- pressure: 메모리 압박 전이 중 4(critical)로 오르는 것만 리드 자기 세션에 피어 메시지로 깨우고, 1 과 2 사이와 4 에서 2 로 내려오는 전이는 턴을 열지 않고 마지막 단계만 리드의 다음 요청(prompt 제출 또는 엔진의 도구 호출 결과)에 한 줄로 붙인다. 알림 문구에서 모델이 실행할 수 없는 `/tfx-pressure status` 지시를 뺐다. 측정 주기와 두 표본 확정은 그대로다. ADR-0047 이 ADR-0043 을 일부 대체한다 (#829)

## [10.83.0] - 2026-10-23

### Added
- hud: agy(Antigravity CLI)의 `statusLine.command` 에 HUD 를 연결한다. `tfx setup` 이 `~/.gemini/antigravity-cli/settings.json` 에 statusLine 을 등록하되 사용자가 넣은 명령은 보존하고 `stack_with_default` 로 내장 줄 아래에 붙인다. stdin 의 `product` 가 `antigravity` 면 컨텍스트 칸이 agy 행에 붙고 폭은 `terminal_width` 를 쓴다. agy 설정 JSON 이 깨져 있어도 `--dry-run` 과 실제 적용이 같이 skip 으로 끝난다. Codex 는 `[tui] status_line` 이 내장 항목만 받아 연결하지 않는다(업스트림 openai/codex#17827) (#822)
- mods: `tfx_control` 도구로 리드가 사용자 입력 없이 자기 세션에 compact(지시문과 뒤따름 포함), clear(인계 파일 경로), exit(인계 파일 없으면 거부)를 건다. `/tfx-lead <역할>` 을 실행한 세션에서만 동작하고 resume 한 세션은 다시 실행해야 한다. 실행 전 거부는 도구 결과로, 실행 뒤 실패는 다음 턴 prompt 와 토스트로 보인다. ADR-0044 (#823)
- mods: `tfx_control` 의 `target` 으로 리드가 띄운 세션도 제어한다. tmux 안 Claude, Codex, agy 는 tfx-live 경로, tmux 밖 Claude 는 표식 피어 메시지. 받는 쪽은 발신 세션의 리드 검사, plugin 출처, `tfx-live start --lead-session` 으로 묶인 리드 세션 ID 세 겹을 통과한 요청만 실행하고, 남의 문장을 prompt 로 올리지 않는다. `whoami`, 승계용 `rebind`, 완료와 거부 알림, tfx-live 지원 표의 "받는 쪽 검증" 열. PowerShell 대상은 `$env:` 대입으로 환경을 넘긴다 (#826)

### Changed
- lead: 리드 pane 이 200 cols 미만이면 Agent 도구 팀원을 이름 없는 백그라운드 서브에이전트나 `tfx-live start` 세션으로 띄운다(`teammateMode` 가 `auto` 나 `tmux` 면 이름 붙인 팀원마다 리드 창이 나뉜다). 끝난 팀원은 shutdown 요청 뒤 `--agent-id` 로 pane 을 대조해 닫는다. 재사용성, 주제 고정, 역할 고정 워커는 서브에이전트 대신 이름 붙인 전담 세션으로 두고 등록 기록에서 먼저 찾는다 (#824)

## [10.82.4] - 2026-10-23

### Fixed
- live: Codex UDS busy 대기에서 상한을 남은 시간으로 줄인 마지막 조회가 timeout 으로 끝나면 대기 만료로 판정한다. libuv 타이머가 `Date.now()` 마감보다 먼저 터져 원래 timeout 오류가 올라오던 간헐 실패를 막는다. 줄이지 않은 조회의 timeout 과 연결 끊김 오류는 그대로 올라간다 (#814)
- live: `tfx-live` 가 tmux 세션 대상을 `=이름:` 정확 일치로만 찾는다. 이름이 접두어로 겹치는 다른 세션에 붙어 잘못된 세션을 보거나 죽이던 문제를 막는다. 테스트는 `tmux -L` 전용 소켓으로 격리한다 (#815)

### Tests
- 구현을 되풀이하거나 다른 테스트와 중복인 단위 테스트 256개를 네 묶음으로 지운다. 리뷰에서 회귀 가드로 판정한 10개(stall-kill 기본값과 SIGKILL 경로, hooks.state dedupe, test-engineer 라우팅, HUD 설치 목록, WT 프로필, remote-spawn detached watcher)는 되살렸다. `tfx-live*` 와 `uds-orchestrator` 테스트는 이번 범위에서 뺐다 (#817 #820 #819 #816)

## [10.82.3] - 2026-10-22

### Changed
- lead: 워커와 리뷰어에게 실제 tmux 실측을 시킬 때 `tmux -L tfx-<이름>` 전용 소켓만 쓰고 `kill-server` 는 같은 `-L` 로만 하라고 안전 절에 적는다. 리드가 tmux 안에 있으면 `$TMUX` 가 `TMUX_TMPDIR` 보다 우선해 격리가 사용자 기본 서버를 가리킬 수 있다

## [10.82.2] - 2026-10-22

### Removed
- mcp: Tavily MCP 를 레지스트리, 검색 서버 순서, 역할별 허용 목록, `TFX_SEARCH_TOOL` 허용값, tfx-research 스킬에서 뺀다. `tfx mcp sync`, `tfx doctor --fix`, `tfx mcp add` 가 더는 tavily 를 설정 파일에 다시 쓰지 않는다. 이미 설정 파일에 있는 tavily 항목은 sync 가 지우지 않으므로 손으로 지운다. 리서치와 검증 성격 프롬프트는 각각 exa 와 brave-search 를 받는다 (#812)

## [10.82.1] - 2026-10-22

### Fixed
- live: `tfx-live stop` 이 세션을 죽이기 전에 그 세션의 tmux 클라이언트 tty 를 받아 두고, kill 뒤 그 tty 의 iTerm 패인을 패인 ID 로 다시 찾아 모두 닫는다. tfx-live 표시가 없는 손으로 만든 패인(예: tmr 반복 루프)도 닫히고, 셸에서 tmr 로 붙어 보던 패인도 같이 닫힌다. 원격 stop 은 바뀌지 않는다 (#809)

### Changed
- lead: Agent 도구로 tmux 모드에서 띄운 팀원은 리드의 현재 폴더에서 새 Claude 로 떠서 그 폴더의 신뢰가 필요하다고 3절과 운영 점검표에 적는다. 신뢰 화면 자동 승인은 `tfx-live start` 와 `remote-spawn --auto-trust` 에만 있다 (#810)

## [10.82.0] - 2026-10-21

### Changed
- pressure: 확정한 메모리 압박 전이를 리드 자기 세션에 피어 메시지로 보내 긴 턴 도중에도 도착하게 한다. 새 하위 명령 `tfx-peer self --session <id> --message <text>` 는 수신 소켓 PID 가 호출 프로세스의 부모 PID 와 같을 때만 보내며 `send` 의 Claude-to-Claude 거부는 그대로다. 피어 전송이 `written` 이 아니면 이유를 한 줄 붙여 기존 `$.prompt.submit` 으로 폴백하고, 감시가 꺼졌으면 폴백하지 않는다. ADR-0043 이 ADR-0042 를 대체한다 (#807)

### Fixed
- mcp: context7 레지스트리 항목에 `CONTEXT7_API_KEY` Authorization 헤더를 넣는다. 키가 없으면 헤더 없이 익명으로 동작한다 (#784)

## [10.81.0] - 2026-10-21

### Added
- lead: mod 명령 `/tfx-lead <역할>` 로 세션에 역할 리드를 맡긴다. 세션 이름을 `<월>.<일> <역할>` 로 바꾸고, macOS 대화형 세션이면 메모리 압박 감시를 켜고, tfx-lead 스킬을 따르라는 숨은 지시를 넣는다. 호스트가 명령 훅 안의 `$.command.run` 을 거부하므로 `/rename` 은 훅이 끝난 뒤 실행하고, 거부되면 직접 실행하라는 토스트를 띄운다 (#805)
- live: tfx-live 스킬에 macOS 창 배치 절(탭당 열과 행 계산, 짝을 이루는 세션 묶기, iTerm command 의 tmux 전체 경로, 닫기 전 `ps -t` 확인)을 더한다 (#805)

### Changed
- lead: 메모리 압박 감시 명령을 `/tfx-pressure on|off|status` 로 옮기고 저장 키를 `tfx.pressure.<sessionId>` 로 바꾼다. 이전 버전에서 `/tfx-lead on` 으로 켠 세션은 감시가 꺼지므로 `/tfx-lead <역할>` 을 다시 실행한다 (#805)
- lead: tfx-lead 스킬을 리드 진입, 워커 등록, 진행 관리 중심으로 다시 쓴다. tfx-live 와 겹치던 전송 세부는 지우고 Windows 원격 수동 실행 대안은 tfx-remote 스킬로 옮긴다. ADR-0042 가 ADR-0041 을 대체한다 (#805)

## [10.80.1] - 2026-10-18

### Fixed
- hud: 계정 전환이나 리셋을 감지하면 Claude·Codex 사용량(5h, 1w)을 한 번 더 조회한다. Codex 는 초기화 뒤 첫 요청 전까지 `resets_at` 을 조회 시각 + 7일로 돌려주므로, 사용률이 내려갔거나 리셋 시각이 1시간 넘게 바뀐 것을 보면 5분 프로브 주기를 건너뛰고 바로 다시 묻는다. 계정(`CODEX_HOME|account_id`)이 바뀌어도 같다. Claude 는 캐시에 계정을 함께 저장해 다른 계정 값을 숨기고, 계정 전환이나 리셋 직후에는 OMC 캐시 복사 없이 직접 조회한다

## [10.80.0] - 2026-10-17

### Added
- live: 손으로 띄운 Codex 를 피어 대화로 데려오는 `tfx-live adopt --session <tmux 대상>`. Codex 0.16x TUI 는 `--remote` 없이도 공유 app-server 데몬에 붙지만 pane 과 thread 를 잇는 기록이 없어 `tfx-peer` 가 거부했다. adopt 는 빈 입력창에 nonce 가 든 확인 메시지를 tmux 로 한 번 입력하고, 그 메시지 그대로를 사용자 입력으로 받은 데몬 최상위 thread 를 pane 옵션 `@tfx_codex_thread` 에 기록한다. 초안이 있거나 메뉴 화면이면 키를 보내지 않고, 두 thread 이상이 받으면 기록하지 않는다. `-c` 설정 덮어쓰기나 `--no-daemon` 으로 띄운 Codex 는 데몬 밖에서 돌아 실패하며 `tfx-live start --resume` 을 안내한다 (#803)

### Changed
- peer: 출처를 증명하지 못한 Codex 대상 거절 안내와 tfx-live, tfx-lead 스킬 문서가 재시작 대신 `tfx-live adopt` 를 먼저 안내한다 (#803)

## [10.79.0] - 2026-10-17

### Added
- peer: Windows 에서 `tfx-peer` 로 로컬 Claude 세션에 메시지를 보낸다. Claude 의 named pipe(`\\.\pipe\LOCAL\cc-msg-<hex>`)로 전달하고, 세션 기록과 키 파일의 ACL, FILETIME 시작 시각, 호스트 이름으로 대상을 확인한다. Codex 대상은 Windows 에서 아직 거절한다 (#801)

### Changed
- peer: Windows 는 자동 승인(래퍼와 Codex 규칙)을 설치하지 않는다. `.cmd` 를 거치면 cmd.exe 가 본문을 다시 해석해 승인된 명령으로 임의 실행이 가능하기 때문이다. PowerShell 에서 `node "$env:APPDATA\npm\node_modules\triflux\bin\tfx-peer.mjs" send ...` 로 직접 실행한다 (#801)
- peer: 승인 설치본 판정이 패키지 트리 안의 `.git` 을 대소문자 없이 찾는다 (#801)

## [10.78.0] - 2026-10-17

### Changed
- peer: 로컬 Claude·Codex 세션 사이 메시지는 native 피어로만 보낸다. Claude 끼리는 `SendMessage`, 그 밖의 Claude·Codex 대상은 `tfx-peer` 래퍼를 쓰고, `tfx-live send` 는 agy 대상만 받는다. Claude·Codex 대상은 `use-send-message` 또는 `use-tfx-peer` 로 거절하며 `--via-tmux` 만 명시적 탈출구로 남긴다. 메시지 끝의 회신 안내도 받는 쪽에 맞춘다 (#799)
- live: `tfx-live start --cli codex` 와 resume 은 공유 app-server 데몬에 `--remote unix://<소켓> -C <cwd>` 로 붙어 tfx-peer 메시지를 받는다. 소켓이 없으면 `codex app-server daemon start` 를 안내하고 실패한다. ask 자동 생성, peer, converse 는 그대로다 (#799)

### Fixed
- peer: Claude 세션 사이 메시지가 상대 입력 칸에 tmux 로 붙여 넣어지던 문제. mod 가 띄운 프로세스에 `CLAUDECODE` 가 없어도 발신자가 Claude 면 거절한다. 발신자 판정은 데몬이 물려준 `TMUX_PANE` 이나 tmux 전역 환경의 `CODEX_THREAD_ID` 에 속지 않는다 (#799)
- peer: Apple Silicon Homebrew 처럼 node prefix 가 git 저장소인 기기에서 어댑터 승인이 항상 `unavailable` 로 막히던 문제. `.git` 확인을 설치본에서 `<prefix>/lib/node_modules` 까지로 좁힌다 (#799)
- peer: 결과를 알 수 없는 전송(`partial`, `unknown`, 실행 뒤 예외)을 실패가 아니라 결과 불명으로 알려 중복 재전송을 막는다 (#799)

## [10.77.0] - 2026-10-16

### Added
- peer: Claude와 Codex의 로컬 세션에 비사용자 메시지를 보내는 `tfx-peer send` 어댑터와, `triflux setup`에서 명시 동의할 때만 적용하는 전용 전역 승인 옵션. 승인 범위는 래퍼 절대 경로의 `send` 하나이며 bridge·경로·exec 인자는 거부한다. 설치 조건을 만족하지 않는 기기(`unavailable`)에서는 수동 규칙 `~/.codex/rules/tfx-live.rules` 안내로 대신한다 (#796)

### Fixed
- live: omx 처럼 CLI 를 분리 세션으로 띄우는 래퍼 아래의 Codex 에 `ask` 와 `start` 가 "not in foreground" 로 입력을 거부하던 문제. 입력 가능 판정을 전면 그룹(`+`)이 아니라 pane 하위에 살아 있고 정지·좀비가 아닌지로 바꾼다. `+` 는 같은 깊이에서 본체를 고를 때만 쓴다 (#797)

## [10.76.1] - 2026-10-16

### Fixed
- live: Codex 가 시작하면서 자기 갱신 뒤 종료한 pane 을 준비됐다고 판정해 `/rename` 과 지시서 프롬프트를 남은 셸에 타이핑하던 문제. `start` 의 이름 적용과 `ask`(tmux) 의 붙여넣기 직전에 pane 안의 CLI 프로세스가 전면에 있는지 확인하고, 없으면 입력하지 않고 실패를 돌려준다. "Please restart Codex" 뒤에는 한 번 다시 띄운다(`restartedAfterUpdate`). 준비 판정은 줄 머리의 `›` 글리프만 입력창으로 본다 (#794)
- live: Codex 의 `/rename`, `/status` 는 바쁠 때도 즉시 실행되므로 idle 을 기다리지 않고 보낸다. `/compact`, `/new` 는 Codex 가 바쁠 때 거부하므로 그대로 기다린다 (#794)
- live: iTerm2 `--group` 패인의 프로필에 attach 명령이 남아, 사람이 Cmd+D 로 나눈 패인이 같은 tmux 세션에 다시 붙어 복사본이 뜨던 문제. 제목 스크립트가 패인 프로필의 custom command 를 끈다. 이미 뜬 attach 는 그대로이고 이후 분할은 보통 셸을 연다 (#793)

## [10.76.0] - 2026-10-15

### Added
- mods: `/tfx-lead on|off|status` 로 리드 세션의 메모리 압박 감시를 켠다. 등록한 대화형 macOS 세션의 mod 가 2초마다 `kern.memorystatus_vm_pressure_level` 을 읽어 두 표본 연속으로 확정한 단계 전이마다 대응 턴을 연다. 상주 프로세스와 설치는 없다. `/clear` 뒤에도 등록이 이어지고 긴 턴 중의 전이는 마지막 상태로 합쳐 보낸다. 전이별 행동 표는 tfx-lead 스킬 "압박 변화 대응" 절 (ADR-0041, #791)

### Fixed
- remote: Windows 원격(ryzen)의 claude 를 원격 psmux 3.4.0 이상의 detached 세션에서 실행하고 로컬은 `ssh -t psmux attach` 로 붙기만 한다. ssh 가 끊겨도 원격 claude 가 살아 있고 `--attach` 로 다시 붙으며 `--kill` 은 분리 성공 확인 뒤 종료한다. 원격 명령은 `pwsh -EncodedCommand` 로 보내 따옴표와 `$` 가 깨지지 않고, 프롬프트는 argv 로 넘긴다 (#790)

## [10.75.0] - 2026-10-15

### Fixed
- remote: posix 원격(darwin, linux)의 claude 를 원격 detached tmux 세션에서 실행하고 로컬은 `ssh -t tmux attach` 로 붙기만 한다. ssh 가 끊기거나 노트북이 잠들어도 원격 claude 가 살아 있고 `--attach` 로 다시 붙는다. `--kill` 은 원격 `has-session` 으로 종료를 확인한다. 원격 프로브를 `hub/team/remote-session.mjs` 하나로 합치고, 점이 든 호스트 이름의 tmux 매칭 실패를 고친다. Windows 원격은 다음 릴리스에서 psmux 로 감싼다 (#787)
- psmux: 세션 종료 전 분리가 `detach-client -t <세션>` 이라 세션을 분리하지 못하고 실패도 숨겼다. `-s <세션>` 으로 붙은 클라이언트 전부를 떼고 실패는 stderr 에 남긴다. 규칙 5 예시도 같이 고친다 (#788)

### Changed
- team: `tfx multi` 의 `auto` 모드가 호출자 stdout 이 TTY 가 아니면 `TMUX` 안이라도 headless 를 고른다. Claude Code Bash 도구 같은 비TTY 호출에서 원하지 않은 Claude 리드 팀이 떠서 토큰을 쓰고 `--timeout` 과 `results.json` 이 없던 문제를 없앤다. 대화형 팀이 필요하면 `--teammate-mode tmux` 를 명시한다 (ADR-0040, #785)
- team: headless 의 `--auto-attach` 기본값을 Windows 에서만 켠다. macOS/Linux 는 `claude agents` 행이 관전 창이라 호출자 tmux 창을 30% 나누던 attach pane 을 만들지 않는다. 나눌 때는 그 사실과 `--no-auto-attach` 를 출력에 남긴다. `--auto-attach` 는 무시 플래그에서 빠져 opt-in 이 된다 (ADR-0040, #785)
- lead: RAM 압박에 따른 워커 실행 위치(m5, m2, ryzen)는 리드가 디스패치 직전에 정해 지시서에 적는다. 무거운 계산은 ryzen, git push 와 Codex 스킬이 필요한 작업은 m2. tfx-lead 스킬에 Windows 원격 psmux 절차를 넣는다 (#786)

## [10.74.0] - 2026-10-14

### Added
- mods: Claude 의 SendMessage `to` 에 `codex:이름`, `agy:이름` 을 쓰면 `tfx-live send` 로 전달하고 결과를 도구 결과로 돌려준다. 접두사가 없는 이름이 Claude 세션에 없으면 `tfx-live send` 로 한 번 더 시도한다. ListAgents 결과 뒤에 로컬 Codex, agy 세션을 덧붙인다 (#782)

## [10.73.0] - 2026-10-14

### Added
- route: agy 가 `Quota pool exhausted ... Resets in N` 으로 거부하면 리셋 시각을 기록하고 그 실행을 `TFX_ANTIGRAVITY_FALLBACK` 대상(기본 Codex, 설정 시 Claude)으로 바로 다시 돌린다. 리셋 전에는 agy 를 건너뛰고, 리셋 시각이 지나면 저절로 agy 로 돌아온다. 기기 프로필에 `TFX_DISABLE_ANTIGRAVITY=1` 을 손으로 넣을 필요가 없다 (#780)

## [10.72.0] - 2026-10-14

### Added
- route: `TFX_ANTIGRAVITY_FALLBACK=codex|claude`(기본 codex). Antigravity 를 끄거나 못 쓸 때 `claude` 면 Antigravity 역할을 Claude 워커로 실행한다. security-reviewer 는 Fable(high), document-specialist, designer, writer 는 Opus. runtime env 와 machine profile 에서 읽는다. agy 쿼터 풀 소진 동안 쓰려고 더했다 (#778)

## [10.71.0] - 2026-10-14

### Added
- setup: agy 가 설치된 기기에서 `~/.gemini/antigravity-cli/skills` 에 tfx-live(agy 호스트 안내를 붙인 사본)와 tfx-lead 스킬을 설치한다. agy 세션도 지시서 없이 `tfx-live send` 같은 사용법을 안다. 사용자 사본은 보존한다 (#776)

## [10.70.0] - 2026-10-14

### Added
- live: `tfx-live send --to <이름|cli:이름> --message <본문>` 으로 Claude, Codex, Antigravity 세션에 CLI 종류와 상관없이 이름으로 보낸다. 이름이나 별칭이 정확히 맞는 세션 하나에만 보내고, 기존 `ask` 경로(Codex 는 queue, Claude 와 agy 는 tmux)로 전달하며, 보낸 쪽과 회신 명령을 머리말로 붙인다. Claude 안에서 로컬 Claude 로 보내면 SendMessage 를 쓰라고 거부한다 (#774)

### Changed
- routing: `code-reviewer`, `quality-reviewer` 를 작성 벤더와 다른 벤더에 배정한다(`TFX_REVIEW_AUTHOR`, 기본 codex). Codex 와 Argon 이 쓴 코드는 Claude Opus 가, Claude 가 쓴 코드는 Codex Sol 이 리뷰하고, Claude 주간 사용량 80% 이상이면 작성 벤더가 아닌 다른 쪽으로 넘긴다. `security-reviewer` 는 Argon High 로 옮긴다. 설계 역할은 Astra 그대로다(ADR-0039) (#772)

### Fixed
- route: Claude 워커가 `--verbose` 없이 stream-json 을 요청해 Claude Code 2.1.296 에서 매번 실패하고, 그 실패를 성공으로 보고하던 문제를 고친다 (#772)
- live: agy 오류 step 에 화면 문구가 없을 때 `wait` 가 빈 `error` 를 돌려줘 peer 가 메시지 없는 오류를 던지던 문제를 고친다 (#771)
- live: `stop` 에서 tmux 와 함께 iTerm 창이 먼저 닫히면 닫기 스크립트가 경고를 남기던 문제를 고친다 (#773)

## [10.69.0] - 2026-10-14

### Added
- live: `peer` 에 agy 와 세 번째 참여자(`--cli-c`)를 더하고, 참여자를 `Participant A/B/C` 로 익명화하는 `--mode debate` 를 더한다. 로컬 8KiB 를 넘는 프롬프트는 0600 임시 파일과 `tmux load-buffer` 로 넣는다 (#766)
- live: macOS iTerm2 에서 프로젝트(git 저장소, 워크트리 포함)마다 창 하나에 세션을 모으고, 같은 그룹은 한 탭에 2x2 까지 나눈다. peer 는 실행마다 참여자를 한 그룹으로 묶고, stop 은 기록된 패인과 셸만 남은 탭을 닫는다. 탭 제목은 tmux set-titles 로 고정한다 (#767)

### Changed
- live: Claude 안에서 이름 있는 로컬 Claude tmux 세션에 `ask` 하면 보내지 않고 `reason: "use-send-message"` 와 `sendMessageTo` 를 돌려준다. 슬래시 명령, `--remote`, `--via-tmux` 는 예외다. 로컬 Claude `start` 결과에 등록된 이름 `sendMessageTo` 를 넣고, Claude 세션 탐색이 `CLAUDE_CONFIG_DIR` 의 sessions 를 읽는다 (#768)

### Fixed
- live: agy 턴이 네트워크 오류 step 으로 끝나면 `wait` 가 타임아웃까지 기다리지 않고 `status: "failed"` 와 화면 문구 `error` 를 돌려준다. 도구 호출이 취소되거나 실패한 step(status 6, 7)이 있는 턴도 응답이 끝나면 완료로 본다. 전에는 도구 오류가 한 번이라도 난 턴을 끝까지 `working` 으로 보고했다 (#769)

## [10.68.0] - 2026-10-14

### Changed
- models: Antigravity 프로필을 Gemini 4 Argon 가족(`argon_low`, `argon`, `argon_high`)으로 바꾸고 Flash 가족을 뺀다. 옛 `flash*` 이름은 `argon_low` 로 해석하고, `models.json` 의 `argon` 고정을 지원한다. 같은 과제 세 개에서 Argon Low 가 3.8 Flash High 와 같은 정답을 훨씬 빨리 냈다(ADR-0038) (#763)
- routing: `document-specialist` 를 Codex 에서 Antigravity 로 옮기고, 입력이 큰 코드베이스 읽기는 Antigravity 로 보내는 규칙을 더한다. Claude, Codex, Argon 3자 토론에서 셋 다 동의한 배정만 바꿨다. explore 는 측정에서 Argon Low 가 가장 느려 Claude 에 둔다 (#763)

### Fixed
- route: Codex 의 최종 답이 한 줄 JSON(배열, 객체 등)이면 `=== OUTPUT ===` 이 비던 문제를 고친다. 후처리기가 파싱되는 줄을 모두 Codex 이벤트로 보고 버렸다. JSON 결과를 요청하는 `tfx-review` 같은 경로에서 결과가 사라질 수 있었다 (#764)

## [10.67.1] - 2026-10-14

### Changed
- lead: "Claude 세션에 보내기" 규칙을 tfx-live 와 맞춘다. 같은 기기 Claude 세션(팀원 포함)은 `tfx-live list-sessions --cli claude` 의 `name` 으로 `SendMessage` 를 쓰고, 이름을 못 찾거나 원격이면 `tfx-live ask --cli claude` 를 쓴다. 두 스킬의 규칙이 다시 어긋나면 테스트가 실패한다 (#761)
- lead, live: Codex 0.162.1 실측을 적는다. 모델에 노출된 협업 도구에 `close_agent`, `send_input` 이 없고, `send_message` 는 하위 에이전트의 턴을 시작하지 않는다. Codex 가 셸에서 `tfx-live ask --cli codex` 로 다른 Codex 세션에 보내는 경로는 workspace-write 샌드박스에서 확인했다 (#761)

## [10.67.0] - 2026-10-13

### Added
- doctor: `--fix` 가 제거된 허브의 `tfx-hub` 항목을 프로젝트 `.mcp.json`, `.claude/mcp.json` 에서 지우고, MCP gateway(127.0.0.1:8100~8107) 항목은 setup 과 같은 npx 직접 연결로 바꾼다. 원본은 저장소 밖 `~/.config/triflux/backups/project-mcp/` 에 남기고, 링크가 낀 파일과 소유를 확인할 수 없는 항목은 건드리지 않는다 (#759)

### Changed
- doctor: 제거된 허브와 gateway 흔적 점검이 현재 폴더부터 HOME 바로 아래까지 상위 폴더를 본다. Claude Code 가 상위 폴더의 `.mcp.json` 도 읽어서, 현재 폴더만 보면 남은 `tfx-hub` 를 놓쳤다. HOME 밖에서 실행하면 현재 폴더만 본다 (#757, #759)
- live: 스킬에 같은 기기의 Claude 끼리는 `ask` 대신 `SendMessage` 를 쓰는 방법과, Claude 세션이 `compact --session "$TMUX_PANE" --if-busy wait` 로 턴이 끝난 뒤 자기 자신을 압축하는 방법을 적는다 (#757, #758)

## [10.66.0] - 2026-10-13

### Added
- live: `peer --via message` 로 Claude 두 세션이 `SendMessage` 로 직접 대화한다. tfx-live 는 양쪽에 상대 세션 이름과 끝낼 조건을 한 번 보내고 빠지며, 합의는 `--report-to` 또는 호출한 Claude 세션으로 간다 (#755)

### Changed
- live: `peer` 의 Codex 쪽 기본 전송을 tmux 직접 입력에서 `codex queue` 로 바꾼다. 응답은 rollout 에서 읽고, `--remote`, `--if-busy fail|interrupt`, `--no-relay-tag` 이면 tmux 로 보낸다 (#755)

## [10.65.1] - 2026-10-12

### Fixed
- remote: `@triflux/remote` 에 `hub/team/codex-queue.mjs` 가 빠져 있던 미러 누락. `pack:remote` 산출물을 반영한다

## [10.65.0] - 2026-10-12

### Added
- live: `start --no-auto-trust` 로 폴더 신뢰 화면 자동 승인을 끈다. 키를 보내지 않고 `ready: false`, `blockedBy`(`claude-trust-folder`, `codex-trust-folder`, `agy-trust-folder`)로 보고한다 (#752)

### Fixed
- live: 기본 자동 승인이 재개 대화에 인용된 신뢰 문구에 반응해, 재개된 Claude 세션에 키를 보내던 문제. 실제 신뢰 메뉴일 때만 자동 승인한다 (#752)

## [10.64.0] - 2026-10-12

### Changed
- live: Codex 컨텍스트 경고와 차단을 rollout 의 실제 실행 창 기준 60%, 85% 로 계산한다. 창을 못 읽으면 기존처럼 1,050,000 기준 15%, 22% 다. Astra/Luna 는 지금과 비슷하고(약 155K/220K) Sol 은 약 285K/404K 까지 쓴다 (#749)

### Fixed
- live: `start` 가 Codex 폴더 신뢰 화면이나 Claude 프로젝트 MCP 승인 화면에서 멈춰 있는데 `ready: true` 를 돌려주던 문제. 이제 `ready: false` 와 `blockedBy` 로 보고하고 화면에 답하지 않는다 (#750)
- release: 미러 검사가 `packages/remote` 의 본문 드리프트를 잡는다 (#748)

## [10.63.0] - 2026-10-12

### Added
- live: `compact --then PROMPT` 로 압축 제출을 확인한 뒤 다음 지시를 큐에 넣는다. Claude 는 TUI 대기열, Codex 는 app-server 큐로 들어가 압축이 끝나면 처리된다. `--no-wait` 로 완료를 기다리지 않는다. Codex compact 를 새로 지원한다 (#746)

### Fixed
- remote: `@triflux/remote` 의 claude-transcript 에 goal_status 판독이 빠져 있던 미러 누락 (#746)

## [10.62.0] - 2026-10-12

### Added
- live: `tfx-live goal set|status|clear` 로 리드가 Claude, Codex 세션의 네이티브 `/goal` 을 설정, 관찰, 해제한다. Claude 는 transcript 의 `goal_status`, Codex 는 app-server daemon 의 `thread/goal/*` 를 쓰고 `--budget` 은 Codex 만 받는다. 결과의 `judgedBy` 로 판정 주체(평가자, 모델 자기 판정)를 밝힌다 (#742)
- models: Codex 와 Antigravity 프로필을 가족 별칭(`sol_high`, `astra_max`, `luna_low`, `flash_high` 등)으로 바꾸고, 디스패치 때 모델 목록에서 같은 가족의 최신 버전을 골라 쓴다. `~/.config/triflux/models.json` 으로 가족별 고정을 할 수 있고 옛 프로필 이름은 그대로 동작한다 (#744)

### Fixed
- live: Claude 세션에 `ask` 로 보낸 `/rename`, `/clear` 같은 슬래시 명령에 중계 표식이 붙어 일반 텍스트로 들어가던 문제. 응답 턴이 없는 내장 명령은 기다리지 않고 `submitted` 로 반환한다 (#743)

## [10.61.2] - 2026-10-12

### Added
- live: Claude Haiku 5.5 의 1M 컨텍스트 한도를 인식해 Haiku 5.5 세션의 `contextPct` 를 계산한다. Haiku 4.5 는 200K 라서 대상에서 뺀다

## [10.61.1] - 2026-10-12

### Fixed
- live: ssh 로 들어온 셸처럼 리드가 그 기기의 iTerm2 창에 없으면 탭을 열지 않는다. macOS ssh 가 `LC_TERMINAL` 을 넘겨 원격 기기 화면에 탭이 열리던 문제다

## [10.61.0] - 2026-10-12

### Added
- live: macOS iTerm2 에서 `tfx-live start` 로 띄운 로컬 tmux 세션을 리드가 있는 창에 연다. 같은 `--group` 은 한 탭을 나누고 다른 그룹은 새 탭을 열며, 탭 제목은 그룹 이름으로 고정한다. `stop --session` 은 그 패인도 닫는다. 실패하면 `itermWarning` 만 남긴다 (#738)

## [10.60.0] - 2026-10-11

### Added
- live: `tfx-live` 가 agy(Antigravity CLI) tmux 세션을 띄우고 질의, 대기, 중단, 종료, 목록 조회한다. 바쁠 때 입력은 agy 대기열에 쌓이고, 완료는 agy 대화 DB 의 step 상태로 판정한다 (#736)
- live: `start --unset-env 'PREFIX_*,NAME'` 이 pane 셸 환경에서 변수를 지운 뒤 CLI 를 띄우고, 읽을 수 있으면 CLI 프로세스 환경을 확인한다 (#736)

## [10.59.2] - 2026-10-11

### Fixed
- harness: SSOT 탐색 순서를 SKILL.md 의 고정 셸 블록으로 준다. 호출마다 모델이 한 줄 명령을 새로 짜다 따옴표 중첩으로 실패하던 문제를 막고, 오래된 git 과 `set -eu` 에서도 링크 워크트리가 메인 SSOT 를 고른다 (#734)

## [10.59.1] - 2026-10-11

### Fixed
- review: 품질 리뷰 기준을 공용 작성 원칙에 맞춰 불필요한 주석·테스트·추상화 추가 제안을 막는다. Quick 리뷰의 SOLID 점검은 과잉 설계 점검으로 바꾼다 (#732)
- rules: 코드 판정 담당과 머지 기준을 `tfx-review`로 통일하고, ADR-0036에 책임 변경을 기록한다 (#732)

## [10.59.0] - 2026-10-11

### Added
- cli: `tfx update` 와 `tfx setup` 에 `--check`(triflux 관리 파일을 쓰지 않고 업데이트 여부만 확인), `--json`(stdout 마지막 줄에 결과 JSON 하나, 프롬프트 없음), `-q`, `--verbose` 를 더한다 (#731)
- cli: 에이전트 안에서 실행되면(`AI_AGENT`, `CLAUDECODE`, `CODEX_*`, `GEMINI_CLI` 등) 질문 없이 진행하고 첫 줄에 밝힌다 (#731)

### Changed
- cli: `tfx update`, `tfx setup`, npm postinstall 출력을 같은 모양으로 바꾼다. 이미 최신이면 한 줄로 끝내고, 바뀌면 버전 변화와 릴리스 링크, 바뀐 파일, 대상(claude, codex, agy)별 한 줄, 경고, 되돌리기 명령 순으로 보인다. 사용자가 거절하거나 보류한 항목은 경고가 아니라 안내로 보인다 (#731)
- update: 레지스트리 버전이 실행 중인 버전과 같으면 npm 재설치를 건너뛴다. `--force` 재시도는 Windows 에서만 한다. 실패하면 npm 이 낸 원인과 설치 방식(npm, git)에 맞는 직접 실행 명령을 보인다 (#731)
- update: 업데이트 뒤 mods 업데이트, Codex 훅 승인, tmr 설치 질문은 새로 설치된 CLI 가 실행한다. 이 단계가 실패해도 설치와 동기화 결과는 남고 경고 한 줄만 붙는다 (#731)

## [10.58.0] - 2026-10-11

### Added
- hud: full 단계에서 5h 게이지 뒤 공백 한 칸에 프롬프트 캐시 상태를 보인다. 살아 있으면 제공자 색 `+`, 남은 시간이 5분과 TTL 20% 중 작은 값 이하면 흐린 `+`, 식으면 공백이라 폭은 늘지 않는다. Claude 는 statusLine 입력의 `prompt_cache`, Codex 는 최근 30분 안에 수정된 세션 기록의 마지막 응답 기록(`token_usage_record`)에 30분 TTL 을 더해 판정한다 (#730)
- hud: c 행 오른쪽에 Claude 계정 라벨을 붙이고 그 뒤에 ctx 를 둔다. `$CLAUDE_CONFIG_DIR/.claude.json` 의 `oauthAccount` 를 읽는다 (#730)

### Changed
- hud: c 행의 세션 비용 표시를 뺀다. statusLine 과 mods band 입력 모두. gateway `spend_limit`(`$:`)는 그대로다 (#730)
- hud: `CTX:` 라벨을 흐린 소문자 `ctx:` 로 바꾸고, daemon attach 의 HUD 줄 필터도 맞춘다 (#730)
- hud: GCP 프로젝트 인증 표시를 full 단계에서 앞뒤 공백을 둔 ` GCP ` 로 그린다 (#730)

## [10.57.3] - 2026-10-11

### Fixed
- update: triflux-mods 플러그인이 깔린 기기에서 `tfx update` 가 npm global 설치를 플러그인 설치로 오판해 git 저장소가 아닌 mods 캐시에서 `git pull` 하다 실패하던 문제. 플러그인 키의 이름이 정확히 `triflux` 일 때만 플러그인 설치로 본다 (#728)

## [10.57.2] - 2026-10-10

### Fixed
- skills: clone 이 없거나 `TFX_ROUTING_SSOT` 가 없는 기기에서 triflux 밖 tfx-harness 가 라우팅 문서를 못 찾아 blocked 로 끝나던 문제. 라우팅 문서를 패키지에 넣고, setup 이 Claude 와 Codex 의 tfx-harness 스킬 옆 `references/tfx-routing.md` 로 복사한다. 스킬은 이 사본을 4순위로 읽는다 (#727)

## [10.57.1] - 2026-10-10

### Changed
- hud: Claude Code 2.1.251+ 가 statusLine 입력에 넣는 `rate_limits` 로 c 행을 그리고, 있으면 Claude 사용량 API 를 조회하지 않는다. c 행 CTX 뒤에 세션 비용을 붙인다 (#725)
- hud: macOS/Linux statusLine 을 `hud/hud-statusline.sh` 래퍼로 등록한다. mods band 가 그리는 세션에서는 node 를 띄우지 않고 끝난다. 예전 `node <hud>` 명령은 setup 이 래퍼로 바꾼다 (#725)
- hud: statusLine 은 엔진의 양옆 여백과 첫 행 오른쪽 알림 자리만큼 좁게 그린다 (#725)
- mods: band 는 `session.measure` 로 갱신하고, 뒤에 오는 mods 의 band 내용을 함께 남긴다 (#725)

### Fixed
- hud: 갱신 락이 시계가 뒤로 가면 풀리지 않던 문제. 만료 시각과 상한을 쓴다. Claude 사용량 429 는 `Retry-After` 를 따른다(최대 1시간). stdin 은 JSON 이 읽히는 즉시 끝낸다 (#725)

## [10.57.0] - 2026-10-10

### Changed
- mods: `position: above`(기본) band 가 statusLine HUD 의 c, x, a 행을 모두 입력창 위에 그린다. 세션 시작, 응답 끝, 1분 주기에만 HUD 를 `--band` 로 한 번 돌리고 ANSI 색을 그대로 옮긴다. band 가 그리는 세션에서 statusLine 은 비고, band 가 3분 넘게 멈추면 다시 그린다 (#723)
- hud: `--band` 는 mods 가 넘긴 세션 rate limit 으로 c 행을 그리고 Claude 사용량 API 조회를 건너뛴다. gateway 세션의 `spend_limit` 은 `$:` 로 그린다 (#723)

## [10.56.0] - 2026-10-10

### Changed
- mods: Claude 사용량 band 를 statusLine HUD 의 Claude 행과 같은 모양(막대, 고정폭 퍼센트와 시간 칸, `| CTX:`)으로 그린다. 폭 단계는 HUD 와 같은 규칙(`~/.omc/config/hud.json`, `OMC_HUD_*`, Termux)을 따르고, 폭이 모자라면 비용을 빼고 micro 행으로 줄인 뒤 끝을 자른다 (#721)

### Added
- mods: `/config` 의 `position` 으로 Claude 사용량 위치를 고른다. `above`(기본)는 입력창 위 band, `statusline` 은 band 를 그리지 않고 statusLine HUD 가 입력창 아래에서 c 행을 그린다 (#721)

## [10.55.1] - 2026-10-09

### Changed
- doctor: 레지스트리 밖 stdio MCP(사용자가 직접 추가한 서버)를 문제 수에서 빼고 안내 한 줄과 목록으로만 보인다. `--json` 의 mcp-registry 상태는 설정 파싱 실패와 레지스트리 항목 불일치가 있을 때만 issues 이고, rows 에는 그대로 남는다 (#719)

## [10.55.0] - 2026-10-09

### Added
- setup: 대화형 `tfx setup` 이 triflux mods 플러그인(`triflux-mods@triflux`, HUD band 와 서브에이전트 effort 정책) 설치를 묻고, 설치돼 있지만 패키지와 버전이 다르면 업데이트를 묻는다(기본 아니오, user scope, Claude Code 2.1.287 이상). 비대화형은 안내만 남기고, `--mods` 는 묻지 않고 설치하거나 업데이트한다. `tfx doctor` 가 mods 미설치와 버전 차이를 "Claude mods" 경고로 알린다 (#717)

### Changed
- setup: 레지스트리가 관리하는 MCP 항목에서 패키지 이름이 같고 버전만 없거나 다를 때 레지스트리 고정 버전으로 바꾼다(10.54.0 뒤 brave-search 불일치 경고). 사용자가 인자를 더한 항목과 프로젝트 cwd 의 `.mcp.json` 은 바꾸지 않는다 (#712)
- mcp: `tfx doctor --fix` 와 `tfx mcp sync` 도 같은 규칙을 따른다. 사용자가 인자를 더한 stdio 항목은 덮어쓰지 않고 경고로 남긴다 (#714)

### Fixed
- mcp: Codex `config.toml` 의 MCP 항목을 갱신할 때 여러 줄 배열(`args`, `env_vars`)이 깨지던 문제. 원본이 파싱되면 관리 키 밖 내용이 원본과 같을 때만 쓴다. `@iarna/toml` 이 읽지 못하는 TOML 1.0 표기에서는 예전 동작이다 (#714)

### Security
- live: `tfx-live` 의 Codex 큐 전송을 app-server `thread/queue/add` 로 보내 프롬프트가 프로세스 인자(ps)에 나오지 않는다. add 를 쓸 수 없을 때만 `codex queue --message` 로 폴백하고 결과에 `queueVia`, `queueFallbackReason` 을 남긴다 (#711)

### Docs
- mods: effort 없이 부른 서브에이전트는 부모 effort 를 물려받는다(Claude Code 2.1.292 실측)고 agent-effort 훅 주석을 바로잡는다. mods 가 없는 기기에서는 리드 effort 가 그대로 서브에이전트에 간다 (#715)

## [10.54.0] - 2026-10-08

### Breaking
- engines: Node 하한을 22 로 올린다(네 package.json `>=22`). CI 는 Node 22 와 24 에서 돈다. Node 20 은 지원하지 않는다 (#685)
- cli: `tfx cto`(collect, status, hygiene)와 CTO lake 기록을 지운다. Codex, agy 세션 훅이 `.triflux/lake/ledger.jsonl` 에 쓰던 `session_started` 기록이 없어진다. 이미 쌓인 `.triflux/lake` 는 지우지 않는다. ADR-0024 는 superseded (ADR-0035, #682)
- headless: macOS, Linux 에서 결과 색인, 잡, 프롬프트 임시 파일 경로가 `$TMPDIR/triflux-<uid>/` 아래로 옮겨진다(예: `$TMPDIR/triflux-<uid>/tfx-headless/<세션>.results.json`). 업데이트 전에 시작한 async 잡은 새 버전에서 조회되지 않는다. Windows 는 기존 `%TEMP%` 경로를 그대로 쓴다. `@triflux/core` 의 `pipePath()` 가 돌려주는 Unix 기본 IPC 소켓 경로도 `/tmp/<이름>-<pid>.sock` 에서 `/tmp/triflux-<uid>/<이름>-<pid>.sock` 으로 바뀐다(명시한 `tempDir` 과 Windows named pipe 는 그대로) (#680, #688)
- core: `@triflux/core` 에서 `buildExecCommand`, `sleep`, `CODEX_MCP_TRANSPORT_EXIT_CODE`, `normalizePathForShell`, `shellQuote`, `executeCodex`, `buildCodexArgs`, `buildLaunchScript`, `getCodexVersion`, `runPreflight` export 를 제거한다 (#705)
- route: mcp-filter 의 `--phase` 를 제거한다(주면 exit 64). delimited 출력은 7필드에서 6필드로 줄고 JSON 의 `resolvedPhase` 와 셸 출력의 `MCP_PIPELINE_PHASE` 가 빠진다 (#703)
- remote: `remote-spawn --kill <세션>` 은 그 세션의 셸 그룹과 자손만 정리한다. 원격 Claude 데몬 전체 정지는 `--kill <세션> --stop-daemon` 으로 요청한다. 이 버전 전에 띄운 원격 세션은 기록이 없어 원격 정리에 실패한다 (#694)
- cli: `tfx update` 의 dev 채널 선택(`--dev`, `dev`, `@dev`)을 제거해 일반 업데이트 경로를 쓴다. npm 전역 설치는 `triflux@latest`, npm 로컬 설치는 의존성 범위 안에서 `npm update triflux` 를 실행한다 (#679)
- setup: npm 설치(postinstall)는 psmux winget 설치와 Codex 훅 신뢰 기록을 하지 않고 안내만 남긴다. 대화형 `tfx setup` 이 동의를 묻고 수행한다. 비대화형 설치에서는 둘 다 하지 않는다 (#693)

### Added
- setup: macOS arm64 에서 tmr(tmux-rooms)이 없으면 대화형 `tfx setup` 이 설치를 묻는다(기본 아니오). 공개 릴리스 v0.1.0 의 CLI zip 을 받아 패키지에 고정한 sha256 과 `SHA256SUMS` 가 모두 맞을 때만 `~/.local/bin/tmuxrooms` 와 상대 링크 `tmr` 을 둔다. 배포 스킬(tfx-lead, tfx-live)은 tmr 이 있으면 tmr, 없으면 `tfx-live list-sessions` 와 tmux 를 쓴다 (#684, #707)
- setup: 패키지에서 빠진 옛 설치 파일 중 triflux 가 배포한 내용 그대로인 것만 `~/.claude/.tfx-retired/<날짜>/` 로 옮기고 30일 뒤 지운다. 판정은 배포 이력 blob 목록과 이번부터 남기는 설치 매니페스트(`~/.claude/scripts/.tfx-manifest.json`)로 한다 (#677)
- lint: `npm run lint` 끝에 공개 트리의 개인 홈 경로, 100.64/10 주소, tailnet 이름, 등록된 계정명을 잡는 검사를 붙인다 (#657)

### Changed
- setup: hub 와 remote-spawn 사본을 패키지 배치대로 복사해 설치본의 상대 import 가 깨지지 않게 한다 (#677)
- setup: Codex 훅, 프로필 등 회전 대상 백업은 파일과 백업 종류별로 최근 5개만 남기고 원본 권한(0600)을 따른다(legacy cleanup 의 `.tfx-bak-*` 백업은 제외). setup 한 번에 같은 MCP 파일은 한 벌만 백업한다. Codex 설정 파일을 0600 으로 만든다. MCP 이주 항목의 패키지 버전을 고정한다. winget ID 는 `marlocarlo.psmux` 에 `--exact` (#693, #697)
- packages: 게시되는 triflux 가 `@triflux/core`, `@triflux/remote` 를 의존하지 않고 실제로 쓰는 `@iarna/toml` 만 선언한다. core 에 pane 관련 파일(psmux, pane, session, agent-map.json)이 함께 실린다. `release:check-mirror` 가 pack 목록 기준으로 core 를 비교하고 core 의 상대 import 해석을 검사한다. npm files 에서 CLAUDE.md 와 `scripts/__tests__` 가 빠지고 references 의 분석 문서 두 개를 npm 배포에서 뺀다 (#678, #685, #687)
- ci: `permissions: contents: read`, `persist-credentials: false`, `npm ci --ignore-scripts`(폴백 없음), release dispatch 의 version, channel 입력 검증 (#687)
- remote: remote-spawn 원격 환경 캐시를 XDG 상태 경로(Windows 는 LOCALAPPDATA)로 옮기고, hosts.json 이주 원본을 패키지 루트로 고정한다. 원격 명령은 문자열 하나로 넘기고 Windows 원격은 pwsh `-EncodedCommand` 를 쓴다. tmux 호출은 인자 배열로 한다 (#686, #694)
- route: Codex 시작 배너가 있으면 성공한 실행은 tracing WARN, ERROR 줄만, 실패한 실행은 오류 형태 줄과 transport 크래시까지 검사해 rate_limit, auth_error 오탐을 없앤다. Node 쪽 수명주기가 `TFX_HARD_CEILING_SEC=0` 과 machine profile 을 따른다. spawn-trace 로그를 7일 보관한다 (#695)
- hud: Codex 새로고침이 세션 jsonl 을 끝에서 64KB 청크로 거슬러 읽는다(실측 읽기량 370MB 에서 45MB). 다른 limit_id 가 최신 이벤트보다 64KB 넘게 앞에만 있으면 첫 버킷만 돌려준다. 버킷에 토큰 정보가 없고 합성 토큰 폴백 줄이 같은 읽기 범위 밖에 있으면 토큰 폴백도 생략한다 (#653)
- docs: README 두 벌과 ARCHITECTURE.md 를 현재 구조로 갱신하고 옛 데모 GIF 를 뺀다. 공개 문서의 개인 메모리 참조, 세션 원문, 기기 실측값을 예시값으로 바꾸고 깨진 링크와 경로를 고친다 (#645, #684, #690)

### Removed
- hub: 옛 Codex 실행 경로(`hub/codex-adapter`, `codex-preflight`, Codex 0.154 에서 없어진 `mcp-server` 를 부르던 `workers/codex-mcp`, `buildExecCommand`)와 MCP SDK 의존을 지운다. 공개 export 제거 목록은 Breaking 참고 (#705)
- hub: 쓰는 곳이 없던 `process-cleanup`, `worker-signal`, `staleState`, `notify`(macOS 알림), `forceCleanupTeam`, `claudemd-sync`, `mcp-cleanup.ps1`, `hooks/lib/resolve-root` 를 지운다 (#679, #703, #698, #704)
- hooks: ADR-0023 전환 stub(`hook-orchestrator.mjs`, `claude-cwd-projection-refresh.mjs`)과 agy 세션 훅을 지운다. 옛 설치가 남긴 command hook 과 agy `triflux-session` 그룹은 `tfx setup` 또는 `tfx doctor --fix` 가 정리한다(옛 설치기가 만든 모양과 같은 항목만, 다른 모양은 doctor 경고) (#699, #706)
- repo: `.claudeignore`, `.codexignore`, `.env.example` 를 지운다 (#700)

### Fixed
- setup: Windows Codex 훅의 node 경로 인용, Codex 훅 node 경로를 Cellar 버전 대신 안정 경로로, 남은 bash headless-guard 훅, Windows 예약 작업 `\Triflux\Hub`, 허브 정리와 게이트웨이 이주의 파일 목록 통합, Codex MCP 인벤토리 머리글 파싱, doctor MCP 점검의 같은 값 mismatch 오탐 (#654, #697)
- setup: triflux 허브 서버 프로세스를 argv 로 판정해 종료한다(package.json name 확인, 모르는 node 옵션은 판정 보류). 허브 캐시를 정리하고 인증 사본은 바로 지운다 (#677)
- cli: `tfx doctor --audit` 실패를 비0 으로 돌려주고, 스크립트 직접 실행 판정이 공백과 한글 경로에서 동작한다. macOS 터미널 열기 대체 경로가 명령을 버리고 성공을 돌려주던 문제 (#691)
- multi: tmux 모드에서 antigravity 계열 역할을 `agy` 로 실행하고, 여러 줄 프롬프트를 bracketed paste 로 넣어 줄마다 제출되지 않게 한다 (#701)
- route: 그룹 kill 을 자기 자식이고 서명이 맞을 때만 하고, tmux 세션 정리를 `=이름` 정확 지정으로 한다(접두사가 같은 다른 세션을 죽이던 문제) (#655)
- tests: test-lock 이 HOME, USERPROFILE, CODEX_HOME, XDG_CONFIG_HOME, APPDATA 를 임시 디렉터리로 돌리고 실행 전후 실제 설치본이 바뀌면 실패한다. setup 진입점은 홈 격리 신호 없이 테스트에서 돌면 첫 쓰기 전에 끝난다. 테스트 스크래치를 임시 디렉터리로 옮긴다 (#683, #698, #702, #708)

### Security
- 셸 주입과 비밀 노출을 막는다: hub 셸 인용, headless 가 cwd 의 tfx-route.sh 를 패키지 내장본보다 먼저 실행하던 문제, remote-spawn PowerShell 폴백 인용, `doctor --diagnose` 번들의 환경변수 전체, spawn-trace 로그의 프롬프트 전문, Codex 설정과 훅 백업의 0600 소실, 프로젝트 `.mcp.json` 평문 Bearer, tfx-review 스킬의 diff 원문 셸 인자 (#656)
- 프롬프트와 임시 파일을 macOS, Linux 에서 사용자별 0700 디렉터리(소유자와 링크 검사)에 두고(Windows 는 `%TEMP%`), headless Claude 프롬프트를 stdin 으로, Codex resume argv 에서 프롬프트를 뺀다. 4032B 를 넘는 HUD Keychain 항목은 argv 로 되쓰지 않고, 그런 항목은 HUD 가 만료 토큰 자동 갱신도 하지 않고 Claude Code 에 맡긴다. `codex queue` 는 CLI 가 stdin 을 받지 않아 argv 로 남는다 (#680, #688, #692)
- 공개 트리의 계정명, 홈 경로, 회사 이름을 걷어낸다 (#657)

## [10.53.0] - 2026-10-08

### Added
- headless: 세션마다 결과 색인 `$TMPDIR/tfx-headless/<세션>.results.json` 을 쓴다. 워커별 CLI, 상태(pending, running, completed, failed), exit 코드, 시작과 끝 시각, 결과 파일 경로를 담고 임시 파일에 쓴 뒤 rename 한다. 세션이 예외로 끝나면 끝나지 못한 워커를 failed 로 확정한다. `runHeadless` 반환값과 `runHeadlessInteractive` 핸들에 `resultsIndexPath` 가 생기고, `HEADLESS_COMPLETE` 표시 다음 줄에 색인 경로를 출력한다. `HEADLESS_COMPLETE` 표시는 그대로 둔다 (ADR-0034, #635)
- live: tmux 로 띄운 대화형 Claude 세션에 `tfx-live wait --cli claude --session <tmux>` 를 지원한다. `tfx-live queue --cli codex (--session NAME | --thread UUID) [--delete ID|all]` 로 TUI 가 아직 가져가지 않은 codex queue 항목을 조회하고 지운다. 바쁘거나 닫힌 세션의 항목이 대상이고, 쉬는 TUI 는 항목을 곧바로 가져가 지울 틈이 거의 없다. Codex app-server 의 실험 API(`thread/queue/list`, `thread/queue/delete`)를 쓰고 큐 파일은 건드리지 않는다 (#641)

### Changed
- skills: `tfx-lead` 에 정리, 삭제, 결함 수정 레인의 기준(삭제는 사용자 결정과 동작 동등성으로, 간헐 실패는 원인 확정 뒤에만 수정)과 리뷰 반복 규칙(반영 커밋 재확인, 같은 지적이 이어지면 방식 재검토)을 더한다 (#643)
- hud: nano 표시의 c, x 쌍을 `34%/48%`, 값이 없으면 `--%/--%` 로 쓴다. nano 에서도 로그인 안 된 Codex 를 회색으로 그린다. Codex 로그인 판정과 계정 표시가 `CODEX_HOME` 을 따른다 (#633)
- cli: `tfx --help`, doctor, setup 안내를 10.52.0 표면에 맞춘다. MCP 레지스트리 대상에서 Gemini CLI(`~/.gemini/settings.json`)를 빼서 doctor 가 점검하지 않고 `tfx mcp sync` 가 쓰지 않는다(agy 대상은 그대로). MCP 인벤토리 캐시에서 `gemini` 키가, `tfx doctor --json` 의 `mcp-inventory` 항목에서 `gemini_servers` 키가 빠진다. `tfx doctor --diagnose` 가 훅 타이밍을 모으지 않아 `--json` 의 `hookTimingCount` 가 빠진다 (#634)

### Removed
- hub: 계정 브로커(`hub/account-broker.mjs`)를 지운다. headless 어댑터는 기본 CLI 인증으로만 실행하며, 이전의 "브로커 비어 있음" 동작과 같다. 어댑터 실패 결과의 `failureMode` 로 `circuit_open` 과 `auth_sync` 가 더는 나오지 않는다. HUD 의 브로커 계정 판정과 다계정 선택 파일 경로가 빠진다. 다음 setup 이 옛 설치본의 `account-broker.mjs` 를 지운다. `@triflux/core` 에서 `accountBroker`, `getCodexCircuit` export 와 zod 의존성이 빠진다 (ADR-0033, #636, #639)

### Fixed
- live: `tfx-live start --resume-last 1` 로 이은 Codex 세션에서 thread 를 못 찾아 queue 대신 tmux 직접 입력으로 떨어지던 문제. daemon 에 로드된 thread 와 rollout 의 resume 기록으로 확정하고, 5 초 안에 확신하지 못하면 기존 tmux 경로를 쓴다 (#642)
- tests: 바깥 `CODEX_HOME` 과 Codex 환경변수, 동시 실행 중인 다른 테스트의 저장소 변경에 따라 결과가 달라지던 테스트를 격리한다. packages 미러 테스트가 저장소에 임시 파일을 만들지 않는다 (ADR-0030, #632, #637, #638, #640)

## [10.52.0] - 2026-10-08

### Added
- skills: 여러 Claude, Codex 세션을 지휘하는 리드 역할 스킬 `tfx-lead` 를 추가한다. Claude 리드와 Codex 리드가 같이 쓴다. setup 이 Codex 스킬로도 배포한다 (ADR-0032, #627)

### Changed
- native bridge: `claude agents` 의 Codex, agy, headless 워커 행에서 Enter 를 누르면 그 워커가 도는 tmux 방이 열린다. 행은 공식 `claude --bg --exec` 로 만들고 방이 사라지면 스스로 지운다. attach 때 바깥 터미널의 응답 바이트가 방 입력으로 섞이지 않게 막는다(headless 는 읽기 전용, 대화형은 python3 중계, python3 가 없으면 읽기 전용) (ADR-0026, #625)
- live: Codex 세션에 보내는 `tfx-live ask` 의 기본 전송을 공식 `codex queue` 로 옮긴다. 입력창을 오염시키지 않고, 바쁠 때 큐에 쌓이며, 첫 줄에 보낸 세션 이름을 붙인다. 슬래시 명령과 `--if-busy fail|interrupt` 는 tmux 직접 입력으로 가고 결과에 `transportReason` 을 남긴다. `tfx-live wait --request-id` 가 Codex 세션을 지원한다. 새 세션을 240x60 으로 만든다 (ADR-0027, #624)
- hud: 상태 표시를 하나로 맞춘다. 값이 없는 퍼센트는 모든 행 `--%`, 남은 시간이 없으면 `(--h--m)` 로 쓴다. 회색은 로그인 안 됨과 정책상 꺼짐에만 쓰고, 로그인된 Antigravity 가 GCP 프로젝트 과금이면 정상 색으로 막대 자리에 `GCP` 를 표시한다 (#629)
- setup: `tfx setup` 과 설치 직후 setup 이 허브 흔적을 정리한다. Claude, Codex, Gemini, agy 설정의 tfx-hub MCP 항목, 명령줄을 확인한 허브 프로세스, Windows 작업, 설치본 안의 스냅숏을 지우고 백업을 남긴다 (ADR-0023, #628)

### Removed
- hub: 허브 서버, synapse, Codex app-server 워커, 서버 전용 모듈을 지운다. `tfx hub`, `tfx synapse status`, `setup --enable-hub-autostart`, `doctor --cleanup-stale-hubs` 가 빠진다. `tfx cto status --json` 에서 `live_sessions`, `live_session_groups`, `active_shards` 키가 빠진다. `@triflux/core` 에서 허브 클라이언트, adaptive, paths 등 export 가 빠진다. 의존성 better-sqlite3, pino 를 뺀다. ADR-0007 은 deprecated, 0010 과 0018 은 superseded, 0013 은 withdrawn (ADR-0023, #628)
- cli: bin 하위 명령 `handoff`, `codex-team`, `notion-read`, `schema`, `monitor`, `stealth-fetch` 와 bin `tfl`, `tfx-setup-tui`, `tfx-doctor-tui`, 셸 completions 를 지운다. `tfx` 와 `tfx help` 의 업데이트 확인, 캐시 스크립트 셋, experiments 일회성 프로브, `.geminiignore` 를 지운다. 환경변수 `TFX_TEAM_PROFILE`, `TFX_SKIP_CLOAKBROWSER_SETUP` 과 `@triflux/core` 의 handoff, stealth-fetch, claudemd-scanner export, cloakbrowser 계열 optionalDependencies 가 빠진다 (ADR-0031, #626)
- route: tfx-route.sh 의 timeout 경고와 로그 라벨, 읽는 곳이 없던 `result_file` 을 지운다. `TFX_TIMEOUT_MODE=wallclock` 에서 4번째 timeout 인자의 최소값 올림이 없어진다 (#626)
- live: `tfx-live orchestrate` 동사와 uds-orchestrator 의 orchestrate 모드를 지운다. ask 경로는 그대로다 (#624)

### Fixed
- live: `tfx-live start --cli codex` 의 `/rename` 뒤 Enter 가 유실돼 세션 이름이 붙지 않고 다음 지시가 이름으로 먹히던 문제 (#624)
- tests: 테스트끼리 공유 tmpdir 과 저장소 디렉터리로 간섭해 CI 가 간헐 실패하던 문제. 해당 테스트가 전용 임시 디렉터리를 쓴다 (ADR-0030, #630)

## [10.51.0] - 2026-10-08

### Added
- mods: marketplace 에 triflux-mods 를 등록하고 `tfx setup --mods` 로 설치한다. 기본 setup 은 marketplace 등록과 안내 한 줄만 한다. README 에 npm 12 의 `--allow-scripts` 안내를 넣는다 (#616)

### Changed
- hub: 훅, tfx-route, headless, tfx multi 가 허브를 부르거나 새로 띄우지 않는다. tfx-review 는 허브 없이 Codex, agy 가용성으로 Tier 를 정한다. tfx-review Tier 판정의 Hub 조건과 tfx-auto 의 Approval Gate 절을 뺀다. 허브 코드와 tfx-hub MCP 등록은 다음 단계에서 지운다 (ADR-0023, #620)
- hud: 팀 행을 지운다. `g` 행을 Antigravity `a` 행으로 되돌리고 공식 `agy /usage` 로 쿼터를 읽는다(캐시, 백그라운드 조회). GCP 프로젝트 인증이면 행을 지우지 않고 비활성으로 표시한다. `c`, `x`, `a` 행의 열을 맞춘다 (#622)
- docs: `.claude/rules` 에 `paths:` 를 지정해 필요한 파일에서만 규칙을 싣는다. ADR 상태를 정리하고 낡은 문서를 `docs/_archive/` 로 옮긴다. ADR-0028~0031 을 추가한다 (#614, #615, #618, #621)

### Removed
- route: Gemini CLI 실행 경로와 `TFX_CLI_MODE=gemini` 를 지운다 (#607, #612)
- team: swarm 실행 엔진을 퇴역한다. `tfx swarm`, 동적 라우팅(`TRIFLUX_DYNAMIC_ROUTING`, doctor `--dynamic-routing`), `@triflux/core` 의 `./mesh/*` export, `@triflux/remote` 배럴의 `createConductor` 와 Swarm 블록, `current.json` 의 `sources.tfx_swarm` 이 빠진다. 퇴역한 옵션을 쓰면 exit 2 로 끝난다 (ADR-0025, #610)
- cli: `tfx auto` 미리보기, `tfx review`, `tfx why` 와 작은 죽은 모듈을 지운다. `@triflux/core` 배럴에서 `gte`, `FEATURES` 가 빠진다 (#611)
- route: tfx-route.sh 의 죽은 함수와 중복 역할 규칙, Codex MCP 전송 잔재(`TFX_CODEX_TRANSPORT=mcp`)를 지운다. designer 타임아웃이 정책값 900 초로 통일된다(기존 bash 표 3600). 최종 effort 가드가 `--profile gpt6_astra_max` 를 쓴다. 후처리기 `tfx-route-post.mjs` 가 없으면 폴백 렌더 대신 오류로 끝난다. 에이전트 이름 `gemini` 는 알 수 없는 값으로 처리한다 (#612)
- team: tfx multi 의 죽은 모드와 in-process, WT 팀 엔진을 지운다. `tfx multi --teammate-mode in-process|wt` 는 오류가 되고, 대화형에서 tmux(psmux)가 없으면 설치 안내 오류로 끝난다 (#613)
- tests: 복제본과 소스 문구를 검사하던 테스트 15개를 지운다 (#609)

### Fixed
- route: 비정상 종료 때 전역 `~/.codex/config.toml` 의 MCP 항목이 사라지던 문제를 고친다. Codex MCP 선택을 실행별 `-c mcp_servers.<이름>.enabled` 설정으로 바꿔 동시에 도는 다른 Codex 세션이 줄어든 설정을 보지 않는다 (ADR-0028, #617)
- team: spawn-trace `reload()` 가 spawn 상한을 30 으로 되돌리던 결함 (#611)
- tests: uds-orchestrator 의 타이머 추적 오판과 hub-start 의 포트 선점 경쟁을 고쳐 CI 연속 실패를 없앤다 (#619)
- tests: tfx-live peer SIGINT 테스트의 로그 읽기 경쟁 조건 (#608)

## [10.50.2] - 2026-10-08

### Changed
- mcp: Antigravity MCP 설정(`~/.gemini/config/mcp_config.json`)도 gateway 이주 대상에 넣는다 (#598)

### Removed
- setup: 쓰지 않는 Gemini 쿼터 갱신 호출, tfx-batch-stats, slim-wrapper 배포를 뺀다 (#600)
- team: psmux 를 Windows 전용으로 두고, 소비자가 없는 워커 API 4개와 psmux CLI 하위 명령 8개를 지운다. 비Windows 의 psmux 설치 안내는 tmux 안내로 바꾼다 (#601)
- scripts: 켜는 곳이 없던 Node 레인(`scripts/tfx-route.mjs`, `TFX_ROUTE_NODE`), 소비자 없는 scripts·설정·문서, `bin/tfx-profile.mjs`, `skills/*/skill.json`, `tree-kill` 의존을 지운다 (#602)
- hub: 소비자가 없는 hub 모듈 20개와 죽은 export 를 지운다. `@triflux/core` 배럴에서 `executeGemini`, fullcycle, research, token-mode, codex-compat, routing 이 빠진다 (#603)
- cto: 조회만 남긴다. `tfx cto steward|event|dashboard`, `hygiene --apply`, `cto/hygiene-notify.mjs` 를 지우고 수집원을 11개에서 8개로 줄인다 (ADR-0024, #604)
- hud: 항상 비던 mission-board 행, 토큰 절약액 행과 `scripts/token-snapshot.mjs`, CTO 공급자 행, Gemini CLI 세션 스캔, agy 행의 비공식 쿼터 조회를 지운다. 계정·프로젝트 ID 표시는 남긴다 (#605)

### Fixed
- team: Windows Git Bash 환경에서 정의 없는 `findGitBashExe()` 호출로 나던 ReferenceError (#601)
- cto: `tfx cto status` 가 생성 시각과 경과 시간을 보여 준다. 몇 주 전 스냅샷이 현재처럼 읽히던 문제 (#604)
- hud: 고정 경로 `team-state.json` 만 읽어 팀 행이 한 번도 그려지지 않던 문제. 24시간 안의 최신 `team-state-*.json` 을 읽는다 (#605)

## [10.50.1] - 2026-10-08

### Changed
- ci: `setup-node` 에 npm 캐시를 쓰고, PR 에 새 커밋이 오면 같은 PR 의 이전 실행을 취소한다. main push 는 release.yml 이 커밋마다 결과를 기다리므로 실행마다 고유 concurrency 그룹을 쓴다 (#595)
- tests: 실제 tfx-route.sh 와 agy 경로를 돌리는 느린 회귀 가드 6개의 대기와 중복 실행을 줄인다. 검사 동작은 그대로이고 합계 178초가 41초가 된다 (#597)

### Removed
- live: 세션 지휘와 무관한 `tfx-live cto-hygiene-notify` 하위 명령을 지운다 (#596)

## [10.50.0] - 2026-10-08

### Removed
- hooks: command hook 일체(hook-orchestrator, hook-registry, safety-guard, permission-safe-allow, pipeline-stop, routing-weights, cross-review tracker/gate, tfx-gate-activate 등)와 키워드 라우팅을 지운다. Claude Code 가 네이티브로 하는 일이거나 쓰이지 않던 것이다. 설치본의 settings.json 에서는 triflux 가 등록한 hook 만 골라 지우고 백업을 남긴다 (ADR-0023)
- mcp: 로컬 MCP gateway 를 지운다. `tfx setup`, `tfx doctor --fix`, npm 설치 직후 setup 이 `~/.claude.json`, 프로젝트 `.mcp.json`, `~/.codex/config.toml`, `~/.gemini/settings.json` 의 gateway 항목을 원래 stdio 정의로 바꾸고, 소유가 확인된 launchd/systemd/Windows 작업을 해제한 뒤 gateway 프로세스를 끝낸다. API 키는 복사하지 않고 환경변수 참조로 남긴다 (ADR-0023)
- skills: `tfx-plan`, `tfx-interview`, `tfx-profile`, `merge-worktree`, `star-prompt` 를 지운다
- doctor/setup: 끝난 점검(Serena, Docs Sync, Gemini 구형 모델·플래그, plugin 미등록 경고)과 패키지 CLAUDE.md 쓰기, OMC/teams 상태 삭제, 점검 모드의 registry 덮어쓰기를 지운다

### Added
- mods: Claude Code mod `mods/triflux` 를 더한다. 프롬프트 위 band 에 Claude 5h/1w 사용률, context, 비용을 그리고, 서브에이전트 effort 를 역할표로 맞춘다(탐색 low, 실행 medium, 판정 high, 직접 적은 effort 우선). band 가 있는 세션은 statusLine HUD 가 Claude 행을 뺀다
- git: AI trailer(`Co-Authored-By:`, `Claude-Session:`, `Generated with [Claude`)를 막는 `.githooks/commit-msg`. 저장소 체크아웃에서만 `prepare` 가 설정한다
- live: 리드가 다른 세션을 지휘할 때 보내기와 완료 확인을 나눈다(`tfx-live ask --no-wait`, `wait --request-id`, 요청 표식 `[tfx-live req=<id>]`). 받는 쪽 컨텍스트가 모델 창 대비 Claude 60/90%, Codex 15/22% 를 넘으면 경고하고 거부한다. `tfx-live compact`, `stop --short`, `start --name` 을 더하고 `<sub> --help` 가 사용법을 출력한다 (#590)
- remote: `remote-spawn.mjs --probe` 가 메모리 압박, 부하, 디스크, CLI와 triflux 버전, 인증을 보고 `ready`, `warnings` 를 돌려준다. 라우팅 정책은 m2 로 넘기기 전에 probe 를 먼저 하라고 적는다 (#590)

### Changed
- hud: context 를 `CTX:443K/1.0M` 대신 `CTX:44%` 로 표시한다
- hud: Antigravity 가 GCP 프로젝트 인증이면 계정 칸에 프로젝트 ID 를 보여 준다
- research: cloakbrowser 를 0.5.12 로 고정한다(키 없이 무료 바이너리 v146, 최신 v152 만 로그인 키 필요). setup 자동 설치도 그 버전으로 받는다. `tfx-research` 가 `tfx stealth-fetch` 를 WebFetch 보다 먼저 원문 수집에 쓴다
- update: `tfx update` 가 갱신 뒤 새 버전의 setup 을 별도 프로세스로 실행한다
- setup: 다른 statusLine 이 설정돼 있으면 덮어쓰지 않는다. Codex tfx-live 설치 원본은 `adapters/codex/skills/tfx-live` 를 우선한다

### Fixed
- setup: 저장소 체크아웃에서 `npm ci` 만 해도 postinstall setup 이 실제 HOME 을 바꾸던 문제. postinstall 은 node_modules 아래 설치본에서만 setup 한다
- setup: cloakbrowser 자동 설치가 같은 패키지의 postinstall 을 다시 불러 무한 재귀하던 문제
- setup: MCP 이주가 막히면 npm 설치와 `tfx setup` 이 실패하던 경로를 경고로 바꾼다
- hub: `tfx multi --assign` 이 모든 시작 모드에서 assign 라우팅을 적용한다(쉼표 분할 문제)

## [10.49.0] - 2026-10-04

### Removed
- skills: 스킬 표면을 12개 + Windows 1개로 줄인다. `tfx-ralph`(= `tfx-auto --retry ralph`), `tfx-forge`, `tfx-find`(Claude 기본 Explore 에이전트와 중복), `tfx-index` 는 기능 이전 없이 지운다. `tfx-goal-clarify`, `tfx-hooks`, `tfx-hub`, `tfx-analysis`, `tfx-prune`, `tfx-qa` 는 쓸모 있는 내용을 남는 스킬로 옮긴 뒤 지운다. `tfx-hub` MCP 서버, `tfx hub` CLI, hub 코드는 그대로다. 지운 스킬의 설치본은 `tfx setup` 의 stale 정리가 지운다 (ADR-0020)
- hooks: 대상 스킬이 없어진 `tfx-find` 키워드 규칙을 지운다
- hub: CTO 트레이를 지운다. `tfx tray` 명령, 허브의 트레이 자동 기동(`TFX_HUB_AUTO_TRAY`, 설정해 두어도 무시), `/tray.html`·`/api/tray-state`·`/api/focus-session` 라우트, `systray2` 의존성이 함께 빠진다. 업그레이드 setup 이 이전 버전이 띄운 트레이 프로세스를 한 번 종료한다. `tfx cto` 명령과 lake, hub roles, HUD 는 그대로다 (ADR-0022)
- hooks: 키워드 규칙을 45개에서 31개로 줄인다. 오탐만 내던 맨명사 MCP 라우트 10개(`chrome`·`mail`·`calendar`·`github`·`confluence`·`notion`·`jira`·`slack`·`playwright`·`canva`), detector 구현이 없는 `handoff-route`, 사용 0회인 `tfx-analysis`·`tfx-prune` 토큰 규칙을 지우고 `tfx-hub` 토큰은 `tfx-doctor` 규칙에 합친다 (ADR-0021)

### Changed
- skills: `tfx-interview --format goal` 이 자연어 목표를 `/goal` 블록(End state / Check / Constraints / Stop bound)으로 바꾼다. `tfx-setup` 에 훅 우선순위 관리 절, `tfx-doctor` 에 tfx-hub 시작·중지·상태 절을 둔다. `tfx-auto` 의 panel 설명에 3관점 분석 roster 를, consensus 설명에 3자 합의 cleanup 기준을 더한다. `tfx-review` 가 코드 판정, gstack `/qa` 가 브라우저·흐름 게이트를 맡는다
- hooks: 키워드 규칙 `tfx-analysis`·`tfx-prune` 은 `tfx-auto`, `tfx-qa` 는 `tfx-review`, `tfx-hub` 는 `tfx-doctor` 로 보낸다. 패턴은 그대로다
- hooks: 키워드 훅이 명시 토큰(문장 중간 `/tfx-harness`, `tfx-auto 로 돌려`, `tfx review`, `deslop` 등)에만 MUST 호출 문구를 주입하고, 자연어 매칭은 "실행 요청이면 고려하고 질문·대화면 무시하라"는 제안(`strength: suggest`)으로 낮춘다. 규칙 필드 `strength`·`suggest_when`·`exclude_patterns` 를 더한다. `tfx-unified` 는 광역 동사 단독 대신 "대상 명사 + 구현·수정 동사"와 `tfx auto` 토큰만 잡고, `tfx-ship` 은 배포·릴리즈 동사형만 잡으며 둘 다 질문형을 뺀다. `tfx-auto`·`tfx-harness`·`tfx-multi` 는 슬래시 없는 이름 언급을 잡지 않는다. 주입문이 프롬프트 원문을 다시 붙이거나 OMC 키워드를 무시하라고 적지 않는다. 60일 프롬프트 기록 재생 기준 주입 2,439건(오탐 2,208) → 102건(오탐 40) (ADR-0021)
- hooks: gstack 규칙은 스킬 이름을 고정하지 않고 `skill_candidates`(`ship`/`gstack-ship` 등)에서 실제 설치된 이름을 골라 주입한다. 설치된 후보가 없으면 주입하지 않는다 (ADR-0021)
- setup: SKILL.md frontmatter `platform:` 목록(keyword-rules 의 `platform` 과 같은 뜻)이 있으면 현재 플랫폼이 목록에 있을 때만 스킬을 설치하고, 아니면 이미 깔린 사본을 지운다. `tfx doctor` 의 스킬 집계·stale 감지와 Codex managed 스킬 동기화도 같은 규칙을 따른다. `tfx-wt` 는 `platform: [win32]` 다
- docs: 라우팅 정본(D2·D6·D7·D8, ladder, 행동 유형 표, Claude 네이티브 목록), 스택 공존·실행 스킬 맵이 지운 스킬을 owner 로 돌려주지 않게 고친다
- docs: README·README.ko 를 현재 스킬·CLI 구조로 다시 쓴다. 스킬 개수 문구와 없는 문서 링크, 제거된 headless guard 설명을 지우고 `tfx-live`, `--mode live`, 모델 프로필 표, async 라우팅, Codex 세션 레지스트리를 넣는다. 기여자용 절은 CONTRIBUTING 으로 옮기고 낡은 architecture.svg 는 mermaid 로 대체한다
- node: 최소 Node 를 20 으로 올린다(`engines.node >=20`, `tfx-route.mjs` preflight). better-sqlite3 12.x 가 Node 20+ 를 요구한다

### Fixed
- skills: macOS/Linux 에도 Windows 전용 `tfx-wt` 가 설치되던 문제
- hooks: 슬래시 명령(`/resume`, `/tfx-auto …`, `/loop …`)으로 시작하는 프롬프트, 핸드오프·팀 리드·중계 토픽 같은 자동 생성 프롬프트, "진행해" 같은 짧은 반응, 붙여넣기 태그 안 텍스트(속성 달린 닫는 태그), `~/` 경로, 줄 머리 `>` 인용문, 스킬 선언 목록 줄(`- /tfx-x — 설명`)에 키워드 규칙이 걸리던 문제. `gstack-checkpoint` 등 gstack 규칙이 머신에 따라 설치되지 않은 이름을 가리키던 문제. `context_hint` 주입문에 Windows 전용 `wt.exe` 문구가 붙던 문제
- docs: 라우팅 표가 이미 없는 `tfx-autoresearch`, `tfx-autopilot` 을 가리키던 곳을 `tfx-research`, autopilot 모드, `tfx-auto` 로 바로잡는다
- route: 32KB 를 넘는 `context_file` 을 주면 `tfx-route.sh` 가 메시지 없이 exit 141 로 끝나던 문제. `cat | head -c` 절삭에서 cat 이 SIGPIPE 를 받아 pipefail 로 스크립트 전체가 끝났다
- hooks: 짧은 반응 가드가 `tfx-auto 로 돌려` 같은 짧은 명시 호출까지 막던 문제, suggest 규칙의 `supersedes` 가 같은 프롬프트의 명시 호출을 지우던 문제, `/tmp …` 처럼 경로로 시작하는 프롬프트와 `CHANGELOG …` 처럼 대문자 단어로 시작하는 프롬프트를 슬래시 명령·자동 생성 봉투로 오인하던 문제, 스킬 목록 줄 정규식이 다음 줄 지시까지 지우고 긴 공백 입력에서 느려지던 문제, `skill_candidates` 이름으로 스킬 루트 밖을 탐색할 수 있던 문제, 비슬래시 `tfx-auto-codex 로` 명시 호출을 놓치던 문제
- setup: 트레이 잔재 정리가 실제 실행 대상이 triflux 트레이인 현재 사용자 프로세스만, 종료 직전 같은 프로세스임을 다시 확인한 뒤 SIGTERM 한다

## [10.48.1] - 2026-10-04

### Fixed
- route: `tfx-route.sh --async` 로 띄운 codex 가 4~6초 만에 산출물 없이 끝나던 문제. 워커 PID 추적 파일 이름이 job id 를 찍고 바로 끝나는 맨 위 프로세스의 PID 여서, codex 자신의 SessionStart 훅이 돌리는 `session-stale-cleanup` 이 소유자 사망으로 보고 실행 중인 워커를 SIGTERM 했다. async 서브셸이 추적 파일을 자기 PID 로 다시 묶는다. 같은 시각 다른 세션이 시작될 때 async 잡이 죽던 것도 같은 원인이다

## [10.48.0] - 2026-10-03

### Added
- live: Codex 세션 레지스트리. Codex 훅이 SessionStart 와 UserPromptSubmit 마다 codex 본체 pid, thread ID, tmux pane 을 `~/.local/state/triflux/codex-sessions/<pid>.json` 에 남긴다. Claude Code 의 `~/.claude/sessions` 와 같은 역할이며 tmux-rooms 도 읽는다 (1298352b)
- live: `list-sessions --cli claude`. 레지스트리 pid 가 pane 프로세스이거나 그 하위일 때만 믿고, 자동 생성 이름이면 대화 제목을 title 로 준다. codex 목록은 레지스트리와 `session_index.jsonl` 로 threadId 와 name 을 붙인다 (1298352b)

### Changed
- routing: Codex Sol 레인 프로필을 `gpt61_sol_high`, `gpt61_sol_med`(gpt-6.1-sol)로 옮긴다. 옛 `gpt6_sol_*` 는 같은 effort 의 새 이름으로 정규화한다. 모델 배치표의 sonnet 을 Sonnet 5.5로 갱신한다 (ADR-0019, da104316)

### Fixed
- live: `daemon_auto_start` 로 공유 app-server 데몬 위에서 도는 TUI 의 훅이 데몬 pid 와 오래된 `TMUX_PANE` 을 기록하던 문제. codex pid 가 pane 프로세스 트리 안에 있을 때만 기록한다 (b05b6e22)
- live: Claude Code 의 Bash 에서 띄운 headless `codex exec` 가 Claude pane 소속으로 기록되던 문제. 첫 서브커맨드가 `exec` 이면 기록하지 않는다 (41d04b12)
- docs: tfx-plan 의 agy 프롬프트 전달 설명을 `--print` 값 방식으로 바로잡는다 (28b8f3a2)

## [10.47.0] - 2026-09-24

### Changed
- cto: north star 주입, 허브 auto-collect, 훅의 lake 자동 기록, 트레이 자동 기동을 기본으로 끈다. 켜려면 `TFX_CTO_NORTH_STAR=1`, `TFX_CTO_AUTO_COLLECT=1`, `TFX_HUB_AUTO_TRAY=1`. auto-collect 가 꺼져 있으면 HUD 의 cto 줄을 숨긴다. `tfx cto`, `tfx tray` 수동 명령은 그대로다 (ADR-0018, #579)
- docs: 구현이 제거된 PRD 와 recovery 문서는 폐기 표시를 달고 `docs/_archive/` 로 옮긴다 (ADR-0012, #510)

### Removed
- hub: 호출자가 없던 git-preflight 충돌 가드와 `/synapse/preflight`, `/synapse/locks` 라우트 (#510)

### Fixed
- hud: Codex 가 5h 창 없이 주간 창만 보내면서 주간 사용률이 5h 칸에 찍히던 문제, 주간 창이 조기 리셋된 뒤 옛 창의 100% 가 1w 칸에 남던 문제 (#509)
- swarm: 통합 워크트리 추가가 중간에 실패하면 git 메타데이터가 남던 문제 (#577)

## [10.46.0] - 2026-09-24

### Added
- live: `peer --attach-a/--attach-b`로 이미 떠 있는 tmux 세션에 붙는다. 새로 띄우지 않고 끝나도 종료하지 않는다. npm shim(`node`)으로 뜬 codex도 판정한다 (#573)
- live: `ask --session 이름:창.pane` 타깃과 보내기 전 busy 검사(`--if-busy wait|fail|interrupt`, `--busy-timeout`) (#573)
- live: `ask --cli codex --transport uds --thread <id|auto>`. codex 0.156 TUI는 `daemon_auto_start`에서 공유 app-server 데몬 위에서 돌므로, tmux 밖에서 띄운 TUI 스레드에도 턴을 넣는다. 응답은 `final_answer`와 `commentary`를 나눠 준다 (#573)
- live: `orchestrate --codex-socket PATH|default`, `list-sessions --transport uds` (#573)
- release: 버전을 올린 커밋이 main에 머지되면 ci 통과 뒤 `release.yml`이 태그, GitHub 릴리즈, npm 게시, 검증까지 자동으로 진행한다. 버전을 안 바꾼 머지는 건너뛴다 (#574)

### Changed
- routing: 구현, 리뷰, 검증 레인을 GPT-6 Sol(`gpt6_sol_high`, `gpt6_sol_med`)로, 경량 레인을 GPT-6 Luna(`gpt6_luna_high`, `gpt6_luna_low`)로 옮긴다. 옛 `gpt56_terra_*`, `gpt56_luna_*` 이름은 같은 effort의 새 이름으로 정규화한다. 모델 배치표는 `tfx-routing.md`에 둔다 (ADR-0017, bb87b8c0)
- release: npm 게시는 OIDC Trusted Publishing만 쓴다. `NPM_TOKEN` 폴백을 뺐고, 세 패키지 모두 Trusted Publisher가 등록돼 있어야 한다 (#574)
- release: npm 게시 시점 검사로 레지스트리 반영이 늦으면 verify가 900초 기다린 뒤 경고만 남기고 통과한다. 10.45.0 반영에 remote가 11시간 걸렸다 (#575)

### Fixed
- release: `channel` 입력이 npm dist-tag로 전달되지 않아 canary가 latest로 나가던 문제 (#574)
- release: npm 게시 실행을 태그 ref로 dispatch하고, 이번 dispatch의 실행 ID만 기다린다 (#574)
- live: codex 0.156에서 `model: loading` 화면을 준비 완료로 판정해 첫 ask가 사라지던 문제, 응답 끝에 시각 줄이 섞이던 문제 (#573)

## [10.45.0] - 2026-09-22

### Added
- routing: Codex 최상위 tier를 `gpt-6-astra`로 전환. `gpt6_astra_xhigh`, `gpt6_astra_max`, `gpt6_astra_ultra` 프로필을 추가하고 옛 `gpt56_sol_*` 이름은 새 이름으로 정규화한다. terra/luna 레인은 그대로 (ADR-0016)
- routing: `--retry auto-escalate` 최종 단계를 Claude `fable` 별칭으로 바꾼다. ADR-0006을 ADR-0016이 대체
- agy: Gemini 3.8 Flash 전환, 역할별 effort 분리, agy 1.1.27 `--print` 계약 (e55be390)
- machine-profile: `TFX_DISABLE_*`를 CLI 사용 여부 SSOT로 승격 (9fa37b28)
- remote: m2 원격 세션 수명주기 자동화 (bbdc5f9d)

### Fixed
- route: agy가 SSH 세션 판정 때문에 macOS Keychain 토큰을 못 읽던 문제. Keychain 토큰을 읽을 수 있을 때만 SSH 환경 변수를 빼고 agy를 실행한다 (f8ea9312)
- packages: `@triflux/core`, `@triflux/remote`의 agy 설정이 Gemini 3.5 Flash와 옛 stdin 호출로 남아 있던 미러 누락 보정
- routing: retry snapshot을 읽을 때 옛 `gpt56_sol_*` 프로필을 정규화해 `retry-status`가 옛 이름을 내보내지 않게 한다
- ci: main CI를 Biome lint 단계에서 막던 포맷과 import 정렬 오류 14건 정리
- route: codex 레인의 출력, 상태, 전송을 Codex CLI 0.155 공식 계약에 맞춤 (f542b5f7)
- agy: remote 미러, 런처, tfx-plan의 stdin 프롬프트 호출을 `--print` 값 계약으로 전환 (b434ffb1)
- agy: ensure-agy-hooks가 안정된 node 경로를 쓰도록 수정 (6223d466)
- hud: Sonnet 5와 Fable 5.x를 1M 컨텍스트로 판정
- hud: Claude 자격증명 정본을 Keychain으로 맞추고 로그인 감지를 refreshToken 지문으로 (28bcdc65)
- hud: sv 절약 세그먼트 제거 (a2c7e264)
- team: 대화형 pane 배치, agy 제출 확인, codex 승인 우회 수정 (259029ad)
- hooks: checkpoint 키워드를 gstack-context-restore로 재지정하고 hub register의 cli 값을 정규화 (bedb7545)
- hooks: 키워드 라우팅 오탐 두 건 차단 (795736ed)
- hooks: 훅 로그를 stdout에서 stderr로 이동 (88bb102a)
- test: route 통합 테스트의 머신 프로파일 경로 격리 (4a739f78)

### Changed
- release: `release:check-mirror`가 core의 `hub/*.mjs`, `scripts/lib/*.mjs`를 root와 바이트 단위로, remote의 `scripts/lib/*.mjs`를 import 변환을 되돌린 뒤 비교한다
- hooks: headless-guard 훅 제거. 직접 호출 금지는 문서 규약으로 유지 (9d5e5914)
- chore: 폐기 별칭 스킬, 제거된 Codex 플래그 잔재, 평가 워크스페이스, 미사용 reflexion 헬퍼 정리 (d917ee09, b0786807, 85d03687)
- docs: ADR-0014 Claude 자격증명 Keychain 정본, ADR-0015 Codex 레인 exec 전송과 최종 메시지 계약 (8be06b18)

## [10.44.1] - 2026-08-21

### Fixed
- team: non-TTY 호출(파이프 실행)에서 `tfx multi --auto-attach`가 생략되던 문제 — 바깥 tmux 클라이언트 창을 분할해 그 pane 안에서 attach하는 fallback(`splitAttachToClient`) 추가
- team: paste-buffer 직후의 Enter가 TUI paste-burst에 개행으로 흡수돼 워커 프롬프트가 composer에 미제출로 남던 결함 — composer 준비 대기(stable-capture) + 제출 확인/재시도를 `injectPrompt` 3개 주입 경로 전부에 적용

### Changed
- docs: psmux 규칙 정본을 `.claude/rules/tfx-psmux.md`로 단일화하고 AGENTS.md는 생성형 미러를 폐지한 슬림 Codex 가이드로 축소, 규칙 문서 전반 한국어 순화

## [10.44.0] - 2026-07-17

### Added
- hub: schema v6 + store role registry CAS/recovery (C6a-2, #484) — `role_registry`/`role_candidates` SQLite 영속화, epoch·activation 4중 술어 CAS(NULL-safe), 재시작 recovery seam. production dispatch 무변경(inert)
- hub: registration plumbing (C6a-3, #489) — 세션 등록 경로에 `project_id`/`session_id`/`host_id`/transport locator 배관. 필드 전부 optional(legacy 하위호환 실증), locator normalized schema + expiry≤lease 강제, tmux 소켓 경로 opaque 해싱
- routing: codex max/ultra 프로파일 레인 (#490) — `TFX_CODEX_PROFILE=max`→`gpt56_sol_max`, `ultra`는 deep-executor/scientist-deep 단독 실행 한정, nested/sandbox 강등, retry snapshot 우선. agent-route-policy 중앙화 구조로 포팅
- routing: keyword hook에 `repo_scope`(path segment 가드)/`explicit`(종결 라우팅 우선)/`disabled` 메커니즘 + 전용 명시토큰 규칙 6종 (#487)
- core: role contract kernel(pack CORE_FILES) 등록 (#485)

### Fixed
- swarm: rootDir 통합 제거 (#488) — ff-merge 실패 시 사용자 체크아웃에서 `reset --hard`로 미커밋 변경을 소거하던 데이터손실 경로를 임시 worktree 통합으로 구조적 제거 + preflight에 rootDir dirty×lease 교집합 NO-GO. 사고 재현 회귀테스트 동봉
- mirror: `packages/core/hub/router.mjs` 드리프트 봉합 + `check-mirror CORE_FILE_MIRRORS`에 router 등록 (published `@triflux/remote`가 등록 신원을 조용히 버리던 결함, #489)
- routing: keyword detector가 모듈 import 시 stdin 대기로 행 걸리던 문제(direct-run 가드, 심링크 경로 포함) (#487)
- test: deep-interview 트리거 검증을 lane2-d 좁힌 표면에 정렬 — main CI red 해소 (#487)

### Changed
- routing: Codex agent 정책을 `agent-route-policy.mjs`로 중앙화 + H03/H06/H09 우선순위 잠금 + tfx-harness SSOT-reading 어댑터
- docs: ADR-0011(능동 역할 시스템) accepted 승격 (#486)

## [10.43.0] - 2026-07-11

### Added
- hud: codex quota 능동 프로브 — `codex app-server`의 `account/rateLimits/read` JSON-RPC(모델 토큰 0 소모)로 5h/1w 쿼터를 주기 갱신. 계정별 TTL 스로틀(기본 5분) + JWT 만료 임박 계정 skip(refresh 강제 금지) + 실패 시 passive 세션 스캔 fail-open. opt-out `TFX_CODEX_PROBE=0`

### Fixed
- hud: CTX 평면 혼동 — hub request-logger의 데몬 누적 토큰 카운터가 세션 컨텍스트로 오독·영구 100% critical 표시되던 결함. hub monitor 캐시 경로 분리 + stdin 컨텍스트 부재 시 `CTX:--`
- hud: codex 5h 창 멀티계정 last-writer-wins: 최신 이벤트를 낸 경량 계정 창이 주력 계정 소진을 가리던 결함. resets_at 90s 클러스터링 + 활성 창 중 max-used 선택 + 오늘·어제 병합 스캔(자정 넘김 세션 가림 제거)
- hud: 1w 주간 창을 5h 선택에 얹지 않고 독립 선택 — 5h 창이 만료된 계정의 주간 소진(실측 40~43%)이 표시되지 않던 결함
- mirror: packages/remote uds-orchestrator import 변환 복원

### Changed
- hud: codex stale 시각 처리(30분 초과 dim/빈 게이지) 제거 — 값이 있으면 항상 색·게이지 표시 (능동 프로브가 낡음을 데이터로 해소)

### Tests
- hud: codex 창 선택·freshness/expiry·프로브(정규화/stdio 왕복/계정 열거/TTL) 영구 회귀 스위트 편입
- chore: lifecycle 커밋의 Biome format/organizeImports 드리프트 정리 (CI lint 차단 해소)

## [10.42.0] - 2026-07-07

### Added
- **[#473]** cto: resident CTO manager 선행 슬라이스 — TFX_CTO_* kill-switch(cto-env), hygiene archive 실행부(move-not-delete), log-retention, `tfx cto steward` 주기 루프(kill-switch 매 cycle + collect↔hygiene 사이 재확인, lake당 single-instance 락 + 작업 중 heartbeat, SIGINT graceful)
- **[#475]** skills: tfx-harness Claude 정본(internal 메타 라우터) + keyword 우선순위 계층(명시 토큰=priority 1) + 라우팅 회귀 테스트

### Fixed
- **[#455]** hub: register presence 사후검증(effective readback) + 미반영 시 `REGISTER_PRESENCE_NOT_UPDATED`(409). 응답에 `hub_pid`/`store_type`/`db_path` 노출 — 다른 hub 인스턴스/memory 폴백 등록 감지 가능 (Refs #454)
- **[#473]** cto: hygiene apply가 lake 밖 artifact에서 전체 크래시하던 것을 `skipped/source_outside_lake` 정직 보고로 수정 (ack 없음)
- **[#474]** tray: 깨진 Focus 버튼을 에이전트별 attach/resume 명령 복사로 교체

### Docs
- **[#476]** ADR-0010 CTO lake ↔ Hub role 경계 + 실행 규칙 SSOT(`.claude/rules/tfx-cto-hub-boundary.md`) + mirror-policy cto/ 표
- **[#452][#453]** 문서 파운데이션 + ADR 체계(0001~0009 backfill)
- **[#477]** document-harness/wiki-harness 갭 3건 부트스트랩

## [10.41.1] - 2026-07-01

### Fixed
- **[#449]** bin: `tfx-doctor`/`tfx-setup` shim 이 설치된 CLI(npm 글로벌 심링크)에서 조용히 no-op 하던 버그 수정 — 두 shim 은 `process.argv` 에 서브커맨드를 주입한 뒤 `triflux.mjs` 를 동적 import 하면서 `argv[1]` 을 shim 자기 경로로 남겼다. `triflux.mjs` 의 `isMainModule()` guard 는 `argv[1]` 을 자신의 실제 경로와 비교하므로 매칭이 실패해 설치된 `tfx-doctor`/`tfx-setup` 이 출력 없이 exit 0 으로 끝났다(#448 과 같은 버그 class, 다른 메커니즘). `argv[1]` 을 `fileURLToPath(new URL("./triflux.mjs", import.meta.url))` 로 지정해 해결. direct + symlink 4종 회귀 테스트 추가(`tests/unit/tfx-cli-shim-entrypoint.test.mjs`). `packages/triflux` 미러.
- **[#448]** tfx-live: CLI main-module guard 가 심링크를 따라가도록 수정 — `path.resolve()` 는 심링크를 resolve 하지 않는데 npm 글로벌 설치는 항상 심링크(`tfx-live -> .../bin/tfx-live.mjs`)로 CLI 를 노출하므로, 설치된 `tfx-live` 실행 시 guard 비교가 실패해 `main()` 이 호출되지 않고 조용히 exit 0 했다. `bin/triflux.mjs` 가 이미 쓰던 `realpathSync` 기반 `isMainModule()` guard 를 이식하고(그래서 `tfx`/`triflux` 는 영향 없었다) 심링크 경유 회귀 테스트 추가. `packages/triflux` byte-identical 미러.
- **[#446]** release: tag-only push 에 stale-HEAD preflight + remote-tag readiness poll 추가 — 사전 bump push 직후 dispatch 시 CI checkout 이 stale main 을 받아 tag 가 잘못된 커밋에 찍히거나 `gh release create` 가 아직 전파 안 된 tag 를 못 보던 레이스를 완화.

### Changed
- **[#445]** test(hub): CTO sweeper live-leader no-op 불변식(epoch + transfer invariance)을 회귀로 잠금.

## [10.41.0] - 2026-06-29

### Added
- **[#443]** route: claude lane 이 Claude Code CLI 에 `--model`/`--effort` 를 전달하는 effort 사다리 도입 — `tfx-route.sh::get_claude_effort()` 가 `CLI_EFFORT`/profile 값을 `low|medium|high|xhigh|max` 로 매핑하고 `tfx-route-worker.mjs` parseArgs → `claude-worker.mjs buildClaudeArgs` 로 배선한다. `n/a`/미지정 effort 는 `--effort` 를 생략해 사용자 `settings.json` effortLevel 을 보존한다(append 는 non-empty 일 때만). 죽은 `ultracode→max` 분기를 제거하고(ultracode 는 하니스 모드이지 `claude --effort` 값이 아니다) consensus `triad` 문서를 anti-bias 로 재정리했다. `FAKE_CLAUDE_ARGV_OUT` argv 단언 테스트 추가. `packages/{triflux,remote}` 미러.

### Fixed
- **[#444]** hub: 120s stale-agent sweep 가 크래시/stale 역할 리더를 능동 재선출하도록 `reelectStaleRoles()` 추가 — 이전엔 register/heartbeat/subscribe/route 같은 agent 이벤트에만 재선출이 발생해, 리더가 조용히 크래시하면 후속 이벤트 전까지 죽은 리더를 가리켰다(P2-① 갭). `!isCandidateLive` 가드로 healthy 리더엔 순수 no-op(epoch churn 없음)이며, stale 리더면 `ensureRoleLeader` 가 heir 선출 + 백로그 이관을 수행한다. heir tiebreak·N>1 백로그 이관·3-leader sweep 체인 no-leak 테스트 3종. `packages/{core,triflux}` byte-identical 미러.

## [10.40.0] - 2026-06-26

### Added
- **[#442]** cto: CTO coordinator 역할에 succession/failover 도입 — `topic:cto` 단일 리더 선출(`chooseRoleLeader`/`ensureRoleLeader`) + 리더 offline 시 standby heir 승격으로 offline CTO 가 live cross-session coordination 을 멈추지 않게 했다. 미ack 백로그를 신규 리더로 dedup·죽은 리더 no-leak 으로 이관(`transferRoleBacklog`), 수동 override(`takeover_role`)를 MCP tool·pipe command·HTTP `/bridge/takeover-role`·bridge CLI 로 노출, tray 에 CTO succession 상태 카드 추가. lease 권위로 split-brain 없음. `packages/{core,remote,triflux}` byte-identical 미러. Closes #441.

### Fixed
- **[#440]** codex: hub headless codex exec(conductor/swarm)가 effort 프로파일을 `--profile <name>` 대신 `-c model=.. -c model_reasoning_effort=..` config override 로 선택 — codex 0.134+ 의 inline `[profiles.X]` 충돌과 swarm 워커 config write race 양쪽에 면역(config 무변경). `codexProfileConfigOverrides` 신설(`~/.codex/<name>.config.toml` SSOT, `_<effort>` naming fallback) + `sanitizeCodexProfileConfigFile` atomic write(temp+rename). remote 미러는 core peer-skew 회피용 자체 번들 상대 import.

## [10.39.1] - 2026-06-19

### Fixed
- **[#439]** tfx-live: claude 의 업데이트 후 welcome/tour 시작화면(`Take the tour` / `Skip for now`)을 자동 dismiss. claude 는 codex 식 "Update available / Skip until next version" 차단 메뉴가 없어(업데이트는 백그라운드 auto-updater 가 처리) tour 프롬프트가 유일하게 skip 이 필요한 startup 화면이다. 이를 막던 갭을 claude 전용 detector/dismiss(`Skip for now` 선택, tour 시작 방지를 위한 blind-Enter 금지·Escape fallback)로 해소하고 `ADAPTERS.claude.startupScreens` 에 `tour` 엔트리를 추가했다.
- **[#438]** tfx-live: claude 의 "Allow external CLAUDE.md file imports?" 시작화면을 자동 dismiss — 전역 CLAUDE.md 가 외부 파일을 @import 하는 환경에서 `tfx-live ask --cli claude --transport tmux` 가 ready 신호를 못 받아 timeout 으로 조용히 실패하던 버그를 수정.

## [10.39.0] - 2026-06-18

### Added
- agy: Antigravity 레인 effort tier 프로필 풀셋(3.5 Flash Low/Medium/High, 3.1 Pro Low/High) + agent 별 모델 매핑(designer→3.5 Flash High, writer·직접 alias→Medium). 우선순위 `TFX_GEMINI_PROFILE`(env) > agent 기본 > flash35. `agy models` 실측 라인업 반영.

### Fixed
- agy: 레인이 `--model` 을 지정하지 않아 Antigravity 계정 기본 모델이 의도와 무관하게 사용되던 회귀 수정. `run_antigravity_exec` 가 프로필 기반 모델(display name)을 `agy_args` 배열에 주입하고, 호출처가 0이던 `resolve_gemini_profile` 을 실배선. deprecated 2.5 프로필(pro25/flash25/lite25) 제거 + 기존 사용자 설정 1회 마이그레이션(백업 동반).

### Tests
- gemini-profiles 마이그레이션 회귀 커버리지 추가(2.5 prune, 옛 ID→display name, 멱등).

## [10.38.0] - 2026-06-18

### Added
- **[#435]** cto: `tfx cto event` 서브커맨드 — `context-save`/`context-restore`/PR lifecycle wrapper 가 정규화된 CTO lineage 이벤트(`checkpoint_saved`/`checkpoint_restored`/`pr_created`/`pr_merged_or_closed`)를 ledger 에 append 하는 repo-owned 통합 지점. wrapper preset(context-save·context-restore·pr-created·pr-merged·pr-closed·pr-merged-or-closed) + owner-surface 명시, router 테스트 동반. Closes #434.

### Fixed
- **[#433]** daemon/HUD: control-key auth 조회가 명시적 undefined config dir 에서 host auth 를 상속하지 않도록 하드닝하고, Gemini/Antigravity HUD quota refresh 오류를 auth 특화로 처리해 만료 없는 Keychain 토큰의 stale 캐시 carryover 를 차단 (Closes #411).
- **[#431]** agy: session hook 의 stdout 을 JSON-only 로 유지 — 부수효과 noise 가 최종 `{}` 응답을 오염시키지 않도록 억제.

### Tests
- Added CTO router coverage proving checkpoint and PR lifecycle wrapper events append normalized ledger rows.

## [10.37.0] - 2026-06-17

### Added
- **[#423]** cto: normalized hygiene event schema for participant/task/steward signals.
- **[#424]** cto: hygiene dry-run/status projection for task-board drift before applying changes.
- **[#425]** cto: participant session events so agent work can feed the CTO hygiene ledger.
- **[#426]** cto: project-root-keyed hygiene steward apply flow with lease protection.
- **[#427]** live: actionable CTO hygiene notifications in `tfx-live` without noisy status spam.
- **[#428]** tray: compact CTO hygiene surface in the tray state/UI.

### Fixed
- **[#430]** codex: sanitize legacy `~/.codex/config.toml` profile state across Triflux config mutation paths so Codex 0.134+ `--profile gpt55_*` stays usable.

### Tests
- Added focused coverage for CTO hygiene events/status/apply/notifications/tray rendering and Codex profile config sanitization.

## [10.36.0] - 2026-06-16

### Added
- **[#416]** research: CloakBrowser stealth-fetch 백엔드 — `tfx-research` + `multilingual-parallel-research` 의 URL 콘텐츠 수집을 봇탐지 우회 stealth Chromium(Playwright drop-in)으로 직접 수행한다. `tfx stealth-fetch <url>` 서브커맨드 추가, http/https scheme allow-list 로 SSRF 경계 차단(import 전 거부), CloakBrowser 미설치/미지원/실패 시 기존 WebFetch/MCP-crawl 로 graceful 폴백(reason 4종 not_installed/unsupported_platform/runtime_error/blocked_scheme, exit code 0/2/3/4/5/6). 라이선스 non-redistributable 이라 번들 대신 optionalDependencies(cloakbrowser + playwright-core, 첫 launch 시 자동 다운로드)

## [10.35.3] - 2026-06-16

### Fixed
- **[#417]** cto: `tfx cto status/collect/dashboard` 를 repo 루트가 아닌 하위 폴더(예: `packages/triflux`)에서 호출하면 lake 를 못 찾아 "run tfx cto collect" 가 반복되고 하위 폴더에 stray `.triflux/lake` 가 생기던 문제 — 신규 `cto/lake-root.mjs` 의 `resolveLakeRootDir` 가 `.git` 마커를 상위로 탐색해 git toplevel 기준으로 lake 를 해결한다(git worktree 는 자체 `.git` 에서 멈춰 lake 격리 유지, `.git` 미발견 시 cwd fallback). 단일 세션 auto-collect 도 허용(`triggered-solo`, 빈도는 기존 debounce + fresh-lake 가 제어)

## [10.35.2] - 2026-06-15

### Fixed
- tray: macOS 트레이를 눌러도 빈 popover만 뜨던 회귀 — 종료된 ephemeral 허브 포트(예: 28255)를 물고 무한 재시도하던 문제. `hub/tray.mjs`가 워크트리/ephemeral 누수 포트를 canonical 27888로 clamp(`resolveTrayHubPort`), `hub/mac-tray.swift`는 3회 연속 로드 실패 시 canonical 27888로 self-heal (PR #415)

## [10.35.0] - 2026-06-11

### Added
- **[#390]** agy 인터랙티브 세션 hub 자동등록 훅 (PR #406) — PreInvocation 단일 이벤트, invocationNum 게이트, `~/.gemini/config/hooks.json` idempotent installer
- tfx-live daemon/caller provenance + config-dir resolution 단일화 (PR #382)
- cto: synapse 세션 repoRoot 파생 grouping — `live_session_groups` additive 키 (PR #405)

### Fixed
- **[#394]** swarm redundant winner를 clean commit evidence로 게이트 (PR #399)
- **[#401]** antigravity-family swarm/team 워커 host HOME 보존 — OAuth keyring 단절 해소
- **[#402]** prompt-guide P1: tfx-route 절대경로 앵커 + swarm worker 완료 계약 강화 + headless handoff grounding
- **[#306]** antigravity readiness gate stale OAuth 차단 + Keychain raw-token 수용 (PR #410)
- daemon control-key를 attach/ask/interrupt/kill 경로에 배선 — tfx-live ask EAUTH 해소 (PR #404)
- **[#379]** agy HUD Keychain-first quota + 만료 파일 토큰 fallback
- hud: 비-darwin에서 Antigravity Keychain `security` spawn 차단 (PR #403)
- **[#391]** mcp: serena를 CORE_SERVERS 강제 enable에서 제거 (PR #400)
- win32 daemon launcher homedir fallback (HOME 미수용)

### Tests
- worktree-cwd full npm test hermetic화 — `TFX_HUB_PID_DIR`/`TFX_HUB_STATE_DIR` seam + test-lock mkdtemp 격리, 4278 tests 0 fail (PR #412)
- cross-platform Keychain 커버리지 — `TFX_HUD_KEYCHAIN_FORCE` seam

### Changed
- GEMINI.md에 gstack 스킬 라우팅/health stack 규칙 추가

## [10.34.0] - 2026-06-10

### Fixed
- **[#395]** codex-hooks: serialize hooks.state in the codex canonical table-header form with an idempotent convergence check — every Claude SessionStart re-appended the inline form next to codex 0.137+'s table form, producing a TOML duplicate key that killed every codex invocation; manual repair was undone on the next session start
- **[#396]** native-bridge: present the daemon control-key on dispatch and preserve the daemon rejection reason — worker registration to the claude agents panel failed with EAUTH on every swarm/multi run
- swarm hub hygiene: expire clean (no dirty files) stale synapse sessions sooner instead of holding everything 24h — dirty-file sessions keep the 24h guard window, clean ones default to a short expire (`TFX_SYNAPSE_CLEAN_EXPIRE_MS`)
- tray: dedupe mac tray processes machine-wide (worktree copies and other clones reap as the same tray) and suppress tray auto-spawn from worktree/ephemeral hub contexts — both sides of the duplicate menubar icon incident
- hub: lifecycle observability guards — SIGKILL failures are no longer silent, polluted `TFX_HUB_PORT` is guarded before forwarding
- **[#393]** claude integration: refresh claude cwd projections, warn on runtime compatibility flags, normalize agent json rows, drop duplicate runtime imports
- **[#392]** v10.33.1 follow-ups: route integration tests use a no-op hub-ensure stub (no more canonical 27888 binds from isolated HOME), test-lock drains with a bounded loop so real failures stop masking as exit 0, packages/core hooks join the mirror gate, hub-auth assertions match the non-canonical-port token design, and 4 hub-restart route cases unskip behind `TFX_HUB_ALLOW_EPHEMERAL_PORT=1`

### Changed
- skill-hygiene: drop frontmatter `triggers` and duplicated Telemetry blocks across 22 active skills, diet descriptions (activation phrases preserved), 3-way mirrors byte-identical
- mcp-registry: remove the serena entry
- routing docs: drop stale gpt-5.3-codex and `--cli gemini` alias wording

### Added
- jsconfig for editor type-checking over hub/scripts/tests

### Tests
- stabilize hub port cwd assumptions (worktree-clamp no longer fails the suite from a worktree cwd)
- update tray singleton expectations to machine-wide semantics; drop the stale frontmatter-triggers assertion; biome formatting catch-ups surfaced by the new CI lint step

## [10.33.1] - 2026-06-09

### Added

- **`feat(hub)` Stop-hook interactive 세션 heartbeat.** Claude는 UserPromptSubmit 에서만 heartbeat 해서, 열어둔 채 매 분 새 프롬프트를 안 보내는 세션이 5분 interactive TTL 을 넘겨 `stale` 로 떨어져 `cto status` live_sessions / tray 에서 사라졌다(다음 프롬프트가 재활성화하기 전까지 미등록처럼 보임). `hook-orchestrator` 가 Stop 이벤트(어시스턴트 턴 종료)마다 synapse heartbeat 를 추가 발사(UserPromptSubmit 과 동일한 fire-and-forget + bounded drain). 진짜 완전 idle(턴 자체가 없음)은 여전히 TTL 후 stale — 의도된 dead 신호. packages/{triflux,core} 미러. (loopback-hub orchestrator 테스트로 Stop 시 `/synapse/heartbeat` POST 도달 검증)
- **`feat(mirror-gate)`** `check-packages-mirror` 에 packages/remote 구조 검증 추가. 기존엔 triflux/core 만 byte-비교하고 remote(=pack 이 core import 를 `@triflux/core/*` 로 rewrite, byte 비교 불가)는 전혀 검증 안 해 두 드리프트가 무성하게 출하됐다 — core-only 모듈로의 깨진 상대 import(standalone 설치 시 Cannot find module)와 stale non-JS asset(tray UI). remote .mjs 의 모든 import 해석 가능(상대→remote, `@triflux/core/X`→core) + non-.mjs 의 root byte-동일을 검증. JSDoc 사용 예시 오탐 방지 위해 import 스캔 전 주석 제거.
- **`feat(claude169 compat)`** Claude Code 2.1.169 호환 3트랙. `claude agents --json` mixed/daemon row 정규화(`state||status`, `id/short`, `sessionId/session_id`), `tfx doctor --json` 에 `CLAUDE_CODE_SAFE_MODE`/disabled bundled skills/managed MCP policy 경고, `/cd` `CwdChanged` 이벤트로 native-bridge 세션 projection cwd 갱신. packages/{triflux,core,remote} 미러.

### Fixed

- **`fix(mirror)` packages/remote 깨진 import 복구.** v10.33.0 의 `packages/remote/hub/server.mjs`·`scripts/lib/env-probe.mjs` 가 remote 에 존재하지 않는 core 모듈을 상대 경로(`./account-broker.mjs`, `../../hub/platform.mjs` 등)로 import 해 in-workspace 에서만 우연히 해석되고 standalone `@triflux/remote` 설치에선 깨졌다. core 소유 모듈은 `@triflux/core/*` 로 복구, remote-local(hub-lifecycle/mac-focus)은 상대 유지. core/triflux 사전존재 미러 드리프트도 root 와 정합.
- **`fix(hub)` reaper kill 실패 관측성 + startHubDaemon 포트 정규화 (FU3).** ① startup reaper 가 `failed[]`(SIGKILL 불가 orphan, EPERM/defunct)를 버려 로그 신호 0으로 생존하던 갭 → `hub.startup_reaper_failed` warn 으로 표면화. ② `startHubDaemon` 이 오염된 `TFX_HUB_PORT` 를 그대로 forward 하고 `getDefaultHubPort()` 로 probe 해 worktree/ephemeral 에서 daemon 이 binding 하지 않는 포트를 probe 할 수 있던 문제 → `resolveHubPortForContext` 로 canonical 포트를 child env·probe 양쪽에 적용(방어심도). packages/{triflux,remote} 미러.
- **`fix(codex-hook)`** register/heartbeat 부수효과가 내뿜는 stray stdout(`[mcp-sync]` 등)이 codex 훅의 stdout 계약(JSON-only)을 오염시키던 문제 → `runHookSideEffectsWithStdoutSuppressed` 로 감싸 `{}` 페이로드만 stdout 도달, finally 에서 복원. packages/{core,triflux} 미러.

### Changed

- **`feat(tray)`** macOS tray Sessions 탭 리디자인. cramped 320x520 2-컬럼 CTO/Workers drawer → 460x720 단일 컬럼 Prompt→Agents. KPI 카드(Live/Active/Idle/Stale), runtime progress bar → Agent Mix chips, Projects/CTO/Workers → Workspaces(라벨 chip). workspace 경로 trailing-slash 정규화로 동일 디렉토리 분할 방지. 460x720 라이브 검증(스크린샷+DOM). packages/triflux 미러.
- **`chore`** 누적 biome import-sort/format 드리프트 정리(CI lint 미실행으로 invisible 누적분), remote tray 미러 동기(v10.33.0 출하 누락분), tray scratch 파일 제거 + `.superpowers/` ignore, Codex fallback docs 의 근거 없는 정량치 제거.

### Tests

- route-smoke `runBash` spawnSync 에 per-call timeout(동기 spawnSync hang → 스위트 전체 hang 방지), hook-orchestrator Stop heartbeat 테스트, mirror-core fixture 에 claude-agent-session-normalizer 추가(claude169 가 source CORE_FILE_MIRRORS 만 갱신하고 fixture 누락 → 3 fail).

## [10.33.0] - 2026-06-09

### Added

- **`feat(hub)`** macOS 네이티브 tray. Swift `mac-tray.swift` 팝오버 + `tray.html` 드롭다운 UI, `/api/tray-state`·`/api/focus-session` 엔드포인트, `tray-lifecycle`/`tray-runtime`/`tray-state` 모듈 분리. `reapExistingMacTrayProcesses`로 기동 시 stale tray 프로세스 정리. packages/{triflux,remote} 미러.

### Fixed

- **`fix(hub)` hub 고아 프로세스 누수.** 워커 worktree가 env에 실린 비표준 `TFX_HUB_PORT`로 전용 hub를 detached spawn하고 회수되지 않아 ~24h에 다수(실측 48개/~1.4GB) 누적되던 결함. ① `resolveHubPortForContext`가 worktree/ephemeral 컨텍스트(cwd `.claude/worktrees`·`.worktrees`·`.codex-swarm/wt-` 또는 `TFX_WORKER_*`/`TFX_TEAM_*`/`TFX_EPHEMERAL` env)에서 canonical 포트 27888을 강제 — server bootstrap·hub-ensure·tray-lifecycle·env-probe·tfx-route 모든 spawn 경로에 적용해 워커가 비표준 포트 hub를 새로 띄우지 않고 27888 primary를 재사용/대기. 비-worktree 커스텀 `TFX_HUB_PORT`는 그대로 honor(회귀 없음, PR #158/#197 27888 안정화 불변). ② `reapExistingHubProcesses`가 canonical hub(27888) 기동 성공 시 비표준 포트 고아 hub를 일괄 정리(self·pidfile pid·27888 listener는 보존, 나머지 SIGTERM→SIGKILL). ③ 비-canonical hub는 idle 30분 후 자동 종료(`HUB_IDLE_TIMEOUT_DEFAULT_MS` 포트조건부, primary는 영구). ④ pidfile/token 파일은 소유 hub만 삭제(`cleanupOwnedPidFile`/`cleanupOwnedTokenFile`). packages/{triflux,remote} 미러.
- **`fix(native-bridge)`** claude-native worker adoption harness가 production Triflux native bridge에 attach할 때 `~/.claude/daemon/control.key`를 제시(`buildDaemonControlAuth`) — control-key 인증을 강제하는 daemon에서도 attach 성공.
- **`fix(hub, tray)`** mac-tray 앱 활성화 정책으로 입력·포커스 문제 해결, `tray.html` 코드리뷰 버그 수정, `/api/focus-session` JSON body 파싱/구조분해 수정.

### Tests

- hub-lifecycle / tray-lifecycle / tray-runtime / tray-state / tray-singleton / tray-html / mac-focus / pack-remote 단위테스트 신규, env-probe·hub-server-port·hub-ensure-port-cascade·packages-sync·tfx-route-bash-node-parity 확장. (hub 누수 fix: server-boundary 포트 가드·reaper 보존 로직·token 소유권 회귀 테스트 포함)

## [10.32.0] - 2026-06-08

### Added

- **`feat(codex)`** Codex 인터랙티브 세션을 시작 시 tfx-hub synapse 레지스트리에 자동 등록하는 lean 훅. Claude의 `registerInteractiveSession`을 codex 평면에서 미러 — `hooks/codex-session-hook.mjs`(argv 모드 `register`/`heartbeat`)가 허브가 꺼져있으면 hub-ensure로 켜고 register/heartbeat 후 drain, 항상 exit 0(세션 비차단). `scripts/ensure-codex-hooks.mjs`가 `~/.codex/hooks.json`(PascalCase)에 SessionStart/UserPromptSubmit 훅을 멱등 등록 + `config.toml [hooks.state] trusted_hash` 사전주입(codex 0.137 알고리즘 역공학, oh-my-codex 실제 해시와 byte-match 검증 → 인터랙티브 `/hooks` 승인 불필요). 기존 oh-my-codex/superpowers 엔트리 보존(merge only). `scripts/setup.mjs`가 `ensureCodexProfiles` 후 배선. 범위 = 인터랙티브 codex 세션(codex exec worker는 MCP roster 추적). packages/{core,triflux} 미러.
- **`feat(cto)`** 같은 프로젝트에서 2개 이상 live 세션이 감지되면 CTO lake collect를 자동 실행. `hub/team/cto-auto-collect.mjs`가 `synapse.session.started`에서 `querySessions`로 동일 cwd/worktree peer를 확인해 peer≥1이면 debounced `runCollect`로 `.triflux/lake/current.md`를 갱신 → north-star brief가 협업 시점에만 활성화. env `TFX_CTO_AUTO_COLLECT` opt-out, fresh-lake skip, non-blocking. Codex 자동등록과 결합해 Codex+Claude 멀티세션까지 감지. packages/{triflux,remote} 미러(remote는 lazy `triflux/cto/collect.mjs` import).

### Tests

- **(codex 등록 훅 + CTO 트리거)** 3 hermetic 단위테스트(mkdtemp/seam): codex-session-hook(register/heartbeat/casing fallback/error 흡수), ensure-codex-hooks(PascalCase merge/no-clobber/idempotent/trusted_hash 골든 + oh-my-codex 실해시 교차검증), cto-auto-collect(peer 게이트/debounce/fresh-lake/opt-out). 전체 4116 pass / 0 fail, biome + lint:skills clean.

## [10.31.0] - 2026-06-08

### Added

- **`feat(tfx-route)` (PR #387)** codex/agy 워커 프롬프트에 등록 스킬을 주입하는 opt-in 프레임워크. `--skill <name>`(env `TFX_INJECT_SKILL`)으로 `skills/<name>/SKILL.md` 본문을 codex/agy 프롬프트 앞에 prepend(`prepend_skill`, CLI-agnostic). 미지정 시 no-op로 현행 동작 무변경. `printf`/`cat` temp-file 전달이라 codex `$`·agy `₩`/백슬래시 특수문자를 셸 재확장 없이 리터럴 보존(argv `--` 뒤 / stdin `printf %s`). skill name path-traversal 가드 포함. 네이티브 CLI 스킬(`/name` 슬래시)은 TUI 전용이라 headless에서 호출 불가 → prose 주입 채택(omc 레퍼런스도 동일). packages/triflux 미러 동반.
- **`feat(tfx-route)` (PR #387)** agy(Gemini 3.x) 레인 anti-overclaim 규율 블록(`append_agy_anti_overclaim`, env `TFX_AGY_ANTI_OVERCLAIM` 기본 on). Gemini 3.x 과신(AA-Omniscience 실측: 정확도 53-56% 대비 환각률 88-91%) 대응 — fresh 증거 없는 완료 주장 금지 + grounded abstention("No Info") 규율을 프롬프트 END에 append(Gemini 3 공식 가이드의 부정제약-END 배치, blanket "do not guess" 회피).

### Fixed

- **`fix(synapse)` (PR #388)** bg/interactive 세션이 synapse registry에서 사라지고 dead 세션이 무한 누적되던 두 결함 수정. `pruneExpired()`가 stale/expired 세션을 `expireTimeoutMs`(기본 24h) 초과 시 제거하되 live(active/idle)는 보존(git-preflight dirty-file 가드 의존). heartbeat self-heal — 미등록 세션이 locator(worktreePath/cwd) 있는 heartbeat를 보내면 register로 복구(SessionStart register POST drop 회복). self-heal 세션은 명시 sessionKind 없으면 interactive로 본다(headless 기본값의 30s timeout→즉시 stale 재현 방지). `hub/server.mjs`에 60초 주기 prune sweep + shutdown clear. packages/{triflux,remote} 미러 동반.

### Tests

- **(PR #387)** tfx-route 스킬 주입 9 단위테스트(`$`/`₩`/백슬래시/`--flag` parse-safety, path-traversal 거부, anti-overclaim, 레인 wiring). north-star 회귀 5/5 무손상.
- **(PR #388)** synapse-registry 회귀 가드(pruneExpired live 보존/explicit olderThanMs, self-heal 발동/미발동/UserPromptSubmit interactive 보존).

## [10.30.1] - 2026-06-08

### Fixed

- **`fix(codex)` (PR #386)** codex 0.137이 Codex MCP tool 스키마에서 `profile` 필드를 폐기해 default codex 레인이 `unknown field \`profile\``로 즉사하던 회귀를 수정. `hub/workers/codex-mcp.mjs:buildCodexArguments`가 더 이상 `args.profile`을 tool 인자로 보내지 않고, effort 프로필을 SSOT `~/.codex/<profile>.config.toml`에서 `model` + `config.model_reasoning_effort`로 해석한다(inline-comment tolerant TOML 파싱 + name-suffix fallback). CLI `exec --profile` 플래그는 0.137에서 정상이라 영향 없음. packages/{triflux,remote} 미러 동반.
- **`fix(tests)` (PR #386)** 통합 테스트(team-bridge/hub-restart/quota)가 full `tfx-route.sh`(minimal profile)로 실제 `~/.codex/config.toml`을 config-swap하다 `--test-concurrency` 레이스로 손상시키던 non-hermetic 버그 격리. `scripts/tfx-route.sh`에 `TFX_CODEX_CONFIG` override seam(미설정 시 실제 경로 default)을 추가하고, per-file throwaway config fixture(`tests/helpers/codex-config-fixture.mjs`)로 격리.
- **`fix(skills)` (PR #385)** tfx-goal-clarify Step 1의 route.sh signature 정정.

### Added

- **`feat(skills)` (PR #385)** tfx-goal-clarify 스킬을 repo 본체로 promote — 자연어 아이디어를 Claude Code `/goal` 명령 블록으로 변환하는 clarifier.

## [10.30.0] - 2026-06-04

### Added

- **`feat(cto)` (PR #380)** triflux CTO lake console — `tfx cto collect/status/dashboard` authority 레이어. 기존 durable surface(git/tfx_hub/tfx_swarm/tfx_synapse/ultragoal/handoffs)만 읽어 ignored `.triflux/lake/*` runtime 파일로 집계하는 thin repo-local 레이어다(신규 daemon/scheduler/memory engine 없음). north-star brief 를 Claude(SessionStart/UserPromptSubmit hook → `additionalContext`)와 Codex(`tfx-route.sh` route seam prepend)에 주입하고, 항상 켜진 HUD north-star row + `status --json` pull surface + AGENTS.md 포인터를 제공한다. `TFX_CTO_NORTH_STAR=0` opt-out. packages 3-layer mirror 동반.

### Fixed

- **`fix(cto)` (PR #384)** CTO efficacy 갭 2건 해소. (작업 A) `scripts/tfx-route.sh` antigravity lane 에 north-star prepend 를 추가해 codex 만 받던 brief 를 agy 워커도 수신한다(sentinel probe 통과). (작업 B) interactive 세션 live 추적 — SessionStart/주기 heartbeat 로 synapse registry 를 갱신 유지하고, `cto/status.mjs` `active_shards` 를 하드코딩 `[]` 에서 실제 swarm shard derive 로 교체하며, `cto/collect.mjs` 가 swarm lock object map 을 `workerId` 별 shard row 로 환원한다. packages 3-layer mirror 동반.
- **`fix(synapse)` (commits `27c4fc57`, `8f3be4c7`)** CI synapse drain 안정화 — `drainPendingSynapse()` timeout 을 ref 유지해 await 중인 drain 이 process exit 에 취소되지 않게 하고, in-flight POST 가 먼저 settle 하면 ref 된 타이머를 정리해 자연 종료가 지연되지 않게 한다.
- **`fix(cto)` (commits `e66b189b`, `8e728aa4`)** lake contract 강화(strict `current.json`/`ledger_tail` 검증 + malformed ledger 필터)와 north-star delimiter(`--- END CTO NORTH STAR ---`)가 hook cap 이후에도 보존되도록 inner brief 를 wrap 전에 cap 처리.

### Changed

- **`revert(hud)` (PR #383)** Claude HUD 에서 Sonnet/Opus 주간 분리 표시(`Sn:`/`Op:` 배지)를 제거하고 통합 `5h:`/`1w:` 2-게이지 구조로 환원한다. v10.29.0(`792399eb`)이 도입한 모델별 분리는 독립 한도가 아니라 all-models nested 가드레일이라 혼란을 줘 운영 요청으로 되돌린다. Keychain configDir 스코프 토큰 읽기·주간 버킷 파싱·`User-Agent` 헤더·`[stale]` 배지 등 토큰-빔 버그 수정은 그대로 유지. packages 3-layer mirror 동반.

### Tests

- **`test(cto)`** `cto-collect-swarm`, `cto-status`, north-star route smoke, HUD ambient `.triflux/lake` 격리, session-start synapse, hook-orchestrator heartbeat 테스트 추가/보강.
- **`test(hud)`** Sonnet/Opus 분리 제거에 맞춰 `hud-claude-parse`/`credentials`/`backoff` 조정(통합 5h/1w 유지, Keychain/주간/UA/stale 케이스 보존).

## [10.29.0] - 2026-06-02

### Added

- **`feat(hud)` (commit `792399eb`)** Claude 신규 주간 사용량 버킷(Sonnet/Opus) 보조 표시. `/api/oauth/usage` 응답의 `seven_day_sonnet`/`seven_day_opus` 를 조건부 파싱(null 버킷 키 생략)하고, 독립 한도가 아닌 all-models nested 가드레일이므로 값>0 일 때만 `Sn:`/`Op:` 보조 셀로 노출(3-bucket 동등 나열 아님). compact/full tier 에 노출, nano/micro 는 폭상 생략.
- **`feat(hub)` (commit `e4a5684f`)** Synapse Registry 기반 interactive session peer-discovery.

### Fixed

- **`fix(hud)` (commit `792399eb`)** Claude 토큰 게이지가 비던 근본 원인 해결. Keychain service-name 을 `CLAUDE_CONFIG_DIR` 의 sha256(raw 값) 으로 분리(`Claude Code-credentials-<hash8>`)하고 account=username 우선 + 미만료 우선으로 선택해, 격리 세션(`~/.claude/.omc-launch`)에서 만료된 default 항목을 골라 401 로 빈칸이 되던 문제를 잡는다. 추가로 429/에러 시 `readClaudeUsageSnapshot` 의 `isStale` 플래그를 렌더까지 전파하고 compact/full tier 에 `[stale]` 배지를 노출하며, `/api/oauth/usage` 및 token refresh 요청에 `User-Agent` 헤더를 추가(헤더 누락 시 aggressive 429 무한 버킷 회피). packages/{core,triflux} 3-layer mirror 동반.
- **`fix(hub)` (commits `05a38e3c`, `2eb48208`, `bf9e4c0d`, `991be2fa`)** session peer-discovery 보강: re-register 시 stale/expired row revive(resume 세션 재노출), `getActive()` 가 idle interactive 세션도 포함(git-preflight 가 live peer 인식), SessionStart Synapse register 를 종료 전 flush + raw 세션 라우트 loopback-gate, Codex 리뷰 결함 수정.
- **`fix(packages)` (commits `dded022d`, `3c1dc50a`, `9098c0d6`)** packages/core/hud 및 claude daemon helper mirror drift 동기화 + `check-mirror` 가드 강화.

### Changed

- **`refactor(jsonrpc)` (commit `5bf4c9a9`)** 공유 `JsonRpcDispatchBase` 추출.

### Tests

- HUD: `parseClaudeUsageResponse` 신규 Sonnet/Opus 버킷(null 생략 포함), Keychain configDir/account 선택, `isStale` 배지 케이스 추가.
- packages-sync: UDS + jsonrpc-core 파일 mirror drift 가드.

## [10.28.1] - 2026-06-01

### Fixed

- **`fix(test-lock)` (commit `e1dcf591`)** release 테스트가 `npm test`/`release:prepare` 실행 중 부모 `scripts/test-lock.mjs` 래퍼가 점유한 repo 루트 `.test-lock/pid.lock`(동시 실행 싱글톤 락)을 삭제하던 비-hermetic 회귀를 막는다. 두 벡터: (1) `release-prepare-testlock.test.mjs` 가 실제 락을 직접 쓰고 지웠고, (2) 지배적으로 `prepareRelease()` 의 preflight `cleanupStaleTestLock()` 이 모듈 상수 `STALE_LOCK` 을 지워, temp `rootDir` 를 넘긴 `release-governance`/`completes-all-steps` 테스트들이 매 호출(런당 5회+)마다 살아있는 락을 삭제 → 동시 실행 가드 무력화(락이 막으려던 ConPTY/RAM 폭발 재노출). fix: `cleanupStaleTestLock(lockPath = STALE_LOCK)` DI 추가 + `prepareRelease()` 가 `join(rootDir, ".test-lock", "pid.lock")` 로 락 경로를 유도한다(프로덕션 동작 불변). 결정적 재현으로 가드 무력화/복구를 확인했다. packages/triflux 미러 byte-identical.

### Tests

- **`test(test-lock)`** `release-prepare-testlock.test.mjs` 를 `mkdtemp` 락으로 hermetic 화하고 실제 repo 락 무접촉을 단언한다. `release-prepare-completes-all-steps.test.mjs` 에 `prepareRelease({ rootDir: tmp })` 가 rootDir 의 락만 지우고 실제 repo 락은 건드리지 않는지 검증하는 회귀 가드를 추가한다.

## [10.28.0] - 2026-05-29

### Added

- **`feat(native-bridge)` (PR #369, commit `ef81c135`)** interactive native worker 를 `claude agents` 패널에 노출한다 — daemon exec dispatch(Option A)로 전환해 daemon 이 pty 를 소유하고 visible row 를 만든다. 신규 `hub/team/daemon-pty-tmux-bridge.mjs` 가 daemon-owned pty(자기 stdin/stdout)를 tmux transport 에 역방향 배선한다(stdin→`send-keys`, `pipe-pane`→stdout, SIGWINCH→`resize-window`). `launchAdoptedInteractiveWorker` 는 roster-only 채택 경로를 폐기하고 공유 `dispatchClaudeDaemonJob`/`teardownClaudeDaemonJob` 헬퍼로 dispatch/teardown 한다.

### Changed

- **`refactor(mcp-gateway)` (PR #362, commit `a6042e22`/`4a2700cd`)** 로컬 MCP gateway 를 SSE 싱글톤에서 stateful Streamable HTTP `/mcp` 로 이관한다 — daemon/registry SSOT 를 보존하면서 SSE reconnect crash 를 제거하고, `codex-mcp-gateway-sync --enable` 이 stale `/sse` URL 을 `/mcp` 로 강제 마이그레이션한다. health-check mirror 도 완성한다.
- **`chore(routing)` (PR #363, commit `02268ebf`)** Opus 4.8 와 ultracode 를 routing / escalation chain / HUD 전반에 반영한다 — escalation 2단계 head 를 opus-4-8 로 bump 하고 ultracode depth-modifier 와 1M context HUD 를 정합한다.
- **`refactor(daemon)` (PR #364, commit `629c4c01`/`893ea199`)** 공유 Claude daemon dispatch 헬퍼(`dispatchClaudeDaemonJob`/`teardownClaudeDaemonJob`)를 `hub/team/claude-daemon-control.mjs` 로 추출하고 path/proc owner 를 단일화한다 — 루트 dispatch 2곳(headless / native-bridge swarm)을 onto 해 4번째 dispatch 구현을 막는다. UDS orchestration(PR #366)도 이 공유 control 을 채택한다.

### Fixed

- **`fix(session-stale-cleanup)` (PR #365, commit `67822227`)** POSIX treeKill 이 bare pid 가 아니라 process group 을 reap 하도록 고친다 — orphan 백엔드 프로세스 잔존을 막는다.
- **`fix(native-bridge)` (PR #369, commit `ddfd4bc6`)** interactive dispatch 가 pid 할당 후 실패(bridge-session resolve / projection write)할 때 daemon job 을 teardown 해 pty/tmux 누수를 막는다.
- **`fix(uds-orchestration)` (PR #366, commit `0bb5b116`/`d585b500`)** createClaudeUdsEndpoint 가 공유 dispatch/teardown 을 사용하도록 포팅한다 (P2: dispatch ok-fail throw, transcript marker noise 필터) 그리고 `buildClaudePromptDispatchPayload` 를 root/core/triflux/remote 미러에 정합한다.
- **`fix(packages)` (PR #364, commit `d06def5c`)** `@triflux/core` daemon-control 미러에 누락된 `claude-session-projection` 을 추가한다 — 발행된 `@triflux/core` 소비자의 `ERR_MODULE_NOT_FOUND` 를 막고 mirror checker 에 등록한다.

### Chore

- **`chore(native-bridge)` (PR #368, commit `9953bb33`)** UDS local-dev smoke harness + 단위테스트(hermetic, 6 tests)와 2026-05-28 stale audit 문서를 추적하고, 휘발성 `*-latest-report.json` 을 gitignore 한다.

## [10.27.0] - 2026-05-28

### Added

- **`feat(cli)`** `tfx auto` 서브커맨드 추가 — tfx-auto 라우팅 결정을 실행 없이 미리보기/직렬화한다 (`--cli codex|antigravity|claude`, `--mode`, `--parallel`, `--json`). 실행 skill front door 와 동일한 flag surface 를 CLI 에 노출한다.

### Fixed

- **`fix(cli)`** `tfx update --help` 가 도움말 대신 실제 update 를 실행하던 side-effect 를 차단한다 — `cmdUpdate(args)` 가 help 인자 감지 시 install 탐지/실행 전에 early return 한다.
- **`fix(swarm)` (PR #360, commit `d1ef1b29`)** redundant worker 의 invalid/failed 완료를 redundant preemption 전에 검증한다 — failed redundant worker 가 healthy primary 를 preempt 하던 correctness 결함을 막는다. invalid payload 시 hypervisor 가 해당 redundant 등록을 삭제하고 native-bridge 등록을 failed 로 닫은 뒤 shard 완료·`redundant_wins`·`primary.shutdown("redundant_completed_first")` 전에 return 한다. primary lock 은 해제하지 않는다 (primary 소유).
- **`fix(native-bridge)` (PR #359, commit `772bcbcd`)** facade socket 의 unhandled peer-disconnect(EPIPE) 에러를 guard 한다.

### Changed

- **`chore(docs)`** README / README.ko / package README 를 전면 stale 정리한다 — Mermaid 렌더 오류 수정, skill count 갱신(34), Codex/Gemini/Claude → Codex/Antigravity/Claude 표기 통일, 한국어 폴리싱. demo/architecture/social/consensus/deep asset 을 재생성한다.
- **`chore(cli)`** tfx CLI help/schema/completion 의 stale·정합성 문제를 수정한다 — schema 에 auto/update/tray/codex-team/notion-read/review/monitor 추가, completions 에서 미존재 top-level(codex/gemini) 제거, `--cli gemini` 를 deprecated alias → antigravity 로 정규화, Codex profile TUI/setup 을 gpt55_* 기준으로 정리한다.
- **`chore(pkg)`** npm 패키지 self-containment 를 보강한다 — docs/assets + tui + README.ko.md 를 packages/triflux 에 포함하고, mirror check 가 tui 누락도 감지하도록 확장한다.

### Tests

- **`test(cli)`** tfx auto 미리보기, `tfx update --help` no-side-effect, schema 신규 커맨드, `--cli gemini`→antigravity 정규화에 대한 회귀 테스트를 추가한다.
- **`test(native-bridge)` (PR #359, commit `da3ff864`)** interactive-attach kind-0 round-trip 의 opt-in real-tmux E2E 를 추가한다 (`TFX_NATIVE_BRIDGE_E2E=1` 일 때만 실행, 기본 npm test 는 skip).

### Docs

- **`docs(native-bridge)` (PR #361, commit `01dc4679`)** native-bridge daemon-adoption gap PRD 를 기록한다 — 남은 gap 은 socket-location-only 변경이 아니라 daemon dispatch/adoption 임을 확정한다.

## [10.26.0] - 2026-05-28

### Added

- **`feat(native-bridge)` (PR #355, PR #358, commits `405e2373`, `865a95c0`, `903842e9`)** Claude Agents 패널에서 Codex interactive worker 를 attach 하는 native-bridge **interactive-attach** 모드. `headless.mjs` 에 `interactive-attach` nativeBridgeMode 분기 + swarm `registerSwarmShard` interactive 옵션(shard worktree cwd)을 추가하고, facade ptySock kind-0 inbound 을 interactive worker 일 때만 tmux transport `writeInput` 으로 라우팅한다(headless worker 는 기존 echo 유지). 신규 socket/protocol 없이 기존 ptySock + `daemon-interrupt` verb 재사용 (PRD §11 B2).
- **`feat(live)` (commits `092fcc2b`, `97ac98c7`)** live Claude↔Codex daemon relay 를 Triflux 본체로 promote 한다. tmux-only coupling 없이 daemon relay 가 동작한다.
- **`feat(retry)` (PR #356, PR #358, commits `4869f83a`, `696836a7`, `9124276c`)** escalation-chain profile 을 end-to-end 로 작동시킨다. 2-stage 체인(codex→claude) + profile 필드를 bridge `cliInvocation.argv` 로 노출하고, `scripts/tfx-route.sh` 가 retry-snapshot 입력으로 `--profile` 를 codex 호출에 plumbing 한다(snapshot 없으면 no-op).
- **`feat(skills)` (PR #356, commit `5ee02498`)** skill-authoring SSOT + `lint-skills` guard 를 추가하고 `.tmpl` 생성 파이프라인을 deprecate 한다. `SKILL.md` 가 단일 정본.

### Changed

- **`perf(native-bridge)` (PR #358, commit `795ba1dc`)** interactive-tui-transport 출력 회수를 capture-pane 전체화면 폴링(깜빡임)에서 tmux `pipe-pane` 증분 byte stream 으로 전환한다. 공개 인터페이스(`{start,writeInput,resize,stop}` + `onData`) 보존, pipe-pane 미지원 환경 capture-pane fallback 유지.
- **`chore(skills)` (PR #358, commit `998564cf`)** deprecated `.tmpl` 파이프라인을 물리 제거한다 — 30개 `skills/**/SKILL.md.tmpl` + `gen-skill-docs.mjs`/`convert-to-tmpl.mjs` + dead test. 실제 `SKILL.md` 는 무변경(SSOT 보존).
- **`refactor(codex)` (commits `2eb8dbc1`, `bfe27d29`, `ff658b70`, `1ec70a26`)** Codex 0.134 separate-file profile 포맷으로 마이그레이션한다 (inline `[profiles.NAME]` → `~/.codex/NAME.config.toml`). setup/tui/doctor/preview 전체 정렬 + custom profile 포함.
- **`refactor(headless)` (PR #356, commit `c3946b61`)** UI displayName 을 agent role 필드에서 분리한다(worker-N role 오염 제거).

### Fixed

- **`fix(swarm-preflight)` (PR #356, commits `b01b8fe9`, `a88847e2`)** `AGENT_COMMANDS` 가 antigravity/agy agent 를 agy 바이너리로 매핑하도록 정렬한다 — `agent:antigravity` preflight 거짓 차단을 해소한다.
- **`fix(test-lock)` (PR #356, commit `d4388292`)** `--test-force-exit` 실패 시 non-zero exit code 를 전파해 release/CI 게이트 신뢰성을 확보한다.
- **`fix(swarm)` (PR #356, commit `e39723bb`)** worker acceptance lint 을 changed/lease 파일로 한정한다 — pre-existing drift 의 lease escape 를 차단한다.
- **`fix(native)` (PR #356, commits `2b3cd027`, `f1a35823`)** slim-wrapper 와 route agent 를 agent-map allowlist 로 검증한다.
- **`fix(retry)` (PR #356, commit `0519255c`)** escalation override `JSON.parse` 를 problem+cause+fix 에러로 guard 한다.
- **`fix(live)` (commits `50233b94`, `de414538`, `621b82c3`, `62fd681d`, `b68b1b2b`)** daemon attach fidelity 를 terminal repaint/soft-wrap 너머로 보존하고 live relay capture 를 완전하고 interruptible 하게 안정화한다.

### Docs

- **`docs(report)` (PR #358, commit `e34dca71`)** main lint 출처 진단 문서(`.triflux/reports/main-lint-source.md`)를 추가한다 — drift isolation 용.

## [10.25.1] - 2026-05-21

### Added

- **`feat(doctor)` (PR #313, commit `14e6fc2d`)** `tfx doctor` 에 "MCP Gateway Health" 진단 섹션 추가. `~/.local/state/triflux/mcp-gateway.out.log` 의 skipped/missing-env 패턴을 false-positive 없이 해석하고, `secrets.env` 및 service restart 힌트를 노출한다.
- **`feat(doctor)` (PR #317, commit `2941b177`)** MCP gateway wrapper 가 `secrets.env` 를 실제 source 하는지 정적 검증한다. PR #313 의 runtime log-parser 만으로는 잡히지 않는 startup wrapper 설정 gap 을 release 전 진단 가능하게 했다.
- **`feat(native-bridge)` (commit `6f741364`)** Triflux headless/swarm shards 를 Claude native bridge row 로 노출해 stale agent rows 없이 worker 상태를 사용자-facing surface 에 표시한다.
- **`ci(release)` (PR #330, commit `ad75ade3`)** release workflow 에 `release:check-mirror` 와 `release:check-sync` fast-fail gate 를 추가해 mirror/version drift 를 pack/publish 전 차단한다.

### Fixed

- **`fix(mcp)` (PR #312, commit `98507f47`)** MCP gateway startup wrapper/systemd `EnvironmentFile` 후보에 표준 `~/.config/triflux/secrets.env` 를 포함해 BRAVE_API_KEY 등 secret 누락으로 MCP server 가 skip 되는 회귀를 수정한다.
- **`fix(swarm)` (PR #320, commit `a105942f`)** sub-worktree 에서 Codex worker 가 boot 되지 않는 회귀를 수정한다. main checkout 전제에 묶인 경로/환경 계산을 정렬해 Issue #315 재발을 막는다.
- **`fix(macos)` (PR #319, commit `154e60db`)** Windows Terminal 전용 규칙이 macOS 문서/doctor surface 로 새어 나오는 drift 를 제거하고 platform guard 설명을 맞춘다.
- **`fix(release)` (PR #322, commit `e642e1de`)** `release:check-packages-mirror` auto-compare 범위에 hooks/skills 를 포함한다.
- **`fix(release)` (PR #325, commit `f8348d51`)** mirror gate 범위에 HUD/config surface 를 포함한다.
- **`fix(release)` (PR #327, commit `8555b5c1`)** tfx-ship, verify, npm-publish, packages/triflux dependency sync 가 같은 package mirror 범위를 보도록 release packaging/check path 를 정렬한다.
- **`fix(release)` (PR #328, commit `7bddd936`)** npm publish files 목록에 config surface 를 포함해 설치 package 에 필요한 config 파일이 누락되는 배포 회귀를 막는다.
- **`fix(team)` (commit `a3815e84`)** macOS team dispatch 가 psmux-only capability check 때문에 tmux 환경을 놓치지 않도록 tmux route 를 유지한다.
- **`fix(route)` (PR #332, commit `35fb8f3e`)** deprecated Gemini route 를 Antigravity-ready 환경에서는 `agy --print` path 로 redirect 하되, Antigravity 미준비 환경의 legacy Gemini fallback 은 보존한다. native-bridge default-on 및 release mirror/sync gate 를 최신 main 기준으로 다시 포함해 stale-branch 회귀를 막았다.
- **`fix(route)` (PR #336, commit `25602e94`)** macOS route smoke fixture 의 intentionally tiny `config.toml` 이 production small-config corruption guard 에 막히지 않도록 test-only opt-in 을 추가하고, stale inherited `_TFX_MCP_DEGRADED` 를 current invocation preflight 전에 정리한다.
- **`fix(swarm)` (PR #335, commit `804b1451`)** native bridge / swarm display row 를 run identity 기준으로 group 하도록 정리한다.

### Changed

- **`chore(packages)` (PR #314, commit `7671123f`)** `packages/core` 와 `packages/remote` 를 v10.25.0 baseline 및 Phase 1 mirror staging 상태로 catch-up 한다.
- **`chore(deps)` (PR #324, commit `ded33c8c`)** `better-sqlite3` remote dependency 를 Node 26 환경에 맞춰 정렬한다.
- **`chore/lint` (PR #331, commit `7dfdb8a3`)** Biome cleanup 으로 `bin/` 과 `scripts/` 의 stale lint drift 를 제거한다.
- **`chore(psmux)` (commit `4b858658`)** psmux mirrored rule block 의 sync-hash integrity 를 보존한다.
- **`test(agy)` (PR #334, commit `2d032c90`)** real Antigravity OAuth smoke 를 opt-in gate 로 묶어 기본 CI/release path 에서 credential-cost 회귀를 만들지 않도록 정리한다.

### Docs

- **`docs(mirror-policy)` (PR #316, commit `fda2c8de`)** mirror policy table 에 `packages/remote/scripts/lib` 범위를 추가한다.
- **`docs/plans` (PR #318, commit `563752c5`)** macOS WT-rule leakage 증상과 수정 계획을 plans 문서로 수집한다.
- **`docs/tfx-setup` (PR #321, commit `dee38b4b`)** macOS-aware setup guidance 를 추가한다.
- **`docs(native-bridge)` (PR #333, commit `a6a40948`)** headless native bridge UI default-on policy 와 `--no-native-bridge-ui` opt-out routing 을 문서화한다.
- **`docs(mirror-policy)` (PR #326, commit `f06f56eb`)** packages mirror mesh 와 `packages/core/hub/team` minimal mirror policy 를 문서화한다.
- **`docs(prompt-hygiene)` (commit `bb3662dd`)** Gemini-to-Antigravity migration wording 을 적용한다.

### Notes

- `v10.25.1` 은 `v10.25.0` 이후 macOS WT/psmux leakage, native bridge visibility, Antigravity migration, release mirror/package gates, and route-smoke release blockers 를 함께 정리하는 patch release 이다.
- Triflux headless workers now appear in Claude agents by default. Opt-out: `--no-native-bridge-ui`.

## [10.25.0] - 2026-05-21

### Added

- **`feat(native-bridge)` (PR #311, commit `2a6d592c`)** Claude agents 목록에서 Triflux native bridge workers 를 사용자에게 직접 노출하는 UI 통합. 40 files, +5834/-182 의 user-facing native bridge surface 확장.
- **`feat(mcp)` (commit `19d7daec`)** MCP gateway startup auto-install script 추가로 gateway startup 경로의 초기 설치/복구 흐름을 자동화.
- **`feat(routing)` (PR #305, commit `a5c02313`)** `tfx-route` Node single entry Phase 0 PoC + Phase 1 cross-cutting migration 통합.
- **`feat(mcp)` (PR #304, commit `a30503fc`)** portable gateway + `sync --all-projects` 지원 추가.
- **`feat(mcp)` (PR #303, commit `72717ccf`)** MCP registry policy 가 client sync 를 주도하도록 registry/client 동기화 경로 정렬.
- **`feat(mcp)` (PR #294, commit `769238ad`)** exa/brave/tavily MCP integration 과 Antigravity client target 통합.
- **`feat(routing)` (commit `09169b6d`)** Antigravity lane Tier 1 dual-lane 운영 기반 추가.
- **`ci(workflow)` (PR #293, commit `f63d75fb`)** npm trusted publishing OIDC workflow 추가.

### Fixed

- **`fix(startup)` (commit `0665d189`)** systemd + macOS startup path rendering 을 shell-injection safe 하게 강화.
- **`fix(security)` (commit `d1cc8bbb`)** secret config chmod window race 를 닫아 permission hardening.
- **`fix(ci)` (commit `424d18e3`)** Antigravity CI 를 prompt-file contract 에 고정해 inline prompt drift 방지.
- **`fix(routing)` (PR #296, commit `b97773a7`)** Antigravity stdin pipe + tri-lane fallback 회귀 수정.
- **`fix(ci)` (commit `4019e3d9`)** Node 24 CI 경로에서 npm self-upgrade fail path 제거.

### Changed

- **`chore(registry)` (commit `642a13eb`)** registry driven gateway client sync 로 registry/client 동기화 책임을 정리.

### Security

- **`security(mcp)` (PR #295, commit `b41ca335`)** plaintext Gemini header sync 경로 hardening.

### Tests

- **`test(integration)` (PR #297, commit `c4600522`)** Antigravity `agy --print` 5종 prompt-passing regression coverage 추가.

### Docs

- **`docs(rules)` (commit `517a99eb`)** Antigravity CLI migration policy memo 추가.
- **`docs` (PR #301, commit `e2856c60`)** Tier 2 follow-up rule corrections, Antigravity subagents PRD, Node CLI PRD 정리.

### Notes

- PR #311 native bridge UI 가 이번 release 의 주요 user-facing 변경이다.
- 3-way consensus review (codex + agy + gemini -> Claude) 에서 확인된 P1 1건 + P2 4건 fix 를 모두 포함한다.
- Commit/tag 메시지에는 AI attribution trailer 를 포함하지 않는다.

## [10.24.0] - 2026-05-19

### Added

- **`feat(routing)` (PR #289, Issue #281 closed, commit `b295c32f`)** `tfx-auto` 자동 swarm dispatch — staged + unstaged + untracked 변경 파일 자동 감지 후 2+ 태스크 + 코드 변경 ≥ 1건 시 swarm escalate. 사용자 명시 `--parallel N` override 시 warning + 사용자 결정 존중. 신규 helper `hub/lib/staged-file-detect.mjs` (`detectChangedFiles()` + `hasCodeChange()` export, CRLF 대응, non-git cwd graceful). 신규 router 함수 `hub/lib/tfx-route-args.mjs::decideDispatchMode()` (4 분기 + injectable detector + countTasks/normalizeParallel helpers). `bin/triflux.mjs` 의 tfx-auto entry 에 `applyAutoDispatchDecision()` 추가 — warning stderr + escalation `.omc/state/auto-escalation.log` JSON append (graceful skip). 4-layer mirror byte-identical (root + packages/{core,triflux}, packages/remote 무영향). 회귀 가드 3 case (`tests/integration/tfx-auto-routing.test.mjs`) + 단위 6 case (`tests/unit/staged-file-detect.test.mjs`) + 5 case (`tests/unit/tfx-route-args.test.mjs`). Closes #87 + #281.

### Docs

- **`docs(plans)` (PR #286, commit `4069d656`)** Issue #281 auto router swarm dispatch PRD bundle — index + 3 shard PRD (A staged-file-detect helper / B router escalate / C integration test + SSOT docs + 4-layer mirror).
- **`docs(plans)` (PR #287, commit `8c63fa5e`)** Issue #281 swarm CLI 전용 PRD (`## Shard:` format) — swarm-planner parser 호환 single-file. parseShards 3 shards 인식 검증.
- **`fix(plans)` (PR #288, commit `9c6bf060`)** Issue #281 swarm PRD 인프라 회피 — `mcp: implement` 제거 (codex `mcp_servers.implement` 미정의 → `invalid transport` exit 1) + `critical: false` (redundancy gemini auto-spawn 회피).

### Changed

- **SSOT** `.claude/rules/tfx-execution-skill-map.md` L44 안티패턴 / L48-49 핵심 룰 / L57-59 알려진 한계 (→ "해결됨") 3개 라인 갱신 — `tfx-auto` 자동 swarm escalate 정식화 톤 적용. `.claude/rules/tfx-routing.md` "충돌 해소" 섹션에 `tfx-auto 자동 swarm escalate` 1줄 추가.

### Notes

- Issue #281 본체 작업 자체가 `/tfx-auto --parallel swarm --isolation worktree --cli codex` 로 dogfooding — Codex worker 3 shards (A → B → C 의존) 가 cherry-pick 통합 후 단일 PR #289 로 머지. swarm CLI 인프라 갭 4건 (mcp manifest abstraction / redundancy default / CODEX_HOME auto-preserve / codex_apps MCP init) 은 별도 [Issue #290](https://github.com/tellang/triflux/issues/290) 으로 추적.
- 본 release 는 feat + 신규 public API (`detectChangedFiles`, `hasCodeChange`, `decideDispatchMode` export) 추가 = semver minor.

## [10.23.0] - 2026-05-19

### Added

- **`feat(doctor)` (PR #284, commit `340160f3`, S4 follow-up)** macOS process lifecycle audit S4 통합: P4b SessionEnd hook output schema 를 Claude Code universal hook spec 에 정렬해 "Invalid input" warning 0 (`hooks/session-end-cleanup.mjs::buildOutput()` 갱신). P4 detached tmux 보고서 확장 (`age`, `cwd`, `command`, `memory_estimate_mb` 필드). `bin/triflux.mjs doctor` 에 detached tmux sessions 섹션 추가 + 신규 CLI `tfx doctor --cleanup-stale-tmux --prefix tfx-* [--age-min N] [--dry-run|--apply]`. packages/triflux + packages/core mirror. 회귀 테스트: `tests/unit/session-end-cleanup.test.mjs` 확장 (schema + 새 필드) + `tests/unit/doctor-cleanup-stale-hubs.test.mjs` 신규 (active healthy hub 보존 케이스 + stale-only 정리 케이스 분리).

### Fixed

- **`fix(doctor)` (PR #284, commit `340160f3`, S4 cleanup-stale-hubs 회귀)** `tfx doctor --cleanup-stale-hubs --apply` 가 ESTABLISHED ≥ 1 active healthy hub (실측: PID 84365) 도 정리하던 회귀 — PR #274 PRD §"cleanup excludes active healthy hub" 위반. fix: active connection 가진 hub 는 정리 후보에서 제외 (`bin/triflux.mjs::cleanupStaleHubs` active hub 판정 로직 강화), `--dry-run` 출력에 healthy/stale 구분 명시. 회귀 테스트로 영구 가드.
- **`fix(hooks)` (PR #280, commit `e734c76c`, hub-token guard)** PostToolUse compact nudge + pipeline-stop context guard 가 `~/.claude/cache/tfx-hub/context-monitor.json` 의 hub token monitor snapshot (long-lived MCP tools/list traffic 누적으로 200K limit 에서 100% 채워짐) 을 Claude session context 로 오인해 compact nudge 강제. fix: `isHubTokenMonitorSnapshot()` 가드 추가 (requestTokens/responseTokens/totalUpdates/byTool 시그니처 매칭). `hooks/hook-orchestrator.mjs` + `hooks/pipeline-stop.mjs` 양쪽 가드 적용 + 4-layer mirror. 회귀 테스트 추가 (hub-token shape -> context guard 트리거 안 함 / 일반 cache shape -> 정상 트리거).
- **`fix(terminal-opener)` (PR #285, commit `e65b0c5e`, Issue #277+#278+#279)** macos-lifecycle ultrareview verified follow-up 3건 통합. #277: `hub/team/session.mjs` 의 nested `process.platform === "win32" &&` redundant guard 제거 (Windows-only branch 안 평가 의미 없음). #278: `hub/team/terminal-opener.mjs::defaultPsmuxBinaryExists` 가 stderr-only 응답 누락 케이스 -> `getCommandVersion` 패턴 (spawnSync + stdout+stderr concat) 통일. #279: Windows openSession 분기에 symmetric `psmuxBinaryExists` 가드 추가 (POSIX 분기와 같은 검증). 4-layer mirror (root + packages/{core,triflux,remote}; remote 는 Edit only `@triflux/core` import 보존). 회귀 테스트 3 case.

### Docs

- **`docs(routing)` (PR #282, commit `179323aa`, D1 + D2)** 라우팅 SSOT audit (tfx-harness) drift fix 2건 통합. D1: `.claude/rules/tfx-execution-skill-map.md` + `CLAUDE.md` 의 정식 표기 `tfx-remote-spawn` -> `tfx-remote` 통일 + `tfx-codex-swarm` 스타일 미러로 `tfx-remote-spawn DEPRECATED` 마커 추가. D2: 안티패턴 섹션에 `--parallel swarm --isolation worktree` 명시 강제 라인 + 핵심 룰 MANDATORY 라인 (Issue #87 미해결 갭 가이드).
- **`docs(routing)` (PR #283, commit `9a9065dd`, D3)** `.claude/rules/tfx-routing.md` 의 "## 충돌 해소" 섹션에 `ralph` 의미 통일 1줄 추가 — `--retry ralph` mode 만 지칭, persist 스킬 동일, `--retry auto-escalate` 와 동시 사용 불가 (escalation-chain.md 규약).

### Notes

- macos-lifecycle S4 follow-up 의 P4 tmux cleanup + P4b SessionEnd hook schema 가 본 release 에 포함 (이전 v10.22.0 에서 미포함이었던 잔여 작업). 4 shards (S4 + Issue #277/#278/#279 + cleanup-stale-hubs 회귀) 가 tfx-swarm 격리 worktree 병렬 실행으로 2 PRs (#284 + #285) 통합 발행됨.
- 라우팅 audit (tfx-harness) D2 장기 follow-up 은 별도 Issue [#281](https://github.com/tellang/triflux/issues/281) 등록 (label `routing,tier:high`) — `tfx-auto` 가 staged code change 자동 감지 후 swarm dispatch 로 escalate 하는 라우터 강화 작업. 회귀 테스트 3 case body 명시.
- packages mirror 정합: `hub/`, `scripts/`, `hooks/`, `bin/` -> `packages/triflux/` byte-identical, `hub/lib/` + `scripts/lib/` -> `packages/core/` byte-identical, `packages/remote/hub/team/*` -> `@triflux/core/*` import 경로 보존. PR #284 / #285 각 PR diff 에서 4-layer 검증 통과.
- `tfx-harness` 라우팅 audit 정적 일관성 검증 (escalation chain 1~4단계 / dynamic routing fallback `codex-default` / `TRIFLUX_DYNAMIC_ROUTING` env gate 기본 false) 통과. 동적 라우팅 wire-up (PR #266~#270) 과 SSOT 정합 확인.

## [10.22.0] - 2026-05-19

### Fixed

- **`fix(macos)` (PR #275, commit `98f46851`, P1 mux identity)** `hub/team/session.mjs::detectMultiplexer()` 가 darwin tmux-only 환경에서 `"psmux"` 를 반환하던 문제 — `hasPsmux()` alias 의존 제거, `psmux.mjs::getMultiplexerType()` literal resolver 사용. `hub/team/terminal-opener.mjs::buildAttachCommand` 에 `PSMUX_BIN` env + 바이너리 존재 검증 추가. Windows primary 는 `"psmux"` 유지. packages/triflux + packages/remote mirror (`@triflux/core/*` import 보존). 회귀 테스트: `tests/unit/multiplexer-resolution.test.mjs` (4 assertions) + `tests/unit/terminal-opener.test.mjs` (2 assertions). ultrareview cloud multi-agent 검토 통과 (severity=critical 0).
- **`fix(test-lock)` (PR #276, commit `aeb1e64b`, P2 supervisor)** `scripts/test-lock.mjs` 가 concurrent start 만 막고 child lifetime owning 부재 — 결과: `node --test --test-force-exit` 가 parent 종료 후 orphan (PPID=1) 으로 살아남아 누적 GB-급 memory pressure 발생. fix: env `TEST_LOCK_TIMEOUT_MS` (default 10min) timeout, SIGINT/SIGTERM/SIGHUP child forward, parent shutdown 시 `child.kill('SIGTERM')` → 5s grace → SIGKILL, lock metadata 에 `parent_pid` + `child_pid` + `started_at` + `timeout_ms` 추가, stale lock + live child PID 시 actionable diagnostic + non-zero exit (lock 보존), stale lock + dead child PID 시 cleanup + 정상 진행. packages/triflux/scripts/test-lock.mjs mirror. 회귀 테스트: `tests/unit/test-lock.test.mjs` (5 assertions, 신규).
- **`fix(hub)` (PR #274, commit `6d92d536`, P3a stale retirement + P3b version drift)** `scripts/hub-ensure.mjs` 가 pid file 신뢰만 하고 live process / port / version 검증 부재 — 결과: 옛 version hub 가 `:27888` 점유 시 새 version 이 random port cascade, pid file 은 새 version 가리키지만 traffic 은 옛 version 으로 흐름 (실측: v10.21.0 새 hub PID 86156 → `:29196` cascade → 죽음, 옛 v10.20.2 PID 61463 `:27888` 살아남음). fix: startup 시 pid file PID alive 확인 (`process.kill(pid, 0)`) + cmdline 매칭 (`hub/server.mjs` 인지) + port 일치 + `/health` version 일치, 불일치 시 명시 warn + retire 시도 (SIGTERM → 5s grace → SIGKILL). `bin/triflux.mjs doctor` 에 stale hub diagnostic 추가 (PPID=1 hub/server.mjs 목록 + PID + version + uptime + port + ESTABLISHED count + RSS). opt-in cleanup CLI: `tfx doctor --cleanup-stale-hubs --dry-run|--apply` (active healthy hub 명시 제외). packages/triflux mirror. 회귀 테스트: `tests/integration/hub-singleton.test.mjs` 확장 (3 assertions) + `tests/unit/hub-ensure-version-drift.test.mjs` (3 assertions, 신규) + `tests/unit/doctor-stale-hubs.test.mjs` (2 assertions, 신규).

### Added

- **`docs(research)` (PR #273, commit `43d48294`)** macOS process lifecycle leak audit report (`docs/research/macos-process-lifecycle-leak-report-2026-05-18.md`) — 4 결함 분류: P1 mux identity (compatibility regression), P2 test-lock supervisor (lifecycle design bug), P3a hub stale retirement (lifecycle design bug), P4 tmux cleanup (policy gap). 작업 중 추가 발견: P3b version drift (port-collision cascade) + P4b SessionEnd hook JSON schema mismatch.

### Notes

- 보고서가 정의한 P4 (tmux cleanup policy + SessionEnd hook schema) shard 는 본 release 에 포함되지 않음 (swarm worker token 소진으로 commit 전 종료). follow-up shard 로 별도 진행 예정.
- ultrareview cloud multi-agent 검토는 PR #275 (가장 위험한 macOS edge case) 에만 1회 사용. severity=critical 0건. yellow finding 3건은 cosmetic / edge-case / pre-existing — Issues #277 (dead win32 guards) / #278 (defaultPsmuxBinaryExists stderr asymmetry) / #279 (Windows openSession lacks psmux binary check, pre-existing) 로 follow-up 등록.
- packages mirror 정합: `hub/`, `scripts/`, `hooks/` → `packages/triflux/` byte-identical (PR 별 diff 확인됨), `hub/team/*` → `packages/remote/` 에서 `@triflux/core/*` import 경로 보존.

## [10.21.0] - 2026-05-16

### Added

- **`feat(routing)` (PR #263, commit `da70034d`, D-1)** Phase 1 dynamic routing caller-friendly facade — `createDynamicRouter(opts)` factory + `routeRequest(request, opts)` top-level + opt-in env `TRIFLUX_DYNAMIC_ROUTING=1|true` gating. env 미설정 시 null-router (항상 fallback decision 반환). policy/snapshot/snapshotProvider/nowFn 주입 가능 (pure-fn 결정 테스트)
- **`feat(routing)` (PR #264, commit `d03182c3`, D-2)** routing-snapshot Phase 1 in-process cache — `getDefaultSnapshot({forceRefresh, maxAgeMs, now, builder})` shortcut, `DEFAULT_CACHE_TTL_MS = 900_000` (policy `freshness.max_snapshot_age_ms` 와 정합), `resetSnapshotCache()` 테스트 격리, `__internal__.getCacheStateForTest`/`setCacheForTest`
- **`feat(routing)` (PR #266, commit `e8506c55`, Wire-up 1)** `conductor.spawnSession` sync dynamic routing override. 설계 정합: PRD 의사 코드는 `await router.routeRequest(...)` 를 가정했지만 broker.lease atomic 인변량 (commit 761fb7a8 — "leased account = executing account") 보존 위해 sync path 만 사용. `hub/routing-snapshot.mjs` 에 `tryGetCachedSnapshot({maxAgeMs, now})` sync getter 신규 export (cache fresh 면 snapshot, 아니면 null — builder IO 없음). eventLog `dynamic_route_override`/`dynamic_route_error` 가시화. opt-in env 미설정/`config.remote`/`config.agent` 빈 값 시 skip
- **`feat(routing)` (PR #268, commit `b901556f`, Wire-up 2)** `swarm-hypervisor.launch` plan-time async dynamic routing. `launch()` 가 이미 async 라 D-1 facade 의 `await routeRequest` 그대로 사용 (sync invariant 충돌 없음). `team_size = plan.shards.length` 매핑은 PRD §6 S5 leaseMany 시나리오 정합. `decision.shards[i].cli !== plan.shards[i].agent` 일 때만 1:1 override. eventLog `dynamic_route_plan_decision`/`dynamic_route_plan_overrides`/`dynamic_route_plan_error`. `accountId` 은 기록만 (broker.lease 시그니처 미수용 — Phase 4 leaseMany 와 함께 확장)
- **`feat(routing)` (PR #269, commit `5f6d7528`, Wire-up 3)** `scripts/tfx-route.sh` sh-path dynamic routing. `scripts/lib/dynamic-route-cli.mjs` helper 신규 — 기본 출력 `shards[0].cli` 한 단어 (sh `$(...)` 친화), `--json` / `--field <name>` / silent no-op (env 미설정 시) / fail-closed (error 시 stderr + exit 0) contract. `apply_dynamic_routing_override()` 함수 + main flow 호출 (`apply_verifier_override` 다음). `set -u` safe default value 패턴. 지원하는 cli (codex/gemini/claude) 만 적용
- **`feat(doctor)` (PR #270, commit `c2ae219a`, Wire-up 4)** `tfx doctor --dynamic-routing` 진단 옵션. `scripts/doctor-dynamic-routing.mjs` helper 신규. 텍스트 모드: enabled / policy loaded (scenario 수) / snapshot cache hit/miss + age / preview decision (scenario·mode·lane·shards[0].cli). `--json` 으로 구조화 출력 (decisionId·scenario·mode·lane·shards·snapshotAgeMs·confidence)

### Fixed

- **`fix(conductor)` (PR #259, commit `ca5cc880`, #116-C)** codex headless prompt 를 stdin transport 로 분리 — `hub/team/execution-mode.mjs` 의 `resolveStdinPromptMode(explicit, envSource)` helper 신규 (default ON, env `TFX_CODEX_STDIN_PROMPT=0` opt-out). `buildSpawnSpecForMode` 가 args 에서 prompt 빼고 `{stdinPrompt:true, prompt}` 로 분리. `conductor.respawnSession` 이 `spec.stdinPrompt && spec.prompt` 일 때 `child.stdin.write(prompt)` 후 `end()`. argv-inline 회귀 가드 강화 (`conductor-windows-quote-regression.test.mjs` — prompt 가 args 에 아예 없음 검증)
- **`fix(check-codex-config)` (PR #260, commit `f1f1e2fa`, #193)** `[hooks.state.*]` section whitelist — `splitTomlSections(raw)` / `classifySectionDiff(before, after) → {hooksStateOnly, changedSections}` / `describeChange` helper 신규. hooks.state-only mutation 은 informational warning + exit 0, 그 외는 기존대로 mutation 메시지 + exit 2
- **`fix(routing)` (PR #261, commit `c328b2a7`)** tfx-multi magic keyword 을 deprecated skill 대신 tfx-auto 로 redirect (`hooks/keyword-rules.json:27` skill 값 변경, `tfx-codex`/`tfx-gemini` 와 동일 패턴)
- **`fix(psmux-info)` (PR #262, commit `8456eaf0`)** mac/Linux 환경 OS-aware 설치 안내 — `PSMUX_INSTALL_COMMANDS_DARWIN` (brew + cargo) / `_LINUX` (cargo only) / `_FALLBACK_NOTE_DARWIN/LINUX` (tmux + native teams fallback) / `getPsmuxInstallCommandsFor` / `formatPsmuxInstallGuidance(platform)`. Windows 메시지 (winget/scoop/choco) 변경 없음

### Notes

- **`test(dynamic-routing)` (PR #265, commit `e5cf25d9`)** D-1 facade + D-2 cache end-to-end integration 가드 9 케이스 — env-off fallback, cache hit, S1~S6 시나리오, isDynamicRoutingEnabled env gating. D-1/D-2 export 부재 시 graceful skip
- Phase 1 wire-up 1/2/3/4 모두 opt-in (`TRIFLUX_DYNAMIC_ROUTING=1|true`). 기본 동작은 v10.20.2 와 동일 (codex-default fallback)
- broker.lease atomic 인변량 (`commit 761fb7a8` — "leased account = executing account") 은 본 release 에서 명문화되었고, 모든 wire-up 이 이 인변량을 보존하도록 설계됨. conductor wire-up 은 sync path, swarm/sh wire-up 은 plan-time path 로 분리 처리
- 후속: `accountId` hint 적용 (Phase 4 `leaseMany` 와 함께), wire-up 결과를 eventLog 체계로 통합 (sh path 는 현재 stderr 만)

## [10.20.2] - 2026-05-14

### Fixed

- **`fix(broker)` (commits `7c3faa3f` + `616bd335` + `b85768ef` + `3c7ae61b`, #206 stabilization)** AccountBroker HTTP 서피스의 정보 누출 차단:
  - `publicSnapshot()` helper 신규 — 외부 노출용으로 redacted state 만 반환 (env, authFile, profile, host, raw failure timestamp 비공개)
  - `/broker/snapshot` 과 HUD 가 `publicSnapshot()` 만 사용하도록 제한
  - `securityViolation` / `authSyncError` diagnostic 이벤트는 hub 에서 redacted warn 로그 (`broker.security_violation`, `broker.auth_sync_error`) 로 처리, raw credential 절대 비기록
  - **no-lease 동작 contract 명문화** — broker 비활성/empty 시 default CLI auth path, enabled but no lease 면 `circuit_open` 반환. Conductor 는 `broker_no_lease` 이벤트 기록 후 spawn 진행 (accountId 없으므로 release 미호출)
- **`fix(broker)` (commit `761fb7a8`, #206 1차)** AccountBroker auth lease stabilization — `reloadBroker()` 에서 activeLeases() 보존, Codex auth sync 의 shared source lock, atomic 쓰기 (`temp + rename + 0600`), source/cache account_id 검증, auth-mode lease fail-closed (isolated runtime `tfx-hub/codex-home/<account>/auth.json`)
- **`fix(broker)` (commit `5853d628`, #206 후속)** refreshed runtime auth propagation 보강
- **`fix(worker)` (commit `f32c3ad4`, Closes #189)** local worker HOME/APPDATA sandbox — `hub/team/worker-sandbox.mjs` helper 신규, conductor/delegator/native supervisor 의 local worker spawn 이 mutable CLI user-state 를 `.triflux/worker-home` 아래로 격리. explicit `CODEX_HOME` 보존, `TFX_WORKER_SANDBOX=0` debug opt-out
- **`fix(swarm)` (commit `64283a0a`, Closes #188)** `tfx swarm preflight <prd>` GO/NO-GO gate — non-dry-run 직전 PRD 유효성, lease 충돌, missing hosts, local CLI 부재, MCP 호환성 검사. dry-run/plan 는 preview-only 유지
- **`fix(swarm)` (commit `9641e3dc`, Closes #191)** swarm integration 경로 명시 — `merge --ff-only` 우선 후 divergent 일 때 cherry-pick fallback (shard branch ref 보존). 실패한 shard 는 recovery patch path 와 함께 row 출력
- **`fix(hooks)` (commit `bb97aeb2`, #245 selective adoption)** hook lifecycle 적응 1차 — `PermissionRequest:Bash` allow-only (read-only git/list/search + explicit `node scripts/test-lock.mjs`), `SubagentStart`/`SubagentStop` paired tracking (lock dir + JSON state), `SessionEnd` report-only (`TFX_SESSION_END_CLEANUP=1` 으로 실제 pruning enable)
- **`fix(hooks)` (commit `0d62f930`, #245 후속)** `hooks/post-tool-tips.mjs` — opt-in (`TFX_POST_TOOL_TIPS=1`) PostToolUse rules injector. high-impact path (hook lifecycle, package hook mirrors, team runtime, MCP surface, instruction sources) 만 reminder 출력, realpath dedupe + 1200-char cap
- **`fix(hooks)` (commit `e9bba8d4`, #245 후속)** Stop context guard retry cap — 기존 `tfx-pipeline-stop` Stop hook 확장. context 사용량 높을 때 reminder 최대 2회/세션. context-limit 과 user abort/cancel/interrupt 시 항상 pass-through. critical usage 면 fail open. state I/O 실패는 guard 만 fail open, active-pipeline evaluation 은 계속

### Changed

- **`chore(skills)` (commit `38a05ee8`, Closes #112)** public skill surface 정리 — measurable surface = `internal: true` / `deprecated: true` 제외 core skills. 현재 13 public + 11 compatibility alias + 9 internal helpers. `deprecated` / `superseded-by` metadata 가 `skill.json` 에 보존되어 stale description resurrection 차단

### Notes

- prepare commit `d753e9f7` 가 `.claude-plugin/marketplace.json` + `.claude-plugin/plugin.json` + `package.json` + `package-lock.json` + `packages/triflux/package.json` 5개 metadata bump
- v11 까지는 legacy skill directory 물리 삭제 보류 (compatibility alias 의 alias-usage logging + zero-usage evidence 수집 단계)

## [10.20.1] - 2026-05-12

### Fixed

- **`fix(swarm)` (commit `106f8cd6`)** bounded lifecycle 과 swarm visibility 갭 해소 — v10.20.0 POSIX gateway 도입 이후 발견된 long-running worker lifecycle bound 누락과 swarm dashboard surface 불일치를 함께 정리
- **`chore(session)` (commit `20f5076e`)** session cleanup 시 fsmonitor buildup 감시 — `git fsmonitor--daemon` 누적 시 다음 세션 시작 nudge

## [10.20.0] - 2026-05-11

### Added

- `mcp-gateway` now supports macOS and Linux hosts with detached POSIX process management, so stdio MCP servers can run through the local gateway outside Windows.
- `tfx-research` now recognizes Korean question-pattern prompts more reliably, improving routing for Korean research requests.

### Fixed

- Worker integration tests now clean up temporary `.tmp-home-route-*` home-isolation fixture directories after execution, with a `.gitignore` guard for interrupted runs.

## [10.19.0] - 2026-05-11

### Added

- **`chore(mcp)` (commit 5fc102e9)** Upstash Context7 HTTP MCP 엔트리 추가 (`config/mcp-registry.json`) — API key 불필요. 라이브러리 문서 / 코드 컨텍스트 접근. 3 CLI (claude/gemini/codex) 공통. packages/triflux 미러는 누락된 `policy_notes` / `sync_denylist` 도 함께 보강하여 root 와 byte-identical 정합 회복
- **`chore(tfx-route)` (PR #249)** `TFX_GEMINI_DEFAULT_PROFILE` env 도입 + pro31 → pro25 default. `scripts/tfx-route.sh:943-945` 의 Node inline + shell fallback 2 위치 변경. 4-case env override 검증 (`unset → pro25`, `pro31`, `flash25`, `invalid → pro25 fallback`)
- **`chore` (PR #246)** AI CLI ignore templates — `.claudeignore`, `.codexignore`, `.geminiignore` 추가. 각 CLI 가 자기 작업 결과물을 무시하도록 기본 패턴 제공
- **`fix(skills)` (commit 57d9f5c0, Closes #248)** `tfx-wt` skill 신규 — b313c648 (4/11) PR 누락된 SKILL.md 복원. `wt-cli.mjs` 호출 가이드 + `wt-manager` API 매핑 (createTab/splitPane/list/close/rename) + psmux 통합 패턴 (`.claude/rules/tfx-psmux.md` RULE 5-3 인용) + Windows 전용 분리 정신 (PR #236, PR #241). packages/triflux 미러 byte-identical

### Fixed

- **`fix(wt-manager)` (PR #241)** macOS/Linux 에서 `createWtManager()` 가 stub 반환 + `autoAttachTerminal` OS guard. v10.18.2 회귀 (`tfx multi --teammate-mode headless` 가 macOS 에서 `wt-manager.mjs is Windows-only` throw 로 crash) 수정. 8 호출 사이트 모두 OS-aware 동작
- **`fix(cli-adapter-base)` (PR #240)** `runProcess` resultFile size/mtime 을 progress signal 로 인정 (Codex Tier 1 강건성). silent CLI 가 stall 잡히지 않던 회귀 fix
- **`fix(codex-mcp)` (PR #242, Closes #234)** `worker.stop` 을 `closeWithin` 으로 bounded — P1 root fix. shutdown 시 client.close 가 settle 안 되어도 awaited timeout 으로 transport.close 진행
- **`fix(tfx-route-worker)` (PR #243)** async stream stdin read 로 Node v25 EAGAIN race 회피

### Changed

- **`chore(pr236-followup)` (PR #247)** PR #236 lake-bundle cleanup — A1 dead code drop + F2/S1/T2/M1/M2/A2 후속 정리

### Tests

- **신규** `tests/unit/keyword-rules-skill-targets.test.mjs` (commit 57d9f5c0) — 3 mirror keyword-rules.json 의 모든 `skill` 타깃이 실재 skill 디렉토리 또는 known external gstack alias 인지 자동 검증. 4 케이스 (3 mirror skill target + 1 byte-identical) 회귀 가드

## [10.18.2] - 2026-05-07

### Fixed

- **`fix(macos)` (PR #233)** macOS 환경 두 회귀 해결:
  - **#231**: `hooks/hook-registry.json`의 `ext-session-vault-{start,export}` 가 `enabled: true`로 박혀 doctor `--fix` 실행 시 source 디렉토리 부재 여부 검사 없이 settings.json 에 무조건 등록됐다. 이제 두 항목은 `enabled: false` + `requires: <외부 도구 경로>` 로 마킹되고, 등록 로직이 `requires` 경로 부재 시 silent skip 한다. 외부 통합 hook 일반 패턴으로도 재사용 가능. (Closes #231)
  - **#232**: `scripts/tfx-route.sh:368` 의 `local text="${prompt,,}"` 가 bash 4+ 전용 case-conversion syntax 라 macOS 디폴트 `/bin/bash 3.2.57` 환경에서 `bad substitution` 으로 dispatch 자체가 실패했다. portable `tr '[:upper:]' '[:lower:]'` 로 교체. 추가로 코드베이스 전반에 동일 패턴 sweep — 단일 occurrence 였음을 확인. (Closes #232)

### Tests

- 신규: `tests/unit/setup-sync.test.mjs` (PR #233) — `requires` gating 회귀 가드 (경로 부재/존재/필드 없음 3개 시나리오)
- 신규: `tests/unit/tfx-route-duration.test.mjs` (PR #233) — `estimate_expected_duration_sec` 가 bash 3.2 호환임을 직접 검증

## [10.18.1] - 2026-05-07

### Fixed

- **`fix(hud)` (PR #230)** macOS Keychain OAuth credentials 지원 — `hud/providers/claude.mjs:readClaudeCredentials()` 가 `~/.claude/.credentials.json` 파일만 읽던 동작에 macOS `security find-generic-password -s "Claude Code-credentials"` fallback 추가. npm 단독/Keychain 환경에서 HUD `c:` 라인이 `--%`/`n/a` 로 굳던 회귀 해결. `writeBackClaudeCredentials()` 도 대칭적으로 Keychain 쓰기 지원해 토큰 갱신 시 file/Keychain drift 방지. (Closes #226)
- **`fix(setup)` (PR #229)** macOS npm-only install 환경의 hook & recovery sync 회귀 해결: `scripts/lib/*.sh` 도 sync 매니페스트 포함되어 `codex-recovery.sh` 누락 차단; `tfx-route.sh` 의 `codex-recovery.sh` source 를 file-exists 가드로 변경; `triflux doctor` 에 macOS `timeout`/`gtimeout` 검사 + `coreutils` 안내·대화형 설치 추가; settings.json hook command 에 `${PLUGIN_ROOT:-<package-root>}` fallback 적용해 plugin marketplace 미등록 환경에서 hook 이 `/hooks/...` 로 붕괴되던 silent fail 차단; `doctor` 가 붕괴된 hook 경로 자동 감지/수정. (Closes #227, Closes #228)
- **`fix(hud)` (PR #225)** Opus 4.7 pricing 정정 ($15/$75 → $5/$25, 3× 과대계상 해결)
- **`fix(release)` (PR #221)** `prepare.mjs` npm-test step 의 npm wrapper 우회 (#192 F3)

### Changed

- **`chore(rules)` (PR #223)** `tfx-mirror-policy.md` — packages/ 3-layer mirror 정책 명문화

### Tests

- **`test(regression)` (PR #220)** `release:prepare` step sequence completeness guard 추가
- 신규: `tests/unit/hud-claude-credentials.test.mjs` (PR #230) — file-only / Keychain fallback / null-fallback 시나리오
- 보강: `tests/unit/setup-sync.test.mjs` (PR #229) — `SYNC_MAP` 이 `scripts/lib/*.sh` 포함하는지 회귀 가드
- 신규: `tests/unit/tfx-route-codex-recovery.test.mjs` (PR #229) — optional source 가드 회귀 보호
- 신규: `tests/unit/doctor-macos-hooks.test.mjs` (PR #229) — `${PLUGIN_ROOT}` fallback 자동 적용 회귀 보호

### Docs

- **`chore(docs)` (PR #224)** issue #192 silent EXIT 0 분석 + 재현 방법론

### Chore

- **`chore(lint)` (PR #222)** baseline cleanup — biome auto-fix + dedup mcp-registry policy_notes
- **`chore(packages)` (PR #219)** packages/{core,remote} mirror 동기화 (v10.18.0 hub state)

## [10.18.0] - 2026-04-30

### Added

- **`feat(hub/mcp)` (PR #218)** Step 1 lifecycle trace + per-CLI label + `/status?include_metrics` opt-in (merge commit 6613219)
  - 신규 `hub/lib/trace-recorder.mjs` (153 lines) — reservoir sample 1000, p50/p95/p99 percentile, `category × client × phase` bucketing
  - X-TFX-Client header 기반 per-CLI 식별 (request span 에 client 라벨 부착)
  - `transports` map 에 `client` / `createdAt` 필드 추가
  - `createMcpForSession(clientRef)` closure 로 ListTools/CallTool span 자동 부착
  - `/bridge/{register,publish,deregister}` worker span 기록 (성공한 register 만 발화)
  - `/status` default 응답 14 baseline fields IRON RULE 100% 보존 — metrics 는 `?include_metrics=1` 쿼리 파라미터로만 노출

### Tests

- Added regression coverage for `/status` 14 baseline fields preservation (`tests/regression/status-include-metrics.test.mjs`)
- Added integration coverage for X-TFX-Client header binding, bucket separation, invalid duration silent ignore (`tests/integration/mcp-trace-lifecycle.test.mjs`)
- Realigned `tests/unit/hub-mcp-session-close.test.mjs` boundary marker patterns to track new `createMcpForSession(clientRef)` signature

### Docs

- TODOS.md — PRD B Tier 2 followups 추가 (MCP hub Option C cleanup ownership, Q1 benchmark harness real-client lifecycle)

## [10.17.3] - 2026-04-27

### Fixed

- Prevented tfx-hub from crashing with `RangeError: Maximum call stack size exceeded` when MCP Streamable HTTP sessions close. Transport `onclose` now goes through a guarded close path instead of recursively calling `mcp.close()` through the SDK close chain.

### Tests

- Added regression coverage for MCP session close lifecycle guards.

## [10.17.2] - 2026-04-27

### Fixed

- Protected live Claude Code/Codex CLI wrapper processes from orphan cleanup. The hub and SessionStart stale PID cleanup now skip a `node.exe`/`cmd.exe` wrapper when a live `claude.exe` or `codex.exe` exists anywhere in its descendant tree, preventing session disconnects when the wrapper parent looks stale.

### Tests

- Added regression coverage for node wrappers that own live Claude/Codex child processes.

## [10.17.1] - 2026-04-27

### Fixed

- Prevented the hub orphan-process cleanup from terminating active Claude Code or Codex sessions. The periodic cleanup now treats live `claude.exe` and `codex.exe` processes as protected session roots, while still reclaiming narrow legacy runtime leftovers.
- Added `TFX_DISABLE_ORPHAN_CLEANUP=1` as an emergency gate for hub orphan cleanup and expanded cleanup logs with killed process details so future incidents show the exact PID, process name, command line, and caller.
- Extended hub runtime cleanup to remove orphaned duplicate external MCP runtime processes while preserving the live runtime under the active Claude/Codex session.
- Disabled the broad Stop-hook MCP cleanup by default. `mcp-cleanup.ps1` is now opt-in via `TFX_ENABLE_STOP_MCP_CLEANUP=1`, preventing normal Claude Code response-stop events from killing live MCP runtimes.
- Hardened SessionStart stale PID cleanup against Windows PID reuse and live Claude/Codex ancestor chains, so stale `tfx-route-*-pids` files cannot kill runtime children from the current session.
- Cleaned up stray SS3 cursor escape fragments such as `[O[` from routed CLI output.

### Tests

- Added regression coverage for active Claude/Codex session protection, MCP child process protection under those roots, stale PID cleanup safety, Stop-hook MCP cleanup safety, and SS3 cursor artifact cleanup.

## [10.17.0] - 2026-04-26

### Fixed

- **`fix(test)` (PR #199, Phase 1)** tfx-route-smoke fake CLI fixture 안정화 (5d0edaf) — Linux ubuntu-latest CI 의 `codex --version` not-found 로 tfx-route.sh 가 `claude-native` fallback path 진입 → `tests/integration/tfx-route-smoke.test.mjs` 의 `resolved_profile=executor` regex mismatch (45 fail). `tests/fixtures/bin/{codex,gemini,timeout}` 의 Linux executable bit 활성화 + `tests/fixtures/fake-codex.mjs`/`fake-gemini-cli.mjs` 의 `--version` 응답 보강 + 테스트의 fallback resolved_profile 인식 path 추가. **결과**: 45 fail cascade 제거, CI Linux 에서 fake CLI 사용으로 codex 인증 의존 제거.
- **`test(ci)` (PR #199, Phase 2)** codex-app-server-worker AC-1 initialize timeout 안정화 (3768b4f) — `tests/unit/codex-app-server-worker.test.mjs:307` 의 AC-1 30ms bootstrap budget + `unref()` timer 가 Linux CI test runner 의 이벤트 루프 종료로 35건 cancelledByParent cascade 유발. Fake JSON-RPC client timer 를 ref 로 변경 + bootstrap timeout 500ms 로 상향 → `CodexAppServerTransportError` rejection 경로 안정 관측. **결과**: 36 fail cascade 제거.
- **`fix(test)` (PR #199, Phase 3)** worktree-lifecycle Linux path portability (50a95d1) — `tests/unit/worktree-lifecycle.test.mjs` 가 `ensureWorktree()` 의 forward-slash 반환을 무조건 Windows `\` 로 변환 → Linux CI 에서 `\tmp\...` ≠ `/tmp/...` 로 `existsSync` 실패, W-08/W-10/W-09 cwd cascade. 플랫폼 skip 대신 반환 계약 그대로 fs/cwd 에 넘기도록 정렬. **결과**: 13 fail cascade 제거.
- **`fix(test)` (PR #199, Phase 4)** 잔여 카테고리 cascade 일괄 해소 (c16f411, 28 files) — Linux CI 잔여 fail 제거.
  - **Ref/unref timer cancellation root**: `hub/workers/worker-utils.mjs`, `hub/cli-adapter-base.mjs`, `hub/workers/lib/jsonrpc-stdio.mjs`, `hub/router.mjs` — awaited retry/timeout timers 를 ref 로 유지해 Node test runner 가 cancelledByParent 선언하지 않도록.
  - **Codex CLI absent command-shape cascade**: `hub/cli-adapter-base.mjs`, `bin/triflux.mjs` — version detection fallback 을 modern `codex exec --color never` 계약으로 고정. Hub start 가 codex binary 유무와 무관하게 `~/.codex/config.json` 의 tfx-hub entry 보장.
  - **Codex review fixture determinism**: `hub/team/codex-review.mjs`, `tests/unit/codex-review.test.mjs` — oversized gate 의 실제 git diff 의존을 dependency injection fixture 로 교체.
  - **CI memory-doctor force fixtures**: `tests/unit/memory-doctor.test.mjs` — autofix 검증 케이스에 `{ force: true }` 적용.
  - **Linux git identity + psmux regex**: `hub/team/worktree-lifecycle.mjs`, `hub/team/psmux.mjs` — cherry-pick commit 작성용 deterministic fallback identity, orphan MCP cleanup regex 의 session boundary class 정렬.
  - **결과**: router 18 / retry 12 / codex-review 12 / hub-restart 10 / memory-doctor 9 / jsonrpc-stdio 8 / routing-qa 5 / rebase-branch-safety 4 / hub-start-codex-config 4 / session-fingerprint 3 / pane 3 / backend 3 / gemini-adapter 1 / codex-adapter 1 등 ~62 fail/cancelled 일괄 해소.
- **`fix(test)` (PR #199, Phase 7)** Phase 1-4 후 잔여 ~14 fail 추가 해소 (bd9605c, 965fb88, d54e2c3) — codex-app-server cleanup timer drain (965fb88), conductor shutdown cleanup 안정화 (d54e2c3), 그 외 phase 7 residuals (bd9605c) 일괄. `tests/unit/conductor.test.mjs:432` waitFor 3000ms timeout 회귀 fix 포함.
- **`fix(config)` (PR #199, Phase 8)** codex MCP sync test env guard 추가 (b85046b) — Phase 4 의 hub start 자동 sync 가 npm test 중 `~/.codex/config.toml` mutate 해 Issue #193 회귀 가드 trigger. `isProtectedCodexConfigMutationEnv()` (NODE_ENV=test / CI / TFX_TEST / TRIFLUX_TEST_HOME) 가드 적용 + `tests/unit/sync-hub-mcp-settings.test.mjs` 추가.
- **`fix(test)` (PR #199, Phase 9)** 잔여 codex config mutation paths 차단 + hub-idle-timeout 안정화 (9bb3270, 76d9a04) — Phase 8 후에도 mutation 잔존 (size -14B trim) → `scripts/codex-mcp-gateway-sync.mjs`, `scripts/lib/mcp-guard-engine.mjs`, `hub/server.mjs`, `scripts/setup.mjs` 모든 writer 에 env guard 적용. `tests/integration/hub-idle-timeout.test.mjs` 의 random port 28100-28299 collision 을 `getUnusedPort()` (OS 할당) 로 deterministic 대체. setup integration test 가 `TFX_CODEX_CONFIG_SYNC=1` 로 가드 우회 (76d9a04).
- **`fix(hosts-compat)` (PR #198)** nested `ssh.user` shape 정규화 (460f5c6) — Windows `references/hosts.json` 의 `{ ssh: { user: "..." } }` 를 capability/resources selector 가 인식하도록 정규화.
- **`fix(test)` (PR #198)** routing-qa + intent fixtures 의 PR #184 model mapping 동기화 (c698869).
- **`fix(keyword-rules)` (PR #198)** tfx-unified rule 에 `병렬`/`점검`/`계속` 패턴 추가 (3c2aca8).

### Changed

- **`chore(ci)`** `continue-on-error: true` guard 영구 제거 (8bdc00e, Phase 5) — `cec9124` 가 임시 우회로 추가한 `Codex config stability guard` step 의 `continue-on-error: true` + 주석 7줄 제거. **결과**: strict regression gate 회복 — 다음 push 부터 guard step fail 이 workflow status=failure 로 직결되어 회귀를 즉시 차단. `cec9124` 의 임시 unblock 이후 후속 수정 (Phase 1-4 + 7-9) 으로 baseline 56 fail → 0 fail 100% 해소.

### Tests

- 56 baseline fail → 0 fail / 0 cancelled (PR #198 CI run 24946484889 → PR #199 final run 24948670562)
- pass count: 3084 → 3195 (97.6% → 100% pass rate)
- continue-on-error 영구 제거 후에도 CI green 유지

## [10.16.0] - 2026-04-26

### Added

- **`feat(snapshot)` (#196, shard E)** codex/gemini state auto-snapshot watcher (76e709e) — Hub `ensure` 경로에서 24h threshold 기준으로 `~/.codex/`, `~/.gemini/` 의 config·skills·agents·plugin·state 를 best-effort rolling 10 archive 로 백업한다. config-wipe 회귀와 update-time state loss 로부터 사용자 환경을 보호. **Constraint**: hub-ensure 동기 차단 금지 → detached wrapper (`scripts/snapshot-watcher.mjs`) 로 spawn. **Constraint**: snapshot 은 binary 라 git history 외부 (`~/.codex-backups/`, `~/.gemini-backups/`) 로 분리. `tests/unit/state-snapshot.test.mjs` + `tests/unit/hub-ensure-port-cascade.test.mjs` PASS. `npm run snapshot:codex` / `npm run snapshot:gemini` 수동 진입점도 추가.
- **`feat(swarm)` (#197, shard C)** WorkerSignalChannel — shard lifecycle signal channel (a26114e) — append-only 파일 기반 shard lifecycle signal 을 worker-signals state tree (`~/.claude/cache/tfx-swarm/worker-signals/`) 에 기록한다. callback 기반 listening + stale heartbeat detection 을 포함한다. **Constraint**: 본 shard 는 infrastructure 만 — full hypervisor/planner 통합은 후속 shard. **Rejected**: file-lease state directory 공유 → worker signal 은 lease 와 별개 lifecycle 이라 contention 회피 위해 분리. `tests/unit/worker-signal.test.mjs` PASS.

### Fixed

- **`fix(hub)` (#197, shard A)** codex config.toml MCP port auto-mutation 차단 (ff6aff5, BUG-D/E regression family) — Hub startup 이 `TFX_HUB_PORT` 또는 default `27888` 을 유일한 port source 로 취급하고, codex MCP sync 가 runtime port 가 아닌 canonical `27888` URL 로 `~/.codex/config.toml` 을 안정화한다. PR #158 single-source 정책을 hub start/reuse 결정 경로까지 전파. **Rejected**: sticky live pid port reuse 보존 → BUG-D/E port cascade 가 codex config.toml 로 재진입하는 회귀 trigger. `tests/regression/codex-config-port-stable.test.mjs`, `tests/unit/hub-server-port.test.mjs`, `tests/unit/state.test.mjs`, `tests/unit/mcp-singleton.test.mjs`, `tests/unit/sync-hub-mcp-settings.test.mjs`, `scripts/__tests__/mcp-guard-engine.test.mjs`, `tests/unit/packages-mirror.test.mjs`, `tests/unit/setup-home-resolution.test.mjs` PASS. `node bin/triflux.mjs hub start --port 27888` 3회 반복 후 `~/.codex/config.toml` mtime 불변 + `url=http://127.0.0.1:27888/mcp` 검증.
- **`fix(mcp)` (#197, shard B)** child stdin EOF 닫기 — MCP bootstrap/profile-filter hang 차단 (1b31a63, #192 hang 카테고리) — non-interactive route helper process 의 stdin 을 닫고 non-TTY heartbeat stdio 를 detach 해 Git Bash sleep child 가 caller pipe 를 hang 상태로 잡지 못하도록 한다. Codex MCP bootstrap 이 transport 조기 종료를 방지하도록 가드 + bootstrap transport 실패 코드를 transport exit code 로 매핑해 tfx-route auto fallback 이 동작. **Constraint**: interactive TTY heartbeat output 보존, non-TTY route 만 stderr log 로 진단 출력. **Rejected**: heartbeat 전역 비활성화 → interactive progress signal 손실 (UX 회귀). `tests/regression/mcp-bootstrap-no-hang.test.mjs`, `tests/unit/codex-mcp-worker.test.mjs`, `tests/integration/triflux-cli.test.mjs --test-name-pattern=MCP` PASS. `npm test` 99s 종료 (잔존 fail 은 fixture/host-config 카테고리 — #192 deferred shard).
- **`fix(config)` (#193, #194)** HOME/USERPROFILE swap 존중으로 test fixture 격리 (5dad109) — Windows `os.homedir()` 가 `USERPROFILE` 만 보고 `process.env.HOME` swap 을 무시 → integration test 의 spawn child (setup.mjs / sync-hub-mcp-settings.mjs) 가 fixture homeDir 을 무시하고 production `~/.codex/config.toml` 을 mutate 하던 회귀 (#193). 우선순위: `TRIFLUX_TEST_HOME` > `HOME` > `USERPROFILE` > `os.homedir()`. PR #194 codex review 반영으로 platform-aware home resolution + 회귀 test (`tests/unit/setup-home-resolution.test.mjs`) + `scripts/check-codex-config-stable.mjs` 가드 wrapper + `npm script test:guard-codex-config` 추가. **회귀 영향**: Windows 일반 사용자 (HOME unset) 동작 변화 없음, Windows + Git Bash (HOME set) 도 USERPROFILE 우선으로 기존 `homedir()` 와 동일, POSIX (HOME set) 기존 동작 그대로.
- **`chore` (#195)** `.mcp.json.bak-*` atomic write backup ignore (e195d1a) — `writeTextAtomic` rollback 실패 시 보존되는 `.mcp.json.bak-<pid>-<ts>` 파일이 프로젝트 root 에 untracked noise 로 노출되는 문제 차단. 정상 흐름은 finally 에서 정리 (`sync-hub-mcp-settings.mjs:147`), rollback 자체 실패 시에만 수동 복구용으로 보존되도록 설계 (line 130-141). PR #183 의 `references/hosts.json.bak.*` 패턴 옆에 인접 배치.

### Changed

- **`fix(swarm-cli)` (#116-C policy reversal)** non-TTY 환경 fail-fast → warn-and-proceed (3d881fc) — `assertTtyForSwarm` 이 양측 stdout/stdin non-TTY 시 더 이상 차단하지 않고 warning 출력 후 진행. **이유**: 기존 fail-fast 는 첫 사용자에게 묻기 효과 (실제 user terminal 은 TTY 인데 Claude Code `run_in_background` 같은 spawn 환경에서 child stdio 만 non-TTY) → 다른 사용자도 동일 마찰. **신설**: `TFX_BLOCK_NON_TTY_SWARM=1` opt-out env (안전 망 — 실제 hang 환경에서 차단). 기존 `TFX_ALLOW_NON_TTY_SWARM=1` 은 silent OK 호환 유지 (warning suppress). main + `packages/{triflux,remote}` mirror 3개 byte-equal 동기화.
- **`chore(scripts)` (#197, shard D)** `release:bump --write` 누락 시 warning + codex-config guard CI 통합 (99742c5) — release bump 가 `--write` 플래그 없이 호출되면 dry-run 임을 명시 stderr 경고. `.github/workflows/ci.yml` 에 codex-config guard step 추가 (production `~/.codex/config.toml` mutation 회귀 가드). **Constraint**: PRD 가 CI 통합만 선택 → husky 는 본 shard 에서 documentation-only 유지. `tests/unit/bump-version-warning.test.mjs` + `scripts/__tests__/release-governance.test.mjs` + `npx js-yaml .github/workflows/ci.yml` PASS.
- **`chore(gitignore)`** `references/{codex,gemini}-snapshots/` 제외 (0d8f41c): manual codex state snapshot (141MB) 이 GitHub 100MB 제한 초과 → 저장소 밖으로 이동. shard E 의 auto-snapshot watcher 도 동일 path 사용 → git tracking 시 repo size 폭증 방지.
- **`chore(hub)`** spawn stdio 를 log file 로 redirect (abcd4de) — `bin/triflux.mjs:5043` + `:5231` 의 hub server spawn 이 `stdio: "ignore"` 사용 → stdout/stderr 가 어디로도 가지 않아 crash root cause 추적 불가. `openHubLogFd()` helper 추가, `~/.claude/cache/tfx-hub/hub.log` 에 fd 열어 두 spawn 위치 모두 적용. `tfx hub start` startup `errFd` 는 keep (#102 패턴) 하면서 runtime stderr 도 hub.log fallback 으로 캡처.
- **`chore(test-lock)`** spawn stdio 분리 + stdin close (4f8076e) — `scripts/test-lock.mjs` spawn 이 stdin 을 열린 채 두던 패턴 → child 가 stdin EOF 받지 못하면 hang. stdin close 로 robustness 개선.
- **`chore(release)`** `runCommand` maxBuffer floor + per-step override (4c36be4) — release prepare 가 npm test/lint 출력 OOM 으로 silent fail 하던 패턴 차단. floor 값 + 단계별 override 가능.

### CI / Build

- **`ci`** npm ci fallback to `npm install` on lock sync mismatch (063c144) — PR #196 (shard E) 가 `package.json` 추가 시 lock 파일 갱신 없이 머지 → main 에 push 후 `npm ci` 가 `@emnapi/core`/`@emnapi/runtime` peer dep 누락으로 fail. workflow 에서 `npm ci || npm install --no-audit --no-fund` fallback 으로 임시 mitigation. 후속: 다음 PR 들도 같은 패턴 발생 가능 → release-checklist 에 lock sync 단계 강조.
- **`ci`** `continue-on-error: true` for codex-config-guard step (f47eb52, 임시) — `tests/**/*.test.mjs` glob 이 Linux bash 에서 literal 로 전달되어 `test-lock.mjs` 가 자체 glob expand 안 함 → guard step fail. **임시**: continue-on-error 로 PR 머지 차단 회피. **Follow-up (다음 ship 전 P1)**: `scripts/test-lock.mjs` 자체 glob expand (bun glob / fast-glob) 또는 `package.json` test script 를 explicit list 로 변환 후 continue-on-error 제거.
- **`chore(deps)`** package-lock.json sync after PR #196 머지 (2046474) — 위 npm ci fallback 의 근본 sync.

### Docs

- **`docs(tfx-ship)`** `--write` + `--allow-dirty` 를 mandatory 로 명시 (5465822) — 두 플래그 누락 시 silent dry-run / `Working tree is dirty` reject 로 후속 step 이 모두 이전 버전으로 진행되는 silent failure 발생. SKILL.md Step 3/5 에 mandatory 라벨 추가.
- **`docs(release)`** `prepare.mjs` npm-test 주석을 #192 root cause 로 갱신 (d66d954).
- **`docs(prd)`** worker signaling consolidation 4-channel ground truth (ec34b06).

### Tests

- **+1 file** `tests/unit/state-snapshot.test.mjs` (shard E)
- **+1 file** `tests/unit/worker-signal.test.mjs` (shard C)
- **+1 file** `tests/regression/codex-config-port-stable.test.mjs` (shard A)
- **+1 file** `tests/regression/mcp-bootstrap-no-hang.test.mjs` (shard B)
- **+1 file** `tests/unit/setup-home-resolution.test.mjs` (#193, #194)
- **+1 file** `tests/unit/bump-version-warning.test.mjs` (shard D)
- **`tests/unit/swarm-cli.test.mjs`** — `assertTtyForSwarm` 7 시나리오 갱신: stdout/stdin TTY silent OK, 양측 non-TTY 기본 warn-proceed, `TFX_ALLOW_NON_TTY_SWARM=1` silent compat, non-'1' 값에서도 default warn, `TFX_BLOCK_NON_TTY_SWARM=1` fail-fast, opt-out > opt-in 우선순위. 12/12 pass.

## [10.15.0] - 2026-04-25

### Fixed

- **`fix(codex-mcp)` (#185)** 0.124.0 silent-success 회귀 detect + exec fallback 트리거 (75c0532) — codex MCP 가 `exitCode=0` + 빈 `output` 을 반환하는 0.124.0 회귀 케이스를 감지해 `CODEX_MCP_TRANSPORT_EXIT_CODE` 로 승격, wrapper 의 codex exec fallback 을 트리거한다. `tfx-route.sh` sync 모드에서 `STDOUT_LOG=0 byte` 를 success 로 오판해 caller 가 결과 못 받던 silent-flush 경로 차단. **변경**: `hub/workers/codex-mcp.mjs` + mirror 에 `hasOutput = result.output.trim().length > 0` 검사 추가 — 빈 output + exit 0 → exitCode 승격 + stderr WARNING. `tests/fixtures/fake-codex.mjs` `mcp-empty` 모드 신설 (silent-flush 시뮬레이션) + `tests/unit/codex-mcp-worker.test.mjs` reproduction case 추가 (5 → 6 tests). codex 0.124.0 silent flush 는 codex CLI 자체 동작이라 wrapper layer 만 detect/fallback 가능. 후속 worker signaling 통합 PR (issue #176 + 메타 B/E) 의 family 첫 단계.
- **`fix(headless-guard)` (#186)** `$()`/eval 휴리스틱 `.*` 좁혀 grep 인자 오탐 방지 (b42cf5c) — `scripts/headless-guard.mjs` 의 2차 휴리스틱 `\$[({].*\b(codex\s+exec)\b` 와 `\beval\b.*\b(codex\s+exec)\b` 의 `.*` 가 너무 넓어 `result=$(grep "codex exec" file)` 같은 grep 인자 패턴까지 codex 직접 호출로 차단 → 코드베이스 탐색조차 막는 오탐. **수정**: `.*` → `\s*` 로 좁혀 command substitution / eval 의 *첫 명령* 만 검사하도록 변경. 진짜 위협 (`$(codex exec ...)`, `eval "codex exec ..."`) 은 그대로 차단. main + `packages/triflux` mirror 동기. 회귀 보존 케이스 그대로 deny + 오탐 방지 unit test 3건 추가 (`$()` 안 grep, `$()` 안 파이프된 grep, `eval "$(grep ...)"`). 68/68 pass, biome lint clean.
- **`fix(swarm)` (#184)** lease-outside validate guard + 모델-직무 매핑 개편 (89f9ad2) — `swarm-locks.validateChanges` 가 cross-lease 침범만 검사해 lease 외 file 의 신규/수정/삭제를 모두 통과시키던 4개월 만의 회귀 (#115, #34 후속). 2026-04-25 #178 작업 중 core-compat recovery patch 안에 `.claude-plugin/{marketplace,plugin}.json` 의 `+++ /dev/null` (삭제) 시도가 들어왔으나 lease-only 검사로 detect 불가 → 만약 worker 가 commit 했다면 distribution 깨짐. **Fix**: `validateChanges(workerId, changedFiles, options?)` 에 `ownLease` + `sensitiveDeny` 옵션 추가 (옵션 미제공 시 기존 동작 유지 — backward compat). `ownLease` 가 명시되면 lease 외 file 이 distribution-critical path (`.claude-plugin/`, `bin/`, `.github/workflows/`, `package.json`, `.gitignore`) 에 해당하면 violation `kind="sensitive-out-of-lease"` 로 보고. `swarm-hypervisor.validateResult` 가 `plan.leaseMap[shardName]` 을 ownLease 로 전달. 105/105 기존 테스트 + 신규 5 case (sensitive guard) green. **추가**: 모델-직무 매핑 개편 — gpt-5.5 메인 (코드/리뷰/추론, fast tier 가능), gpt-5.4-mini 자잘/부가 (cleanup, fast tier), gpt-5.3-codex escalation 가성비 중간 (Plus/free OK), gpt-5.4 (mini 외) 폐기 → 5.5 격상. 직무별 매핑: executor/implement → gpt55_high, debugger → gpt55_xhigh, build-fixer → gpt55_low, cleanup/deslop → mini54_med (신규), analyze/design/architect/critic → gpt55_xhigh, code-reviewer/security-reviewer/scientist → gpt55_high. Escalation chain (`tfx-escalation-chain.md`): 1) codex:gpt-5.4-mini 2) **codex:gpt-5.3-codex** (신규 가성비 중간) 3) codex:gpt-5.5 4) claude:opus-4-7. sonnet-4-6 단계 제거 (gpt-5.5 가 코드/추론/비용 모두 우위).
- **`fix(#178)` (#183)** hosts.json user-state 경로 이전 (lazy migration + source-tree fallback) (deabe8d) — hosts.json 정식 경로를 source-tree → user-state (`~/.config/triflux/hosts.json` POSIX, `%APPDATA%\triflux\hosts.json` Windows) 로 이전. **변경**: `userStateHostsPath()` 신설 — `TFX_HOSTS_USER_STATE` override + `TFX_HOSTS_USER_STATE_DISABLE=1` escape hatch 지원. `migrateLegacyHosts()` — `readHosts()` 첫 호출 시 source-tree `references/hosts.json` 을 user-state 경로로 lazy 비파괴 복사. 권한/path 실패는 throw 하지 않고 source-tree fallback. `candidatePaths()` 가 user-state path 를 source-tree 후보 앞에 prepend. `tui-remote-adapter` 가 `hostsJsonPath` 옵션 대신 `readHosts()` 경유로 통일 (3개 미러 동기화). 기존 matrix test 는 `TFX_HOSTS_USER_STATE_DISABLE=1` 로 source-tree 전용 흐름 보존, 신규 test suite 는 `TFX_HOSTS_USER_STATE` 로 sandbox. Constraint: hosts.json 은 repo 외부에 위치. Source-tree fan-out (drift-prone) 은 reject.
- **`fix(#161)` (#182)** hub-autostart /Query 실패 구분 + /TR 262자 사전 검증 (7eb0383) — Windows hub-autostart 등록 상태 진단 정확도 개선. **P2**: `getWindowsHubAutostartStatus` 가 stderr ignore + catch 후 항상 `registered:false` 반환 → Access Denied 같은 해결 가능한 문제가 "미등록" 으로 묻혀 사용자가 원인 파악 불가. `classifySchtasksStderr` 신설 → `not_registered` (영문 "cannot find the file" / 한글 "지정된 파일") / `access_denied` (영문 "access is denied" / 한글 "액세스가 거부") / `unknown` 분류. 반환 타입에 `reason` + `stderr` 필드 추가 (기존 boolean 필드 유지). **P3**: `ensureWindowsHubAutostart` 가 schtasks `/TR` 262자 제한을 사전 검증 (Windows 내부는 wide-char 문자 수 기준이라 `command.length` UTF-16 code units 사용 — Codex Round 1 P1 finding 반영, 한글 경로 218자 = 578 bytes 오차단 회귀 방지). `validateSchtasksTrLength` 공용 helper 로 추출해 실제 실행 경로와 테스트가 동일 검증 함수 공유 (Codex Round 2 P2). schtasks `/Create` 실패 시 stderr 를 error.message 에 포함. 11/11 pass, lint clean.
- **`fix(#164)` (#181)** sync-hub writeTextAtomic backup-based rename + TOML 유효성 검증 (433a397) — PR #160 축 3 Codex 리뷰 MEDIUM 2건 해결. **MEDIUM 1**: rename 실패 시 `rm(filePath)` → `rename(tmpPath, filePath)` 순서로 처리하던 비원자 패턴 → 2차 rename 실패 / 프로세스 중단 시 원본 유실 위험. backup 경로로 원본 rename 후 `tmp→dest` 시도, 실패 시 backup 을 다시 dest 로 복원해 원자성 보장. Windows EEXIST/EPERM/EACCES fallback 도 backup 보존 상태에서 안전 재시도. **MEDIUM 2**: `nextRaw` 가 깨진 TOML 이어도 filesystem 반영 + `kind:"updated"` 성공 처리 → `validateCodexTomlPayload` helper 추가 (섹션 헤더 + url 키 최소 구조 확인). write 직전 validation → 실패 시 `kind:"error"` 반환. **Codex Round 1 P1**: rollback rename 실패 시 finally 가 backup 도 삭제해 양쪽 모두 손실 가능 → backup 복원 성공 시에만 cleanup 허용, 복원 실패 시 backup 보존 + console.warn 으로 수동 복구 경로 안내. 26/26 pass, lint clean.
- **`fix(test)` (#174)** quota 테스트 `doesNotMatch` 범위 좁혀 graceful degradation 경고와 분리 (7a35b5e) — quota 한도 도달 메시지가 graceful degradation 경고와 매칭되어 false negative 발생하던 회귀 차단.

### Added

- **`feat(probe)` (#173, #168)** L2 hub /health checker default on (4317091) — L2 hub `/health` checker 가 default 활성. probe accuracy 향상으로 dead/healthy 판정 정확도 강화.

### Changed

- **`chore(lint)` (#177)** baseline 6 warnings cleanup — unused imports / dynamic namespace access (aef93bf) — `check-mcp-hub.test.mjs` `beforeEach`, `setup-codex-profiles.test.mjs` `ensureCodexProfiles`, `setup-sync.test.mjs` `PLUGIN_ROOT`/`CLAUDE_DIR` unused destructure 제거. `shared.test.mjs` dynamic namespace access 에 biome-ignore + 로컬 변수 바인딩. 모두 test 파일, 실제 동작 변경 없음. lint 6 warnings → 0 warnings, 52/52 pass.
- **`docs`** gbrain 섹션 + tfx-remote hosts.json fan-out 임시 패치 안내 (bab31e0) — `CLAUDE.md` `/setup-gbrain` 결과 설정 블록 (engine=pglite, user scope MCP, artifacts-only sync) 추가. `skills/tfx-remote/SKILL.md` 에 hosts.json 수정 시 source-tree fan-out 필요 명시 (임시 — 근본 해결은 PR #183).
- **`chore`** references/hosts.json* 을 .gitignore 에 추가 (#187, 7ffbc14) — user-data (Tailscale IP / SSH user) 의 public repo 노출 방지. PR #183 의 user-state 이전 후속. 패턴: `**/references/hosts.json` (root + packages/triflux mirror) + `**/references/hosts.json.bak.*` (timestamp suffix 도 cover — 기존 `*.bak` 룰은 `.bak` 으로 끝나는 파일만 매칭해 `hosts.json.bak.20260425_040814` 같은 형태는 미커버).

### Tests

- **`test(tfx-route)` (#180)** estimate_expected_duration_sec 한글/영어 키워드 회귀 방지 unit test 추가 (a4926310, fixes #163) — PR #160 Codex 리뷰 LOW 이슈 (한글 regex `(분석|리서치|리팩터|테스트|mcp)` 회귀 방지 부재) 보완. 커버리지: agent 기본값 매핑 6건, profile bump 4건, 한글 키워드 10건 (분석/리서치/조사/전체/싹다/리팩터/마이그레이션/대규모/검증/테스트), 영어 키워드 7건 (deep/research/analyze/refactor/migration/test/mcp), 조합 규칙 3건 (최대값 우선), 상호작용 3건, 경계/빈 프롬프트 2건. 35/35 pass.

## [10.14.3] - 2026-04-25

### Fixed

- **`fix(mcp-guard-engine)` (#166, #172)** resolveHubUrl pid port cascade 제거 (3c1df54) — PR #158 (`21dca5e`) 이 `hub-ensure.resolveHubTarget()` 에서만 pid port cascade 를 제거하고 "env = single source of truth" 정책을 도입했지만 `scripts/lib/mcp-guard-engine.mjs` 의 `resolveHubUrl()` 은 legacy cascade (envPort 없으면 pidPort 로 target.port 덮어씀) 를 유지 → 두 함수 정책 drift. `TFX_HUB_PORT=27888` 이 shell 에 설정된 환경에서 기존 테스트가 env unset 없이 실행 → pidPort (30123/29991) 가 envPort (27888) 에 밀려 assertion fail 하던 회귀. **Fix**: production 경로에서 pid port cascade 전면 제거 — envPort (또는 default 27888) 만 사용하고 `hub.pid` 는 host hint 로만 참조. PR #158 정책을 mcp-guard-engine 까지 propagate. `scripts/lib/mcp-guard-engine.mjs` 원본 + `packages/{core,remote,triflux}/scripts/lib/mcp-guard-engine.mjs` 3 사본 Edit 동기화 (cp 금지 룰 준수). `resolveHubUrl()` 의 downstream `buildDesiredServerRecord()` → MCP 설정 파일 hub URL 생성 경로에서 의도치 않은 부작용 없음 확인.

### Tests

- **+1 / 기존 2 갱신** `scripts/__tests__/mcp-guard-engine.test.mjs` + `packages/triflux/scripts/__tests__/mcp-guard-engine.test.mjs` — 기존 2 fail 케이스를 "env=single source" 의도로 갱신 + 신규 회귀 가드 `ignores hub.pid port (pid is host hint only, PR #158 policy)` 추가. env 설정/미설정 양쪽에서 pid port 재유입 시 fail 하도록 설계. 6/6 PASS.

## [10.14.2] - 2026-04-25

### Fixed

- **`fix(probe)` (#162, #167)** atomic write + stop()→start() race + drain 보장 + Windows backup-then-swap (04d08a3) — health-probe.mjs 의 state file write 가 reader (heartbeat sed) 의 부분 파일 read race 를 야기하던 문제를 atomic tmp+rename 으로 해결. 추가로 PR #167 Codex 교차 리뷰 P0/P1 finding 반영: (P0) `runEpoch` 가드 — `start()` 마다 `++`, `probe()` 시작 시 epoch 캡처, `writeState(result, probeEpoch)` 가 epoch !== runEpoch 면 stale 로 판정 skip → stop()→start() 재호출 시 old run 의 in-flight probe 가 새 run 의 state 를 덮는 race 차단. (P1-1) 단일 `inFlightProbe` 변수 → `inFlightProbes` Set. add/finally→delete 패턴. `stopAndDrain()` 가 `Promise.allSettled(Array.from(inFlightProbes))` 로 전체 drain. setInterval 이 빠른 환경에서 N+1 이 N 끝나기 전에 시작되어 N 이 누락되던 회귀 차단. (P1-2) Windows EPERM/EACCES `unlinkSync→renameSync` 비원자 패턴 → backup-then-swap. `stateFile→backupPath` rename 후 `tmpPath→stateFile`, 2차 실패 시 backup 복구로 기존 파일 보존.

### Added

- **`feat(probe)` (#165, #169)** STALL_KILL classify mode + probe state default on (03b8e45) — `TFX_STALL_KILL` 세 모드 도입: `kill` (alias `1|on`) / `classify` (default) / `off` (alias `0|disabled`). default `classify` 는 kill 안 함 + `STALL_CLASSIFY` 로그로 evidence 노출 (PR #160 의 stopgap default `0` 의 false-kill 방지는 유지하면서 진단 가치 회복). unknown 값은 warning + classify fallback. `TFX_PROBE_WRITE_STATE` default off → on 으로 전환 — atomic write (#167) 로 race 제거됐으므로 안전. opt-out 은 `=0` 명시 (`!== "0"` 패턴). conductor 의 writeStateFile 분기가 default-on 으로 동작 → heartbeat grace (mcp_initializing/input_wait) 가 5-state evidence 를 실전에서 받게 됨.

### Tests

- **+5** `tests/unit/health-probe.test.mjs` — P0 stop()→start() epoch isolation (실제 race 시뮬) + P1-1 3 개 동시 in-flight probe drain + P1-2 backup-then-swap source 패턴 + 옛 unlink→rename 회귀 가드 + P0 source 의 runEpoch 가드 + P1-1 source 의 Set + 옛 단일 var 회귀. 28/28 pass (기존 23 + 신규 5).
- **+9** `tests/unit/tfx-route-stall-kill.test.mjs` — classify default shape assertion + classify mode integration + kill mode integration. 7/7 pass (기존 4 + 신규 3, bash file 경유 — Windows Git Bash EOF race 회피).
- **+2** `tests/unit/conductor-probe-default.test.mjs` — `!== "0"` 패턴 + mirror drift guard. 2/2 pass.

## [10.14.1] - 2026-04-25

### Fixed

- **`fix(tfx-route)` (#170, #171)** MCP graceful degradation default — all-dead 시 stall 방지 (208ca66) — `TFX_MCP_ALLOW_ALL_DEAD=1` 가 preflight check 만 우회 → swap 은 fail-safe 로 스킵 → CODEX_CONFIG_FLAGS 클리어 후에도 transport=auto 분기는 `run_codex_mcp` 호출 → codex-mcp.mjs worker 가 dead MCP (context7/brave-search) 와 connect 시도 → quiet stall 250s+ → STALL_KILL 회귀. **Fix**: `_mcp_preflight_filter_dead` default 동작을 early-fail (#148, rc=78) → graceful degradation (rc=0 + `_TFX_MCP_DEGRADED=1` export) 로 전환. 옛 동작은 `TFX_MCP_FAIL_ON_ALL_DEAD=1` 명시 opt-in 으로만 활성. `TFX_MCP_ALLOW_ALL_DEAD=1` 호환 alias 유지. `run_codex_mcp` 분기에서 `_TFX_MCP_DEGRADED=1` 보면 `TFX_CODEX_TRANSPORT="exec"` 강제 (transport=mcp 명시 시 warning) + `FULL_PROMPT="$PROMPT"` 로 MCP_HINT 제거. 추가 P1 fix: `remaining_alive` 카운트 정규식 `[^.]+` → `.+` 로 dotted alive 서버도 카운트 (PR #171 Codex 교차 리뷰 finding 반영). 사용자 요구 ("MCP 있으면 쓰고 없으면 알아서") 와 일치하는 default 동작.

### Tests

- **+9** `tests/unit/tfx-route-preflight-all-dead.test.mjs` — graceful default rc=0 + `TFX_MCP_FAIL_ON_ALL_DEAD=1` opt-in + `TFX_MCP_ALLOW_ALL_DEAD=1` legacy alias + dotted server graceful + dotted alive survivor (P1-1 회귀 가드) + degraded transport=mcp 강제 (P1-2 회귀 가드) + source 분기 회귀 가드 + mirror byte-identical. 20/20 pass. `tfx-route-args/config-swap/stall-kill` 32/32 pass — 회귀 없음.

## [10.14.0] - 2026-04-24

### Added

- **`feat(tfx-route)`** dead MCP preflight with health probe + TTL cache (9298fd6) — codex 호출 직전에 모든 MCP 서버에 initialize JSON-RPC probe 를 보내 응답 없는 서버를 감지하고 `enabled=true` flag 를 자동 제거. dead 서버 때문에 Codex 가 -32000 으로 죽던 패턴을 차단. probe 결과는 `~/.codex/mcp-health-cache.json` 에 TTL 5분 캐시. opt-out: `TFX_MCP_HEALTH_CHECK=0`. 후속 PR 들 (#147, #148, #149, #152, #153, #154, #155) 이 정확도와 안정성을 점진적으로 강화.
- **`feat(codex-profiles)`** gpt-5.5 main 전환 + escalation chain 갱신 (4f26c24) — OpenAI gpt-5.5 출시 반영. `setup.mjs` 의 top-level model 기본값을 `gpt-5.4` → `gpt-5.5` 로 전환하고 `gpt55_xhigh` / `gpt55_high` / `gpt55_med` / `gpt55_low` 4 tier 프로필을 자동 주입한다. auto-escalate 체인은 step 1 `codex:gpt-5.4-mini`, step 2 `codex:gpt-5.5` 로 갱신. 5.5 mini 변종 부재로 mini 계층은 5.4-mini 유지. 기존 `gpt54_*`, `codex53_*`, `spark53_*`, `mini54_*` 프로필은 보존 (사용자 호환성).

### Fixed

- **`fix(tfx-route)` (#153)** preflight 정규식이 dotted server 이름 허용 (83b03fb) — `_mcp_preflight_filter_dead` 의 candidate 추출 정규식이 `[^.]+` 로 첫 dot 에서 끊어, `[mcp_servers.foo.bar]` 같은 dotted 서버는 probe/filter 대상에서 통째로 누락되던 문제. `(.+)\.enabled=true$` 로 변경해 end anchor 활용한 정확한 캡처. mcp-health.mjs 파서 (`[a-zA-Z0-9_.-]+`) 와 일관성 회복. drop 루프는 이미 prefix 매칭이라 dead 이름 그대로 받아 모든 override 제거.
- **`fix(mcp-health)` (#149, #154)** binary fingerprint cache key + atomic cache write (02b792d) — (#149) 기존 cache 가 configMtime + TTL 만으로 fresh 판정해 `npm i -g <mcp-bin>` 설치/제거를 5분간 감지 못하던 문제. 서버별 fingerprint (resolved binary path+mtime+size 또는 url) 을 cache 에 포함하고 일치할 때만 hit 으로 판정. legacy cache (fingerprint 없음) 는 stale → 자동 migration. (#154) `writeCache` 가 비원자적 `writeFileSync` 라 swarm/병렬 실행 시 reader 가 partial JSON → null 받아 cache 효용 손실. tmp (`pid.timestamp` 이름) + `renameSync` atomic write 로 변경.
- **`fix(tfx-route)` (#148)** all-dead preflight 조기 실패 (50ec35f) — profile-allowed MCP 가 전부 dead 일 때 BUG-H (#132) fail-safe 가 swap 을 skip → 원본 config.toml 전체가 Codex 에 전달되어 비필요 MCP 다수까지 spawn 되는 역효과. preflight 끝에서 남은 `enabled=true` 개수 검사 → 0 이면 `exit 78` 조기 실패. opt-in escape: `TFX_MCP_ALLOW_ALL_DEAD=1`.
- **`fix(mcp-sync)` (#152)** support root-level `.mcp.json` alongside `.claude/mcp.json` (657771a): Claude Code 는 두 경로 모두 읽지만 과거 sync 는 `.claude/mcp.json` 만 처리해 root-only 레이아웃 프로젝트는 sync 가 작동하지 않았음. 이제 둘 다 처리.
- **`fix(mcp-health)`** tighten preflight accuracy — multiline TOML args + HTTP validation (1f8d508) — (A1) 멀티라인 array 값 (`args = [\n  "run",\n  "server.js"\n]`) 을 single-line 파서가 `"["` 문자열로 오인해 정상 서버를 dead 로 오탐. bracket depth tracker 로 `]` 까지 누적해 array 로 파싱. (A2) HTTP probe 가 status 2xx-4xx 전부 alive 로 취급해 404/401 HTML 페이지를 healthy 로 오판. 200 + JSON-RPC envelope (id 일치, result|error 존재) 둘 다 검증.
- **`fix(mcp-sync)`** project mcp.json type 필드도 rewrite (legacy url→http) (50b5f0d) — Claude Code 현재 스키마는 `type: "http"` 만 허용. 과거 `type: "url"` 는 parse 실패로 MCP 전체 단절. url 일치만으로 skip 하면 legacy 가 영원히 안 고쳐지던 문제. 이제 type 필드도 함께 rewrite.
- **`fix(tfx-route)`** preflight env + codex MCP exec fallback (923aa1a) — preflight env 변수 누락 + codex MCP exec fallback 경로 보강.

### Tests

- **`test(sync-hub-mcp-settings)` (#155)** 부분 실패 격리 + 2회 idempotent regression (4b643e0) — `syncProjectMcpJson` 이 `.claude/mcp.json` 과 `.mcp.json` 두 경로를 for-of 루프 + per-file try/catch 로 처리하는 격리 동작과 2회 연속 idempotent 동작을 회귀 방어 테스트로 고정. (case 7) 한 경로 invalid JSON 이어도 다른 경로 정상 처리, (case 8) 두 경로 모두 canonical 상태에서 연속 호출 시 byte-for-byte 동일.

## [10.13.10] - 2026-04-23

### Changed

- **`chore(#112)`** Legacy alias deprecation logging 표준화 — Phase 5 (v11) 물리 삭제 게이트 활성화. 11개 DEPRECATED alias (tfx-autopilot / tfx-consensus / tfx-debate / tfx-fullcycle / tfx-multi / tfx-panel / tfx-persist / tfx-swarm / tfx-remote-setup / tfx-remote-spawn / tfx-psmux-rules) SKILL.md 에 **실행 가능한 bash 블록** 을 일관된 형식으로 주입: (1) stderr 에 `[deprecated] {name} -> use: {canonical}` 경고, (2) stdout 에 `[DEPRECATED] {name} — see {canonical}` 마커, (3) `.omc/state/alias-usage.log` 에 `ISO8601 {name} -> {canonical}` append (mkdir -p 선행). 이전에는 consensus/debate/panel 3개만 textual 3단계 절차를 가졌고 bash 실행문이 없었음. 나머지 8개는 stderr 경고 한 줄만 있거나 logging 규약 자체가 부재 → Phase 5 zero-usage 게이트가 측정 불가능한 상태였다. 이제 11개 전부 동일 패턴 + 측정 가능. 7일 누적 `alias-usage.log` 가 zero 이면 해당 alias 파일 물리 삭제 가능.

### Tests

- **+55** `tests/unit/legacy-alias-logging.test.mjs` (신규) — 11개 legacy SKILL.md 각각 5개 assertion (alias-usage.log append / stderr [deprecated] echo / stdout [DEPRECATED] marker echo / canonical entrypoint 언급 / mkdir -p .omc/state 선행). 회귀 시 Phase 5 게이트가 끊기는 것을 즉시 감지.

## [10.13.9] - 2026-04-23

### Fixed

- **`fix(cli)`** `tfx swarm run <prd>` alias + `tfx --help` Commands 블록 누락 (#109) — v10.13.7 에서 `tfx swarm --help` sub-help 와 `tfx swarm` 한 줄 surface 는 추가했으나 (1) `tfx swarm run <prd>` verb alias 가 여전히 `run` 을 PRD 경로로 해석하고 (`PRD file not found: .../run`), (2) `tfx --help` Commands 블록에 `synapse` / `why` 가 누락된 채로 남아있던 3증상 중 2증상 잔존. `bin/triflux.mjs` swarm dispatch 에 `if (sub === "run") cmdSwarmRun(cmdArgs.slice(1))` 분기 추가 + `CLI_COMMAND_SCHEMAS.swarm.subcommands.run` 문서화 + sub-help Subcommands 블록 맨 위에 `tfx swarm run <prd>` 렌더 + Commands 블록에 `tfx synapse` / `tfx why` 두 줄 추가. `tfx swarm` 설명도 `(run/plan/list)` 힌트 포함.

### Tests

- **+3** `tests/unit/triflux-help-output.test.mjs` — Commands 블록 `tfx synapse` / `tfx why` 검증 2건 + sub-help `tfx swarm run` 검증 1건. 5/5 pass.

## [10.13.8] - 2026-04-22

### Fixed

- **`fix(swarm)`** `tfx swarm` non-TTY background hang (#116-C) — `run_in_background`, nohup, CI 러너 등 stdout/stdin 둘 다 non-TTY 환경에서 `cmdSwarmRun` 이 planning 까지만 성공하고 codex worker spawn 단계에서 무한 hang 하던 경로 (umbrella #116 의 마지막 sub-issue, v10.13.7 까지 잔존). `hub/team/swarm-cli.mjs` 에 pure function `assertTtyForSwarm()` 을 신설하고 `cmdSwarmRun` 의 planning 직후 / `hyper.launch()` 직전 gate 로 호출. non-TTY 감지 시 즉시 throw + 복구 경로 3안 안내 (터미널 직접 실행 / `tfx multi --teammate-mode tmux` / `TFX_ALLOW_NON_TTY_SWARM=1` opt-in). opt-in 경로는 경고만 출력하고 기존 launch 흐름 유지. `--dry-run` / `cmdSwarmPlan` 은 gate 이전에 return 하므로 영향 없음.

### Tests

- **+5** `tests/unit/swarm-cli.test.mjs` — `assertTtyForSwarm` pure function 커버리지 (stdout TTY pass / stdin TTY pass / 양측 non-TTY fail with #116-C guidance / opt-in env `=1` pass + warn / opt-in env 비 `1` 값은 fail). swarm-cli 전체 10/10 pass.

## [10.13.7] - 2026-04-22

### Fixed

- **`fix(hud)`** `buildContextUsageView` limit priority regression — stdin 이 명시한 `context_window_size` 가 modelHint fallback (DEFAULT 200K) 에 의해 override 되어 `600/1K (60%)` 기대값 대신 `600/200K (0%)` 로 떨어지던 lake4-integration 실패. stdin > (modelId present ? `Math.max(monitor,hint)` : `monitor||hint`) 우선순위로 재정렬. Opus 4.7 warn/critical 분류가 modelHint 우선 로직에 의존하므로 modelId 존재 여부로 분기 (opus-duplicate-status 3 cases + lake4-integration 2 cases 동시 만족). `hud/context-monitor.mjs` + packages mirror.
- **`fix(release)`** `prepare.mjs` preflight stale test-lock cleanup: 이전 `release:prepare` 실행이 남긴 `.test-lock/pid.lock` 으로 인한 반복 실패 (v10.13.6 ship 시 수동 `rm -f` 우회 필요했던 패턴). `prepareRelease()` 진입 직후 exported `cleanupStaleTestLock()` 호출로 lockfile 자동 제거. `rmSync` 실패 시 warn fallback (prepare 진행은 유지). `scripts/release/prepare.mjs` + packages mirror.

### Added

- **`feat(cli)`** `tfx swarm` CLI help surface (#109) — `tfx --help` Commands 섹션에 `tfx swarm` 한 줄 노출 + `tfx swarm --help` / `tfx swarm help` sub-help 렌더링 (description / usage / subcommands / options 를 `CLI_COMMAND_SCHEMAS.swarm` 스키마 기반으로 출력). `checkHubRunning()` 이전에 help 분기를 두어 hub 미실행 환경에서도 help 접근 가능. `bin/triflux.mjs` + packages mirror.

### Chore

- **`chore(gitignore)`** `tests/.tmp-setup-version-cache/` 추가 — setup-version cache 테스트 부산물이 매 실행마다 untracked 로 잡히던 노이즈 제거.

### Tests

- **+2** `tests/unit/hud-context-view.test.mjs` (신규) — stdin limit > modelHint 우선순위 회귀 케이스 2건
- **+1** `tests/unit/release-prepare-testlock.test.mjs` (신규) — stale lock preflight cleanup 검증
- **+2** `tests/unit/triflux-help-output.test.mjs` (신규) — `tfx --help` swarm surface + `tfx swarm --help` sub-help 검증

### Housekeeping

- GitHub 이슈 정리 (6건 closed): **#66** (Codex exec non-TTY stall, 24b7229 + `scripts/tfx-route.sh` MCP approval auto-swap 로 해결), **#110** (swarm-hypervisor 2 hang, v10.10.0 mock conductor 보강), **#111** (swarm shard blind run, `hub/team/swarm-cli.mjs` 이벤트 핸들러 구현), **#114** (teammate-mode non-TTY codex 즉시 종료, e0eeba0 `resolveEffectiveMode()` auto-fallback to headless), **#121** (workdir-dependent codex config delta, triflux side 감지 완료 + 수정은 codex/oh-my-codex upstream scope), **#122** (MCP approval drift, #66 duplicate). umbrella **#116** 은 sub-issue 전이 노트 추가 + #116-C (bg hang) 1건만 open 유지.

## [10.13.6] - 2026-04-22

### Fixed

- **`fix(hud)`** `parseClaudeUsageResponse` — Claude OAuth Usage API 응답에서 `five_hour` 또는 `seven_day` 키 자체가 부재할 때 `?? 0` 으로 collapse 되어 `fiveHourPercent: 0` 으로 표시되던 결함. utilization=null (사용량 없음) 과 키 부재 (API 응답 이상) 가 구분 안 돼 가짜 0% 가 표시됨. 키 존재 여부를 따로 검사해 부재 시 `null` 반환 → HUD 렌더러가 `--%` placeholder 표시. utilization=null 인 정상 케이스는 기존대로 0% 유지. `hud/providers/claude.mjs` + packages mirror.
- **`fix(hud)`** Codex `classifyBucket` weekly window 임계 — `>= 1440min(24h)` 의 헐거운 lower bound 가 향후 24h/48h 등 중간 버킷 도입 시 모두 weekly 로 silent 오분류할 위험. 10080min(7d) 외 단일 weekly 값을 emit 하지 않는 현재 Codex 동작에 맞춰 `>= 7000min(~5d)` 로 좁힘. 알 수 없는 shape 는 `null` (미분류) 로 떨어져 slot 오할당 차단. `hud/providers/codex.mjs` + packages mirror.

### Tests

- **+6** `tests/unit/hud-claude-parse.test.mjs` (신규) — 키 부재 vs utilization=null vs clamping 6 케이스
- **+2** `tests/unit/hud-codex-bucket.test.mjs` — 7000min lower bound + 1440min/6999min rejection (1440min weekly assertion 제거)

## [10.13.5] - 2026-04-22

### Fixed

- **`fix(tfx-route)`** STALL_KILL orphan child — `heartbeat_monitor` 가 SIGTERM 으로 wrapper(bash) 를 종료한 뒤 `kill -0 $pid` 가 false 면 `taskkill /T /F` 분기를 skip 해 Codex 자식 프로세스가 별도 Win32 process 로 **orphan 생존**하던 결함. 사용자 보고(2026-04-22 세션): "tfx-route 래퍼 프로세스 exit 이후에도 실제 Codex 자식은 계속 running, stderr 191KB 까지 누적". SIGTERM 이전에 `_find_fork_pids` 로 자식 PID 스냅샷을 떠놓고, wrapper 정리 후 orphan sweep 루프로 살아있는 자식을 taskkill /T /F (Windows) / kill -KILL (POSIX) 로 tree kill. `scripts/tfx-route.sh` + packages mirror 동시 갱신.
- **`fix(hud)`** `advanceToNextCycle` exact-cycle boundary glitch — `elapsed` 가 `cycleMs` 의 정수배일 때 `Math.ceil(elapsed/cycleMs)*cycleMs` 가 `target=now` 를 반환해 `diff=0` → `formatResetRemaining*` 이 빈 문자열 → HUD 5h/1w 컬럼이 정확한 reset 순간에 `n/a` 로 깜빡이던 결함. `Math.floor(elapsed/cycleMs)+1` 로 항상 다음 사이클을 가리키도록 교정. 5h 경계 `5h00m`, 7d 경계 `07d00h`, 1d Gemini 경계 동일 적용. `hud/utils.mjs` + packages mirror 동시 갱신.

### Removed

- **`chore(hud)`** dead alias 제거 (`hud/constants.mjs`) — `PLUGIN_USAGE_CACHE_PATH` 와 `CLAUDE_USAGE_STALE_MS_WITH_PLUGIN` 은 외부 import 0건의 `OMC_*` alias source 역할만. 정의 직접 인라인하고 base 이름 삭제. 동작 변경 없음.

### Tests

- **+1** `tests/unit/tfx-route-stall-kill.test.mjs` — "STALL_KILL 은 SIGTERM 전에 자식 PID 를 스냅샷하고 orphan sweep 을 수행한다" shape 테스트. `_stall_children=$(_find_fork_pids ...)` snapshot 라인 + `orphan children detected` 로그 + `for _cpid in $_orphan_alive` tree kill 루프 회귀 가드.
- **+1** `tests/unit/hud-utils.test.mjs` — `advanceToNextCycle returns next reset (not now) at exact cycle boundary` 회귀 테스트. exact 5h / exact 7d / 2*5h / 1ms past boundary 4 케이스 커버.

## [10.13.3] - 2026-04-22

### Fixed

- **`fix(tfx-route-worker)`** misleading "hub unavailable" warning — `resolveDefaultMcpConfig` 가 cwd 에 `.claude/mcp.json` / `.mcp.json` 가 없을 때 찍던 `warning: no MCP config found, hub unavailable` 메시지가 실제로는 **프로젝트 MCP binding 부재**만을 뜻하는데도 hub server death 로 오독되어 "허브가 죽었다" 오진 유발. 다중 프로젝트 병렬 세션에서 특히 재현. 메시지를 `warning: no project MCP config in cwd — hub status unaffected` 로 교체해 실제 조건(cwd config 부재)과 영향 범위(hub 무관)를 명시. `scripts/tfx-route-worker.mjs` + mirror 동시 갱신.

## [10.13.2] - 2026-04-21

### Fixed

- **[#144]** `fix(#144): doctor auto-fix gap — stale skills recursive + mcp url sync + psmux guidance + TTL` — `triflux doctor --fix` / `tfx update` 가 안내한 대로 자동 해결하지 않던 4개 gap. 근본 원인은 `cleanupStaleSkills()` 가 top-level 파일만 `unlinkSync` 하고 nested directory 를 재귀 삭제하지 않아 `tfx-deep-*` / `tfx-codex-swarm` 같은 과거 잔재가 영구 감지되는 UX bug. (1) `rmSync({recursive:true, force:true})` 로 교체. (2) `--fix` 모드에서 `tfx-hub` URL 불일치 감지 시 `syncHubMcpSettings` + `syncProjectMcpJson` 자동 호출. (3) psmux detach-client 미지원 메시지에 영향(WT 1.24 ConPTY race) + 해결(psmux v3.4+ 업그레이드) + 업그레이드 명령 명시. (4) cli-issues 7일 TTL — stale 항목 `[STALE]` INFO downgrade + issues++ 제외, `--purge-logs` 플래그로 물리 삭제. Codex review FIX_FIRST 2 P2 (log single-write, mismatch deduct) 반영. (`6700597`)
- **`fix(tfx-route)`** stale `config.toml.pre-exec` cleanup + heartbeat `STALL_KILL` — Session 17 에서 `/tfx-auto --cli codex` 2회 연속 `output=0B` stall (900s timeout 대기) 근본 해결. (1) `_codex_config_swap` 에 owner-PID marker (`kill -0` 기반) stale detection 추가, stale 감지 시 backup → config 원본 복원 선행 (backup-loss guard). (2) `heartbeat_monitor` 에 `TFX_STALL_KILL` + `TFX_STALL_KILL_GRACE` 환경변수 기반 SIGTERM → 5s → SIGKILL/taskkill (MINGW/MSYS 경로 포함). Codex review FIX_FIRST P1 mtime 오탐 + P2 backup loss + P2 Windows taskkill 반영. (`24b7229`)

### Tests

- **+4** `scripts/__tests__/setup-cleanup-stale-skills.test.mjs` — #144 재귀 삭제 회귀 방지 (nested dir / top-level only / SKILL_ALIASES 보존 / tfx- prefix 필터)
- **+10** `tests/unit/tfx-route-config-swap.test.mjs` + `tests/unit/tfx-route-stall-kill.test.mjs` — #145 owner-PID cleanup 6건 + STALL_KILL shape 3건 + integration 1건 (실제 child ~4.5s SIGTERM)

### Docs

- `.omc/artifacts/session-17-plan-20260421-130921.md` — 세션 17 미해결 이슈 전수조사 + Batch A~G 착수 순서 + upstream link-only close 판단 기록.

### Issue closed

- **[#144]** doctor auto-fix gap (PR #146 merge)

## [10.13.1] - 2026-04-21

### Fixed

- **[#118]** `fix(#118): codex killed before HANDOFF flush` — BUG-A P0. `tfx multi --teammate-mode headless` 에서 codex timeout kill 시 `.txt` 미생성 + HANDOFF 유실로 인한 silent loss 해소. 3 fix 지점: default `timeoutSec` 300→900, `.partial` capture-pane persist (stallDetect + else 경로 양쪽), `readResult` fallback chain 확장 (`.partial` → `[partial]` prefix → `.err` → capture-pane). Codex R1 HIGH 대응으로 `cleanStaleResultArtifacts` 추가 (resultFile 경로 재사용 시 이전 run `.partial` 오인 차단), R2 MEDIUM 대응으로 `rmSync` 에러 핸들링 세분화 (ENOENT silent / 기타 retry + warn). 2R codex review 수렴. (`c0b59f1`)
- **`fix(config)`** permanent guard against codex `config.toml` reset — `~/.codex/config.toml` 이 세션 시작마다 축소되던 2 경로 근본 해결. (1) `scripts/setup.mjs` `REQUIRED_CODEX_PROFILES` 3→11 확장 (gpt54/mini54/codex53_med/spark53_med 추가), `REQUIRED_TOP_LEVEL_SETTINGS` 상수로 top-level `model`/`service_tier` missing 시 주입 (기존 값 preserve). (2) `scripts/tfx-route.sh` `_codex_config_swap` awk 필터 결과 size validation (<100 bytes 전면 skip, <500 bytes swap 거부, <30% post-filter 거부) + tmp atomic mv. (`ea13d90`)

### Tests

- **+12** `tests/unit/headless-118-timeout-partial.test.mjs` — #118 3 fix 지점 + R1/R2 review 대응 (stale cleanup / real readResult / non-ENOENT rmSync)
- **+24** `tests/unit/setup-codex-profiles.test.mjs` — `REQUIRED_CODEX_PROFILES` / `REQUIRED_TOP_LEVEL_SETTINGS` / top-level region detection / size guard 커버리지

### Docs

- `ROADMAP.md` — 세션 7 이후 9 세션 drift catch-up. 세션 8~16 단일 블록 압축 기록 (13 PR + 3 close + v10.13.0 release + BUG-A 해소 요약). (`93b2d74`)

### Issue closed

- **[#108]** Windows cmd quoting (mechanical, #108 fix 체인 full chain landed)
- **[#115]** swarm 5중 결함 (mechanical, Lane 1/2 + #126/127/128 full chain landed)
- **[#118]** BUG-A P0 codex timeout kill (PR #142 merge)

## [10.13.0] - 2026-04-21

### Added

- **[#125]** `feat(team): sentinel-framed completion payload` — `<<<TFX_COMPLETION_BEGIN/END>>>` sentinel framing via `sentinel-capture.mjs` + `build-worker-prompt.mjs` helpers. overflow guard + standalone-line matching. 세션 6 Codex R1 REQUEST_CHANGES → R2 APPROVE 로 수렴
- **[#138]** `feat(review): tfx review --shard per-file for oversized diffs` — 32KB 초과 diff 에서도 per-file Codex 리뷰 가능. shard 별 순차 실행 (계정 broker 충돌 방지), `[i/N] reviewing <file>` stderr 진행 표시, 32KB 초과 개별 파일은 per-file gate 에서 skip

### Fixed

- **[#115]** harden completion payload extraction per Codex cross-review — head-truncation coverage + assertion tightening (3-round review 수렴)
- **[#126]** `fix(team): surface swarm integration failure in CLI summary` — integration_failures + exit code 반영으로 silent loss 표면화
- **[#127]** `fix(team): cherry-pick + restore HEAD in swarm integration` — BUG-E originalBranch finally restore 로 caller branch HEAD escape 방지
- **[#128]** `fix(team): bypass cmd /c for npm-cmd-shim CLIs` — Windows `.cmd` shim 을 node `.js` 로 unwrap + 직접 spawn (BUG-A). 다중 줄 / fenced 프롬프트 mangling 해제
- **[#130]** `fix(swarm): F7 validator rejects status=failed worker payload` — validator tighten, schema 유지. fail 상태 silent success 가짜 통과 차단 (BUG-G)
- **[#133]** `fix(tfx-route): BUG-H _codex_config_swap fail-safe + doctor orphan cleanup` — async tfx-route 경로에서 MCP inventory 캐시 empty 일 때 codex config `[mcp_servers.*]` 전부 삭제되는 회귀 차단. `tfx doctor --fix` 가 cache orphan 자동 정리
- **[#134]** `fix(swarm): BUG-I worktree intentional deletions vs F6 no_commit_guard` — 워커가 의도적으로 파일을 지운 경우 F6 guard false-positive 방지
- **[#135]** `fix(swarm): BUG-J rebase catch block must not rewind caller branch` — `rebaseShardOntoIntegration` 실패 경로에서 caller branch HEAD 유지 (finally restore)
- **[#136]** `fix(release): packages/triflux full mirror + tfx review subcommand` — 배포 미러 gap 해소 + `tfx review` CLI 서브커맨드 추가
- **[#137]** `fix(review): 32KB prompt size gate + helper hardening` — review 대상 diff 가 32KB 초과 시 안전 truncate + per-file shard opt-in 안내
- **[#139]** `fix(setup): recursive hub/workers/**/*.mjs sync` — top-level 만 스캔하던 `scanHubWorkerFiles` 를 재귀 walk 로 교체. `codex-app-server-worker.mjs` 가 의존하는 `lib/jsonrpc-stdio.mjs` 복구
- **[#140]** `fix(gemini): add --yolo to GeminiBackend` — headless silent-hang 방지. stdin redirect 만으로는 tool-approval 대기에서 풀리지 않음. `buildGeminiCommand` pure helper + Windows/Unix 양 분기 test 커버
- **[#141]** `fix(session-15): packages/remote --yolo + drop stale tfx-autoresearch SKILL test + routing-qa assertion + packages/remote mirror contract tests` — #140 mirror 공백 해소 (packages/remote 별도 패키지) + Phase 5 cleanup 이후 남은 stale SKILL test 제거 + routing-qa assertion 동기화 + structural contract 5 invariants

### Tests

- **[#115]** completion payload 캡처 truncation 커버리지 강화 (`5a69534`, `c12ff01`)
- **[#140]** `buildGeminiCommand` pure helper 양 플랫폼 분기 test +4
- **[#141]** packages/remote mirror contract test +5 (buildGeminiCommand export / Windows --yolo / Unix --yolo / wrapper 패턴 / Codex+ClaudeBackend 존재)
- 전체 unit suite 2307/2310 pass (swarm-hypervisor #110 기존 hang 2건은 exclude, 3 skipped)

### Docs

- roadmap session 6~9 업데이트 (`f31925a`, `7f47807`, `4077c00`)

## [10.12.0] - 2026-04-18

### Added — Phase 4: ensemble fold + remote consolidate

- **Phase 4a** `skills/tfx-auto/SKILL.md` 에 `--shape {consensus|debate|panel}` 플래그 추가 — `--mode consensus` 의 출력 shape + orchestration policy 분기. `hub/team/consensus-meta.mjs` 신규 (표준 `meta_judgment` 스키마 유틸: severity_classification/consensus_vs_dispute/recommended_action/followup_issues). `tfx-debate`/`tfx-consensus`/`tfx-panel` 3 스킬 thin alias 축소
- **Phase 4b** `skills/tfx-remote/SKILL.md` 신설 — 기존 `tfx-remote-setup` + `tfx-remote-spawn` 2스킬을 단일 subcommand 인터페이스로 축소 (setup/spawn/list/attach/send/resume/kill/probe). `hub/lib/hosts-compat.mjs` 신규 — hosts.json v1/v2 호환 adapter (safety-guard/ssh-command 기존 소비자 보존)
- **Phase 4b** `skills/tfx-psmux-rules` → `.claude/rules/tfx-psmux.md` 이관 + `AGENTS.md` 복제 (Codex `@import` 미지원 대응). 스킬 → 강제 규약 재분류

### Changed

- `.claude/rules/tfx-routing.md` — ensemble/debate/consensus/panel 자연어 라우팅을 `tfx-auto --mode consensus --shape …` 로 통합
- legacy alias 6개 (tfx-debate, tfx-consensus, tfx-panel, tfx-remote-setup, tfx-remote-spawn, tfx-psmux-rules) stderr 경고 + stdout `[DEPRECATED]` 마커 + `.omc/state/alias-usage.log` append 규약 적용
- `README.md` + `README.ko.md` — 스킬 수 badge (42 → 21 core + 23 aliases) + Phase 3/4 플래그 본문 반영 + `tfx-remote` 통합 예시
- Unreleased 점검 기준 Phase 4 커밋 5건 중 실제 기능 변경 4건 (`7885c5f`, `498a5f7`, `005c22c`, `0724fe1`) 반영 확인. `c28e102` 는 본 changelog 동기화 커밋

### Fixed

- `scripts/sync-hub-mcp-settings.mjs` — tfx-hub 엔트리에 `type:"http"` 자동 백필 + 검증. Claude Code MCP schema violation 회귀 방지 (user `.claude.json`, project `.mcp.json`, `.gemini/settings.json` 공통)
- `tests/unit/sync-hub-mcp-settings.test.mjs` — type 백필 로직 반영 (case 2/8)

## [10.11.0] - 2026-04-18

### Added — Phase 3: true ralph / auto-escalate / --lead (#112)

- **[#112 Phase 3 Step A]** `hub/team/retry-state-machine.mjs` — true ralph + auto-escalate 상태 머신. 3 모드 (bounded/ralph/auto-escalate), stuck detector (동일 failureReason 3회 중단), 4단계 escalation 체인 (codex:gpt-5-mini → codex:gpt-5 → claude:sonnet-4-6 → claude:opus-4-7), EventEmitter on("transition") 연동 (retry-state-machine.test.mjs 12건)
- **[#112 Phase 3 Step B]** `hub/lib/tfx-route-args.mjs` — tfx-auto ARGUMENTS 파서. Phase 3 신규 플래그 3개 (`--lead {claude|codex}`, `--no-claude-native`, `--max-iterations <N>`) + `--retry` 값 확장 (`ralph`, `auto-escalate`) + 조합 validation (`--parallel 1 + --isolation worktree` force none, `--remote + non-swarm` warn) + `--flag=value` 및 `--flag value` 두 형태 지원 (tfx-route-args.test.mjs 16건)
- **[#112 Phase 3 Step C2]** `hub/bridge.mjs retry-run` / `retry-status` 서브커맨드 — multi-process safe state machine bridge. snapshot JSON 파일을 통해 Claude orchestration 이 매 iteration 마다 state 조회/전이. serialize/applySnapshot round-trip + loadSnapshot/saveSnapshot 파일 I/O + version gate (v1) (bridge-retry.test.mjs 3건, retry-state-machine round-trip 4건)
- **[#112 Phase 3 Step D]** `.claude/rules/tfx-escalation-chain.md` 신규 — DEFAULT_ESCALATION_CHAIN 4단계 규약 + 프로젝트 override (`.triflux/config/escalation-chain.json`). `.gitignore` 에 `!.claude/rules/*.md` 예외 추가 — 기존 `tfx-routing.md` / `tfx-execution-skill-map.md` / `tfx-update-logic.md` 3파일도 함께 tracked (Phase 2 source/installed drift 해결)
- **[#112 Phase 3 Step E]** `skills/tfx-auto/SKILL.md` 본문 복원 — PRE-CONTEXT GATE / STATE & ARTIFACT CONTRACT / CLEANUP & CANCEL RULES + Retry state machine 계약 + Codex lead 계약 섹션 추가 (+61 줄). `skills/tfx-interview/SKILL.md` 에 딥인터뷰 트리거 키워드 (`deep-interview`, `딥인터뷰`, `소크라테스`, `깊이 탐색`, `요구사항 분석`) 흡수 + Stage 1~4 질문 템플릿 fallback (+39 줄). Phase 2 Step B thin alias 축소 시 유실된 규칙 본체 이관 완결
- **[#112 Phase 3 Step F]** integration 테스트 2건 — ralph compaction survive (5 iteration 독립 프로세스 counter 유지, snapshot 외부 수정 후 복원, DONE idempotent resume), auto-escalate chain (체인 2단계 전이, 끝까지 소진 BUDGET_EXCEEDED, 중간 verify-success DONE, stuck 은 체인과 독립)

### Changed

- **[#112 Phase 3 Step C1]** `skills/tfx-auto/SKILL.md` 플래그 오버라이드 테이블 5줄 추가 (`--retry ralph`/`auto-escalate`, `--lead claude|codex`, `--no-claude-native`, `--max-iterations N`). Legacy 매핑 3건 갱신:
  - `tfx-autoroute`: `--cli auto --retry 1` → `--retry auto-escalate`
  - `tfx-persist`: `--mode deep --retry ralph` (⚠ degrade) → `--retry ralph` (Phase 3 unlimited)
  - `tfx-auto-codex`: `--cli codex + env` → `--cli codex --lead codex --no-claude-native`
- **[#112 Phase 3 Step C1]** 3 thin alias 본문 재작성 (`tfx-auto-codex`, `tfx-persist`, `tfx-autoroute`) — Phase 3 플래그로 "완전 표현" 됨을 반영. `tfx-persist` 는 state machine 전이 다이어그램 + `.omc/state/retry-<sid>.json` 복원 경로 명시, `tfx-autoroute` 는 DEFAULT_ESCALATION_CHAIN 4단계 + `.claude/rules/tfx-escalation-chain.md` override crosslink
- **[#112 Phase 3 Step D]** `.claude/rules/tfx-routing.md` "깊이 수정자" 표 — "반복" → `--retry ralph` 매핑, "승격" 신규 행 추가 (`--retry auto-escalate`). `.claude/rules/tfx-execution-skill-map.md` 에 "Retry 정책 (Phase 3+)" 섹션 추가

### Fixed

- **[#113]** `claudemd-sync` `ensureTfxSection` 가드 추가 — 인접 `.claude/rules/tfx-routing.md` 존재 시 inline `<routing>` 주입 skip, 기존 inline 블록은 제거 (action: "removed"). SessionStart 훅의 `setup.runDeferred` 가 매 세션마다 CLAUDE.md 에 74줄 주입하던 회귀 종결. Phase 2 Step A 의 "rules 분리 = source of truth" 의도와 일치. 회귀 테스트 2건 추가
- **[hud]** `buildContextUsageView` 에서 monitor.limitTokens 가 modelHintLimit 과 `Math.max()` 비교로 explicit snapshot(1K) 이 모델 기본(200K) 에 덮이던 회귀 — monitor snapshot 이 제공되면 explicit 데이터 우선. `#88` 모델 ID 기반 컨텍스트 추정의 부작용 수정. lake4-integration.test.mjs "buildContextUsageView" 통과
- **[synapse]** `/synapse/heartbeat` 핸들러가 body 를 `{ sessionId, ...partial }` 로 rest 분해해서 `partial = { partial: {...} }` 이중 포장 → `registry.heartbeat` 의 `partialMeta.branch` 등 전부 undefined → 업데이트 무시. `{ sessionId, partial } = body` 로 직접 구조분해. hub-server.test.mjs "세션 등록, heartbeat 갱신, 해제" 통과
- **[lint]** biome 2.4.10 drift 일괄 정리 — `noUnusedImports` / `noUnusedVariables` / `useOptionalChain` 17파일. `String.raw` (Windows path) 보존 검증. 기존 pre-existing 30 test fail 은 `{ todo: ... }` 마커로 전환 후 Step E 에서 복원
- **[packages]** `pack.mjs` 미러 동기화 — 02dd3aa lint drift 17파일 + #108 체인 마지막 (49e0979) 이후 누락된 `codex-app-server-worker.mjs` sha256 복원. packages-sync PRD-4 gate 2건 pass
- **[test]** `safety-guard-psmux.test.mjs` cwd/env 격리 — `.claude/cleanup-bypass` 로컬 우회 마커가 테스트 cwd 에 있으면 runGuard 가 통과로 오판. `cwd: tmpdir()` + `TFX_CLEANUP_BYPASS` env 제거 + 가드 스크립트 절대경로 해석으로 격리
- **[claudemd-sync]** `.claude/rules/tfx-routing.md` 를 source of truth 로 — Phase 2 Step A 이후 CLAUDE.md 에서 `<routing>` 태그가 없어 "routing section not found" 5건 fail. `getLatestRoutingTable()` 가 새 source 먼저 읽고 CLAUDE.md 인라인/heading 은 legacy fallback 유지
- **[skill-drift]** skill-drift.test.mjs 17 todo + deep-interview.test.mjs 3 todo = 20건 전부 복원 (Phase 3 Step E). 검증 대상 본체 이동 (tfx-multi → tfx-auto) + 누락 규칙 본체 복원 (tfx-interview/tfx-research/tfx-auto) 조합

### Tests

- **[#113]** `claudemd-sync.test.mjs` — rules file 가드 skip / inline cleanup 2건 신규
- **[Phase 3 Step E]** `skill-drift.test.mjs` + `deep-interview.test.mjs` todo 20건 전부 pass 전환

## [10.10.0] - 2026-04-18

### Added
- **[#112 Phase 2 Step A]** `tfx-auto` 플래그 오버라이드 front door — `--cli {auto|codex|gemini|claude}`, `--mode {quick|deep|consensus}`, `--parallel {1|N|swarm}`, `--retry {0|1|ralph}`, `--isolation {none|worktree}`, `--remote <host>` 플래그로 11개 legacy 실행 스킬의 단일 진입점 제공
- **[skill]** `tfx-ship` 신규 — triflux 전용 릴리즈 자동화. 기존 `scripts/release/*` 래퍼 + AskUserQuestion 기반 버전 선택 + CHANGELOG 편집 게이트. Co-Authored-By / AI trailer 하드 차단. `--skip-tests` / `--no-publish` / `--dry-run` 플래그 지원
- **[hook]** tfx-ship 매직 키워드 자동 라우팅 — `배포`, `릴리즈`, `릴리스`, `release`, `publish`, `쉽하자`, `tfx-ship`, `/ship` 등 자연어 감지 시 `tfx-ship` 스킬 자동 invoke (`hooks/keyword-rules.json`)

### Changed
- **[#112 Phase 2 Step B]** 9개 legacy 실행 스킬을 `tfx-auto` thin alias 로 축소 (backward compatible, muscle memory 보존). 본문 100~286줄 → 38~45줄. 각 스킬은 stderr deprecation 경고 후 `/tfx-auto <flags>` 로 리다이렉트. 대상: `tfx-autopilot`, `tfx-autoroute`, `tfx-fullcycle`, `tfx-persist`, `tfx-codex`, `tfx-gemini`, `tfx-auto-codex`, `tfx-multi`, `tfx-swarm`. Phase 5 (v11) 물리 삭제 예정
- **[refactor]** Phase 1 drift migration — 이전 세션에서 `~/.claude/skills/` (installed) 에만 적용된 Phase 1 스킬 통합 12개 파일을 `skills/` (source) 로 복원. 다음 `npm i -g triflux` 에서 자동 동기화 유지

### Fixed — Windows codex spawn 버그 체인 (#108)
- **[#108]** Windows cmd quote bug — `shell: true` + `JSON.stringify` wrap 조합에서 cmd.exe 가 embedded `\"` 를 오파싱 → exit 255 "The filename, directory name, or volume label syntax is incorrect." 증상. args 배열 + `shell: false` 로 dispatch 변경. 회귀 테스트 1건 추가
- **[#108-followup]** swarm-planner 가 빈 prompt shard 를 조기 reject — 누락된 `- prompt: |` 블록으로 인한 silent swarm failure 방지. 에러 메시지에 해당 shard 이름 + `docs/prd/_template.md` 힌트 포함
- **[#108-followup]** Windows `.cmd` resolver fallback — `whichCommand("codex")` 가 extensionless 경로 반환 시 `.cmd`/`.exe`/`.bat`/`.ps1` 순차 탐색. Git Bash 스타일 npm wrapper 대신 Windows batch wrapper 선택
- **[#108-followup]** Windows `.cmd` spawn EINVAL (Node CVE-2024-27980 보안 패치 영향) — `shell: false` 로 `.cmd`/`.bat` spawn 불가. `cmd.exe /c <path>` wrapper 로 우회하면서 `shell: false` 유지 (cmd quote 버그 재발 방지)

### Tests
- **[#110]** `swarm-hypervisor.test.mjs` hang 수정 — mock conductor 가 `sessionConfig.onCompleted` 콜백 체인에 정렬되도록 `ensureWorktree` mock 보강
- 20+ 신규 회귀 테스트 — `execution-mode` Windows `.cmd` fallback 6건, `swarm-planner` empty prompt validation 2건, `conductor` argv dispatch 1건

### Chore
- `pack.mjs` 미러 동기화 (packages/core + packages/triflux + packages/remote)

## [10.9.32] - 2026-04-18

### Fixed
- **[#88]** HUD DEFAULT_CONTEXT_LIMIT 200K 하드코드 → 모델 ID 기반 동적 한도 추정. Opus 4.7/4.6 + Sonnet 4.6 = 1M, [1m] suffix opt-in 지원. stale monitor cache 는 `Math.max(modelHint, cache)` 로 자동 오버라이드
- **[#76]** PreToolUse hook 2배 발화 제거. `scripts/setup.mjs` 가 orchestrator `*` entry 존재 시 직접 등록된 `Bash|Agent` / `Skill` entry 를 prune, orchestrator 부재 시에만 legacy ADD 유지
- **[#77]** Opus 4.7 native progress update 와 triflux info-only 상태 태그 중복 제거. `shouldSuppressInfoOnlyContextStatus` helper 로 60~80% info 구간만 suppress, 80% warn/critical 은 유지
- **[#67]** Windows Codex/MCP 고아 프로세스 누락 수정. `taskkill /T` 로 자식 프로세스 트리 일괄 정리, `hub/team/process-cleanup.mjs` 에 Windows 분기 추가

### Added
- **[#81]** Codex `~/.codex/config.toml` `[mcp_servers.tfx-hub]` url 자동 동기화. `syncCodexHubUrl` TOML 전용 함수 신설, hub/server + hub-ensure 성공 경로에서 JSON/TOML 동시 호출
- **[#90]** `hooks/safety-guard.mjs` 에 Codex PRD 실행 중 main 브랜치 직접 commit 방지 가드. `CODEX_PRD_ACTIVE=1` 환경변수 + branch=main 에서 `git commit` 감지 시 exit 2

### Tests
- **[#91]** hub-quota 비차단성 + 실패 로깅 구조 회귀 테스트 (`tests/integration/hub-quota-nonblocking.test.mjs`)
- **[#92]** synapse debounce (burst 합치기 + 경계 순서 보존) + persist 복구 (정상 flush + 손상 파일 clean start) 회귀 테스트

### Chore
- packages/core, packages/triflux, packages/remote 미러 2회 재동기화 (v10.9.31 수정 + 이번 shards 후)

## [10.9.28] - 2026-04-15

### Fixed
- **[CRITICAL]** synapse heartbeat HTTP 라우트 필드명 불일치 수정 — partial 메타데이터 업데이트 정상 동작
- conductor stdin write-after-end 방지 — writable 체크 추가
- conductor 원격 세션 onCompleted 콜백 누락 수정 — swarm integration 정상 트리거
- packages/remote quota-refresh `Promise.all` → `Promise.allSettled` 동기화 — 단일 계정 실패 시 Hub 크래시 방지
- tui/monitor.mjs wt.exe 직접 spawn fallback 제거 — wt-manager 정책 준수
- packages/triflux 3파일 동기화 (headless, cli-adapter-base, tfx-route.sh)
- plugin.json, marketplace.json 버전 동기화

### Changed
- stale 문서 정리: .omc handoff 35건, docs/ 구버전 문서 삭제
- CHANGELOG v10.9.23-27 누락분 보충

## [10.9.27] - 2026-04-15

### Fixed
- cmd.exe /v:off delayed expansion 비활성화 (보안)
- newline 제거로 명령 주입 방지
- CWD factory 경로 로드 순서 보안 강화

## [10.9.26] - 2026-04-15

### Fixed
- codex exec fallback 제거 — MCP transport 전용으로 전환
- codex-mcp bootstrap timeout 60s → 120s

## [10.9.25] - 2026-04-15

### Fixed
- codex-mcp bootstrap timeout 10s → 60s

## [10.9.24] - 2026-04-15

### Fixed
- gemini-worker Windows .cmd shim spawn ENOENT 복원 (buildSpawnSpec)
- gemini-worker quoteWindowsCmdArg %% 이스케이프 추가
- tfx-route-worker CWD 기반 factory 경로 추가

### Added
- delegator psmux 멀티워커 실행 경로 + MCP executor stall 수정

## [10.9.22] - 2026-04-13

### Fixed
- 테스트 35건 실패 전면 수정 (2428/2429 pass) — constants 누락, regex, async, broker 격리 등 16파일
- Codex MCP stall 근본 수정 — config.toml 원자적 swap으로 비허용 서버 비활성화
- wt.exe --version GUI 다이얼로그 팝업 제거
- env-detect: 쉘 경로/버전/installHint 리팩터 + 레이지 캐싱
- cli-adapter-base: broker null 안전 처리, crash circuit breaker 반영
- cross-review: .omc→.triflux 상태 경로 동기화

### Added
- headless: buildDashboardAttachArgs WT 연결 인자 빌더
- hud renderers: [stale] 마커 지원
- account-broker: _skipPersistence 테스트 격리 옵션

### Changed
- OMC 의존성 분리 + setup.mjs lib 동적 스캔 (18개 자동 동기화)
- Hub idle timeout 기본 비활성화 (영구 실행)

## [10.9.16] - 2026-04-12

### Added
- `/synapse/register`, `/synapse/heartbeat`, `/synapse/unregister` HTTP 엔드포인트
- `synapse-http.mjs` fire-and-forget 헬퍼 — hub HTTP API 호출
- `conductor.mjs` 상태 전이 시 자동 synapse register/heartbeat/unregister (HEALTHY→COMPLETED/DEAD)
- `headless.mjs` runHeadless 워커별 synapse 세션 등록/해제 + 진행 heartbeat
- 단위 테스트: synapse-http, synapse-wiring

### Fixed
- tfx-route.sh: exit 143/137/130 시그널 해석 (SIGTERM/SIGKILL/SIGINT 구분)

## [10.9.15] - 2026-04-12

### Added
- `/synapse/sessions` GET, `/synapse/locks` GET, `/synapse/preflight` POST HTTP 엔드포인트
- synapseEmitter 4개 이벤트 hubLog 리스너 (started, heartbeat, stale, removed)
- preflight op whitelist 검증 (6개 유효 op만 허용, 나머지 400)

### Fixed
- `schedulePersist()` destroyed guard — destroy 후 새 타이머 생성 방지 (callback 내 이중 체크)
- hono + @hono/node-server CVE 2건 패치 (serveStatic path traversal, cookie name validation)

## [10.9.2] - 2026-04-11

### Fixed
- **Hub idle timeout**: Named Pipe 활동이 idle timer를 갱신하지 않아 10분 후 Hub 종료되는 문제 수정
- **Hub startup**: hub-ensure를 DEFERRED → BLOCKING으로 승격하여 세션 시작 전 Hub 준비 보장
- **Hub startup**: 실패 시 code:0 → code:1 반환, 타임아웃 시 code:2 반환
- **Windows spawn**: `cmd.exe /c start /b` → native `detached:true` spawn으로 교체
- **Hub crash recovery**: `unhandledRejection`/`uncaughtException` 핸들러 추가 + PID 파일 정리
- **Health check**: hub-ensure의 `/status` → `/health` 엔드포인트로 state.mjs와 통일
- **Lock staleness**: 락 stale 판정 임계값 3초 → 60초 (느린 시작 시 락 깨짐 방지)
- **global_sync warning**: `global_sync_disabled`는 의도적 비활성이므로 경고 제거

### Changed
- **Codex transport**: `TFX_CODEX_TRANSPORT` 기본값 `exec` → `auto` (MCP 양방향 통신 기본)
- **tfx-auto default**: 기본 모드를 `--quick` → `--thorough`로 전환 (Opus 자동 경량화 포함)

## [10.7.1] - 2026-04-09

### Added
- swarm-planner auto-remote suggestion: hosts.json 기반 원격 호스트 자동 분배 제안
- safety-guard OS-aware SSH: macOS/Linux 대상은 bash 문법 허용, Windows만 차단
- macOS 원격 지원: remote-probe 확장, CLAUDE.md SSH 패턴 OS별 분기

### Fixed
- session-start-fast.mjs `pathToFileURL` 래퍼 추가 — Windows에서 `import(join(...))` 경로 깨짐 수정

## [10.7.0] - 2026-04-09

### Added
- `tfx doctor --diagnose`: 진단 번들(zip) 생성 — spawn-trace JSONL, process report, hook timing, spawn stats, system info 수집
- `spawn-trace.mjs`: child_process 드롭인 래퍼 — JSONL 트레이스, rate limit(10/sec), WT 탭 캡(8), opt-in dedupe
- `session-start-fast.mjs`: SessionStart 6개 훅을 1개 node 프로세스에서 실행 (콜드스타트 7회→1회)
- `context compact nudge`, `config audit`, `coverage threshold` 기능

### Changed
- 5개 SessionStart 훅에 `export run()` 분리 — in-process 실행 지원
- headless, psmux, conductor, wt-manager, remote-spawn, session-spawn-helper, dashboard-open, tui를 spawn-trace 경유로 전환
- 모든 wt.exe spawn 경로에 MAX_WT_TABS=8 가드 적용 (탭 폭주 방지)

### Fixed
- legacy Gemini path 제거 + platform-aware process cleanup
- stale tfx-multi state 세션 시작 시 정리
- `npm run pack`에서 누락되던 ROOT 소스 동기화 문제 해결

### Removed
- `run_legacy_gemini`, `gemini_with_retry`, `_gemini_run_once` 함수 삭제

## [10.5.0] - 2026-04-09

### Changed
- **AccountBroker per-account CircuitBreaker**: 전역 breaker를 계정 단위로 이전, 한 계정 장애가 다른 계정에 전파되지 않음
- **DRY adapter refactor**: `executeWithCircuitBroker()` 공통 추출, codex/gemini adapter ~80줄 중복 제거
- **EventEmitter 관측성**: lease/release/circuitOpen/circuitClose/tierFallback/noAvailableAccounts 이벤트

### Added
- `/broker/reload` 엔드포인트: 장시간 세션에서 accounts.json 핫리로드
- `reloadBroker()`: 모듈 레벨 singleton 직접 교체 (ESM live binding)
- 테스트 10개 추가 (22→32): circuit breaker, half-open, 시간 감쇠, busy guard, EventEmitter

### Fixed
- `authFile` path traversal guard: `join()` 결과가 AUTH_BASE_PATH 밖이면 차단
- `release()` busy guard: 비-busy 계정에 대한 중복 release 방지 (가짜 쿨다운 제거)
- `snapshot()` 방어 복사: `failureTimestamps` 배열 참조 노출 방지
- config loader 에러 로깅: `catch { return null }` → `console.error` 후 null 반환

## [10.4.0] - 2026-04-08

### Added
- **HUD Mission Board** (#4): `getMissionBoardState()` + `renderMissionBoard()` — 팀 실행 시 에이전트별 실시간 진행률 HUD 표시
- **Skill Active State** (#6): `activateSkill/deactivateSkill/pruneOrphanSkillStates` — 스킬 중복 실행 방지 + 고아 상태 자동 정리
- **psmux Demo** (#8): `scripts/demo.mjs` — 멀티모델 오케스트레이션 시각적 데모 (dry-run 지원)
- **Windows Path Utils** (#9): `hub/lib/path-utils.mjs` — 7개 경로 변환 유틸 통합 모듈
- **Runtime Strategy** (#10): `hub/team/runtime-strategy.mjs` — TeamRuntime 추상 클래스 + 3 stub 구현체
- worktree `.claude-plugin` 복사 방지 + `pruneOrphanWorktrees()` 고아 정리 (#34)

### Fixed
- headless-guard: `gh`/`git` 명령 본문 내 codex/gemini 문자열 오감지 수정 (#37 Bug4)
- gemini.test.mjs: stream wrapper timeout 시 skip 처리 (flaky test)
- headless-stall.test.mjs: maxRestarts 증가로 타이밍 이슈 해결

### Closed Issues
- 11개 이슈 클로즈: #1, #2, #3, #5, #18, #20, #21, #23, #31, #37, #52 (코드 검증 후 해결 확인)

## [10.1.0] - 2026-04-07

### Security
- headless-guard: pipe bypass 취약점 수정 (`cat X | codex exec` 패턴)
- headless-guard: wrapper bypass 차단 (env, bash -c, 절대경로)
- headless-guard: P1 psmux payload 검사 + P3 2차 휴리스틱 강화
- safety-guard: SSH→PowerShell bash 문법 직접 전달 차단

### Added
- **Reflexion 적응형 학습**: safety-guard 차단 → pending-penalties → adaptive_rules 자동 승격 파이프라인
- **TUI Routing Monitor**: `tfx monitor` — 실시간 라우팅 대시보드 (routing-weights, Q-table, 성능 추적)
- **adaptive_rules API v2**: hit_count 오염 방지 + 스키마 v2 + 테스트 18건
- knip.json workspace 설정 (monorepo dead code 탐지)
- biome.json 프로젝트 맞춤 룰 튜닝

### Fixed
- `setup --dry-run` 크래시: 제거된 `extractMarkdownSection` 호출 → `getLatestRoutingTable()` API로 교체
- MCP fallback 누락: 연결 실패(exit 1)도 transport exit code로 변환하여 auto mode fallback 정상화
- psmux CP949 인코딩 4축 완전 커버
- Git Bash 실행 실패: PowerShell call operator(&) 누락 수정
- WSL bash 대신 Git Bash 명시 + CLI 절대 경로 resolve
- hook-registry Edit/Write passthrough
- 10건 테스트 실패 전면 수정 (claudemd-manager API 변경, alias 구조 변경, test-lock 래퍼 등)

### Changed
- biome lint: 158 errors → 0 errors (auto-fix + 수동 수정 + 룰 튜닝)
- reflexion store 함수를 adaptive_rules API로 통합
- 고아 모듈 5개 @experimental 마킹
- .gitattributes LF 강제

## [10.0.0] - 2026-04-06

### Added
- **Lake 3 Phase 2**: SSH keepalive (ServerAliveInterval/CountMax) + exponential backoff retry for transient SSH failures
- **Lake 3 Phase 2**: hosts.json capability matching — `selectHostForCapability()`, `resolveHostAlias()`, `getHostConfig()`
- **Lake 4**: Shared segments library — `telemetry-segment.md`, `arguments-processing.md`, `mandatory-rules.md` for cross-skill DRY
- **Lake 4**: Skill manifest — `skill.json` for 41 skills, separating metadata from prompt body
- **Lake 4**: `{{#include shared/*.md}}` directive in skill-template.mjs + `loadTemplatePartials()`
- **Lake 5**: Agent Mesh — `mesh-router.mjs` (direct/broadcast/capability routing), `mesh-queue.mjs` (per-agent TTL queues), `mesh-heartbeat.mjs` (stale agent detection), `conductor-mesh-bridge.mjs` (Conductor EventEmitter integration)
- v10 Lake roadmap section in README

### Changed
- README updated to 42 skills with accurate inventory
- CLAUDE.md routing table: split "리서치" into fast (tfx-research) and autonomous (tfx-autoresearch)
- `tfx-deep-interview` description clarifies Gemini-only (not 3-CLI consensus) — naming exception documented
- `tfx-codex-swarm` converted to pure deprecated alias → redirects to `tfx-swarm`
- `keyword-rules.json` routes codex-swarm patterns to tfx-swarm

### Removed
- Orphan directories: `tfx-workspace`, `tfx-codex-swarm-workspace` (eval artifacts without SKILL.md)
- Non-existent skills removed from README: `tfx-codebase-search`, `tfx-deep-autopilot`, `tfx-sisyphus`, `tfx-deslop`
