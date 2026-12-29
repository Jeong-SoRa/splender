import { useCallback, useEffect, useRef, useState } from 'react';
import { Background } from '../components/Background';
import { GameSwitch, type GameKind } from '../components/GameSwitch';
import { Logo } from '../components/Logo';
import { Mascot } from '../components/Mascot';
import { isMuted, playBall, playDeselect, playFanfare, playTake, setMuted } from '../sound';
import { LottoBall } from './LottoBall';
import { HIT_COUNTS, STATS_LAST_ROUND } from './stats';
import {
  LOTTO_MODES,
  LOTTO_PICK,
  MAX_GAMES,
  addHistory,
  ballColor,
  clearHistory,
  drawBonus,
  drawGames,
  formatLine,
  loadGameCount,
  loadHistory,
  loadMode,
  removeHistory,
  saveGameCount,
  saveMode,
  sorted,
  type LottoDraw,
  type LottoLine,
  type LottoMode,
} from './lotto';
import './lotto.css';

/** 공 하나가 나오는 간격 (ms). 움직임 줄이기 설정이면 바로 보여 준다. */
const STEP_MS = 560;
const SETTLE_MS = 420;
const ROW_NAMES = ['A', 'B', 'C', 'D', 'E'];
const BALLS_PER_LINE = LOTTO_PICK + 1;

const MODE_LABELS: Record<LottoMode, string> = { random: '🎲 랜덤', hot: '📊 확률', game: '🏹 게임' };
const MODE_NOTES: Record<LottoMode, string> = {
  random: '1~45 중 6개와 보너스 1개를 무작위로 뽑아요. 어떤 번호든 당첨 확률은 같아요.',
  hot: `1~${STATS_LAST_ROUND}회 당첨 번호에 많이 나온 번호일수록 더 잘 뽑혀요. 재미로 고르는 방식이라 당첨 확률이 오르지는 않아요.`,
  game: '과녁이 번호판 위를 어지럽게 돌아다녀요. 쏘기를 누른 순간 과녁 가운데에 있는 번호가 뽑혀요. 6번 쏘면 보너스는 자동으로 뽑혀요.',
};

function reducedMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

type Phase = 'idle' | 'drawing' | 'shooting' | 'done';
/** 쏘기 게임 중인 한 줄 */
interface GameRow {
  drawn: number[];
  bonus: number | null;
}

/**
 * 로또 번호 뽑기 (6/45). 같은 금색 판타지 테마로 세 가지 방식을 고를 수 있다.
 * 무작위·많이 나온 번호는 보석 공이 추첨기에서 하나씩 굴러 나오고, 쏘기 게임은 지나가는 번호를 직접 쏴서 고른다.
 * 서버가 필요 없고, 최근 20회 기록은 이 브라우저에 저장된다.
 */
export function LottoApp({ onSwitchGame, onExit }: { onSwitchGame?: (k: GameKind) => void; onExit?: () => void } = {}) {
  const [history, setHistory] = useState<LottoDraw[]>(loadHistory);
  const [count, setCount] = useState(loadGameCount);
  const [mode, setModeState] = useState<LottoMode>(loadMode);
  const [lines, setLines] = useState<LottoLine[]>(() => history[0]?.lines ?? []);
  const [currentId, setCurrentId] = useState<string | null>(() => history[0]?.id ?? null);
  const [phase, setPhase] = useState<Phase>(() => (history[0] ? 'done' : 'idle'));
  const [revealed, setRevealed] = useState(BALLS_PER_LINE);
  const [settled, setSettled] = useState(true);
  const [rows, setRows] = useState<GameRow[]>([]);
  const [rowIdx, setRowIdx] = useState(0);
  const [locked, setLocked] = useState(false);
  const [muted, setMutedState] = useState(isMuted);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const timers = useRef<number[]>([]);
  const resultRef = useRef<HTMLDivElement>(null);

  const notify = useCallback((m: string) => {
    setToast(m);
    window.setTimeout(() => setToast((t) => (t === m ? null : t)), 2400);
  }, []);

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  const stopTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  useEffect(() => stopTimers, []);

  /** 폰처럼 결과가 화면 아래에 있으면 결과 쪽으로 부드럽게 내려 준다 */
  const showResult = () => {
    const el = resultRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top > window.innerHeight - 120) el.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
  };

  const busy = phase === 'drawing' || phase === 'shooting';

  const setMode = (m: LottoMode) => {
    if (busy) return;
    setModeState(m);
    saveMode(m);
  };

  // ---------------------------------------------------------- 무작위 · 많이 나온 번호
  const finishDraw = () => {
    stopTimers();
    setRevealed(BALLS_PER_LINE);
    setSettled(true);
    setPhase('done');
    showResult();
  };

  const draw = () => {
    if (busy || mode === 'game') return;
    const next = drawGames(count, undefined, mode);
    // 번호는 뽑는 순간 정해지므로 기록에도 바로 넣는다 (애니메이션 중에 다른 게임으로 바꿔도 남는다)
    const h = addHistory(history, next, Date.now(), mode);
    setHistory(h);
    setCurrentId(h[0].id);
    setLines(next);
    setConfirmClear(false);
    if (reducedMotion()) {
      setRevealed(BALLS_PER_LINE);
      setSettled(true);
      setPhase('done');
      playFanfare();
      later(showResult, 0);
      return;
    }
    setRevealed(0);
    setSettled(false);
    setPhase('drawing');
    let shown = 0;
    const tick = () => {
      shown += 1;
      setRevealed(shown);
      playBall(shown);
      if (shown < BALLS_PER_LINE) later(tick, STEP_MS);
      else
        later(() => {
          setSettled(true);
          setPhase('done');
          playFanfare();
          showResult();
        }, SETTLE_MS + 300);
    };
    later(tick, 700);
  };

  // ---------------------------------------------------------- 쏘기 게임
  const startGame = () => {
    if (busy) return;
    stopTimers();
    setRows(Array.from({ length: count }, () => ({ drawn: [], bonus: null })));
    setRowIdx(0);
    setLocked(false);
    setConfirmClear(false);
    setPhase('shooting');
  };

  /** 다 쏜 줄(보너스까지 나온 줄)만 기록에 남기고 결과로 보여 준다 */
  const endGame = (all: GameRow[]) => {
    stopTimers();
    const done: LottoLine[] = all.filter((r) => r.drawn.length === LOTTO_PICK && r.bonus != null).map((r) => ({ drawn: r.drawn, bonus: r.bonus as number }));
    setLocked(false);
    if (done.length === 0) {
      setRows([]);
      setPhase(lines.length ? 'done' : 'idle');
      return;
    }
    const h = addHistory(history, done, Date.now(), 'game');
    setHistory(h);
    setCurrentId(h[0].id);
    setLines(done);
    setRevealed(BALLS_PER_LINE);
    setSettled(true);
    setRows([]);
    setPhase('done');
  };

  const shoot = (n: number) => {
    if (phase !== 'shooting' || locked) return;
    const row = rows[rowIdx];
    if (!row || row.drawn.length >= LOTTO_PICK || row.drawn.includes(n)) return;
    playTake();
    const drawn = [...row.drawn, n];
    const next = rows.map((r, i) => (i === rowIdx ? { ...r, drawn } : r));
    setRows(next);
    if (drawn.length < LOTTO_PICK) return;
    // 여섯 발을 다 쏘면 보너스를 자동으로 뽑고 다음 줄로
    setLocked(true);
    const bonus = drawBonus(drawn);
    const withBonus = next.map((r, i) => (i === rowIdx ? { ...r, bonus } : r));
    later(() => {
      setRows(withBonus);
      playBall(7);
    }, 500);
    if (rowIdx + 1 < withBonus.length) {
      later(() => {
        setRowIdx(rowIdx + 1);
        setLocked(false);
      }, 1300);
    } else {
      later(() => {
        endGame(withBonus);
        playFanfare();
        showResult();
      }, 1300);
    }
  };

  // ---------------------------------------------------------- 공통
  const pickCount = (n: number) => {
    setCount(n);
    saveGameCount(n);
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify('번호를 복사했어요.');
    } catch {
      notify('복사하지 못했어요. 번호를 길게 눌러 직접 복사해 주세요.');
    }
  };
  const copyLines = (ls: LottoLine[]) => copy(ls.map((l, i) => `${ROW_NAMES[i]}  ${formatLine(l)}`).join('\n'));

  const toggleMuted = () => {
    setMuted(!muted);
    setMutedState(!muted);
  };

  const drawing = phase === 'drawing';
  const shooting = phase === 'shooting';
  const lastBall = drawing && revealed > 0 && lines[0] ? (revealed > LOTTO_PICK ? lines[0].bonus : lines[0].drawn[revealed - 1]) : null;
  const pastDraws = history.filter((d) => !(drawing && d.id === currentId));
  const curRow = shooting ? rows[rowIdx] : null;

  const bubble = shooting ? (
    <>
      과녁이 번호 위에
      <br />
      왔을 때 쏘세요!
    </>
  ) : drawing ? (
    <>
      보석 공이
      <br />
      굴러 나오고 있어요!
    </>
  ) : (
    <>
      행운의 보석 공을
      <br />
      뽑아 볼까요?
    </>
  );

  return (
    <div className="app lotto-app">
      <Background dim={phase !== 'idle'} />
      <div className="lotto">
        <section className="lotto__left">
          {onSwitchGame && <GameSwitch value="lotto" onChange={onSwitchGame} />}
          <Logo title="Lotto" sub="행운의 번호 뽑기" />
          <div className="mascot local-setup__mascot lotto__mascot">
            <Mascot />
            <div className="mascot__bubble">
              {bubble}
              <span className="mascot__paw">🐾</span>
            </div>
          </div>

          <div className="panel lotto__machine">
            <button className="icon-btn lotto__mute" onClick={toggleMuted} aria-label={muted ? '효과음 켜기' : '효과음 끄기'}>
              {muted ? '🔇' : '🔊'}
            </button>
            <div className="lotto__modes" role="tablist" aria-label="뽑기 방식">
              {LOTTO_MODES.map((m) => (
                <button key={m} role="tab" aria-selected={mode === m} className={`lotto__mode${mode === m ? ' is-on' : ''}`} disabled={busy && mode !== m} onClick={() => setMode(m)}>
                  {MODE_LABELS[m]}
                </button>
              ))}
            </div>

            {mode === 'game' ? (
              <Shooter
                active={shooting && !locked}
                picked={curRow?.drawn ?? []}
                onShoot={shoot}
                onMiss={() => playDeselect()}
                restBall={shooting && locked ? (curRow?.bonus ?? null) : null}
                onStart={shooting ? undefined : startGame}
              />
            ) : (
              <Drum spinning={drawing} lastBall={lastBall} revealed={revealed} />
            )}

            {shooting && curRow && (
              <div className="shooter__status">
                {ROW_NAMES[rowIdx]} 게임 · {Math.min(curRow.drawn.length, LOTTO_PICK)}/{LOTTO_PICK}발{locked ? (curRow.bonus != null ? ' · 보너스!' : ' · 보너스 뽑는 중') : ''}
              </div>
            )}

            {!busy && (
              <div className="lotto__count" role="group" aria-label="몇 게임 뽑을지">
                <span className="lotto__count-label">게임 수</span>
                {Array.from({ length: MAX_GAMES }, (_, i) => i + 1).map((n) => (
                  <button key={n} className={`btn ${count === n ? 'btn--purple' : 'btn--cream'}`} onClick={() => pickCount(n)}>
                    {n}
                  </button>
                ))}
              </div>
            )}

            {mode !== 'game' ? (
              !drawing ? (
                <button className="btn btn--gold btn--big" onClick={draw}>
                  ▶ 번호 뽑기
                </button>
              ) : (
                <button className="btn btn--cream btn--big" onClick={finishDraw}>
                  ⏩ 바로 보기
                </button>
              )
            ) : !shooting ? null : (
              <button className="btn btn--cream" onClick={() => endGame(rows)}>
                그만하기 (다 쏜 게임만 남겨요)
              </button>
            )}

            <p className="lotto__note">{MODE_NOTES[mode]}</p>
            {mode === 'hot' && !busy && <HotStats />}
            {onExit && !busy && (
              <button className="btn btn--cream" onClick={onExit}>
                ↩ 온라인 로비로
              </button>
            )}
          </div>
        </section>

        <section className="lotto__right">
          <div className="panel lotto__result" ref={resultRef}>
            <div className="lotto__result-head">
              <div className="panel__title">{shooting ? '쏘아서 고른 번호' : drawing ? '추첨 중…' : phase === 'done' ? '이번에 뽑은 번호' : '뽑은 번호'}</div>
              {phase === 'done' && lines.length > 0 && (
                <button className="btn btn--cream btn--tiny" onClick={() => copyLines(lines)}>
                  📋 복사
                </button>
              )}
            </div>
            {shooting ? (
              <div className="lotto__lines">
                {rows.map((r, i) => (
                  <GameLine key={i} label={ROW_NAMES[i]} row={r} active={i === rowIdx} />
                ))}
              </div>
            ) : lines.length === 0 ? (
              <div className="lotto__empty">
                <div className="lotto__empty-balls">
                  {[3, 14, 25, 36, 42].map((n) => (
                    <LottoBall key={n} n={n} size={34} />
                  ))}
                </div>
                뽑기 방식과 게임 수를 고르고 시작해 주세요.
              </div>
            ) : (
              <div className="lotto__lines">
                {lines.map((l, i) => (
                  <LineRow key={`${currentId}-${i}`} label={ROW_NAMES[i]} line={l} revealed={revealed} settled={settled} />
                ))}
              </div>
            )}
          </div>

          <div className="panel lotto__history">
            <div className="lotto__result-head">
              <div className="panel__title">🕘 최근 뽑은 번호</div>
              {pastDraws.length > 0 &&
                (!confirmClear ? (
                  <button className="btn btn--cream btn--tiny" onClick={() => setConfirmClear(true)}>
                    모두 지우기
                  </button>
                ) : (
                  <span className="lotto__confirm">
                    <button
                      className="btn btn--dark btn--tiny"
                      onClick={() => {
                        setHistory(clearHistory());
                        setConfirmClear(false);
                        if (!busy) {
                          setLines([]);
                          setCurrentId(null);
                          setPhase('idle');
                        }
                      }}
                    >
                      네, 지울게요
                    </button>
                    <button className="btn btn--cream btn--tiny" onClick={() => setConfirmClear(false)}>
                      그대로 둘게요
                    </button>
                  </span>
                ))}
            </div>
            {pastDraws.length === 0 ? (
              <p className="muted">아직 기록이 없어요. 뽑은 번호는 이 브라우저에 최근 20회까지 남아요.</p>
            ) : (
              <ul className="lotto__hist-list">
                {pastDraws.map((d) => (
                  <li key={d.id} className={`lotto__hist-item${d.id === currentId ? ' is-current' : ''}`}>
                    <div className="lotto__hist-top">
                      <span className="lotto__hist-time">{formatTime(d.at)}</span>
                      <span className="lotto__hist-games">
                        {MODE_LABELS[d.mode ?? 'random'] ?? MODE_LABELS.random} · {d.lines.length}게임
                      </span>
                      <button className="lotto__hist-btn" onClick={() => copyLines(d.lines)} aria-label="이 기록 복사">
                        📋
                      </button>
                      <button
                        className="lotto__hist-btn"
                        onClick={() => {
                          setHistory((h) => removeHistory(h, d.id));
                          if (d.id === currentId && !busy) {
                            setLines([]);
                            setCurrentId(null);
                            setPhase('idle');
                          }
                        }}
                        aria-label="이 기록 지우기"
                      >
                        ✕
                      </button>
                    </div>
                    {d.lines.map((l, i) => (
                      <div key={i} className="lotto__hist-line">
                        <b>{ROW_NAMES[i]}</b>
                        {sorted(l.drawn).map((n) => (
                          <LottoBall key={n} n={n} size={24} />
                        ))}
                        <span className="lotto__plus">+</span>
                        <LottoBall n={l.bonus} size={24} />
                      </div>
                    ))}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

/** 한 게임 줄: 뽑히는 동안은 나온 순서대로, 다 나오면 작은 번호부터 정렬 */
function LineRow({ label, line, revealed, settled }: { label: string; line: LottoLine; revealed: number; settled: boolean }) {
  const shown = Math.min(revealed, LOTTO_PICK);
  const nums: (number | null)[] = settled ? sorted(line.drawn) : [...line.drawn.slice(0, shown), ...Array<null>(LOTTO_PICK - shown).fill(null)];
  const bonusShown = settled || revealed > LOTTO_PICK;
  return (
    <div className={`lotto-line${settled ? ' lotto-line--settled' : ''}`}>
      <span className="lotto-line__label">{label}</span>
      <div className="lotto-line__balls">
        {nums.map((n, i) => (
          <LottoBall key={settled ? `s${n}` : `d${i}`} n={n} fresh={!settled && n != null && i === shown - 1 && revealed <= LOTTO_PICK} className="lotto-line__ball" />
        ))}
        <span className="lotto__plus">+</span>
        <LottoBall n={bonusShown ? line.bonus : null} fresh={!settled && revealed === LOTTO_PICK + 1} className="lotto-line__ball lotto-line__ball--bonus" />
      </div>
    </div>
  );
}

/** 쏘기 게임 줄: 쏜 순서대로 채우고, 보너스까지 나오면 정렬 */
function GameLine({ label, row, active }: { label: string; row: GameRow; active: boolean }) {
  const complete = row.bonus != null;
  const nums: (number | null)[] = complete ? sorted(row.drawn) : [...row.drawn, ...Array<null>(LOTTO_PICK - row.drawn.length).fill(null)];
  return (
    <div className={`lotto-line${complete ? ' lotto-line--settled' : ''}${active ? ' lotto-line--active' : ''}`}>
      <span className="lotto-line__label">{label}</span>
      <div className="lotto-line__balls">
        {nums.map((n, i) => (
          <LottoBall key={complete ? `s${n}` : `d${i}`} n={n} fresh={!complete && n != null && i === row.drawn.length - 1} className="lotto-line__ball" />
        ))}
        <span className="lotto__plus">+</span>
        <LottoBall n={row.bonus} fresh={complete} className="lotto-line__ball lotto-line__ball--bonus" />
      </div>
    </div>
  );
}

/**
 * 쏘기 게임: 1~45 번호판 위를 과녁이 어지럽게 돌아다니고, 쏜 순간 과녁 가운데가 있는 칸의 번호가 골라진다.
 * 쏘기 버튼이나 스페이스 키로 쏜다. 누르는 순간(pointerdown)에 바로 판정한다.
 * 과녁 위치는 화면을 다시 그리지 않고 requestAnimationFrame 으로 transform 만 바꾼다.
 */
/** 과녁 속도: 번호판 폭 기준 1초에 2.2~3.2배 */
const BALL_SPEED = [2.2, 3.2];
type Ball = { x: number; y: number; vx: number; vy: number };
const speedOf = () => BALL_SPEED[0] + Math.random() * (BALL_SPEED[1] - BALL_SPEED[0]);
/** 아무 방향으로나 새로 튀어 나가게 한다 (너무 수평·수직이면 다시) */
function launch(p: Ball): Ball {
  let a = 0;
  do a = Math.random() * Math.PI * 2;
  while (Math.abs(Math.cos(a)) < 0.25 || Math.abs(Math.sin(a)) < 0.25);
  const v = speedOf();
  p.vx = Math.cos(a) * v;
  p.vy = Math.sin(a) * v;
  return p;
}
/** 벽에 튕긴 뒤 각도를 ±20도 안에서 틀고 속도를 다시 정한다 */
function bounce(p: Ball) {
  const a = Math.atan2(p.vy, p.vx) + (Math.random() - 0.5) * (Math.PI / 4.5);
  const v = speedOf();
  p.vx = Math.cos(a) * v;
  p.vy = Math.sin(a) * v;
  // 너무 벽을 따라 미끄러지지 않게
  if (Math.abs(p.vx) < v * 0.25) p.vx = Math.sign(p.vx || 1) * v * 0.25;
  if (Math.abs(p.vy) < v * 0.25) p.vy = Math.sign(p.vy || 1) * v * 0.25;
}
const BOARD_COLS = 9;
const BOARD_ROWS = 5;
function Shooter({
  active,
  picked,
  onShoot,
  onMiss,
  restBall,
  onStart,
}: {
  active: boolean;
  picked: number[];
  onShoot: (n: number) => void;
  onMiss: (n: number) => void;
  restBall?: number | null;
  /** 게임 전이면 번호판 위에 '게임 시작' 버튼을 띄우고, 누르면 사라진다 */
  onStart?: () => void;
}) {
  const boardRef = useRef<HTMLDivElement>(null);
  const reticleRef = useRef<HTMLDivElement>(null);
  const pos = useRef(launch({ x: 0.5, y: 0.5, vx: 0, vy: 0 }));
  const pickedRef = useRef(picked);
  pickedRef.current = picked;
  const [hit, setHit] = useState<{ n: number; seq: number; x: number; y: number; miss?: boolean } | null>(null);

  // 과녁 움직임: 공처럼 곧게 빠르게 날아가다가 번호판 벽에 닿으면 튕긴다.
  // 튕길 때마다 각도가 조금씩 틀어지고 속도도 살짝 바뀌어서 어디로 갈지 알기 어렵다. 벽에 닿는 순간 과녁이 납작해졌다 돌아온다.
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let last = performance.now();
    const squash = (axis: 'x' | 'y') => {
      const ring = reticleRef.current?.firstElementChild as HTMLElement | null;
      ring?.animate?.([{ transform: axis === 'x' ? 'scale(0.62, 1.3)' : 'scale(1.3, 0.62)' }, { transform: 'scale(1)' }], { duration: 170, easing: 'ease-out' });
    };
    const step = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const p = pos.current;
      const board = boardRef.current;
      const aspect = board ? board.clientWidth / Math.max(1, board.clientHeight) : 1.8;
      p.x += p.vx * dt;
      p.y += p.vy * dt * aspect; // 세로도 같은 화면 속도로
      let bounced: 'x' | 'y' | null = null;
      if (p.x < 0.02 || p.x > 0.98) {
        p.x = p.x < 0.5 ? 0.02 : 0.98;
        p.vx = -p.vx;
        bounced = 'x';
      }
      if (p.y < 0.03 || p.y > 0.97) {
        p.y = p.y < 0.5 ? 0.03 : 0.97;
        p.vy = -p.vy;
        bounced = 'y';
      }
      if (bounced) {
        bounce(p);
        // 각도를 틀어도 벽 반대쪽으로 나가게
        if (p.x <= 0.02) p.vx = Math.abs(p.vx);
        if (p.x >= 0.98) p.vx = -Math.abs(p.vx);
        if (p.y <= 0.03) p.vy = Math.abs(p.vy);
        if (p.y >= 0.97) p.vy = -Math.abs(p.vy);
        squash(bounced);
      }
      const r = reticleRef.current;
      if (r) r.style.transform = `translate(${p.x * 100}cqw, ${p.y * 100}cqh)`;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  const fire = useCallback(() => {
    if (!active) return;
    const { x, y } = pos.current;
    const col = Math.min(BOARD_COLS - 1, Math.floor(x * BOARD_COLS));
    const row = Math.min(BOARD_ROWS - 1, Math.floor(y * BOARD_ROWS));
    const n = row * BOARD_COLS + col + 1;
    if (pickedRef.current.includes(n)) {
      setHit({ n, seq: performance.now(), x, y, miss: true });
      onMiss(n);
      return;
    }
    setHit({ n, seq: performance.now(), x, y });
    launch(pos.current); // 맞히면 과녁이 바로 다른 방향으로 튄다
    onShoot(n);
  }, [active, onShoot, onMiss]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.code === 'Space' || e.key === ' ') && !e.repeat) {
        e.preventDefault();
        fire();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, fire]);

  return (
    <div className="shooter">
      <div className={`board${active ? ' is-live' : ''}${onStart ? ' is-idle' : ''}`} ref={boardRef} aria-label="번호판">
        <div className="board__grid">
          {Array.from({ length: BOARD_COLS * BOARD_ROWS }, (_, i) => i + 1).map((n) => (
            <span
              key={n}
              className={`board__cell${picked.includes(n) ? ' is-picked' : ''}${hit && hit.n === n && !hit.miss ? ' is-hit' : ''}${restBall === n ? ' is-bonus' : ''}`}
              style={{ ['--c' as string]: `var(--gem-${ballColor(n)})` }}
            >
              {n}
            </span>
          ))}
        </div>
        <div className="board__layer">
          {active && (
            <div className="reticle" ref={reticleRef} aria-hidden>
              <span className="reticle__ring" />
              <span className="reticle__dot" />
            </div>
          )}
          {hit && !onStart && (
            <span key={hit.seq} className={`board__burst${hit.miss ? ' is-miss' : ''}`} style={{ left: `${hit.x * 100}%`, top: `${hit.y * 100}%` }}>
              {hit.miss ? '이미 고른 번호!' : ''}
            </span>
          )}
        </div>
        {onStart && (
          <div className="board__start">
            <button className="btn btn--gold btn--big" onClick={onStart}>
              ▶ 게임 시작
            </button>
          </div>
        )}
      </div>
      {!onStart && (
      <button
        className="btn btn--gold btn--big shooter__fire"
        disabled={!active}
        onPointerDown={(e) => {
          e.preventDefault();
          fire();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') fire();
        }}
      >
        🏹 쏘기{active ? ` (${picked.length + 1}번째)` : ''}
      </button>
      )}
      <span className="sr-only" aria-live="polite">
        {hit ? (hit.miss ? `${hit.n}번은 이미 골랐어요. 다시 쏘세요.` : `${hit.n}번을 골랐어요`) : ''}
      </span>
    </div>
  );
}

/** 많이 나온 번호 / 적게 나온 번호 6개씩 */
function HotStats() {
  const ranked = HIT_COUNTS.map((c, i) => ({ n: i + 1, c })).sort((a, b) => b.c - a.c || a.n - b.n);
  const row = (list: typeof ranked) => (
    <div className="hot-stats__row">
      {list.map(({ n, c }) => (
        <span key={n} className="hot-stats__item">
          <LottoBall n={n} size={30} />
          <small>{c}회</small>
        </span>
      ))}
    </div>
  );
  return (
    <details className="hot-stats">
      <summary>지금까지 많이 나온 번호 보기</summary>
      <div className="hot-stats__label">가장 많이 나온 6개</div>
      {row(ranked.slice(0, 6))}
      <div className="hot-stats__label">가장 적게 나온 6개</div>
      {row(ranked.slice(-6).reverse())}
      <p className="hot-stats__src">1~{STATS_LAST_ROUND}회, 보너스 번호 포함 출현 횟수예요.</p>
    </details>
  );
}

/** 유리 추첨기: 안에서 보석 공이 구르고, 방금 나온 공이 아래 출구에 보인다 */
const DRUM_BALLS = [7, 18, 23, 35, 44, 2, 12, 29, 38, 41, 9, 16, 27, 33];
/** 추첨기 안 공 더미 위치 (유리 안쪽 기준 %) */
const DRUM_POS: [number, number][] = [
  [14, 72], [32, 74], [50, 74], [67, 71],
  [7, 58], [23, 59], [40, 60], [57, 59], [73, 56],
  [16, 45], [33, 46], [50, 46], [65, 43],
  [41, 33],
];
function Drum({ spinning, lastBall, revealed }: { spinning: boolean; lastBall: number | null; revealed: number }) {
  return (
    <div className={`drum${spinning ? ' drum--spin' : ''}`} aria-hidden>
      <div className="drum__glass">
        <div className="drum__balls">
          {DRUM_BALLS.map((n, i) => (
            <span
              key={n}
              className="drum__ball"
              style={{ left: `${DRUM_POS[i][0]}%`, top: `${DRUM_POS[i][1]}%`, ['--i' as string]: i, ['--c' as string]: `var(--gem-${ballColor(n)})` }}
            />
          ))}
        </div>
        <span className="drum__shine" />
      </div>
      <div className="drum__base">
        <span className="drum__gem" />
      </div>
      <div className="drum__out">{lastBall != null && <LottoBall key={revealed} n={lastBall} size={58} fresh className="drum__out-ball" />}</div>
    </div>
  );
}

function formatTime(at: number) {
  const d = new Date(at);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
