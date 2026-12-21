import { useEffect, useState } from 'react';
import type { GameCard, GameState, RoomClient } from './roomClient';

interface GameBoardProps {
  gameClient: RoomClient;
  myPlayerId: string;
  cardArtworkUrl?: (card: GameCard) => string;
}

const LEVELS = [1, 2, 3] as const;
const GEM_COLORS = ['diamond', 'sapphire', 'emerald', 'ruby', 'onyx'] as const;
const DISCARD_COLORS: readonly string[] = [...GEM_COLORS, 'gold'];

function formatCost(card: GameCard): string {
  return Object.entries(card.cost)
    .map(([color, amount]) => `${color} ${amount}`)
    .join(', ');
}

function GameBoard({ gameClient, myPlayerId, cardArtworkUrl }: GameBoardProps) {
  const [state, setState] = useState<GameState | null>(null);
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [discardAmounts, setDiscardAmounts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => gameClient.onGameState(setState), [gameClient]);

  if (!state) {
    return <p>게임 상태를 불러오는 중...</p>;
  }

  if (state.status === 'finished') {
    const winner = state.players.find((p) => p.id === state.winnerId);
    return <p>게임 종료! 승자: {winner?.name}</p>;
  }

  const myTurn = state.players[state.currentPlayerIndex]?.id === myPlayerId;
  const myPendingDiscard =
    state.pendingDiscard && state.pendingDiscard.playerId === myPlayerId ? state.pendingDiscard : null;
  const myPlayer = state.players.find((p) => p.id === myPlayerId);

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
    const discard: Record<string, number> = {};
    for (const [color, amount] of Object.entries(discardAmounts)) {
      const parsed = Number(amount);
      if (parsed > 0) {
        discard[color] = parsed;
      }
    }
    try {
      await gameClient.discardTokens(discard);
      setDiscardAmounts({});
    } catch {
      setError('반납 개수가 올바르지 않습니다.');
    }
  }

  return (
    <div>
      <h2>게임 보드</h2>

      <section>
        <h3>은행</h3>
        <div className="token-bank">
          {Object.entries(state.tokens).map(([color, amount]) => (
            <span key={color} className={`token-chip token-chip--${color}`}>
              {color}: {amount}
            </span>
          ))}
        </div>
      </section>

      <section>
        <h3>귀족</h3>
        <div className="token-bank">
          {state.nobles.map((noble) => (
            <span key={noble.id} className="noble-tile">
              {noble.id}
            </span>
          ))}
        </div>
      </section>

      {LEVELS.map((level) => (
        <section key={level}>
          <h3>레벨 {level} 카드</h3>
          <div className="card-board">
            {state.board[level].map((card, slotIndex) =>
              card ? (
                <div key={card.id} className={`card-slot card-slot--${card.bonus}`}>
                  {cardArtworkUrl && <img src={cardArtworkUrl(card)} alt={card.id} />}
                  <p>
                    {card.id} ({card.points}점, {formatCost(card)})
                  </p>
                  {myTurn && (
                    <>
                      <button type="button" className="btn" onClick={() => handlePurchase(card.id)}>
                        구매 ({card.id})
                      </button>
                      <button type="button" className="btn" onClick={() => handleReserve(card.id)}>
                        예약 ({card.id})
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <div key={`${level}-${slotIndex}-empty`} className="card-slot">
                  (비어 있음)
                </div>
              ),
            )}
          </div>
        </section>
      ))}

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

      <section>
        <h3>플레이어</h3>
        <ul className="roster-list">
          {state.players.map((player, index) => (
            <li
              key={player.id}
              className={index === state.currentPlayerIndex ? 'player-panel player-panel--active' : 'player-panel'}
            >
              {player.name} {index === state.currentPlayerIndex ? '(현재 차례)' : ''}
            </li>
          ))}
        </ul>
      </section>

      {myPlayer && <p>내 토큰: {JSON.stringify(myPlayer.tokens)}</p>}
      {error && <p>{error}</p>}
    </div>
  );
}

export default GameBoard;
