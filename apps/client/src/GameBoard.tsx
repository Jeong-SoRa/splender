import { useEffect, useState } from 'react';
import type { GameCard, GameState, RoomClient } from './roomClient';
import { getMyPendingDiscard, getMyPlayer, isMyTurn, parseDiscardAmounts } from './gameBoardLogic';
import BoardScene from './three/BoardScene';

interface GameBoardProps {
  gameClient: RoomClient;
  myPlayerId: string;
  cardArtworkUrl?: (card: GameCard) => string;
  onExit?: () => void;
}

const GEM_COLORS = ['diamond', 'sapphire', 'emerald', 'ruby', 'onyx'] as const;
const DISCARD_COLORS: readonly string[] = [...GEM_COLORS, 'gold'];

function GameBoard({ gameClient, myPlayerId, cardArtworkUrl, onExit }: GameBoardProps) {
  const [state, setState] = useState<GameState | null>(null);
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [discardAmounts, setDiscardAmounts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => gameClient.onGameState(setState), [gameClient]);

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
  const myPlayer = getMyPlayer(state, myPlayerId);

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
    <div>
      <div className="panel-header">
        {onExit && (
          <button type="button" className="btn-icon" onClick={handleExitClick} aria-label="뒤로가기">
            ← 뒤로가기
          </button>
        )}
        <h2>게임 보드</h2>
        {onExit && (
          <button type="button" className="btn btn-exit" onClick={handleExitClick}>
            나가기
          </button>
        )}
      </div>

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
              {noble.id}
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
      {error && <p className="error-text">{error}</p>}
    </div>
  );
}

export default GameBoard;
