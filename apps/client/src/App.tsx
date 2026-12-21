import PrivatePage from './PrivatePage';
import GameFlow from './GameFlow';
import { verifyPrivatePassword } from './privateAccess';
import { createSocketRoomClient } from './roomClient';

export const APP_TITLE = 'Splender';

const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? 'http://localhost:4000';

function App() {
  if (window.location.pathname.startsWith('/poke')) {
    return (
      <PrivatePage
        verifyPassword={(password) => verifyPrivatePassword(SERVER_URL, password)}
        createRoomClient={(token) =>
          createSocketRoomClient(SERVER_URL, { namespace: '/private', token })
        }
      />
    );
  }

  const roomClient = createSocketRoomClient(SERVER_URL);

  return (
    <div className="app-shell">
      <h1>{APP_TITLE}</h1>
      <GameFlow roomClient={roomClient} />
    </div>
  );
}

export default App;
