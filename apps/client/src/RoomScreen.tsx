import { useState } from 'react';
import { DIFFICULTY_LABELS } from './difficultyLabels';
import GameBoard from './GameBoard';
import type { GameCard, Room, RoomClient } from './roomClient';

interface RoomScreenProps {
  roomClient: RoomClient;
  room: Room;
  myPlayerId: string;
  cardArtworkUrl?: (card: GameCard) => string;
  onExit: () => void;
}

function RoomScreen({ roomClient, room, myPlayerId, cardArtworkUrl, onExit }: RoomScreenProps) {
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

  if (room.started) {
    return (
      <GameBoard
        gameClient={roomClient}
        myPlayerId={myPlayerId}
        cardArtworkUrl={cardArtworkUrl}
        onExit={onExit}
      />
    );
  }

  return (
    <div className="modal-overlay">
      <div className="modal-card panel">
        <div className="panel-header">
          <button type="button" className="btn-icon" onClick={onExit} aria-label="뒤로가기">
            ✕
          </button>
          <h2>대기 중</h2>
        </div>
        <p className="room-code">{room.code}</p>
        <p className="room-subtitle">모든 플레이어가 준비되면, 방장이 게임을 시작할 수 있어요!</p>
        <ul className="roster-list">
          {room.players.map((player) => {
            const isHost = player.id === room.hostId;
            const badgeClass = player.isNpc
              ? 'badge badge--npc'
              : isHost
                ? 'badge badge--host'
                : player.ready
                  ? 'badge badge--ready'
                  : 'badge badge--waiting';
            const badgeLabel = player.isNpc
              ? `(NPC·${DIFFICULTY_LABELS[player.difficulty ?? 'medium']})`
              : isHost
                ? '(방장)'
                : player.ready
                  ? '✓ (준비완료)'
                  : '(대기중)';
            return (
              <li key={player.id}>
                <span className="avatar-wrap">
                  <span className="avatar" aria-hidden="true">
                    {player.name.charAt(0)}
                  </span>
                  {isHost && (
                    <span className="avatar-crown" aria-hidden="true">
                      <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
                        <path d="M2 20h20l-2-10-5 4-3-7-3 7-5-4z" />
                      </svg>
                    </span>
                  )}
                </span>
                <span className="player-name">{player.name}</span>{' '}
                <span className={badgeClass}>{badgeLabel}</span>
                {!isHost && !player.isNpc && player.id === myPlayerId && (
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
        <button type="button" className="btn btn-primary btn-block" onClick={handleStartGame}>
          게임 시작
        </button>
        <button type="button" className="btn btn-block" onClick={onExit}>
          나가기
        </button>
        {error && <p className="error-text">{error}</p>}
      </div>
    </div>
  );
}

export default RoomScreen;
