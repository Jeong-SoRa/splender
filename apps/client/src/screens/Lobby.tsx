import { useMemo, useState } from 'react';
import { GAME_NAMES, type GameKind, type RoomSummary } from '@splender/shared';
import { GameSwitch, loadGameKind, saveGameKind } from '../components/GameSwitch';
import { Logo } from '../components/Logo';
import { Gem } from '../components/Gem';
import { storage } from '../storage';
import { Mascot } from '../components/Mascot';

const PAGE = 4;

export function Lobby({
  rooms,
  onEnter,
  busy,
  onLocal,
  onLotto,
}: {
  rooms: RoomSummary[];
  onEnter: (kind: 'create' | 'join', name: string, code?: string, game?: GameKind) => Promise<boolean>;
  busy: boolean;
  onLocal?: () => void;
  /** 서버 없이 바로 쓰는 로또 번호 뽑기로 가기 */
  onLotto?: () => void;
}) {
  const [name, setName] = useState(storage.getName());
  const [tab, setTab] = useState<'all' | 'recent'>('all');
  const [page, setPage] = useState(0);
  const [codeOpen, setCodeOpen] = useState(false);
  const [code, setCode] = useState('');
  const [pending, setPending] = useState(false);
  const [game, setGame] = useState<GameKind>(() => (loadGameKind() === 'mine' ? 'mine' : 'splendor'));

  const list = useMemo(() => {
    if (tab === 'all') return rooms;
    const recent = storage.getRecent().map((r) => r.code);
    return rooms.filter((r) => recent.includes(r.code));
  }, [rooms, tab]);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const cur = Math.min(page, pages - 1);
  const shown = list.slice(cur * PAGE, cur * PAGE + PAGE);

  const go = async (kind: 'create' | 'join', c?: string) => {
    if (pending) return;
    setPending(true);
    await onEnter(kind, name, c, game);
    setPending(false);
  };

  return (
    <div className="lobby">
      <section className="lobby__left">
        <Logo title={game === 'mine' ? '사보타지' : 'Splendor'} sub={game === 'mine' ? '숨은 두더지' : 'ONLINE'} />
        <div className="lobby__game">
          <span className="lobby__game-label">{onLotto ? '게임 고르기 (로또는 서버 없이 바로 열려요)' : '만들 방의 게임'}</span>
          <GameSwitch<GameKind | 'lotto'>
            value={game}
            kinds={onLotto ? ['splendor', 'mine', 'lotto'] : ['splendor', 'mine']}
            onChange={(k) => {
              if (k === 'lotto') return onLotto?.();
              saveGameKind(k);
              setGame(k);
            }}
          />
        </div>
        <div className="mascot">
          <div className="mascot__bubble">
            보석을 모아
            <br />더 높은 지위를 얻어보세요!
            <span className="mascot__paw">🐾</span>
          </div>
          <Mascot />
        </div>
        <label className="field">
          <span className="field__icon">👤</span>
          <input
            value={name}
            maxLength={12}
            placeholder="닉네임을 입력하세요"
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name.trim() && storage.setName(name.trim())}
          />
        </label>
        <button className="btn btn--gold btn--big" disabled={busy || pending} onClick={() => go('create')}>
          ▶ {GAME_NAMES[game]} 방 만들기
        </button>
        {!codeOpen ? (
          <button className="btn btn--cream btn--big" onClick={() => setCodeOpen(true)}>
            ▦ 방 코드로 입장
          </button>
        ) : (
          <form
            className="code-form"
            onSubmit={(e) => {
              e.preventDefault();
              void go('join', code);
            }}
          >
            <input
              autoFocus
              value={code}
              maxLength={6}
              placeholder="방 코드 6자리"
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            />
            <button className="btn btn--purple" disabled={busy || pending || code.length < 4}>
              입장
            </button>
          </form>
        )}
        {onLocal && (
          <button className="link-btn" onClick={onLocal}>
            한 화면에서 함께 하기 (서버 없이) ›
          </button>
        )}
      </section>

      <section className="lobby__rooms">
        <div className="tabs">
          <button className={`tab${tab === 'all' ? ' tab--on' : ''}`} onClick={() => { setTab('all'); setPage(0); }}>
            🐾 방 목록
          </button>
          <button className={`tab${tab === 'recent' ? ' tab--on' : ''}`} onClick={() => { setTab('recent'); setPage(0); }}>
            🕘 최근 방
          </button>
        </div>
        <div className="panel room-list">
          {shown.length === 0 && (
            <div className="room-list__empty">{tab === 'all' ? '열려 있는 방이 없어요. 첫 방을 만들어 보세요!' : '최근에 들어간 방 중 열려 있는 방이 없어요.'}</div>
          )}
          {shown.map((r) => (
            <div key={r.code} className="room-row">
              <div className={`room-row__thumb room-row__thumb--${r.kind}`} aria-hidden>
                {r.kind === 'mine' ? '⛏️' : '🏰'}
              </div>
              <div className="room-row__info">
                <div className="room-row__name">
                  {r.name} <span className="room-row__code">#{r.code}</span>
                </div>
                <div className="room-row__meta">
                  <span className={`badge badge--game-${r.kind}`}>{GAME_NAMES[r.kind]}</span>
                  <span>👑 {r.hostName}</span>
                  <b>
                    {r.playerCount} / {r.maxPlayers}명
                  </b>
                  <span className={`badge badge--${r.status}`}>{r.status === 'waiting' ? '대기중' : r.status === 'playing' ? '진행중' : '종료'}</span>
                </div>
              </div>
              <button
                className="btn btn--purple"
                disabled={busy || pending || (r.status === 'waiting' && r.playerCount >= r.maxPlayers)}
                onClick={() => go('join', r.code)}
                title={r.status !== 'waiting' ? '진행 중인 방은 원래 참가자만 다시 들어갈 수 있어요' : undefined}
              >
                {r.status === 'waiting' ? '입장' : '재입장'}
              </button>
            </div>
          ))}
          <div className="pager">
            <button disabled={cur === 0} onClick={() => setPage(cur - 1)}>
              ‹
            </button>
            <span>
              {cur + 1} / {pages}
            </span>
            <button disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>
              ›
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
