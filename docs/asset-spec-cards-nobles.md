# 에셋 사양 — 개발 카드 / 귀족 타일 아트워크

REQ-016 관련. 기존 에셋 사양(아바타/마스코트/배경/보석 아이콘)에 카드·귀족 항목이 빠져 있었던 것을 보완한다.

## 방식
- 개발 카드(90장: 레벨1 40장 + 레벨2 30장 + 레벨3 20장)는 장당 개별 아트워크 대신, **레벨별 프레임 이미지 3종**만 받아 카드 ID 기반 해시로 결정적으로 배정한다(`apps/client/src/cardAssets.ts`). 점수·코스트·보너스 색상 아이콘은 지금처럼 JS에서 오버레이로 그린다.
- 귀족 타일(10개)은 전부 개별 고유 아트워크를 받는다(`apps/client/src/nobleAssets.ts`). 개수가 적어 장당 제작이 부담 없음.
- 이미지가 없으면 자동으로 현재 모습(카드=보너스 보석색 단색 박스, 귀족=금색 그라데이션+ID 텍스트)으로 폴백되므로, 일부만 먼저 받아도 즉시 적용 가능하고 깨지지 않는다.

## 필요 파일

### 개발 카드 프레임 — `apps/client/public/assets/cards/`
레벨별 3종, 총 9장. 세로形(3:4 비율 권장, 예: 600×800px). 카드 테두리/배경 일러스트만 있으면 되고, 텍스트·아이콘은 넣지 않는다(겹쳐서 그려짐).

| 파일명 | 용도 |
|---|---|
| `level1-1.png` | 레벨1 프레임 variant 1 |
| `level1-2.png` | 레벨1 프레임 variant 2 |
| `level1-3.png` | 레벨1 프레임 variant 3 |
| `level2-1.png` | 레벨2 프레임 variant 1 |
| `level2-2.png` | 레벨2 프레임 variant 2 |
| `level2-3.png` | 레벨2 프레임 variant 3 |
| `level3-1.png` | 레벨3 프레임 variant 1 |
| `level3-2.png` | 레벨3 프레임 variant 2 |
| `level3-3.png` | 레벨3 프레임 variant 3 |

레벨이 올라갈수록(1→3) 더 고급스럽고 화려한 느낌으로 구분되면 좋음(기존 보라/황금 판타지 톤).

### 귀족 타일 — `apps/client/public/assets/nobles/`
10장 전부, 정사각형 권장(예: 480×480px).

| 파일명 | 요구 보석 조합 (참고용) |
|---|---|
| `noble-3c-1.png` | diamond·sapphire·emerald 각 4개 |
| `noble-3c-2.png` | sapphire·emerald·ruby 각 4개 |
| `noble-3c-3.png` | emerald·ruby·onyx 각 4개 |
| `noble-3c-4.png` | ruby·onyx·diamond 각 4개 |
| `noble-3c-5.png` | onyx·diamond·sapphire 각 4개 |
| `noble-4c-1.png` | diamond·sapphire·emerald·ruby 각 3개 |
| `noble-4c-2.png` | sapphire·emerald·ruby·onyx 각 3개 |
| `noble-4c-3.png` | emerald·ruby·onyx·diamond 각 3개 |
| `noble-4c-4.png` | ruby·onyx·diamond·sapphire 각 3개 |
| `noble-4c-5.png` | onyx·diamond·sapphire·ruby 각 3개 |

파일명이 곧 식별자이므로 정확히 위 이름대로 맞춰야 한다(코드가 `noble.id + '.png'`로 그대로 참조).

## 전달 방법
기존과 동일 — `D:\sorajapp\splender\스플렌더-asset` 폴더에 위 파일명대로 넣어두면 전달받아 `apps/client/public/assets/cards/`, `apps/client/public/assets/nobles/`로 배치한다.
