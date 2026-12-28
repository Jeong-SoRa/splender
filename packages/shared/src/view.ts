import { bonusesOf, pointsOf } from './engine';
import { getCard } from './cards';
import type { CardLevel, GameState, GameView } from './types';

/** 서버 상태를 특정 플레이어에게 보여줄 공개 뷰로 바꾼다 (덱 내용, 남의 비공개 예약 카드는 숨김). */
export function toGameView(state: GameState, viewerId: string | null): GameView {
  return {
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      tokens: { ...p.tokens },
      cards: [...p.cards],
      nobles: [...p.nobles],
      points: pointsOf(p),
      bonuses: bonusesOf(p),
      reserved: p.reserved.map((r) =>
        r.fromDeck && p.id !== viewerId ? { hidden: true as const, level: getCard(r.cardId).level } : { ...r },
      ),
    })),
    bank: { ...state.bank },
    board: { 1: [...state.board[1]], 2: [...state.board[2]], 3: [...state.board[3]] },
    deckCounts: { 1: state.decks[1].length, 2: state.decks[2].length, 3: state.decks[3].length } as Record<CardLevel, number>,
    nobles: [...state.nobles],
    currentPlayer: state.currentPlayer,
    phase: state.phase,
    pendingNobles: [...state.pendingNobles],
    finalRound: state.finalRound,
    winners: [...state.winners],
    turn: state.turn,
    log: state.log.slice(-30),
  };
}
