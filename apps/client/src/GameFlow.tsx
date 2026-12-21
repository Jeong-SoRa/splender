import { useEffect, useState } from 'react';
import Lobby from './Lobby';
import RoomScreen from './RoomScreen';
import type { ConnectionStatus, GameCard, Room, RoomClient } from './roomClient';

const SLOW_CONNECTION_NOTICE_DELAY_MS = 3000;

interface GameFlowProps {
  roomClient: RoomClient;
  cardArtworkUrl?: (card: GameCard) => string;
}

function GameFlow({ roomClient, cardArtworkUrl }: GameFlowProps) {
  const [room, setRoom] = useState<Room | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [showSlowConnectionNotice, setShowSlowConnectionNotice] = useState(false);

  useEffect(() => roomClient.onRoomUpdate(setRoom), [roomClient]);
  useEffect(() => roomClient.onConnectionStatus(setConnectionStatus), [roomClient]);

  useEffect(() => {
    if (connectionStatus === 'connected') {
      setShowSlowConnectionNotice(false);
      return;
    }
    const timer = setTimeout(() => setShowSlowConnectionNotice(true), SLOW_CONNECTION_NOTICE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [connectionStatus]);

  function handleRoomReady(enteredRoom: Room, playerId: string): void {
    setRoom(enteredRoom);
    setMyPlayerId(playerId);
  }

  return (
    <div>
      {showSlowConnectionNotice && (
        <p>서버를 깨우는 중입니다. 잠시 쉬고 있었다면 최대 1분 정도 걸릴 수 있어요.</p>
      )}
      {room && myPlayerId ? (
        <RoomScreen
          roomClient={roomClient}
          room={room}
          myPlayerId={myPlayerId}
          cardArtworkUrl={cardArtworkUrl}
        />
      ) : (
        <Lobby roomClient={roomClient} onRoomReady={handleRoomReady} />
      )}
    </div>
  );
}

export default GameFlow;
