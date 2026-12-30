---
internal: true
name: tfx-review
description: "코드 리뷰가 필요할 때 사용한다. 'review', '리뷰해줘', '코드 봐줘', '이거 괜찮아?', 'PR 리뷰', '변경사항 확인', '꼼꼼히 리뷰', 'deep review', '심층 리뷰', '보안까지 리뷰', '다각도 리뷰', '코드 검증', '전방위 검증' 같은 요청에 반드시 사용."
argument-hint: "[파일 경로 또는 변경 설명] [--quick]"
---

# tfx-review 코드 리뷰

> **ARGUMENTS 처리**: 이 스킬이 `ARGUMENTS: <값>`과 함께 호출되면, 해당 값을 사용자 입력으로 취급하여
> 워크플로우의 첫 단계 입력으로 사용한다. `--quick` 플래그 감지 시 quick 경로로 분기.

## QA·검증 요청의 경계

테스트·검증 요청은 성격에 따라 나눈다.

| 요청 | 처리 |
|------|------|
| 변경분의 정확성·엣지 케이스·보안·성능 판정 | 이 스킬 Deep 모드. 테스트를 돌렸다면 그 결과를 리뷰 입력에 넣는다 |
| 테스트 실행 → 실패 수정 반복 | `tfx-auto` (기본 `--retry 1`의 bounded verify→fix 3회) |
| 브라우저·사용자 흐름 검증 | gstack `/gstack-qa` |

---

## 모드 선택

`--quick`이면 Quick, 그 밖에는 Deep을 쓴다. Deep은 작성 벤더를 뺀 서로 다른 두 벤더가 상대의 결과를 보지 않고 같은 기준 전체를 리뷰한다. 두 벤더가 함께 찾은 지적과 단독 지적을 구분한다.

---

## Deep 모드 (기본)

### 규칙

1. `codex exec`, `agy --print`와 deprecated Gemini CLI를 직접 호출하지 않는다. `tfx multi` headless 워커로만 실행한다.
2. 코드를 실제로 쓴 벤더를 확인해 `TFX_REVIEW_AUTHOR=codex|claude|antigravity`로 넘긴다. 리뷰를 요청한 리드의 벤더가 아니다. 여러 벤더가 함께 썼거나 확인할 수 없으면 값을 넘기지 않고 `env -u TFX_REVIEW_AUTHOR`로 상속도 끊는다.
3. 두 워커 모두 역할을 `code-reviewer`로 적는다. 벤더는 `--assign`의 CLI가 아니라 라우터가 작성 벤더와 사용량을 보고 정하며, 두 워커에 서로 다른 후보를 준다.
4. 리뷰 대상은 파일로 넘긴다. diff 원문을 셸 인자에 넣으면 안의 `$(...)`와 백틱이 실행된다.
5. Bash는 `run_in_background=true`로 실행하고 작업 알림이 온 뒤 결과를 읽는다. foreground는 600초에 끊긴다.

### Step 1: 리뷰 대상 수집

`git diff HEAD`(없으면 `git diff HEAD~1`) 또는 사용자 지정 파일 목록을 임시 파일에 쓴다. 이 파일은 두 워커가 끝난 뒤 지운다.

```bash
ctx=$(mktemp "${TMPDIR:-/tmp}/tfx-review.XXXXXX")
git diff HEAD > "$ctx"
[ -s "$ctx" ] || git diff HEAD~1 > "$ctx"
echo "$ctx"
```

### Step 2: 독립 리뷰 실행

아래 `<대상 파일>`에 Step 1이 출력한 경로를 넣는다.

```bash
review="리뷰 대상은 <대상 파일> 이다. 파일 전체를 끝까지 읽고 리뷰하라. 경로 목록이면 그 파일들을 읽는다.
기준: 로직 결함, 아키텍처 위반, 보안 취약점, 성능 병목, 누락된 에러 처리, 요청 범위를 넘은 변경과 과잉 추상화.
주석, 테스트, 추상화를 더하자는 제안은 하지 않는다.
지적마다 파일, 줄, 심각도(critical/high/medium/low), 분류, 실패하는 조건, 수정안을 적는다."
TFX_CLI_MODE=auto TFX_REVIEW_AUTHOR="<작성 벤더>" tfx multi --teammate-mode headless --timeout 1800 \
  --assign "codex:$review:code-reviewer" --assign "claude:$review:code-reviewer"
```

작성 벤더를 모르면 `tfx multi` 앞을 `env -u TFX_REVIEW_AUTHOR TFX_CLI_MODE=auto`로 바꾼다. 셸에 `TFX_CLI_MODE`가 고정돼 있으면 두 워커가 같은 벤더로 가므로 항상 `auto`를 적는다.

### Step 3: 실제 리뷰 벤더 확인

실행 도중 한도 초과로 다른 벤더가 이어받을 수 있어 배정한 CLI로 판단하지 않는다. 출력에 나온 결과 색인 JSON의 `review`를 읽는다.

| `review.independentVendors` | 뜻 | 보고 |
|------|------|------|
| `2` | 작성 벤더를 뺀 두 벤더가 끝냈다 | 합의 점수를 낸다 |
| `1` 또는 `0` | 한 벤더만 끝냈거나 작성 벤더가 대신했다 | 합의 점수 없이 리뷰어별 결과만 보고한다 |
| `null` | 작성 벤더를 넘기지 않았다 | 독립 여부를 미확인으로 적고 합의 점수를 내지 않는다 |

`review.unconfirmed`에 있는 리뷰어는 완료로 세지 않는다. 해당 워커의 `resultFile`과 `.err`를 읽고 빠진 리뷰만 다시 맡긴다.

### Step 4: 지적 대조

같은 파일에서 ±5줄 안에 있고 분류가 비슷한 지적은 하나로 합친다. 심각도는 투표수로 정하지 않고 근거와 영향으로 정한다. 단독 지적은 근거를 직접 확인하고 따로 보고한다.

`independentVendors`가 2일 때만 `consensus_score = 두 벤더가 함께 찾은 지적 / 전체 고유 지적 × 100`을 적는다. 지적이 없으면 계산하지 않는다.

### Step 5: 종합 보고서

```markdown
## Deep Code Review: {target}
**작성 벤더**: {author} | **리뷰 완료 벤더**: {vendors} | **Consensus Score**: {score}% 또는 "해당 없음: {이유}"

### Critical
- [C1] `{file}:{line}`: {description}
  - 지적한 벤더: {vendors}
  - **Fix**: {suggestion}

### High
- ...

### Medium
- ...

### 단독 지적과 근거
- [U1] `{file}:{line}`: {description} (by {vendor})
```

### 오류 처리

| 오류 | 조치 |
|------|------|
| 타임아웃 | 결과 색인과 부분 출력을 확인하고 끝나지 않은 리뷰만 다시 맡긴다 |
| `tfx multi` 명령 실패 | stderr와 `tfx check` 결과를 확인한다. tmux나 psmux가 없으면 Quick으로 실행하고 단일 리뷰라고 적는다 |
| 쓸 수 있는 리뷰 벤더가 없음 | 리뷰하지 못했다고 보고한다. 리드가 직접 읽은 내용을 독립 리뷰로 적지 않는다 |

---

## Quick 모드 (`--quick` opt-out)

> **명시적 호출만**. "빨리 한 번만 봐줘" 같은 맥락.
> **HARD RULE**: 리뷰 결과 생성 시 Claude가 직접 git log/diff 실행 금지. 작성 벤더를 `TFX_REVIEW_AUTHOR`로 넘기고 `tfx-route.sh code-reviewer`에 위임한다.

### Step 1: 리뷰 대상 식별
```
우선순위:
  1. 사용자 지정 파일 경로
  2. git diff (staged + unstaged)
  3. 최근 커밋 → git diff HEAD~1
```

### Step 2: 작성 벤더와 다른 벤더의 리뷰 실행

리뷰 대상 코드를 쓴 벤더를 확인하고 `TFX_REVIEW_AUTHOR=codex|claude|antigravity`로 넘긴다.
리뷰를 요청한 리드의 벤더가 아니라 실제 작성 벤더를 쓴다. 미지정이면 Codex로 본다.
라우터가 작성 벤더와 Claude 사용량에 따라 리뷰어를 고른다.

변경사항 원문이나 경로를 셸 인자에 끼우지 않는다. diff 안의 `$(...)` 와 백틱이 실행된다.
리뷰 대상을 파일로 쓰고 리뷰어가 그 파일 전체를 직접 읽게 한다. context_file(다섯 번째 인자)은
32KB 에서 잘리므로 쓰지 않는다.

```bash
ctx=$(mktemp "${TMPDIR:-/tmp}/tfx-review.XXXXXX")
git diff HEAD > "$ctx"                    # Step 1 의 2번
[ -s "$ctx" ] || git diff HEAD~1 > "$ctx" # Step 1 의 3번
TFX_REVIEW_AUTHOR="<작성 벤더>" bash ~/.claude/scripts/tfx-route.sh code-reviewer \
  "리뷰 대상은 $ctx 파일이다. 파일 전체를 끝까지 읽고 리뷰하라. 경로 목록이면 그 파일들을 읽는다.
   심각도별 분류(critical/high/medium/low).
   체크: 로직 결함, 보안 취약점, 성능 문제, 에러 핸들링, 과잉 설계(요청 범위를 넘은 변경, 한 번만 쓰는 추상화)."
rm -f "$ctx"
```

Step 1 의 1번(사용자 지정 파일)이면 `git diff` 두 줄 대신 Write 도구로 경로 목록을 `$ctx` 에 쓴다.

### Step 3: 결과 포맷
```markdown
## Code Review: {target} (Quick, single CLI)

### Critical (즉시 수정)
- [C1] {파일:라인}: {설명}

### High (수정 권장)
- [H1] {파일:라인}: {설명}

### Medium (개선 제안)
- [M1] {파일:라인}: {설명}

### Summary
{전체 코드 품질 평가 1-2줄}
```

### 토큰: ~8K
