---
id: 0059
title: agy 기본 실무 가족을 Hydrogen에서 Helium으로 바꾼다
status: accepted
date: 2026-12-22
deciders: [tellang]
supersedes: []
superseded_by: null
relates: [0049, 0054, 0055]
pr: null
---

# ADR-0059 agy 기본 실무 가족 Helium

## 목적

Google이 2026-12-18 Gemini Helium을 냈다. [발표](https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-gemini-helium/)에 따르면 가격은 Hydrogen과 같고 코딩과 에이전트 벤치마크 점수는 더 높다. Hydrogen에 맡긴 역할을 Helium으로 옮기고, Helium이 없는 로그인에서도 실행이 끊기지 않게 한다.

## 결정

- ADR-0054와 ADR-0055에서 Hydrogen에 배정한 역할을 같은 effort의 Helium으로 바꾼다. Carbon에 배정한 판단, 보안, 리드 역할은 그대로 둔다.
- 폴백 순서는 다음과 같다. Argon으로 폴백하지 않는 규칙은 유지한다.
  - Carbon: Neon, Helium, Hydrogen
  - Neon: Helium, Hydrogen
  - Helium: Hydrogen, Neon
  - Hydrogen: Helium, Neon
  - Argon: Helium, Hydrogen, Neon
- Helium의 모델 ID는 `gemini-helium`으로 버전 번호가 없다. 해석기는 번호 없는 ID도 받고, 같은 가족에 번호 있는 ID가 있으면 그쪽을 먼저 고른다.
- 결합 이름표에 Helium을 추가하지 않는다. 라우팅이 넘기는 `helium_high` 같은 문자열은 가족과 effort로 나눠 읽는다. Neon에도 같은 표기를 쓸 수 있다.
- `gemini-4-carbon-high`처럼 버전을 적은 모델 ID도 가족과 effort로 풀어 그 가족의 최신 모델을 쓴다. 특정 버전은 `models.json`으로 고정한다.
- agy 모델 목록 캐시에 로그인 설정을 함께 기록하고, 설정이 바뀌면 하루가 지나지 않아도 다시 조회한다. 2026-12-22 m5에서 agy 1.6.0의 gateway 로그인 목록에는 Helium이 있었고 GCP 로그인 목록에는 없었다. 비교 대상은 macOS 관리자 설정 파일의 변경 여부와 사용자 설정의 GCP 프로젝트다.

## 검토한 대안

- **Helium 결합 이름을 이름표에 추가**: 라우팅 코드는 그대로 둘 수 있다. 하지만 새 결합 이름을 만들지 않는다는 ADR-0049와 어긋나고 사용자 프로필 파일의 항목이 늘어난다.
- **GCP 로그인에 Helium이 나올 때까지 Hydrogen 유지**: 폴백 안내가 stderr에 찍히지 않는다. 하지만 gateway 로그인에서 같은 가격의 더 나은 모델을 쓰지 못한다.
- **목록 캐시 시간을 하루에서 한 시간으로 단축**: 로그인 설정을 읽지 않아도 된다. 하지만 로그인을 바꾼 뒤 최대 한 시간 동안 없는 모델을 호출할 수 있다.
