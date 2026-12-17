import { useState } from 'react';
import type { Room, RoomClient } from './roomClient';

interface RoomScreenProps {
  roomClient: RoomClient;
}

function RoomScreen({ roomClient }: RoomScreenProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [room, setRoom] = useState<Room | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleCreateRoom(): Promise<void> {
    setError(null);
    const created = await roomClient.createRoom(name);
    setRoom(created);
  }

  async function handleJoinRoom(): Promise<void> {
    setError(null);
    try {
      const joined = await roomClient.joinRoom(code, name);
      setRoom(joined);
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
            <p>게임이 시작되었습니다.</p>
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
