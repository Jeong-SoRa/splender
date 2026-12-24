import { describe, expect, it } from 'vitest';
import { diffGameStates } from '../gameLog';
import type { GamePlayerState, GameState } from '../roomClient';

function emptyTokens(): Record<string, number> {
  return { diamond: 0, sapphire: 0, emerald: 0, ruby: 0, onyx: 0, gold: 0 };
}

function makePlayer(overrides: Partial<GamePlayerState> = {}): GamePlayerState {
  return {
    id: 'p1',
    name: '호스트',
    tokens: emptyTokens(),
    reserved: [],
    purchased: [],
    nobles: [],
    ...overrides,
  };
}

function makeState(overrides: Partial<GameState> = {}): GameState {
  return {
    players: [makePlayer({ id: 'p1', name: '호스트' }), makePlayer({ id: 'p2', name: '참가자' })],
    tokens: emptyTokens(),
    board: { 1: [null, null, null, null], 2: [null, null, null, null], 3: [null, null, null, null] },
    decks: { 1: [], 2: [], 3: [] },
    nobles: [],
    currentPlayerIndex: 0,
    finalRoundTriggeredBy: null,
    winnerId: null,
    status: 'in_progress',
    pendingDiscard: null,
    ...overrides,
  };
}

describe('diffGameStates', () => {
  it('returns nothing when there is no previous state', () => {
    expect(diffGameStates(null, makeState())).toEqual([]);
  });

  it('reports a player taking tokens', () => {
    const prev = makeState();
    const next = makeState({
      players: [
        makePlayer({ id: 'p1', name: '호스트', tokens: { ...emptyTokens(), diamond: 1 } }),
        makePlayer({ id: 'p2', name: '참가자' }),
      ],
    });

    const entries = diffGameStates(prev, next);

    expect(entries).toEqual([{ id: 'p1-tokens-1', text: '호스트님이 보석을 가져갔습니다.' }]);
  });

  it('reports a purchase over a token change when both happened', () => {
    const prev = makeState();
    const next = makeState({
      players: [
        makePlayer({
          id: 'p1',
          name: '호스트',
          purchased: [{ id: 'c1', level: 1, bonus: 'diamond', points: 1, cost: {} }],
        }),
        makePlayer({ id: 'p2', name: '참가자' }),
      ],
    });

    const entries = diffGameStates(prev, next);

    expect(entries).toEqual([{ id: 'p1-purchase-1', text: '호스트님이 카드를 구매했습니다.' }]);
  });

  it('reports a card reservation', () => {
    const prev = makeState();
    const next = makeState({
      players: [
        makePlayer({ id: 'p1', name: '호스트' }),
        makePlayer({
          id: 'p2',
          name: '참가자',
          reserved: [{ id: 'c1', level: 1, bonus: 'diamond', points: 0, cost: {} }],
        }),
      ],
    });

    const entries = diffGameStates(prev, next);

    expect(entries).toEqual([{ id: 'p2-reserve-1', text: '참가자님이 카드를 예약했습니다.' }]);
  });

  it('reports a noble visit alongside a purchase', () => {
    const prev = makeState();
    const next = makeState({
      players: [
        makePlayer({
          id: 'p1',
          name: '호스트',
          purchased: [{ id: 'c1', level: 1, bonus: 'diamond', points: 1, cost: {} }],
          nobles: [{ id: 'noble-1', points: 3, requirement: {} }],
        }),
        makePlayer({ id: 'p2', name: '참가자' }),
      ],
    });

    const entries = diffGameStates(prev, next);

    expect(entries).toEqual([
      { id: 'p1-purchase-1', text: '호스트님이 카드를 구매했습니다.' },
      { id: 'p1-noble-1', text: '호스트님이 귀족을 획득했습니다.' },
    ]);
  });

  it('reports the game finishing with the winner', () => {
    const prev = makeState();
    const next = makeState({ status: 'finished', winnerId: 'p2' });

    const entries = diffGameStates(prev, next);

    expect(entries).toEqual([{ id: 'game-finished', text: '게임 종료! 승자: 참가자' }]);
  });

  it('reports nothing when nothing observable changed', () => {
    const prev = makeState();
    const next = makeState();

    expect(diffGameStates(prev, next)).toEqual([]);
  });
});
