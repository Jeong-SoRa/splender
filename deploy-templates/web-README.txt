Cafe24 정적 웹호스팅에 올리는 파일입니다.

1. config.js 의 serverUrl 에 Render 서버 주소(https://splender-server.onrender.com)가 들어 있습니다.
   서버 주소가 바뀌면 이 값만 고치면 됩니다.
2. 이 폴더 안의 파일 전부(index.html, config.js, assets 폴더)를 FTP로 Cafe24 웹 폴더(보통 www)에 그대로 올립니다.
   하위 폴더(예: www/game/)에 올려도 동작합니다.
3. 브라우저에서 Cafe24 주소를 열면 로비가 나옵니다. 서버가 잠들어 있으면 보석이 도는 로딩 화면에서 서버를 깨우고(최대 1분쯤),
   깨어나면 자동으로 로비로 넘어갑니다. 75초가 지나도 안 되면 다시 시도 버튼이 나옵니다.

서버 쪽 Render 환경변수 CLIENT_ORIGIN 에는 이 웹의 주소(예: https://mygame.cafe24.com)를 넣어야 접속이 허용됩니다.
웹 주소가 https 라면 서버 주소도 https 여야 합니다(Render 주소는 https).
한 화면 모드("한 화면에서 함께 하기")는 서버 없이도 됩니다.
