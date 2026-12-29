import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  BOUNDS,
  GOAL_LABELS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  REWARD,
  TOOLS,
  TOOL_ICONS,
  TOOL_NAMES,
  applyAction,
  blastTargets,
  breakTargets,
  cardName,
  createGame,
  distinctRotations,
  eul,
  handSize,
  key,
  legalPlacements,
  moleCount,
  peekTargets,
  ranking,
  repairTargets,
  type Card,
  type GoalContent,
  type MineAction,
  type MineState,
  type Role,
  type ShapeKey,
  type Tool,
} from '@splender/molemine';
import { AVATAR_IDS, Avatar } from '../components/Avatar';
import { Background } from '../components/Background';
import { Mascot } from '../components/Mascot';
import { Logo } from '../components/Logo';
import { GameSwitch, LOCAL_GAMES, SWITCH_LABELS, type GameKind } from '../components/GameSwitch';
import { GoalTile, PathTile, StartTile } from './Tile';

/**
 * 사보타지 — 한 화면(폰 넘기기) 버전.
 * 규칙 판정은 전부 @splender/molemine 의 순수 함수로 하고, 이 화면은 가림 화면·선택 상태만 맡는다.
 */
const SAVE_KEY = 'molemine.local.v1';
const DEFAULT_NAMES = ['소라', '토끼', '펭귄', '여우', '곰', '다람쥐', '고양이', '부엉이'];

export type Ui =
  | { mode: 'roles'; idx: number; shown: boolean }
  | { mode: 'handoff' }
  | { mode: 'turn' }
  | { mode: 'peek'; actor: number; goal: number; content: GoalContent };

interface Saved {
  names: string[];
  avatars: string[];
  state: MineState | null;
  ui: Ui;
}

type Hot = { data?: unknown; snapshot?: (f: () => unknown) => void };
const hot = (): Hot | undefined => (globalThis as { claude?: { hot?: Hot } }).claude?.hot;

function load(): Saved | null {
  try {
    const fromHot = hot()?.data as Saved | undefined;
    const s = (fromHot?.names ? structuredClone(fromHot) : JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')) as Saved | null;
    if (s && s.state?.version !== 1) s.state = null;
    // 새로고침하면 남의 손패가 보이지 않게 가림 화면부터
    if (s?.ui?.mode === 'turn' || s?.ui?.mode === 'peek') s.ui = { mode: 'handoff' };
    if (s?.ui?.mode === 'roles') s.ui = { ...s.ui, shown: false };
    return s;
  } catch {
    return null;
  }
}

function fixAvatars(avs: string[] | undefined, n: number): string[] {
  const ids = AVATAR_IDS as readonly string[];
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const want = avs?.[i];
    if (want && ids.includes(want) && (!out.includes(want) || out.length >= ids.length)) out.push(want);
    else out.push(ids.find((a) => !out.includes(a)) ?? ids[i % ids.length]);
  }
  return out;
}

const ROLE_INFO: Record<Role, { icon: string; name: string; goal: string }> = {
  explorer: { icon: '🧭', name: '탐험대원', goal: '출발 칸에서 보물이 든 목표 카드까지 길을 이어요.' },
  mole: { icon: '🐾', name: '두더지', goal: '들키지 않게 길을 막아요. 카드가 다 떨어질 때까지 보물에 못 닿으면 두더지 승리예요.' },
};

export function MineApp({ onSwitchGame, onExit }: { onSwitchGame?: (k: GameKind) => void; onExit?: () => void } = {}) {
  const saved = useMemo(load, []);
  const [names, setNames] = useState<string[]>(saved?.names?.length ? saved.names : DEFAULT_NAMES.slice(0, 4));
  const [avatars, setAvatars] = useState<string[]>(() => fixAvatars(saved?.avatars, saved?.names?.length || 4));
  const [state, setState] = useState<MineState | null>(saved?.state ?? null);
  const [ui, setUi] = useState<Ui>(saved?.ui ?? { mode: 'handoff' });
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const snap: Saved = { names, avatars, state, ui };
    hot()?.snapshot?.(() => snap);
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(snap));
    } catch {
      /* 저장 못 하는 환경이면 넘어간다 */
    }
  }, [names, avatars, state, ui]);

  const notify = useCallback((m: string) => {
    setToast(m);
    window.setTimeout(() => setToast((t) => (t === m ? null : t)), 2800);
  }, []);

  const start = (ns: string[], avs: string[]) => {
    const g = createGame(ns.map((name, i) => ({ id: `p${i + 1}`, name, avatar: avs[i] })));
    setState(g);
    setUi({ mode: 'roles', idx: 0, shown: false });
  };

  return (
    <div className="app mm">
      <Background dim={!!state} />
      {!state ? (
        <Setup
          names={names}
          avatars={fixAvatars(avatars, names.length)}
          setNames={(n) => {
            setNames(n);
            setAvatars((a) => fixAvatars(a, n.length));
          }}
          setAvatars={setAvatars}
          onStart={() => start(names.map((n, i) => n.trim() || DEFAULT_NAMES[i]), fixAvatars(avatars, names.length))}
          onSwitchGame={onSwitchGame}
          onExit={onExit}
        />
      ) : (
        <Table
          state={state}
          ui={ui}
          setUi={setUi}
          setState={setState}
          notify={notify}
          onQuit={() => setState(null)}
          onRematch={() => start(state.players.map((p) => p.name), state.players.map((p) => p.avatar))}
          onSwitchGame={onSwitchGame}
        />
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

// ---------------------------------------------------------------- 시작 화면
function Setup({
  names,
  avatars,
  setNames,
  setAvatars,
  onStart,
  onSwitchGame,
  onExit,
}: {
  names: string[];
  avatars: string[];
  setNames: (n: string[]) => void;
  setAvatars: (a: string[]) => void;
  onStart: () => void;
  onSwitchGame?: (k: GameKind) => void;
  onExit?: () => void;
}) {
  const [rules, setRules] = useState(false);
  const nextAvatar = (i: number) => {
    const ids = AVATAR_IDS as readonly string[];
    let k = ids.indexOf(avatars[i]);
    const allUsed = ids.every((a) => avatars.includes(a));
    for (let step = 0; step < ids.length; step++) {
      k = (k + 1) % ids.length;
      if (allUsed || !avatars.includes(ids[k])) break;
    }
    setAvatars(avatars.map((a, j) => (j === i ? ids[k] : a)));
  };
  const setCount = (n: number) => setNames(Array.from({ length: n }, (_, i) => names[i] ?? DEFAULT_NAMES[i]));
  const n = names.length;
  return (
    <div className="local-setup mm-setup">
      {onSwitchGame && <GameSwitch value="mine" onChange={onSwitchGame} />}
      <Logo title="사보타지" sub="숨은 두더지" />
      <div className="mascot local-setup__mascot">
        <Mascot />
        <div className="mascot__bubble">
          숨은 두더지를 조심하며
          <br />
          보물까지 길을 이어 보세요!
          <span className="mascot__paw">🐾</span>
        </div>
      </div>
      <div className="panel local-setup__panel">
        <h2>한 화면에서 함께 하기</h2>
        <p className="muted">폰을 차례대로 넘기며 해요. 인원과 이름을 정해 주세요. 캐릭터를 누르면 바꿀 수 있어요.</p>
        <div className="mm-setup__count">
          {Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => i + MIN_PLAYERS).map((c) => (
            <button key={c} className={`btn ${n === c ? 'btn--purple' : 'btn--cream'}`} onClick={() => setCount(c)}>
              {c}인
            </button>
          ))}
        </div>
        <p className="mm-setup__info">
          두더지 최대 {moleCount(n)}명 · 손패 {handSize(n)}장 · 3라운드
        </p>
        <div className="local-setup__names">
          {names.map((name, i) => (
            <label key={i} className="field">
              <button type="button" className="avatar-pick" onClick={() => nextAvatar(i)} aria-label="캐릭터 바꾸기">
                <Avatar avatar={avatars[i]} size={38} />
              </button>
              <input value={name} maxLength={10} placeholder={`${i + 1}번 플레이어`} onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))} />
            </label>
          ))}
        </div>
        <button className="btn btn--gold btn--big" onClick={onStart}>
          ▶ 게임 시작
        </button>
        <button className="btn btn--cream" onClick={() => setRules(true)}>
          📜 규칙 보기
        </button>
        {onExit && (
          <button className="btn btn--cream" onClick={onExit}>
            ↩ 온라인 로비로
          </button>
        )}
      </div>
      {rules && <RulesModal onClose={() => setRules(false)} />}
    </div>
  );
}

function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="panel mm-rules" onClick={(e) => e.stopPropagation()}>
        <h2>사보타지 규칙</h2>
        <ul>
          <li>
            라운드마다 몰래 역할을 받아요. <b>🧭 탐험대원</b>은 출발 칸에서 보물까지 길을 잇고, <b>🐾 두더지</b>는 들키지 않게 방해해요. 역할 카드는
            인원보다 한 장 더 섞어서 한 장은 아무도 안 가져요.
          </li>
          <li>맨 위 목표 카드 3장 중 하나에만 💰 보물이 있어요. 나머지는 🪨 빈 굴이에요.</li>
          <li>
            내 차례에는 카드 한 장을 내거나 한 장을 버리고, 덱에서 한 장 뽑아요. 카드를 누르면 쓸 수 있는 곳이 빛나요.
          </li>
          <li>
            <b>길 카드</b>는 출발 칸과 이어진 길 옆에, 맞닿는 면이 모두 맞게 놓아요. ⟳ 버튼으로 90도씩 돌릴 수 있어요. 가운데에 바위가 있는 길은 더
            이어지지 않아요.
          </li>
          <li>
            <b>망가뜨리기</b>는 다른 사람의 ⛏️곡괭이·🏮랜턴·🪢밧줄 중 하나를 망가뜨려요. 도구가 하나라도 망가지면 길을 놓을 수 없어요.{' '}
            <b>고치기</b>는 나를 포함해 누구든 고칠 수 있어요.
          </li>
          <li>
            <b>🔭 망원경</b>은 목표 카드 하나를 나만 몰래 봐요. <b>🧨 폭약</b>은 놓인 길 카드 한 장을 없애요.
          </li>
          <li>
            길이 보물에 닿으면 탐험대 승리: 보물을 찾은 탐험대원 🪙{REWARD.finder}, 나머지 탐험대원 🪙{REWARD.explorer}. 모두의 카드가 떨어질 때까지
            못 찾으면 두더지 승리: 두더지가 혼자면 🪙{REWARD.loneMole}, 여럿이면 각 🪙{REWARD.mole}.
          </li>
          <li>3라운드 동안 모은 🪙이 가장 많은 사람이 이겨요.</li>
        </ul>
        <button className="btn btn--gold" onClick={onClose}>
          알겠어요
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- 게임 화면
export interface OnlineCtl {
  you: number;
  isHost: boolean;
  offline: string[];
  act: (a: MineAction) => Promise<{ ok: true; peek?: { goal: number; content: GoalContent } } | { ok: false; error: string }>;
  rematch: () => void;
}

export function Table({
  state,
  ui,
  setUi,
  setState,
  notify,
  onQuit,
  onRematch,
  onSwitchGame,
  online,
}: {
  state: MineState;
  ui: Ui;
  setUi: (u: Ui) => void;
  setState: (s: MineState) => void;
  notify: (m: string) => void;
  onQuit: () => void;
  onRematch: () => void;
  onSwitchGame?: (k: GameKind) => void;
  online?: OnlineCtl;
}) {
  const [selId, setSelId] = useState<string | null>(null);
  const [rot, setRot] = useState(0);
  const [repairPick, setRepairPick] = useState<{ target: number; tools: Tool[] } | null>(null);
  const [menu, setMenu] = useState(false);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [rules, setRules] = useState(false);
  const [hideResult, setHideResult] = useState(false);

  const cur = state.current;
  /** 화면을 보는 사람: 한 화면이면 차례인 사람, 온라인이면 나 */
  const viewer = online ? online.you : cur;
  const me = state.players[viewer];
  const myTurn = online ? cur === online.you : true;
  const open = state.phase === 'playing' && (online ? myTurn : ui.mode === 'turn');
  const showHand = online ? state.phase === 'playing' : open;
  const [roleSeen, setRoleSeen] = useState('');
  const sel = open ? me.hand.find((c) => c.id === selId) ?? null : null;

  useEffect(() => {
    setSelId(null);
    setRot(0);
    setRepairPick(null);
  }, [cur, ui.mode, state.round]);
  useEffect(() => setHideResult(false), [state.phase, state.round]);

  const placements = useMemo(() => {
    if (!sel || sel.kind !== 'path' || me.broken.length) return [];
    return legalPlacements(state, sel.shape, rot);
  }, [state, sel, rot, me.broken.length]);
  const placeSet = useMemo(() => new Set(placements.map((p) => key(p.x, p.y))), [placements]);
  const otherRotOk = useMemo(() => {
    if (!sel || sel.kind !== 'path' || me.broken.length || placements.length) return false;
    return distinctRotations(sel.shape).some((r) => legalPlacements(state, sel.shape, r).length > 0);
  }, [state, sel, placements.length, me.broken.length]);
  const blastSet = useMemo(() => new Set(sel?.kind === 'blast' ? blastTargets(state).map((p) => key(p.x, p.y)) : []), [state, sel]);
  const peekSet = useMemo(() => new Set(sel?.kind === 'peek' ? peekTargets(state) : []), [state, sel]);
  const playerTargets = useMemo(() => {
    if (sel?.kind === 'break') return new Map(breakTargets(state, cur, sel.tool).map((i) => [i, [sel.tool]]));
    if (sel?.kind === 'repair') return new Map(repairTargets(state, sel.tools).map((r) => [r.target, r.tools]));
    return new Map<number, Tool[]>();
  }, [state, sel, cur]);

  const act = (a: MineAction) => {
    if (online) {
      void online.act(a).then((r) => {
        if (!r.ok) return notify(r.error);
        setSelId(null);
        setRepairPick(null);
        if (r.peek) setUi({ mode: 'peek', actor: viewer, goal: r.peek.goal, content: r.peek.content });
      });
      return;
    }
    const r = applyAction(state, cur, a);
    if (!r.ok) {
      notify(r.error);
      return;
    }
    setState(r.state);
    setSelId(null);
    setRepairPick(null);
    if (r.peek) setUi({ mode: 'peek', actor: cur, goal: r.peek.goal, content: r.peek.content });
    else setUi({ mode: 'handoff' });
  };

  const clickCell = (x: number, y: number) => {
    if (!sel) return;
    const k = key(x, y);
    if (sel.kind === 'path' && placeSet.has(k)) act({ type: 'path', cardId: sel.id, x, y, rot });
    else if (sel.kind === 'blast' && blastSet.has(k)) act({ type: 'blast', cardId: sel.id, x, y });
    else if (sel.kind === 'peek') {
      const t = state.board[k];
      if (t?.kind === 'goal' && peekSet.has(t.goal)) act({ type: 'peek', cardId: sel.id, goal: t.goal });
    }
  };
  const clickPlayer = (i: number) => {
    if (!sel) return;
    const tools = playerTargets.get(i);
    if (!tools) return;
    if (sel.kind === 'break') act({ type: 'break', cardId: sel.id, target: i });
    else if (sel.kind === 'repair') {
      if (tools.length === 1) act({ type: 'repair', cardId: sel.id, target: i, tool: tools[0] });
      else setRepairPick({ target: i, tools });
    }
  };
  const pickCard = (c: Card) => {
    if (selId === c.id) {
      setSelId(null);
      return;
    }
    setSelId(c.id);
    setRot(0);
    setRepairPick(null);
  };
  const rotate = () => {
    if (!sel || sel.kind !== 'path') return;
    const rs = distinctRotations(sel.shape);
    setRot(rs[(rs.indexOf(rot) + 1) % rs.length] ?? 0);
  };

  const hintBody = (() => {
    if (!open) return online && state.phase === 'playing' ? `${state.players[cur].name} 님 차례예요. 내 카드는 미리 볼 수 있어요.` : '';
    if (!sel) return '낼 카드를 누르세요. 낼 카드가 없으면 한 장을 골라 버려도 돼요.';
    switch (sel.kind) {
      case 'path':
        if (me.broken.length) return '도구가 망가져서 길을 놓을 수 없어요. 버리기는 할 수 있어요.';
        if (placements.length) return '빛나는 칸을 누르면 놓여요. ⟳로 돌릴 수 있어요.';
        return otherRotOk ? '이 방향으로는 놓을 곳이 없어요. ⟳로 돌려 보세요.' : '이 길 카드를 놓을 곳이 없어요.';
      case 'break':
        return playerTargets.size ? `${eul(TOOL_NAMES[sel.tool])} 망가뜨릴 사람을 누르세요.` : '망가뜨릴 수 있는 사람이 없어요.';
      case 'repair':
        return playerTargets.size ? '고쳐 줄 사람을 누르세요 (나도 돼요).' : '고칠 도구가 망가진 사람이 없어요.';
      case 'peek':
        return '몰래 볼 목표 카드를 누르세요.';
      case 'blast':
        return blastSet.size ? '없앨 길 카드를 누르세요.' : '아직 없앨 길 카드가 없어요.';
    }
  })();
  const hint = sel ? `${cardName(sel)}: ${hintBody}` : hintBody;

  const cols: number[] = [];
  for (let x = BOUNDS.xMin; x <= BOUNDS.xMax; x++) cols.push(x);
  const rows: number[] = [];
  for (let y = BOUNDS.yMax; y >= BOUNDS.yMin; y--) rows.push(y);

  const lastLogs = state.log.slice(-1);
  const roundLogStart = state.log.findIndex((l) => l.round === state.round);
  const ended = state.phase !== 'playing';

  return (
    <div className="mm-game">
      <header className="mm-top">
        <div className="mm-top__title">⛏️ 사보타지</div>
        <div className="mm-top__info">
          <span>
            {state.round}/{state.totalRounds}라운드
          </span>
          <span>덱 {state.deck.length}</span>
        </div>
        <button className="icon-btn mm-top__menu" onClick={() => setMenu((m) => !m)} aria-label="메뉴">
          ☰
        </button>
        {menu && (
          <div className="panel menu-pop mm-menu">
            <button className="btn btn--cream" onClick={() => (setRules(true), setMenu(false))}>
              📜 규칙 보기
            </button>
            {onSwitchGame &&
              LOCAL_GAMES.filter((k) => k !== 'mine').map((k) => (
                <button key={k} className="btn btn--purple" onClick={() => onSwitchGame(k)}>
                  {SWITCH_LABELS[k]}
                </button>
              ))}
            {!confirmQuit ? (
              <button className="btn btn--dark" onClick={() => setConfirmQuit(true)}>
                {online ? '↩ 게임 나가기' : '↩ 처음 화면으로'}
              </button>
            ) : (
              <>
                <small>{online ? '방에서 나갈까요? 같은 방 코드와 닉네임으로 다시 들어올 수 있어요.' : '이번 게임을 그만두고 처음 화면으로 갈까요?'}</small>
                <button className="btn btn--dark" onClick={onQuit}>
                  네, 그만할게요
                </button>
                <button className="btn btn--cream" onClick={() => (setConfirmQuit(false), setMenu(false))}>
                  계속할게요
                </button>
              </>
            )}
          </div>
        )}
      </header>

      <div className="mm-players">
        {state.players.map((p, i) => {
          const target = open && playerTargets.has(i);
          return (
            <button key={p.id} className={`mm-player${i === cur && !ended ? ' is-cur' : ''}${target ? ' is-target' : ''}${online && i === online.you ? ' is-me' : ''}`} disabled={!target} onClick={() => clickPlayer(i)}>
              <Avatar avatar={p.avatar} size={28} dim={online?.offline.includes(p.id)} />
              <span className="mm-player__name">{p.name}</span>
              <span className="mm-player__meta">
                🪙{p.coins} 🂠{p.hand.length}
              </span>
              <span className="mm-player__tools">
                {TOOLS.map((t) => (
                  <span key={t} className={p.broken.includes(t) ? 'is-broken' : ''} title={TOOL_NAMES[t]}>
                    {TOOL_ICONS[t]}
                  </span>
                ))}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mm-boardwrap">
        <div className="mm-board" style={{ gridTemplateColumns: `repeat(${cols.length}, var(--cell))` }}>
          {rows.map((y) =>
            cols.map((x) => {
              const k = key(x, y);
              const t = state.board[k];
              const legal = placeSet.has(k);
              const targ = blastSet.has(k) || (t?.kind === 'goal' && peekSet.has(t.goal));
              let inner: ReactNode = null;
              if (t?.kind === 'start') inner = <StartTile />;
              else if (t?.kind === 'path') inner = <PathTile shape={t.shape} rot={t.rot} />;
              else if (t?.kind === 'goal') {
                const g = state.goals[t.goal];
                const goalViewer = online ? online.you : ui.mode === 'peek' ? ui.actor : open ? cur : -1;
                const peeked = goalViewer >= 0 && state.players[goalViewer]?.seen.includes(t.goal) ? g.content : null;
                inner = <GoalTile revealed={g.revealed} content={g.content} peeked={peeked} />;
              } else if (legal && sel?.kind === 'path') inner = <div className="mm-ghost"><PathTile shape={sel.shape} rot={rot} /></div>;
              return (
                <button
                  key={k}
                  className={`mm-cell${t ? ' has-tile' : ''}${legal ? ' is-legal' : ''}${targ ? (sel?.kind === 'blast' ? ' is-blast' : ' is-peek') : ''}`}
                  disabled={!legal && !targ}
                  onClick={() => clickCell(x, y)}
                  aria-label={`${x},${y}`}
                >
                  {inner}
                </button>
              );
            }),
          )}
        </div>
      </div>

      <div className="mm-log">{(roundLogStart >= 0 ? lastLogs.filter((_, i) => state.log.length - lastLogs.length + i >= roundLogStart) : lastLogs).map((l, i) => <div key={i}>{l.text}</div>)}</div>

      <footer className="mm-hand">
        {showHand && me ? (
          <>
            <div className="mm-hand__me">
              <span className={`mm-role mm-role--${me.role}`}>
                {ROLE_INFO[me.role].icon} {me.name} 님은 {ROLE_INFO[me.role].name}
              </span>
              {me.seen.length > 0 && (
                <span className="mm-seen">
                  🔭{' '}
                  {me.seen
                    .map((g) => `${GOAL_LABELS[g]} ${state.goals[g].content === 'gold' ? '💰' : '🪨'}`)
                    .join(' · ')}
                </span>
              )}
            </div>
            <div className="mm-hand__cards">
              {me.hand.map((c) => (
                <HandCard key={c.id} card={c} rot={c.id === selId ? rot : 0} selected={c.id === selId} dim={!open} onClick={() => open && pickCard(c)} />
              ))}
            </div>
            <div className="mm-hand__bar">
              <span className="mm-hint">{hint}</span>
              {sel?.kind === 'path' && distinctRotations(sel.shape).length > 1 && (
                <button className="btn btn--purple mm-small" onClick={rotate}>
                  ⟳ 돌리기
                </button>
              )}
              {sel && (
                <button className="btn btn--dark mm-small" onClick={() => act({ type: 'discard', cardId: sel.id })}>
                  🗑 버리기
                </button>
              )}
            </div>
          </>
        ) : ended ? (
          <div className="mm-hint mm-hand__ended">라운드가 끝났어요. 아래 버튼으로 결과를 다시 볼 수 있어요.</div>
        ) : (
          <div className="mm-hand__cards mm-hand__cards--hidden">
            {state.players[cur].hand.map((c) => (
              <div key={c.id} className="mm-card mm-card--back" />
            ))}
          </div>
        )}
      </footer>

      {/* ---- 가림 화면들 ---- */}
      {online && state.phase === 'playing' && roleSeen !== `${state.round}` && me && (
        <div className="modal-backdrop mm-cover">
          <div className="panel mm-handoff">
            <div className="mm-handoff__step">{state.round}라운드 내 역할</div>
            <div className={`mm-rolecard mm-rolecard--${me.role}`}>
              <div className="mm-rolecard__icon">{ROLE_INFO[me.role].icon}</div>
              <div className="mm-rolecard__name">{ROLE_INFO[me.role].name}</div>
              <div className="mm-rolecard__goal">{ROLE_INFO[me.role].goal}</div>
            </div>
            <p className="muted">내 역할은 다른 사람에게 보이지 않아요. 게임 중에도 아래쪽에서 다시 볼 수 있어요.</p>
            <button className="btn btn--gold btn--big" onClick={() => setRoleSeen(`${state.round}`)}>
              확인했어요
            </button>
          </div>
        </div>
      )}
      {!online && state.phase === 'playing' && ui.mode === 'roles' && (
        <RoleCheck
          state={state}
          idx={ui.idx}
          shown={ui.shown}
          onShow={() => setUi({ ...ui, shown: true })}
          onNext={() => setUi(ui.idx + 1 < state.players.length ? { mode: 'roles', idx: ui.idx + 1, shown: false } : { mode: 'handoff' })}
        />
      )}
      {!online && state.phase === 'playing' && ui.mode === 'handoff' && (
        <div className="modal-backdrop mm-cover">
          <div className="panel mm-handoff">
            <Avatar avatar={me.avatar} size={72} active />
            <h2>{me.name} 님 차례예요</h2>
            <p>폰을 {me.name} 님에게 넘겨 주세요. 다른 분은 화면을 보지 말아 주세요.</p>
            {state.log.length > 0 && <div className="mm-handoff__last">방금: {state.log[state.log.length - 1].text}</div>}
            <button className="btn btn--gold btn--big" onClick={() => setUi({ mode: 'turn' })}>
              내 카드 보기
            </button>
          </div>
        </div>
      )}
      {ui.mode === 'peek' && (
        <div className="modal-backdrop mm-cover">
          <div className="panel mm-handoff">
            <h2>🔭 {state.players[ui.actor].name} 님만 보세요</h2>
            <div className="mm-peek__tile">
              <GoalTile revealed content={ui.content} />
            </div>
            <p>
              <b>{GOAL_LABELS[ui.goal]}</b> 목표는 {ui.content === 'gold' ? '💰 보물이에요!' : '🪨 빈 굴이에요.'}
            </p>
            <p className="muted">내 차례가 올 때마다 아래쪽에서 다시 볼 수 있어요.</p>
            <button className="btn btn--gold btn--big" onClick={() => setUi({ mode: 'handoff' })}>
              확인했어요
            </button>
          </div>
        </div>
      )}
      {repairPick && sel?.kind === 'repair' && (
        <div className="modal-backdrop" onClick={() => setRepairPick(null)}>
          <div className="panel mm-choose" onClick={(e) => e.stopPropagation()}>
            <h3>{state.players[repairPick.target].name} 님의 어떤 도구를 고칠까요?</h3>
            <div className="mm-choose__btns">
              {repairPick.tools.map((t) => (
                <button key={t} className="btn btn--gold" onClick={() => act({ type: 'repair', cardId: sel.id, target: repairPick.target, tool: t })}>
                  {TOOL_ICONS[t]} {TOOL_NAMES[t]}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {ended && !hideResult && <RoundResultModal state={state} online={online} onNext={() => {
        if (online) return act({ type: 'nextRound' });
        const r = applyAction(state, 0, { type: 'nextRound' });
        if (r.ok) {
          setState(r.state);
          setUi({ mode: 'roles', idx: 0, shown: false });
        }
      }} onHide={() => setHideResult(true)} onRematch={onRematch} onQuit={onQuit} />}
      {ended && hideResult && (
        <button className="btn btn--gold mm-showresult" onClick={() => setHideResult(false)}>
          🏆 결과 다시 보기
        </button>
      )}
      {rules && <RulesModal onClose={() => setRules(false)} />}
    </div>
  );
}

const SHORT: Record<ShapeKey, string> = {
  cross: '네 갈래',
  tee: '세 갈래',
  straight: '곧은 길',
  corner: '굽은 길',
  'cross-x': '막힌 길',
  'tee-x': '막힌 길',
  'straight-x': '막힌 길',
  'corner-x': '막힌 길',
  'stub-x': '막다른 굴',
};

function HandCard({ card, rot, selected, dim, onClick }: { card: Card; rot: number; selected: boolean; dim?: boolean; onClick: () => void }) {
  let art: ReactNode;
  let cls = '';
  switch (card.kind) {
    case 'path':
      art = <PathTile shape={card.shape} rot={rot} />;
      cls = 'mm-card--path';
      break;
    case 'break':
      art = (
        <span className="mm-card__icon mm-card__icon--broken">
          {TOOL_ICONS[card.tool]}
          <i>✕</i>
        </span>
      );
      cls = 'mm-card--break';
      break;
    case 'repair':
      art = <span className="mm-card__icon mm-card__icon--multi">{card.tools.map((t) => TOOL_ICONS[t]).join('')}</span>;
      cls = 'mm-card--repair';
      break;
    case 'peek':
      art = <span className="mm-card__icon">🔭</span>;
      cls = 'mm-card--peek';
      break;
    case 'blast':
      art = <span className="mm-card__icon">🧨</span>;
      cls = 'mm-card--blast';
      break;
  }
  const label = card.kind === 'break' ? '고장' : card.kind === 'repair' ? '고치기' : card.kind === 'path' ? SHORT[card.shape] : cardName(card);
  return (
    <button className={`mm-card ${cls}${selected ? ' is-sel' : ''}${dim ? ' is-dim' : ''}`} onClick={onClick} aria-pressed={selected} title={cardName(card)}>
      <span className="mm-card__art">{art}</span>
      <span className="mm-card__label">{label}</span>
    </button>
  );
}

function RoleCheck({ state, idx, shown, onShow, onNext }: { state: MineState; idx: number; shown: boolean; onShow: () => void; onNext: () => void }) {
  const p = state.players[idx];
  const last = idx === state.players.length - 1;
  const info = ROLE_INFO[p.role];
  return (
    <div className="modal-backdrop mm-cover">
      <div className="panel mm-handoff">
        <div className="mm-handoff__step">
          {state.round}라운드 역할 확인 · {idx + 1}/{state.players.length}
        </div>
        <Avatar avatar={p.avatar} size={72} active />
        {!shown ? (
          <>
            <h2>{p.name} 님, 역할을 몰래 확인해 주세요</h2>
            <p>폰을 {p.name} 님에게 넘겨 주세요. 다른 분은 보지 말아 주세요.</p>
            <button className="btn btn--gold btn--big" onClick={onShow}>
              역할 보기
            </button>
          </>
        ) : (
          <>
            <div className={`mm-rolecard mm-rolecard--${p.role}`}>
              <div className="mm-rolecard__icon">{info.icon}</div>
              <div className="mm-rolecard__name">{info.name}</div>
              <div className="mm-rolecard__goal">{info.goal}</div>
            </div>
            <button className="btn btn--gold btn--big" onClick={onNext}>
              {last ? '확인했어요, 시작!' : '확인했어요, 다음 사람에게'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function RoundResultModal({
  state,
  online,
  onNext,
  onHide,
  onRematch,
  onQuit,
}: {
  state: MineState;
  online?: OnlineCtl;
  onNext: () => void;
  onHide: () => void;
  onRematch: () => void;
  onQuit: () => void;
}) {
  const r = state.results[state.results.length - 1];
  const over = state.phase === 'gameOver';
  const rank = ranking(state);
  return (
    <div className="modal-backdrop">
      <div className="panel mm-result">
        <div className={`mm-result__banner mm-result__banner--${r.winner}`}>
          {r.winner === 'explorers'
            ? '🧭 탐험대가 보물을 찾았어요!'
            : r.roles.includes('mole')
              ? '🐾 두더지가 보물을 지켜 냈어요!'
              : '🪨 아무도 보물을 못 찾았어요. 이번 라운드엔 두더지가 없었어요!'}
        </div>
        <h3>{r.round}라운드 결과</h3>
        <div className="mm-result__list">
          {state.players.map((p, i) => (
            <div key={p.id} className="mm-result__row">
              <Avatar avatar={p.avatar} size={34} />
              <span className="mm-result__name">
                {p.name}
                {r.finder === i && ' 💰'}
              </span>
              <span className={`mm-role mm-role--${r.roles[i]}`}>
                {ROLE_INFO[r.roles[i]].icon} {ROLE_INFO[r.roles[i]].name}
              </span>
              <span className="mm-result__gain">{r.gains[i] ? `+${r.gains[i]}` : '·'}</span>
              <span className="mm-result__total">🪙{p.coins}</span>
            </div>
          ))}
        </div>
        <p className="muted">아무도 안 가진 역할 카드: {ROLE_INFO[r.leftoverRole].icon} {ROLE_INFO[r.leftoverRole].name}</p>
        {over && (
          <div className="mm-final">
            <h3>최종 순위</h3>
            {rank.map((x) => (
              <div key={x.index} className={`mm-final__row${x.rank === 1 ? ' is-win' : ''}`}>
                <span>{x.rank === 1 ? '👑' : `${x.rank}위`}</span>
                <Avatar avatar={state.players[x.index].avatar} size={30} />
                <span className="mm-result__name">{state.players[x.index].name}</span>
                <span>🪙{x.coins}</span>
              </div>
            ))}
          </div>
        )}
        <div className="mm-result__btns">
          {over ? (
            <>
              {online && !online.isHost ? (
                <p className="muted">방장이 다시 하기를 누르면 같은 방 대기실로 돌아가요.</p>
              ) : (
                <button className="btn btn--gold" onClick={online ? online.rematch : onRematch}>
                  {online ? '▶ 같은 방에서 다시 하기' : '▶ 같은 사람들로 다시 하기'}
                </button>
              )}
              <button className="btn btn--cream" onClick={onQuit}>
                {online ? '↩ 로비로' : '↩ 처음 화면으로'}
              </button>
            </>
          ) : (
            <button className="btn btn--gold btn--big" onClick={onNext}>
              ▶ {state.round + 1}라운드 시작
            </button>
          )}
          <button className="btn btn--cream" onClick={onHide}>
            🗺 판 보기
          </button>
        </div>
      </div>
    </div>
  );
}
