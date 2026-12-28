import { useState } from 'react';
import { GAME_NAMES, type RoomView } from '@splender/shared';
import { Avatar } from '../components/Avatar';
import { api } from '../socket';

export function WaitingRoom({ room, onLeave, notify }: { room: RoomView; onLeave: () => void; notify: (m: string) => void }) {
  const me = room.players.find((p) => p.id === room.you);
  const isHost = room.hostId === room.you;
  const [error, setError] = useState<string | null>(null);
  const slots = Array.from({ length: room.maxPlayers }, (_, i) => room.players[i] ?? null);
  const many = room.maxPlayers > 4;

  const start = async () => {
    const res = await api.start();
    setError(res.ok ? null : res.error);
  };
  const toggleReady = async () => {
    const res = await api.setReady(!me?.ready);
    if (!res.ok) notify(res.error);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      notify(`방 코드 ${room.code}를 복사했어요.`);
    } catch {
      notify(`방 코드: ${room.code}`);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="panel waiting">
        <div className="waiting__banner">
          <span className="waiting__crown">♛</span>
          대기 중
        </div>
        <button className="icon-btn waiting__close" onClick={onLeave} aria-label="나가기">
          ✕
        </button>
        <div className="waiting__room">
          <b>{room.name}</b>
          <button className="code-chip" onClick={copy} title="눌러서 복사">
            방 코드 <strong>{room.code}</strong> 📋
          </button>
        </div>
        <p className="waiting__msg">
          모든 플레이어가 준비되면,
          <br />
          방장이 게임을 시작할 수 있어요!
          <br />
          <small className="waiting__count">
            {GAME_NAMES[room.kind]} · {room.minPlayers}~{room.maxPlayers}명
          </small>
        </p>
        <div className={`waiting__slots${many ? ' waiting__slots--many' : ''}`}>
          {slots.map((p, i) =>
            p ? (
              <div key={p.id} className={`slot${p.id === room.you ? ' slot--me' : ''}`}>
                <Avatar avatar={p.avatar} size={many ? 52 : 76} crown={p.isHost} dim={!p.connected} />
                <div className="slot__name">{p.name}</div>
                {p.isHost ? (
                  <span className="chip chip--host">방장</span>
                ) : p.ready ? (
                  <span className="chip chip--ready">✓ 준비완료</span>
                ) : (
                  <span className="chip chip--wait">준비중</span>
                )}
              </div>
            ) : (
              <div key={`empty-${i}`} className="slot slot--empty">
                <div className="slot__plus">+</div>
                <div className="slot__name">빈자리</div>
                <span className="chip chip--wait">대기</span>
              </div>
            ),
          )}
        </div>
        {isHost ? (
          <>
            <button className="btn btn--gold btn--big waiting__start" onClick={start}>
              ▶ 시작하기
            </button>
            <div className="waiting__note">(방장이 시작할 수 있어요)</div>
          </>
        ) : (
          <>
            <button className={`btn btn--big waiting__start ${me?.ready ? 'btn--cream' : 'btn--gold'}`} onClick={toggleReady}>
              {me?.ready ? '준비 취소' : '✓ 준비하기'}
            </button>
            <div className="waiting__note">(방장이 게임을 시작할 때까지 기다려 주세요)</div>
          </>
        )}
        {error && <div className="waiting__error">{error}</div>}
        <button className="btn btn--cream waiting__leave" onClick={onLeave}>
          ↩ 나가기
        </button>
      </div>
    </div>
  );
}
