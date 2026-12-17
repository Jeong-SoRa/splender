import RoomScreen from './RoomScreen';
import { createSocketRoomClient } from './roomClient';

export const APP_TITLE = 'Splender';

const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? 'http://localhost:4000';

function App() {
  const roomClient = createSocketRoomClient(SERVER_URL);

  return (
    <div>
      <h1>{APP_TITLE}</h1>
      <RoomScreen roomClient={roomClient} />
    </div>
  );
}

export default App;
