import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { LOCAL_GAMES, SWITCH_LABELS, type GameKind as LocalGameKind } from '../components/GameSwitch';
import {
  CARD_LEVELS,
  GEM_COLORS,
  MAX_RESERVED,
  MAX_TOKENS,
  TOKEN_COLORS,
  canAfford,
  computePayment,
  GEM_NAMES_KO,
  getCard,
  type CardLevel,
  type GameAction,
  type GameView,
  type GemColor,
  type PlayerView,
  type RoomView,
  type TokenColor,
  type TokenMap,
} from '@splender/shared';
import { api } from '../socket';
import { Avatar } from '../components/Avatar';
import { Chip, Gem } from '../components/Gem';
import { CardBack, GameCard } from '../components/GameCard';
import { NobleTile } from '../components/NobleTile';
import { takeSelection, toggleGem } from '../gameLogic';
import { isMuted, playDeselect, playSelect, playTake, setMuted } from '../sound';

/** 화면 크기에 맞춰 카드 폭을 정한다 (PC 1366px ~ 1920px 대응) */
const MOBILE_MAX = 900;

function useIsMobile(): boolean {
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.innerWidth <= MOBILE_MAX);
  useEffect(() => {
    const on = () => setM(window.innerWidth <= MOBILE_MAX);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return m;
}

function useCardWidth(): number {
  const calc = () =>
    window.innerWidth <= MOBILE_MAX
      ? Math.round(Math.max(48, Math.min(96, (window.innerWidth - 74) / 5.2)))
      : Math.round(Math.max(48, Math.min(118, (window.innerWidth - 830) / 6.6, (window.innerHeight - 330) / 4.6)));
  const [w, setW] = useState(() => (typeof window === 'undefined' ? 112 : calc()));
  useEffect(() => {
    const on = () => setW(calc());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return w;
}

type ActResult = { ok: true } | { ok: false; error: string };

export interface GameProps {
  room: RoomView;
  onLeave: () => void;
  notify: (m: string) => void;
  /** 한 화면(핫시트) 모드: 행동을 브라우저 안에서 처리 */
  local?: { act: (a: GameAction) => Promise<ActResult>; rematch: () => void; switchGame?: (k: LocalGameKind) => void };
}

/** 카드를 눌렀을 때 뜨는 행동 시트의 대상 */
type Pick =
  | { kind: 'board'; level: CardLevel; index: number; cardId: string }
  | { kind: 'reserved'; cardId: string }
  | { kind: 'deck'; level: CardLevel };

/** 화면 좌표 한 점 (요소 중심) */
type Point = { x: number; y: number };
/** "가져오기" 애니메이션: from에서 to로 날아가는 아이콘 하나 */
type Flyer = { id: number; from: Point; to: Point; node: ReactNode };

const FLY_MS = 620;

function centerOf(el: Element | null): Point | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

export function Game({ room, onLeave, notify, local }: GameProps) {
  const game = room.game as GameView;
  const me = game.players.find((p) => p.id === room.you) ?? null;
  const current = game.players[game.currentPlayer];
  const myTurn = !!me && current.id === me.id && game.phase !== 'ended';
  const [sel, setSel] = useState<GemColor[]>([]);
  const [pick, setPick] = useState<Pick | null>(null);
  const [pickFrom, setPickFrom] = useState<Point | null>(null);
  const [menu, setMenu] = useState(false);
  const [sending, setSending] = useState(false);
  const [muted, setMutedState] = useState(isMuted);
  const [flyers, setFlyers] = useState<Flyer[]>([]);
  const flyerSeq = useRef(0);
  const cw = useCardWidth();
  const mobile = useIsMobile();

  const toggleMuted = () => {
    const next = !muted;
    setMuted(next);
    setMutedState(next);
  };

  /** from에서 플레이어 패널 쪽으로 아이콘 하나를 날린다 */
  const flyTo = (from: Point | null, playerId: string, node: ReactNode) => {
    const to = centerOf(document.getElementById(`player-panel-${playerId}`));
    if (!from || !to) return;
    const id = ++flyerSeq.current;
    setFlyers((fs) => [...fs, { id, from, to, node }]);
    window.setTimeout(() => setFlyers((fs) => fs.filter((f) => f.id !== id)), FLY_MS);
  };

  // 차례가 바뀌면 선택 초기화
  useEffect(() => {
    setSel([]);
    setPick(null);
    setPickFrom(null);
  }, [game.turn, game.phase]);

  const send = async (action: GameAction) => {
    if (sending) return;
    setSending(true);
    const res = local ? await local.act(action) : await api.act(action);
    setSending(false);
    if (!res.ok) notify(res.error);
    else {
      setSel([]);
      setPick(null);
      setPickFrom(null);
    }
  };

  const take = takeSelection(game.bank, sel);
  const connected = new Map(room.players.map((p) => [p.id, p.connected]));
  const canAct = myTurn && game.phase === 'action';
  const canReserve = !!me && me.reserved.length < MAX_RESERVED;

  /** 보석을 누르면 곧바로 '보석 가져가기'로 고르는 중이 된다 */
  const tapGem = (c: TokenColor) => {
    if (!canAct) return;
    if (c === 'gold') return notify('골드는 카드를 예약할 때 1개씩 받아요.');
    setPick(null);
    setSel((s) => {
      const next = toggleGem(game.bank, s, c);
      if (next.length > s.length) playSelect();
      else if (next.length < s.length) playDeselect();
      return next;
    });
  };
  /** 카드나 덱을 누르면 구매·예약을 고르는 시트를 연다 */
  const tapCard = (p: Pick, e: MouseEvent<HTMLButtonElement>) => {
    if (!canAct) return;
    setSel([]);
    setPick(p);
    setPickFrom(centerOf(e.currentTarget));
    playSelect();
  };

  const hint = !me
    ? '관전 중입니다.'
    : game.phase === 'ended'
      ? '게임이 끝났습니다.'
      : !myTurn
        ? `${current.name} 님이 행동하는 중입니다…`
        : sel.length > 0
          ? take.hint
          : `${local ? `${me.name} 님, ` : ''}보석을 누르면 가져오고, 카드를 누르면 사거나 예약할 수 있어요.`;

  return (
    <div className="game">
      <TurnBar game={game} you={local ? '' : room.you} connected={connected} />
      <div className="game__menu">
        <button className="icon-btn" onClick={() => setMenu((m) => !m)} aria-label="메뉴">
          ☰
        </button>
        {menu && (
          <div className="panel menu-pop">
            {!local && <div className="menu-pop__code">방 코드 {room.code}</div>}
            <button className="btn btn--cream" onClick={toggleMuted}>
              {muted ? '🔇 효과음 켜기' : '🔊 효과음 끄기'}
            </button>
            <button className="btn btn--cream" onClick={onLeave}>
              {local ? '처음 화면으로' : '게임 나가기'}
            </button>
            {local?.switchGame &&
              LOCAL_GAMES.filter((k) => k !== 'splendor').map((k) => (
                <button key={k} className="btn btn--purple" onClick={() => local.switchGame?.(k)}>
                  {SWITCH_LABELS[k]}
                </button>
              ))}
            <small>{local ? '지금 판은 이 브라우저에 저장돼 있어서, 다시 열면 이어서 할 수 있어요.' : '진행 중에 나가도 같은 방 코드와 닉네임으로 다시 들어올 수 있어요.'}</small>
          </div>
        )}
      </div>

      <aside className="game__players">
        {game.players.map((p, i) => (
          <PlayerPanel key={p.id} p={p} active={i === game.currentPlayer} me={!local && p.id === room.you} connected={connected.get(p.id) ?? false} />
        ))}
        {me && (
          <div className="panel my-reserved">
            <div className="panel__title">{local ? `${me.name} 님의 예약 카드` : '내 예약 카드'} ({me.reserved.length}/{MAX_RESERVED})</div>
            <div className="my-reserved__cards">
              {me.reserved.length === 0 && <span className="muted">없음</span>}
              {me.reserved.map((r, i) =>
                'cardId' in r ? (
                  <GameCard
                    key={r.cardId}
                    cardId={r.cardId}
                    width={mobile ? 60 : 76}
                    highlight={canAct && canAfford(me, r.cardId) ? 'buy' : null}
                    onClick={canAct ? (e) => tapCard({ kind: 'reserved', cardId: r.cardId }, e) : undefined}
                  />
                ) : (
                  <CardBack key={i} level={r.level} width={mobile ? 60 : 76} />
                ),
              )}
            </div>
          </div>
        )}
      </aside>

      <main className="table">
        <div className="table__cards">
          {[...CARD_LEVELS].reverse().map((level) => (
            <div key={level} className="card-row">
              <CardBack
                level={level}
                width={cw}
                count={game.deckCounts[level]}
                onClick={canAct && game.deckCounts[level] > 0 ? (e) => tapCard({ kind: 'deck', level }, e) : undefined}
              />
              {game.board[level].map((id, idx) =>
                id ? (
                  <GameCard
                    key={id}
                    cardId={id}
                    width={cw}
                    highlight={canAct && me && canAfford(me, id) ? 'buy' : null}
                    onClick={canAct ? (e) => tapCard({ kind: 'board', level, index: idx, cardId: id }, e) : undefined}
                    title={canAct && me && canAfford(me, id) ? '지금 살 수 있는 카드' : undefined}
                  />
                ) : (
                  <div key={`empty-${idx}`} className="card card--empty" style={{ width: cw, height: (cw * 4) / 3 }} />
                ),
              )}
            </div>
          ))}
        </div>

        <div className="table__nobles">
          {game.nobles.map((id) => (
            <NobleTile key={id} nobleId={id} size={mobile ? 96 : Math.round(cw * 1.2)} />
          ))}
        </div>
      </main>

      <aside className="game__bank panel">
        <div className="panel__title">✦ 남은 보석</div>
        {TOKEN_COLORS.map((c) => (
          <div key={c} className="bank-row">
            <Gem color={c} size={26} />
            <b>{game.bank[c]}</b>
          </div>
        ))}
        {game.finalRound && game.phase !== 'ended' && <div className="final-flag">마지막 라운드!</div>}
      </aside>

      <div className="game__log panel">
        {game.log.slice(-6).map((l, i) => {
          const p = game.players.find((x) => x.id === l.playerId);
          return (
            <div key={i} className="log-line">
              {p ? <Avatar avatar={p.avatar} size={20} /> : <span className="log-line__sys">✦</span>}
              <span>{l.text}</span>
            </div>
          );
        })}
      </div>

      <div className="game__actions">
        <div className="hint">
          <span>{hint}</span>
          {sel.length > 0 && (
            <>
              <button
                className="btn btn--gold btn--small"
                disabled={!take.action || sending}
                onClick={() => {
                  if (!take.action || !me) return;
                  sel.forEach((c) => flyTo(centerOf(document.getElementById(`gem-stack-${c}`)), me.id, <Gem color={c} size={28} />));
                  playTake();
                  send(take.action);
                }}
              >
                가져가기
              </button>
              <button
                className="btn btn--dark btn--small"
                onClick={() => {
                  playDeselect();
                  setSel([]);
                }}
              >
                취소
              </button>
            </>
          )}
          {canAct && me && sel.length === 0 && <PassButton game={game} me={me} onPass={() => send({ type: 'pass' })} />}
          {game.finalRound && game.phase !== 'ended' && <span className="final-chip">마지막 라운드</span>}
        </div>
        <div className="bank-tray">
          {TOKEN_COLORS.map((c) => {
            const count = game.bank[c];
            const picked = sel.filter((x) => x === c).length;
            const clickable = canAct && count > 0;
            return (
              <button
                key={c}
                id={`gem-stack-${c}`}
                className={`stack${picked ? ' stack--picked' : ''}${count === 0 ? ' stack--empty' : ''}${clickable ? ' stack--live' : ''}`}
                disabled={!canAct}
                onClick={() => tapGem(c)}
                aria-label={`${c} ${count}개`}
              >
                <span className="stack__chips">
                  {Array.from({ length: Math.min(count, 5) }, (_, i) => (
                    <span key={i} className="stack__layer" style={{ bottom: i * (mobile ? 3 : 4) }}>
                      <Chip color={c} size={mobile ? 40 : 54} />
                    </span>
                  ))}
                  {count === 0 && <span className="stack__none">0</span>}
                </span>
                <span className="stack__count">{count}</span>
                {picked > 0 && <span className="stack__badge">+{picked}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {pick && me && canAct && (
        <CardSheet
          pick={pick}
          me={me}
          canReserve={canReserve}
          goldLeft={game.bank.gold > 0}
          sending={sending}
          onClose={() => {
            playDeselect();
            setPick(null);
            setPickFrom(null);
          }}
          onBuy={() => {
            if (pick.kind !== 'board' && pick.kind !== 'reserved') return;
            flyTo(pickFrom, me.id, <GameCard cardId={pick.cardId} width={46} />);
            playTake();
            void send(
              pick.kind === 'board'
                ? { type: 'buy', source: { from: 'board', level: pick.level, index: pick.index } }
                : { type: 'buy', source: { from: 'reserved', cardId: pick.cardId } },
            );
          }}
          onReserve={() => {
            if (pick.kind !== 'board' && pick.kind !== 'deck') return;
            flyTo(pickFrom, me.id, pick.kind === 'deck' ? <CardBack level={pick.level} width={46} /> : <GameCard cardId={pick.cardId} width={46} />);
            playTake();
            void send(
              pick.kind === 'board'
                ? { type: 'reserve', source: { from: 'board', level: pick.level, index: pick.index } }
                : { type: 'reserve', source: { from: 'deck', level: pick.level } },
            );
          }}
        />
      )}
      <div className="flyer-layer" aria-hidden>
        {flyers.map((f) => (
          <span
            key={f.id}
            className="flyer"
            style={{
              ['--fx' as string]: `${f.from.x}px`,
              ['--fy' as string]: `${f.from.y}px`,
              ['--tx' as string]: `${f.to.x - f.from.x}px`,
              ['--ty' as string]: `${f.to.y - f.from.y}px`,
            }}
          >
            {f.node}
          </span>
        ))}
      </div>

      {myTurn && game.phase === 'discard' && me && <DiscardModal me={me} sending={sending} onSubmit={(tokens) => send({ type: 'returnTokens', tokens })} />}
      {myTurn && game.phase === 'noble' && (
        <div className="modal-backdrop">
          <div className="panel modal">
            <h2>귀족이 방문하려 해요</h2>
            <p>한 명만 고를 수 있어요.</p>
            <div className="modal__row">
              {game.pendingNobles.map((id) => (
                <NobleTile key={id} nobleId={id} size={mobile ? 104 : 140} highlight onClick={() => send({ type: 'chooseNoble', nobleId: id })} />
              ))}
            </div>
          </div>
        </div>
      )}
      {!myTurn && (game.phase === 'discard' || game.phase === 'noble') && (
        <div className="waiting-pill">{current.name} 님이 {game.phase === 'discard' ? '토큰을 반납하는' : '귀족을 고르는'} 중…</div>
      )}
      {game.phase === 'ended' && <EndModal room={room} game={game} onLeave={onLeave} notify={notify} local={local} />}
    </div>
  );
}

/** 카드(또는 덱)를 눌렀을 때: 구매 / 예약을 고르는 시트 */
function CardSheet({
  pick,
  me,
  canReserve,
  goldLeft,
  sending,
  onClose,
  onBuy,
  onReserve,
}: {
  pick: Pick;
  me: PlayerView;
  canReserve: boolean;
  goldLeft: boolean;
  sending: boolean;
  onClose: () => void;
  onBuy: () => void;
  onReserve: () => void;
}) {
  const cardId = pick.kind === 'deck' ? null : pick.cardId;
  const pay = cardId ? computePayment(me, getCard(cardId)) : null;
  const shortfall = cardId && !pay ? missingFor(me, cardId) : null;
  const paid = pay ? TOKEN_COLORS.filter((c) => pay[c] > 0) : [];
  return (
    <div className="modal-backdrop sheet-backdrop" onClick={onClose}>
      <div className="panel sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet__card">{cardId ? <GameCard cardId={cardId} width={130} /> : <CardBack level={(pick as { level: CardLevel }).level} width={130} />}</div>
        <div className="sheet__body">
          {cardId && <CardMeaning cardId={cardId} />}
          {cardId ? (
            pay ? (
              <p className="sheet__info">
                {paid.length === 0 ? '보너스만으로 공짜로 살 수 있어요!' : '이만큼 내고 살 수 있어요:'}
                <span className="sheet__pay">
                  {paid.map((c) => (
                    <span key={c} className="mini">
                      <Gem color={c} size={18} />
                      {pay[c]}
                    </span>
                  ))}
                </span>
              </p>
            ) : (
              <p className="sheet__info">
                사려면 더 필요해요:
                <span className="sheet__pay">
                  {GEM_COLORS.filter((c) => (shortfall?.[c] ?? 0) > 0).map((c) => (
                    <span key={c} className="mini">
                      <Gem color={c} size={18} />
                      {shortfall![c]}
                    </span>
                  ))}
                </span>
              </p>
            )
          ) : (
            <p className="sheet__info">덱 맨 위 카드를 몰래 예약해요. 다른 사람에게는 레벨만 보입니다.</p>
          )}
          <div className="sheet__btns">
            {pick.kind !== 'deck' && (
              <button className="btn btn--gold" disabled={!pay || sending} onClick={onBuy}>
                구매하기
              </button>
            )}
            {pick.kind !== 'reserved' && (
              <button className="btn btn--purple" disabled={!canReserve || sending} onClick={onReserve}>
                예약하기{goldLeft ? ' (+골드)' : ''}
              </button>
            )}
            <button className="btn btn--cream" onClick={onClose}>
              닫기
            </button>
          </div>
          {pick.kind !== 'reserved' && !canReserve && <p className="muted">예약은 최대 {MAX_RESERVED}장까지예요.</p>}
        </div>
      </div>
    </div>
  );
}

/** 카드 표시가 무슨 뜻인지 풀어서 보여 준다 */
function CardMeaning({ cardId }: { cardId: string }) {
  const card = getCard(cardId);
  return (
    <div className="sheet__what">
      <div>
        <b className="sheet__star">★ {card.points}</b> 승점 {card.points}점{card.points === 0 ? ' (점수 없음)' : ''}
      </div>
      <div>
        <span className="sheet__gem">
          <Gem color={card.bonus} size={18} />
        </span>{' '}
        {GEM_NAMES_KO[card.bonus]} 보너스: 사면 앞으로 {GEM_NAMES_KO[card.bonus]} 비용이 1개씩 줄어요
      </div>
    </div>
  );
}

/** 카드를 사려면 색별로 몇 개가 더 필요한지 (골드로 메울 수 있는 만큼은 빼고 보여 주기 위해 단순 부족분 계산) */
function missingFor(me: PlayerView, cardId: string): Record<GemColor, number> {
  const card = getCard(cardId);
  const out = {} as Record<GemColor, number>;
  let gold = me.tokens.gold;
  for (const c of GEM_COLORS) {
    let need = Math.max(0, card.cost[c] - me.bonuses[c] - me.tokens[c]);
    const useGold = Math.min(gold, need);
    gold -= useGold;
    need -= useGold;
    out[c] = need;
  }
  return out;
}

/** 할 수 있는 행동이 하나도 없을 때만 보이는 패스 버튼 */
function PassButton({ game, me, onPass }: { game: GameView; me: PlayerView; onPass: () => void }) {
  const stuck = useMemo(() => {
    if (GEM_COLORS.some((c) => game.bank[c] > 0)) return false;
    if (me.reserved.length < MAX_RESERVED && CARD_LEVELS.some((l) => game.deckCounts[l] > 0 || game.board[l].some(Boolean))) return false;
    if (CARD_LEVELS.some((l) => game.board[l].some((id) => id && canAfford(me, id)))) return false;
    return !me.reserved.some((r) => 'cardId' in r && canAfford(me, r.cardId));
  }, [game, me]);
  if (!stuck) return null;
  return (
    <button className="btn btn--dark" onClick={onPass}>
      차례 넘기기
    </button>
  );
}

function TurnBar({ game, you, connected }: { game: GameView; you: string; connected: Map<string, boolean> }) {
  const cur = game.players[game.currentPlayer];
  return (
    <div className="turnbar">
      <div className="turnbar__track">
        {game.players.map((p, i) => (
          <div key={p.id} className="turnbar__item">
            {i > 0 && <span className="turnbar__arrow">➜</span>}
            <Avatar avatar={p.avatar} size={i === game.currentPlayer ? 58 : 46} active={i === game.currentPlayer} dim={!connected.get(p.id)} />
          </div>
        ))}
      </div>
      <div className="turnbar__label">
        {game.phase === 'ended' ? '게임 종료' : cur.id === you ? '내 차례입니다!' : `${cur.name}의 차례입니다.`}
      </div>
    </div>
  );
}

function PlayerPanel({ p, active, me, connected }: { p: PlayerView; active: boolean; me: boolean; connected: boolean }) {
  const tokenTotal = TOKEN_COLORS.reduce((s, c) => s + p.tokens[c], 0);
  return (
    <div id={`player-panel-${p.id}`} className={`panel player${active ? ' player--active' : ''}${me ? ' player--me' : ''}`}>
      <div className="player__head">
        <Avatar avatar={p.avatar} size={52} crown={active} dim={!connected} />
        <div className="player__name">
          {p.name}
          {me && <small> (나)</small>}
          {!connected && <small className="offline"> 연결 끊김</small>}
        </div>
        <div className="player__score">{p.points}</div>
      </div>
      <div className="player__rows">
        <div className="player__row" title="보유 카드 보너스">
          {GEM_COLORS.map((c) => (
            <span key={c} className={`mini${p.bonuses[c] ? '' : ' mini--zero'}`}>
              <span className="mini__card" style={{ ['--c' as string]: `var(--gem-${c})` }} />
              {p.bonuses[c]}
            </span>
          ))}
        </div>
        <div className="player__row" title="보유 토큰">
          {TOKEN_COLORS.map((c) => (
            <span key={c} className={`mini${p.tokens[c] ? '' : ' mini--zero'}`}>
              <Gem color={c} size={15} />
              {p.tokens[c]}
            </span>
          ))}
        </div>
        <div className="player__foot">
          <span>토큰 {tokenTotal}/{MAX_TOKENS}</span>
          <span>예약 {p.reserved.length}</span>
          <span>귀족 {p.nobles.length}</span>
          <span>카드 {p.cards.length}</span>
        </div>
      </div>
    </div>
  );
}

function DiscardModal({ me, sending, onSubmit }: { me: PlayerView; sending: boolean; onSubmit: (t: Partial<TokenMap>) => void }) {
  const total = TOKEN_COLORS.reduce((s, c) => s + me.tokens[c], 0);
  const need = total - MAX_TOKENS;
  const [ret, setRet] = useState<Partial<Record<TokenColor, number>>>({});
  const chosen = TOKEN_COLORS.reduce((s, c) => s + (ret[c] ?? 0), 0);
  const bump = (c: TokenColor, d: number) =>
    setRet((r) => {
      const v = Math.max(0, Math.min(me.tokens[c], (r[c] ?? 0) + d));
      if (d > 0 && chosen >= need) return r;
      return { ...r, [c]: v };
    });
  return (
    <div className="modal-backdrop">
      <div className="panel modal">
        <h2>토큰이 {MAX_TOKENS}개를 넘었어요</h2>
        <p>
          <b>{need}개</b>를 골라 반납해 주세요. ({chosen}/{need})
        </p>
        <div className="discard">
          {TOKEN_COLORS.filter((c) => me.tokens[c] > 0).map((c) => (
            <div key={c} className="discard__item">
              <Chip color={c} size={48} />
              <div>보유 {me.tokens[c]}</div>
              <div className="stepper">
                <button onClick={() => bump(c, -1)}>−</button>
                <b>{ret[c] ?? 0}</b>
                <button onClick={() => bump(c, 1)}>+</button>
              </div>
            </div>
          ))}
        </div>
        <button className="btn btn--gold btn--big" disabled={chosen !== need || sending} onClick={() => onSubmit(ret)}>
          반납하기
        </button>
      </div>
    </div>
  );
}

function EndModal({ room, game, onLeave, notify, local }: { room: RoomView; game: GameView; onLeave: () => void; notify: (m: string) => void; local?: GameProps['local'] }) {
  const ranked = [...game.players].sort((a, b) => b.points - a.points || a.cards.length - b.cards.length);
  const isHost = !!local || room.hostId === room.you;
  return (
    <div className="modal-backdrop">
      <div className="panel modal end">
        <div className="waiting__banner">
          <span className="waiting__crown">♛</span>
          게임 종료
        </div>
        <div className="end__list">
          {ranked.map((p, i) => (
            <div key={p.id} className={`end__row${game.winners.includes(p.id) ? ' end__row--win' : ''}`}>
              <span className="end__rank">{i + 1}</span>
              <Avatar avatar={p.avatar} size={48} crown={game.winners.includes(p.id)} />
              <span className="end__name">{p.name}</span>
              <span className="end__pts">{p.points}점</span>
              <span className="muted">카드 {p.cards.length}장 · 귀족 {p.nobles.length}</span>
            </div>
          ))}
        </div>
        <p className="muted">동점이면 구매한 카드가 적은 쪽이 이깁니다.</p>
        <div className="modal__row">
          {isHost && (
            <button
              className="btn btn--gold btn--big"
              onClick={async () => {
                if (local) return local.rematch();
                const r = await api.rematch();
                if (!r.ok) notify(r.error);
              }}
            >
              {local ? '▶ 같은 사람들로 다시 하기' : '▶ 같은 방에서 다시 하기'}
            </button>
          )}
          <button className="btn btn--cream btn--big" onClick={onLeave}>
            {local ? '처음 화면으로' : '로비로'}
          </button>
        </div>
      </div>
    </div>
  );
}

