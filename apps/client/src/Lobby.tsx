import { useEffect, useState } from 'react';
import { lobbyMascotUrl } from './characterAssets';
import { DIFFICULTY_LABELS } from './difficultyLabels';
import { getStoredPlayerName, setStoredPlayerName } from './playerName';
import type { Difficulty, Room, RoomClient } from './roomClient';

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
  const [code, setCode] = useState('');
  const [rooms, setRooms] = useState<Room[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [npcCount, setNpcCount] = useState(1);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');

  useEffect(() => roomClient.onRoomListUpdate(setRooms), [roomClient]);

  async function handleCreateRoom(): Promise<void> {
    setError(null);
    setStoredPlayerName(name);
    const created = await roomClient.createRoom(name);
    onRoomReady(created, created.players[0].id);
  }

  async function handlePlayVsAi(): Promise<void> {
    setError(null);
    setStoredPlayerName(name);
    const created = await roomClient.createSinglePlayerRoom(name, npcCount, difficulty);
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
      const joined = await roomClient.joinRoom(targetCode, name);
      onRoomReady(joined, joined.players[joined.players.length - 1].id);
    } catch {
      setError('존재하지 않는 방 코드입니다.');
    }
  }

  return (
    <div className="lobby-layout">
      <div className="lobby-entry panel panel--card">
        <div className="lobby-character">
          <img className="lobby-character-img" src={lobbyMascotUrl()} alt="" />
          <p className="lobby-speech-bubble">보석을 모아 더 높은 지위를 얻어보세요!</p>
        </div>

        <div className="input-field">
          <label htmlFor="player-name">내 이름</label>
          <input id="player-name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>

        <button type="button" className="btn btn-primary btn-block" onClick={handleCreateRoom}>
          방 만들기
        </button>

        <div className="code-join-row">
          <div className="input-field">
            <label htmlFor="room-code">코드로 참가하기</label>
            <input id="room-code" value={code} onChange={(e) => setCode(e.target.value)} />
          </div>
          <button type="button" className="btn" onClick={() => handleJoinRoom(code)}>
            입장하기
          </button>
        </div>

        {error && <p className="error-text">{error}</p>}

        <div className="ai-match">
          <p className="room-list-title">AI와 대전</p>
          <div className="ai-match-options">
            <div className="input-field">
              <label htmlFor="npc-count">NPC 수</label>
              <select
                id="npc-count"
                value={npcCount}
                onChange={(e) => setNpcCount(Number(e.target.value))}
              >
                <option value={1}>1명</option>
                <option value={2}>2명</option>
                <option value={3}>3명</option>
              </select>
            </div>
            <div className="difficulty-options" role="radiogroup" aria-label="난이도">
              {(Object.keys(DIFFICULTY_LABELS) as Difficulty[]).map((level) => (
                <label key={level}>
                  <input
                    type="radio"
                    name="difficulty"
                    value={level}
                    checked={difficulty === level}
                    onChange={() => setDifficulty(level)}
                  />
                  {DIFFICULTY_LABELS[level]}
                </label>
              ))}
            </div>
          </div>
          <button type="button" className="btn btn-primary btn-block" onClick={handlePlayVsAi}>
            AI와 대전 시작
          </button>
        </div>
      </div>

      <div className="lobby-rooms panel">
        <p className="room-list-title">참가 가능한 방</p>
        <ul className="room-list">
          {rooms.map((room) => (
            <li key={room.code} className="room-list-item">
              <span>
                {room.code} ({room.players.length}/4명, {roomStatusLabel(room)})
              </span>
              {isJoinable(room) && (
                <button type="button" className="btn" onClick={() => handleJoinRoom(room.code)}>
                  입장
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default Lobby;
