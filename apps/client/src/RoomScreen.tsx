import { useState } from 'react';
import GameBoard from './GameBoard';
import type { GameCard, Room, RoomClient } from './roomClient';

interface RoomScreenProps {
  roomClient: RoomClient;
  room: Room;
  myPlayerId: string;
  cardArtworkUrl?: (card: GameCard) => string;
}

function RoomScreen({ roomClient, room, myPlayerId, cardArtworkUrl }: RoomScreenProps) {
  const [error, setError] = useState<string | null>(null);

  async function handleStartGame(): Promise<void> {
    setError(null);
    try {
      await roomClient.startGame(room.code);
    } catch {
      setError('최소 2명이 있어야 게임을 시작할 수 있습니다.');
    }
  }

  return (
    <div className="panel">
      <p>{room.code}</p>
      <ul className="roster-list">
        {room.players.map((player) => (
          <li key={player.id}>{player.name}</li>
        ))}
      </ul>
      {room.started ? (
        <GameBoard gameClient={roomClient} myPlayerId={myPlayerId} cardArtworkUrl={cardArtworkUrl} />
      ) : (
        <button type="button" className="btn" onClick={handleStartGame}>
          게임 시작
        </button>
      )}
      {error && <p>{error}</p>}
    </div>
  );
}

export default RoomScreen;
