import { useEffect, useState } from 'react';
import { getStoredPlayerName, setStoredPlayerName } from './playerName';
import type { Room, RoomClient } from './roomClient';

interface LobbyProps {
  roomClient: RoomClient;
  onRoomReady: (room: Room, myPlayerId: string) => void;
}

function roomStatusLabel(room: Room): string {
  return room.started ? '진행중' : '대기중';
}

function isJoinable(room: Room): boolean {
  return !room.started && room.players.length < 4;
}

function Lobby({ roomClient, onRoomReady }: LobbyProps) {
  const [name, setName] = useState(() => getStoredPlayerName() ?? '');
  const [nameIsStored, setNameIsStored] = useState(() => getStoredPlayerName() !== null);
  const [code, setCode] = useState('');
  const [rooms, setRooms] = useState<Room[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => roomClient.onRoomListUpdate(setRooms), [roomClient]);

  async function handleCreateRoom(): Promise<void> {
    setError(null);
    setStoredPlayerName(name);
    setNameIsStored(true);
    const created = await roomClient.createRoom(name);
    onRoomReady(created, created.players[0].id);
  }

  async function handleJoinRoom(targetCode: string): Promise<void> {
    setError(null);
    try {
      const resumed = await roomClient.rejoinRoom(targetCode);
      if (resumed) {
        onRoomReady(resumed.room, resumed.playerId);
        return;
      }

      setStoredPlayerName(name);
      setNameIsStored(true);
      const joined = await roomClient.joinRoom(targetCode, name);
      onRoomReady(joined, joined.players[joined.players.length - 1].id);
    } catch {
      setError('존재하지 않는 방 코드입니다.');
    }
  }

  return (
    <div>
      {!nameIsStored && (
        <>
          <label htmlFor="player-name">내 이름</label>
          <input id="player-name" value={name} onChange={(e) => setName(e.target.value)} />
        </>
      )}

      <label htmlFor="room-code">방 코드</label>
      <input id="room-code" value={code} onChange={(e) => setCode(e.target.value)} />

      <button type="button" onClick={handleCreateRoom}>
        방 만들기
      </button>
      <button type="button" onClick={() => handleJoinRoom(code)}>
        입장하기
      </button>

      {error && <p>{error}</p>}

      <ul>
        {rooms.map((room) => (
          <li key={room.code}>
            {room.code} ({room.players.length}/4명, {roomStatusLabel(room)})
            {isJoinable(room) && (
              <button type="button" onClick={() => handleJoinRoom(room.code)}>
                입장
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default Lobby;
