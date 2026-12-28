# Splendor ONLINE (Splender)

친구들과 방 코드로 2~4인 실시간 대전을 하는 스플렌더 규칙 웹 게임입니다.
TypeScript 모노레포: React(Vite) 클라이언트 + Node.js(Socket.IO) 서버 + 공유 규칙 엔진.

## 실행

Node.js 20 이상이 필요합니다.

```bash
npm install
npm run dev        # 서버 :3001 + 클라이언트 :5173 동시 실행
```

브라우저에서 http://localhost:5173 을 엽니다. 혼자 테스트할 때는 탭을 두 개 열면 각 탭이 다른 플레이어가 됩니다
(방 세션은 탭마다 따로 저장, 닉네임은 브라우저에 기억).

```bash
npm test           # 규칙 엔진·방 관리·화면 스모크 테스트 (Vitest)
npm run typecheck  # 전체 타입 검사
npm run build      # 클라이언트 빌드 → apps/client/dist
npm start          # 서버 하나로 빌드된 클라이언트까지 제공 (PORT 환경변수, 기본 3001)
```

### 한 화면 모드 (서버 없이)

로비의 "한 화면에서 함께 하기"를 누르면 서버 없이 한 기기에서 2~4명이 번갈아 둡니다. 같은 규칙 엔진을 브라우저 안에서 돌리고,
진행 중인 판은 브라우저(localStorage)에 저장돼 새로고침해도 이어집니다.

```bash
npm run build:standalone -w @splender/client   # 한 화면 모드 전용 정적 빌드 → apps/client/dist-standalone
```
이 폴더는 아무 정적 호스팅(GitHub Pages, Netlify 등)에 올리면 서버 없이 바로 돌아갑니다.

폰 화면(폭 900px 이하)에서는 세로로 쌓이는 배치로 바뀌고, 행동 버튼이 화면 아래에 고정됩니다.

화면만 빨리 보고 싶으면 dev 실행 후 `http://localhost:5173/#demo-lobby`, `#demo-waiting`, `#demo-game` 을 열면
서버 없이 예시 데이터로 각 화면을 보여 줍니다.

## 구조

```
packages/shared/src
  types.ts        공유 타입 (게임 상태, 행동, 방/로비 뷰)
  cards.ts        개발 카드 90장 데이터 (레벨1 40 / 레벨2 30 / 레벨3 20)
  nobles.ts       귀족 10장 (id = 이미지 파일명, 사양 표의 보석 조합)
  engine.ts       규칙 엔진 — 순수 함수 (createGame, applyAction, computePayment ...)
  view.ts         플레이어별 공개 뷰 (덱 내용·남의 비공개 예약 카드 숨김)
  protocol.ts     Socket.IO 이벤트 계약
apps/server/src
  rooms.ts        방 생성/입장/준비/시작/재접속/정리 (RoomManager)
  index.ts        Express + Socket.IO 서버, 프로덕션에서 클라이언트 dist 제공
apps/client/src
  cardAssets.ts   카드 ID 해시 → 레벨별 프레임 3종 중 결정적 배정
  nobleAssets.ts  noble.id + '.png'
  screens/        Lobby, WaitingRoom, Game, LocalGame(한 화면 모드)
  components/     카드, 귀족, 보석/칩 SVG, 아바타, 배경, 로고
apps/client/public/assets
  cards/level{1..3}-{1..3}.png, nobles/noble-3c-*.png, noble-4c-*.png
  background/town.jpg, avatars/avatar-01~06.png, mascot/lobby-mascot.png
```

## 구현 범위

- REQ-001 방 코드(6자리) 생성·입장, REQ-002 2~4인
- REQ-003 원조 규칙: 서로 다른 3색(남은 색이 적으면 그만큼) / 같은 색 2개(4개 이상 남았을 때), 토큰 10개 초과 시 반납,
  카드 구매(보너스 할인, 부족분 골드), 예약 최대 3장(보드/덱 비공개, 골드 1개), 귀족 방문(여럿이면 선택),
  15점 도달 시 그 라운드 끝까지 진행, 동점이면 구매 카드 수가 적은 쪽 승리(그래도 같으면 공동 승리),
  아무 행동도 못 할 때만 차례 넘기기
- REQ-004 서버 권위: 모든 판정은 서버의 엔진에서. 클라이언트는 서버가 보낸 자기 시점 상태만 표시
- REQ-005 재접속: 같은 탭 새로고침·네트워크 끊김은 세션 토큰으로, 다른 기기·탭에서는 같은 방 코드 + 같은 닉네임으로 원래 자리 복귀
- REQ-011 로비: 실시간 방 목록(코드·방장·인원·대기중/진행중), 방 만들기 / 목록에서 입장 / 코드 입장, 이름 기억, 최근 방 탭, 판타지 보드게임 테마
- REQ-013 대기방 준비: 방장 제외 전원 준비 + 2명 이상일 때만 시작, 아니면 "모든 참가자가 준비를 완료해야 시작할 수 있습니다"
- 게임 종료 후 방장이 같은 방에서 다시 하기
- 한 화면(핫시트) 모드와 폰 화면 배치
- 조작: 보석을 누르면 바로 보석 가져오기(아래쪽 보석 트레이), 카드나 덱을 누르면 구매·예약 시트
- 카드 줄은 레벨1이 맨 아래(보석 트레이 바로 위), 레벨3이 맨 위. 카드 위쪽 띠에 ★승점과 보너스 보석, 아래쪽에 보석+숫자 비용. 귀족 타일은 개발 카드처럼 세로 카드 비율(그림 좌우 투명 여백은 화면에서 잘라 냄), 아래쪽 반투명 띠에 요구 보석+개수(2열)

범위 밖(스펙 scope_out, REQ-006~010·012·014)은 넣지 않았습니다.

## 에셋

- 카드 프레임 이미지가 없으면 보너스 보석색 단색 박스로, 귀족 이미지가 없으면 금색 그라데이션 + ID로 자동 대체됩니다.
- 배경 `assets/background/town.jpg`, 플레이어 캐릭터 `assets/avatars/avatar-01~06.png`(자리 순서대로 비어 있는 첫 캐릭터 배정,
  한 화면 모드에서는 캐릭터를 눌러 바꿀 수 있음), 로비 마스코트 `assets/mascot/lobby-mascot.png`.
  각각 이미지가 없으면 SVG 풍경, 이모지 동물, 이모지 고양이+보석 상자로 자동 대체됩니다.

## 보물굴 탐험대 (두 번째 게임, 한 화면 버전)

숨은 역할 광산 길잇기 게임입니다. 3~8명이 폰 한 대를 넘겨 가며 3라운드를 합니다.
규칙 엔진은 `packages/molemine`(순수 함수 + Vitest), 화면은 `apps/client/src/mine/`, 진입 페이지는 `apps/client/mine.html` 입니다.

```bash
npm run dev -w @splender/client     # http://localhost:5173/mine.html
npm run build:mine -w @splender/client   # 정적 빌드 → apps/client/dist-mine (서버 필요 없음)
```

- 역할: 🧭 탐험대원 / 🐾 두더지. 역할 카드는 인원+1장(두더지 floor((인원+1)/3)장)을 섞어 나누고 한 장은 남깁니다.
- 판: 아래 출발 칸(0,0), 7칸 위에 목표 카드 3장(보물 1, 빈 굴 2). 가로 -3~3, 세로 -1~8. 길 카드는 90도씩 돌릴 수 있습니다.
- 카드 62장: 길 36(네 갈래 4, 세 갈래 8, 곧은 7, 굽은 8, 막힌 길 9), 망가뜨리기 9, 고치기 9(한 가지 6, 두 가지 3), 망원경 5, 폭약 3.
- 손패 3~5인 6장, 6~8인 5장. 보상: 보물을 찾은 탐험대원 3, 다른 탐험대원 2 / 두더지 혼자 5, 여럿이면 각 3.
- 온라인으로 옮길 때는 `toMineView(state, 플레이어)`로 남의 역할·손패와 안 뒤집힌 목표를 숨긴 뷰를 보내면 됩니다.

### 두 게임 전환 (한 화면 모드)

한 화면 모드 시작 화면 맨 위의 전환 버튼(💎 스플렌더 / ⛏️ 보물굴 탐험대)으로 게임을 고르고, 게임 중에는 ☰ 메뉴의 "…로 바꾸기"로 오갑니다.
진행 중인 판은 게임마다 따로 저장되고(`splender.local.v1`, `molemine.local.v1`), 마지막으로 고른 게임은 `arcade.game`에 기억합니다.
`npm run build:standalone -w @splender/client` 결과 한 페이지에 두 게임이 모두 들어갑니다.

### 보물굴 탐험대 온라인

로비의 "만들 방의 게임"에서 보물굴 탐험대를 고르고 방을 만들면 됩니다(3~8명, 방 목록에 게임 종류 표시).
대기방 준비·재접속은 스플렌더와 같고, 판정은 서버의 `@splender/molemine` 엔진(`mine:action` 이벤트)이 합니다.
서버는 각자에게 `toMineView`로 만든 자기 시점만 보냅니다: 남의 역할·손패, 덱, 안 뒤집힌 목표 카드 내용은 빠지고, 망원경 결과는 본 사람에게만 갑니다(`apps/server/src/mineRooms.test.ts`).
온라인에서는 가림 화면 없이 각자 기기에서 자기 역할과 손패를 보고, 라운드 시작 때 역할 카드를 한 번 보여 줍니다.

## 배포: 웹은 Cafe24, 서버는 Render (따로 올리기)

```bash
npm install
npm run deploy:build
```

이 명령이 두 폴더를 만듭니다.

- `deploy/web-cafe24/` : Cafe24 정적 웹호스팅에 FTP로 그대로 올리는 파일입니다(index.html, config.js, assets). 경로가 모두 상대 경로라 웹 폴더(www)나 하위 폴더 어디에 올려도 됩니다. 서버 설정이 필요한 주소 라우팅은 쓰지 않습니다.
- `deploy/server-render/` : Render Web Service로 올리는 서버입니다. `server.mjs` 한 파일에 규칙 엔진이 들어 있고, 설치하는 패키지는 express와 socket.io뿐입니다.

### 1. Render (서버)

`deploy/server-render` 폴더를 GitHub 저장소로 올리고 Render에서 New → Web Service로 고릅니다(같은 폴더의 `render.yaml`로 Blueprint를 써도 됩니다).

| 항목 | 값 |
|---|---|
| Runtime | Node 20 |
| Build Command | `npm install --omit=dev` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |
| `CLIENT_ORIGIN` | Cafe24 웹 주소. 여러 개면 쉼표로 (예: `https://mygame.cafe24.com,https://www.mygame.com`) |

`PORT`는 Render가 넣어 줍니다. `CLIENT_ORIGIN`에 없는 주소의 웹은 서버가 거부합니다(폴링과 웹소켓 모두). 비워 두면 모든 주소를 허용합니다(시험용).

모노레포 그대로 올리고 싶다면 Root Directory를 저장소 루트로 두고 Build `npm ci`, Start `npm start`로도 동작합니다.

### 2. Cafe24 (웹)

1. `deploy/web-cafe24/config.js`의 `serverUrl`에는 Render 주소 `https://splender-server.onrender.com`이 들어갑니다(`DEPLOY_SERVER_URL=... npm run deploy:build`로 바꿀 수 있음).
2. 폴더 안의 파일 전부를 FTP로 Cafe24 웹 폴더에 올립니다.
3. 서버 주소가 바뀌면 다시 빌드할 필요 없이 `config.js`만 고쳐 올리면 됩니다. 빌드할 때 넣어 두려면 `apps/client/.env.example`을 `.env`로 복사해 `VITE_SERVER_URL`을 쓰면 됩니다(`config.js` 값이 먼저).

Render 주소는 https라서 웹에서는 wss로 붙습니다. Cafe24 웹이 https면 서버 주소도 반드시 https여야 합니다.

### 알아 둘 점

- 방과 진행 중인 판은 서버 메모리에만 있습니다. Render 무료 플랜은 15분쯤 접속이 없으면 잠들고, 잠들거나 다시 배포하면 열린 방이 모두 사라집니다. 잠든 서버는 첫 접속 때 30초~1분쯤 걸립니다. 그동안 웹은 보석이 도는 로딩 화면을 띄우고 `/api/health`를 3초마다 불러 서버를 깨우며, 깨어나면 자동으로 로비로 넘어갑니다(75초가 지나면 다시 시도 버튼).
- "한 화면에서 함께 하기"(스플렌더·보물굴 탐험대)는 서버 없이 Cafe24 웹만으로 됩니다.
