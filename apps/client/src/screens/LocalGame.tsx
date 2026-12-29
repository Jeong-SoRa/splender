import { useCallback, useEffect, useMemo, useState } from 'react';
import { MAX_PLAYERS, MIN_PLAYERS, applyAction, createGame, toGameView, type GameAction, type GameState, type RoomView } from '@splender/shared';
import { Logo } from '../components/Logo';
import { GameSwitch, type GameKind as LocalGameKind } from '../components/GameSwitch';
import { Mascot } from '../components/Mascot';
import { AVATAR_IDS, Avatar } from '../components/Avatar';
import { storage } from '../storage';
import { Game } from './Game';

/**
 * 한 화면(핫시트) 모드: 서버 없이 브라우저 안에서 같은 규칙 엔진으로 2~4명이 번갈아 둔다.
 * 진행 중인 판은 localStorage에 저장돼서 새로고침해도 이어서 할 수 있다.
 */
const SAVE_KEY = 'splender.local.v1';
const DEFAULT_NAMES = ['Sora', '토끼야', '팽귄', '여우'];

interface Saved {
  names: string[];
  avatars?: string[];
  state: GameState | null;
}

function load(): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
  } catch {
    return null;
  }
}
function save(s: Saved) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch {
    /* 저장 불가 환경이면 그냥 넘어간다 */
  }
}

function newGame(names: string[], avatars: string[]): GameState {
  return createGame(names.map((name, i) => ({ id: `p${i + 1}`, name, avatar: avatars[i] ?? AVATAR_IDS[i] })));
}

/** 자리 순서대로 기본 캐릭터 배정 (예전 저장값이나 빈 값은 채움) */
function fixAvatars(avs: string[] | undefined, n: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const want = avs?.[i];
    out.push(want && (AVATAR_IDS as readonly string[]).includes(want) && !out.includes(want) ? want : AVATAR_IDS.find((a) => !out.includes(a) && !avs?.slice(i + 1).includes(a))!);
  }
  return out;
}

export function LocalGame({ onExit, notify, onSwitchGame }: { onExit?: () => void; notify: (m: string) => void; onSwitchGame?: (k: LocalGameKind) => void }) {
  const saved = useMemo(load, []);
  const [names, setNames] = useState<string[]>(() => {
    if (saved?.names?.length) return saved.names;
    const first = storage.getName() || DEFAULT_NAMES[0];
    return [first, DEFAULT_NAMES[1]];
  });
  const [avatars, setAvatars] = useState<string[]>(() => fixAvatars(saved?.avatars, Math.max(2, saved?.names?.length ?? 2)));
  const [state, setState] = useState<GameState | null>(saved?.state ?? null);

  useEffect(() => save({ names, avatars, state }), [names, avatars, state]);

  const act = useCallback(
    async (a: GameAction) => {
      if (!state) return { ok: false as const, error: '게임이 시작되지 않았습니다.' };
      const r = applyAction(state, state.players[state.currentPlayer].id, a);
      if (!r.ok) return { ok: false as const, error: r.error };
      setState(r.state);
      return { ok: true as const };
    },
    [state],
  );

  if (!state) {
    return (
      <LocalSetup
        names={names}
        setNames={(n) => {
          setNames(n);
          setAvatars((a) => fixAvatars(a, n.length));
        }}
        avatars={fixAvatars(avatars, names.length)}
        setAvatars={setAvatars}
        onStart={() => setState(newGame(names.map((n, i) => n.trim() || DEFAULT_NAMES[i]), fixAvatars(avatars, names.length)))}
        onExit={onExit}
        onSwitchGame={onSwitchGame}
      />
    );
  }

  const cur = state.players[state.currentPlayer];
  const room: RoomView = {
    code: 'LOCAL',
    name: '한 화면 대전',
    status: state.phase === 'ended' ? 'ended' : 'playing',
    hostId: state.players[0].id,
    maxPlayers: MAX_PLAYERS,
    minPlayers: MIN_PLAYERS,
    kind: 'splendor',
    mine: null,
    you: cur.id,
    players: state.players.map((p, i) => ({ id: p.id, name: p.name, avatar: p.avatar, ready: true, connected: true, isHost: i === 0 })),
    game: toGameView(state, cur.id),
  };

  return (
    <Game
      room={room}
      notify={notify}
      onLeave={() => setState(null)}
      local={{
        act,
        rematch: () => setState(newGame(state.players.map((p) => p.name), state.players.map((p) => p.avatar))),
        switchGame: onSwitchGame,
      }}
    />
  );
}

function LocalSetup({
  names,
  setNames,
  avatars,
  setAvatars,
  onStart,
  onExit,
  onSwitchGame,
}: {
  names: string[];
  setNames: (n: string[]) => void;
  avatars: string[];
  setAvatars: (a: string[]) => void;
  onStart: () => void;
  onExit?: () => void;
  onSwitchGame?: (k: LocalGameKind) => void;
}) {
  /** 캐릭터를 누르면 아무도 안 쓰는 다음 캐릭터로 바꾼다 */
  const nextAvatar = (i: number) => {
    const ids = AVATAR_IDS as readonly string[];
    let k = ids.indexOf(avatars[i]);
    for (let step = 0; step < ids.length; step++) {
      k = (k + 1) % ids.length;
      if (!avatars.includes(ids[k])) break;
    }
    setAvatars(avatars.map((a, j) => (j === i ? ids[k] : a)));
  };
  const setCount = (n: number) => setNames(Array.from({ length: n }, (_, i) => names[i] ?? DEFAULT_NAMES[i]));
  return (
    <div className="local-setup">
      {onSwitchGame && <GameSwitch value="splendor" onChange={onSwitchGame} />}
      <Logo />
      <div className="mascot local-setup__mascot">
        <Mascot />
        <div className="mascot__bubble">
          보석을 모아
          <br />더 높은 지위를 얻어보세요!
          <span className="mascot__paw">🐾</span>
        </div>
      </div>
      <div className="panel local-setup__panel">
        <h2>한 화면에서 함께 하기</h2>
        <p className="muted">한 기기를 돌려 가며 차례대로 둡니다. 인원과 이름을 정해 주세요. 캐릭터를 누르면 바꿀 수 있어요.</p>
        <div className="local-setup__count">
          {Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => i + MIN_PLAYERS).map((n) => (
            <button key={n} className={`btn ${names.length === n ? 'btn--purple' : 'btn--cream'}`} onClick={() => setCount(n)}>
              {`${n}인`}
            </button>
          ))}
        </div>
        <div className="local-setup__names">
          {names.map((name, i) => (
            <label key={i} className="field">
              <button type="button" className="avatar-pick" onClick={() => nextAvatar(i)} aria-label="캐릭터 바꾸기">
                <Avatar avatar={avatars[i]} size={40} />
              </button>
              <input
                value={name}
                maxLength={12}
                placeholder={`${i + 1}번 플레이어`}
                onChange={(e) => setNames(names.map((n, j) => (j === i ? e.target.value : n)))}
              />
            </label>
          ))}
        </div>
        <button className="btn btn--gold btn--big" onClick={onStart}>
          ▶ 게임 시작
        </button>
        {onExit && (
          <button className="btn btn--cream" onClick={onExit}>
            ↩ 온라인 로비로
          </button>
        )}
      </div>
    </div>
  );
}
