import { useEffect, useState } from 'react';
import GameBoard from './GameBoard';
import type { GameCard, Room, RoomClient } from './roomClient';

interface RoomScreenProps {
  roomClient: RoomClient;
  cardArtworkUrl?: (card: GameCard) => string;
}

function RoomScreen({ roomClient, cardArtworkUrl }: RoomScreenProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [room, setRoom] = useState<Room | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => roomClient.onRoomUpdate(setRoom), [roomClient]);

  async function handleCreateRoom(): Promise<void> {
    setError(null);
    const created = await roomClient.createRoom(name);
    setRoom(created);
    setMyPlayerId(created.players[0].id);
  }

  async function handleJoinRoom(): Promise<void> {
    setError(null);
    try {
      const resumed = await roomClient.rejoinRoom(code);
      if (resumed) {
        setRoom(resumed.room);
        setMyPlayerId(resumed.playerId);
        return;
      }

      const joined = await roomClient.joinRoom(code, name);
      setRoom(joined);
      setMyPlayerId(joined.players[joined.players.length - 1].id);
    } catch {
      setError('존재하지 않는 방 코드입니다.');
    }
  }

  async function handleStartGame(): Promise<void> {
    if (!room) {
      return;
    }
    setError(null);
    try {
      const started = await roomClient.startGame(room.code);
      setRoom(started);
    } catch {
      setError('최소 2명이 있어야 게임을 시작할 수 있습니다.');
    }
  }

  return (
    <div>
      <label htmlFor="player-name">내 이름</label>
      <input id="player-name" value={name} onChange={(e) => setName(e.target.value)} />

      <label htmlFor="room-code">방 코드</label>
      <input id="room-code" value={code} onChange={(e) => setCode(e.target.value)} />

      <button type="button" onClick={handleCreateRoom}>
        방 만들기
      </button>
      <button type="button" onClick={handleJoinRoom}>
        입장하기
      </button>

      {error && <p>{error}</p>}

      {room && (
        <div>
          <p>{room.code}</p>
          <ul>
            {room.players.map((player) => (
              <li key={player.id}>{player.name}</li>
            ))}
          </ul>
          {room.started ? (
            myPlayerId && (
              <GameBoard
                gameClient={roomClient}
                myPlayerId={myPlayerId}
                cardArtworkUrl={cardArtworkUrl}
              />
            )
          ) : (
            <button type="button" onClick={handleStartGame}>
              게임 시작
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default RoomScreen;
