# 게임 서버 (Render Web Service)

스플렌더와 보물굴 탐험대의 온라인 방을 맡는 서버입니다. `server.mjs` 한 파일에 규칙 엔진까지 들어 있고, 설치할 패키지는 express와 socket.io뿐입니다.

## Render 설정

이 폴더를 GitHub 저장소(비공개 가능)에 올린 뒤 Render에서 New → Web Service로 그 저장소를 고릅니다.

| 항목 | 값 |
|---|---|
| Runtime | Node |
| Build Command | `npm install --omit=dev` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |
| 환경변수 `CLIENT_ORIGIN` | Cafe24 웹 주소 (예: `https://mygame.cafe24.com`, 여러 개면 쉼표로) |
| 환경변수 `NODE_VERSION` | `20` |

`PORT`는 Render가 넣어 주므로 따로 정하지 않아도 됩니다. `render.yaml`을 쓰면 위 값이 자동으로 들어가고, `CLIENT_ORIGIN`만 대시보드에서 입력하면 됩니다.

배포 후 `https://(서비스 이름).onrender.com/api/health`가 `{"ok":true,...}`를 돌려주면 정상입니다.

## 알아 둘 점

- 방과 진행 중인 판은 서버 메모리에만 있습니다. Render 무료 플랜은 15분쯤 아무도 접속하지 않으면 서버가 잠들고, 잠들거나 다시 배포하면 열려 있던 방이 모두 사라집니다. 잠든 서버는 첫 접속 때 깨어나느라 30초~1분쯤 걸리고, 그동안 화면에 "서버에 연결하는 중…"이 보입니다.
- `CLIENT_ORIGIN`에 없는 주소의 웹은 접속이 거부됩니다. 비워 두면 모든 주소를 허용합니다(시험용).
- Render 주소는 https라서 웹에서는 wss(암호화된 웹소켓)로 붙습니다.
- 로컬 시험: `npm install && PORT=3001 CLIENT_ORIGIN=http://localhost:8080 npm start`
