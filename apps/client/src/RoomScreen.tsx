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
    } catch (err) {
      if (err instanceof Error && err.message === 'PLAYERS_NOT_READY') {
        setError('모든 참가자가 준비를 완료해야 시작할 수 있습니다.');
      } else {
        setError('최소 2명이 있어야 게임을 시작할 수 있습니다.');
      }
    }
  }

  async function handleToggleReady(currentlyReady: boolean): Promise<void> {
    await roomClient.setReady(!currentlyReady);
  }

  return (
    <div className="panel">
      <p>{room.code}</p>
      <ul className="roster-list">
        {room.players.map((player) => {
          const isHost = player.id === room.hostId;
          return (
            <li key={player.id}>
              <span>{player.name}</span>{' '}
              <span>{isHost ? '(방장)' : player.ready ? '(준비완료)' : '(대기중)'}</span>
              {!isHost && player.id === myPlayerId && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => handleToggleReady(player.ready)}
                >
                  {player.ready ? '준비 취소' : '준비 완료'}
                </button>
              )}
            </li>
          );
        })}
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
