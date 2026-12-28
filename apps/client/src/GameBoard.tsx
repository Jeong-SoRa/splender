import { useEffect, useRef, useState } from 'react';
import type { GameCard, GamePlayerState, GameState, RoomClient } from './roomClient';
import { avatarUrl } from './characterAssets';
import { bonusCounts, getMyPendingDiscard, isMyTurn, parseDiscardAmounts, playerScore } from './gameBoardLogic';
import { diffGameStates, type LogEntry } from './gameLog';
import { gemIconUrl } from './gemAssets';
import { nobleArtworkUrl } from './nobleAssets';
import BoardScene from './three/BoardScene';

interface GameBoardProps {
  gameClient: RoomClient;
  myPlayerId: string;
  cardArtworkUrl?: (card: GameCard) => string;
  onExit?: () => void;
}

const GEM_COLORS = ['diamond', 'sapphire', 'emerald', 'ruby', 'onyx'] as const;
const DISCARD_COLORS: readonly string[] = [...GEM_COLORS, 'gold'];
const REMAINING_GEM_COLORS: readonly string[] = [...GEM_COLORS, 'gold'];
const MAX_LOG_ENTRIES = 20;

function heldTokenPills(player: GamePlayerState): Array<{ color: string; amount: number }> {
  return REMAINING_GEM_COLORS.map((color) => ({ color, amount: player.tokens[color] ?? 0 })).filter(
    (pill) => pill.amount > 0,
  );
}

function GameBoard({ gameClient, myPlayerId, cardArtworkUrl, onExit }: GameBoardProps) {
  const [state, setState] = useState<GameState | null>(null);
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [discardAmounts, setDiscardAmounts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const prevStateRef = useRef<GameState | null>(null);

  useEffect(
    () =>
      gameClient.onGameState((nextState) => {
        const entries = diffGameStates(prevStateRef.current, nextState);
        if (entries.length > 0) {
          setLog((prev) => [...prev, ...entries].slice(-MAX_LOG_ENTRIES));
        }
        prevStateRef.current = nextState;
        setState(nextState);
      }),
    [gameClient],
  );

  function handleExitClick(): void {
    if (window.confirm('게임을 나가시겠습니까?')) {
      onExit?.();
    }
  }

  if (!state) {
    return <p>게임 상태를 불러오는 중...</p>;
  }

  if (state.status === 'finished') {
    const winner = state.players.find((p) => p.id === state.winnerId);
    return (
      <div>
        <p>게임 종료! 승자: {winner?.name}</p>
        {onExit && (
          <button type="button" className="btn" onClick={onExit}>
            나가기
          </button>
        )}
      </div>
    );
  }

  const myTurn = isMyTurn(state, myPlayerId);
  const myPendingDiscard = getMyPendingDiscard(state, myPlayerId);
  const currentPlayer = state.players[state.currentPlayerIndex];

  function toggleColor(color: string): void {
    setSelectedColors((prev) =>
      prev.includes(color) ? prev.filter((c) => c !== color) : [...prev, color],
    );
  }

  async function handleTakeTokens(): Promise<void> {
    setError(null);
    try {
      await gameClient.takeTokens(selectedColors);
      setSelectedColors([]);
    } catch {
      setError('토큰을 가져올 수 없습니다.');
    }
  }

  async function handlePurchase(cardId: string): Promise<void> {
    setError(null);
    try {
      await gameClient.purchaseCard(cardId);
    } catch {
      setError('카드를 구매할 수 없습니다.');
    }
  }

  async function handleReserve(cardId: string): Promise<void> {
    setError(null);
    try {
      await gameClient.reserveBoardCard(cardId);
    } catch {
      setError('카드를 예약할 수 없습니다.');
    }
  }

  async function handleDiscard(): Promise<void> {
    setError(null);
    try {
      await gameClient.discardTokens(parseDiscardAmounts(discardAmounts));
      setDiscardAmounts({});
    } catch {
      setError('반납 개수가 올바르지 않습니다.');
    }
  }

  return (
    <div className="game-screen">
      <div className="panel-header">
        <h2>게임 보드</h2>
        {onExit && (
          <button type="button" className="btn btn-exit" onClick={handleExitClick}>
            나가기
          </button>
        )}
      </div>

      <div className="turn-timeline">
        {state.players.map((player, index) => (
          <img
            key={player.id}
            className={index === state.currentPlayerIndex ? 'turn-avatar turn-avatar--active' : 'turn-avatar'}
            src={avatarUrl(index)}
            alt=""
          />
        ))}
      </div>
      <p className="turn-banner">
        {myTurn ? '당신의 차례입니다.' : `${currentPlayer?.name ?? ''}님의 차례입니다.`}
      </p>

      <div className="game-layout">
        <aside className="player-rail">
          {state.players.map((player, index) => (
            <div
              key={player.id}
              className={
                index === state.currentPlayerIndex ? 'player-card player-card--active' : 'player-card'
              }
            >
              <div className="player-card-head">
                <img className="avatar" src={avatarUrl(index)} alt="" />
                <span className="player-card-name">{player.name}</span>
                <span className="player-card-score">{playerScore(player)}</span>
              </div>
              <div className="player-card-row">
                {heldTokenPills(player).map(({ color, amount }) => (
                  <span key={color} className="gem-pill">
                    <img className="gem-pill-icon" src={gemIconUrl(color)} alt="" />
                    {amount}
                  </span>
                ))}
              </div>
              {Object.entries(bonusCounts(player)).length > 0 && (
                <div className="player-card-row player-card-row--bonus">
                  {Object.entries(bonusCounts(player)).map(([color, count]) => (
                    <span key={color} className="gem-pill gem-pill--bonus">
                      <img className="gem-pill-icon" src={gemIconUrl(color)} alt="" />
                      {count}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </aside>

        <div className="game-board-main">
          <section>
            <h3>은행 & 카드 보드</h3>
            <BoardScene
              state={state}
              myTurn={myTurn}
              cardArtworkUrl={cardArtworkUrl}
              onPurchase={handlePurchase}
              onReserve={handleReserve}
            />
          </section>

          <section>
            <h3>귀족</h3>
            <div className="token-bank">
              {state.nobles.map((noble) => (
                <span key={noble.id} className="noble-tile">
                  <img
                    className="noble-tile-art"
                    src={nobleArtworkUrl(noble.id)}
                    alt=""
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                      const label = e.currentTarget.nextElementSibling;
                      if (label instanceof HTMLElement) {
                        label.style.display = 'flex';
                      }
                    }}
                  />
                  <span className="noble-tile-label">{noble.id}</span>
                </span>
              ))}
            </div>
          </section>

          {myTurn ? (
            <section>
              <h3>토큰 가져오기</h3>
              {GEM_COLORS.map((color) => (
                <label key={color}>
                  <input
                    type="checkbox"
                    checked={selectedColors.includes(color)}
                    onChange={() => toggleColor(color)}
                  />
                  {color}
                </label>
              ))}
              <button type="button" className="btn" onClick={handleTakeTokens}>
                토큰 가져오기
              </button>
            </section>
          ) : (
            <p>상대방 차례입니다.</p>
          )}

          {myPendingDiscard && (
            <section>
              <h3>토큰 반납 ({myPendingDiscard.excess}개 필요)</h3>
              {DISCARD_COLORS.map((color) => (
                <div key={color}>
                  <label htmlFor={`discard-${color}`}>{color} 반납 개수</label>
                  <input
                    id={`discard-${color}`}
                    type="number"
                    min={0}
                    value={discardAmounts[color] ?? ''}
                    onChange={(e) =>
                      setDiscardAmounts((prev) => ({ ...prev, [color]: e.target.value }))
                    }
                  />
                </div>
              ))}
              <button type="button" className="btn" onClick={handleDiscard}>
                반납하기
              </button>
            </section>
          )}

          {error && <p className="error-text">{error}</p>}
        </div>

        <aside className="gem-remaining-rail">
          <h3>남은 보석</h3>
          <ul className="gem-remaining-list">
            {REMAINING_GEM_COLORS.map((color) => (
              <li key={color} className="gem-remaining-item">
                <span
                  className="gem-chip"
                  aria-hidden="true"
                  style={{ backgroundImage: `url(${gemIconUrl(color)})` }}
                />
                <span>{state.tokens[color] ?? 0}</span>
              </li>
            ))}
          </ul>
        </aside>
      </div>

      {log.length > 0 && (
        <div className="game-log">
          {log.map((entry) => (
            <p key={entry.id} className="game-log-entry">
              {entry.text}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

export default GameBoard;
