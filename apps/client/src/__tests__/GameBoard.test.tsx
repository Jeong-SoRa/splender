import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import GameBoard from '../GameBoard';
import type { GameState, RoomClient } from '../roomClient';

vi.mock('../three/BoardScene', () => ({
  default: () => null,
}));

function emptyTokens(): Record<string, number> {
  return { diamond: 0, sapphire: 0, emerald: 0, ruby: 0, onyx: 0, gold: 0 };
}

function makeState(overrides: Partial<GameState> = {}): GameState {
  return {
    players: [
      { id: 'p1', name: '호스트', tokens: emptyTokens(), reserved: [], purchased: [], nobles: [] },
      { id: 'p2', name: '참가자', tokens: emptyTokens(), reserved: [], purchased: [], nobles: [] },
    ],
    tokens: { diamond: 4, sapphire: 4, emerald: 4, ruby: 4, onyx: 4, gold: 5 },
    board: {
      1: [
        { id: 'L1-diamond-1', level: 1, bonus: 'diamond', points: 0, cost: { sapphire: 1, emerald: 1, ruby: 1 } },
        null,
        null,
        null,
      ],
      2: [null, null, null, null],
      3: [null, null, null, null],
    },
    decks: { 1: [], 2: [], 3: [] },
    nobles: [{ id: 'noble-3c-1', points: 3, requirement: { diamond: 4, sapphire: 4, emerald: 4 } }],
    currentPlayerIndex: 0,
    finalRoundTriggeredBy: null,
    winnerId: null,
    status: 'in_progress',
    pendingDiscard: null,
    ...overrides,
  };
}

function makeGameClient(state: GameState): RoomClient {
  return {
    createRoom: vi.fn(),
    joinRoom: vi.fn(),
    rejoinRoom: vi.fn(),
    leaveRoom: vi.fn(),
    createSinglePlayerRoom: vi.fn(),
    startGame: vi.fn(),
    onRoomUpdate: vi.fn().mockReturnValue(() => undefined),
    setReady: vi.fn(),
    onGameState: vi.fn((listener) => {
      listener(state);
      return () => undefined;
    }),
    onConnectionStatus: vi.fn((listener) => {
      listener('connected');
      return () => undefined;
    }),
    listRooms: vi.fn().mockResolvedValue([]),
    onRoomListUpdate: vi.fn().mockReturnValue(() => undefined),
    takeTokens: vi.fn().mockResolvedValue(undefined),
    discardTokens: vi.fn().mockResolvedValue(undefined),
    purchaseCard: vi.fn().mockResolvedValue(undefined),
    reserveBoardCard: vi.fn().mockResolvedValue(undefined),
    reserveFromDeck: vi.fn().mockResolvedValue(undefined),
    chooseNoble: vi.fn().mockResolvedValue(undefined),
  };
}

describe('GameBoard', () => {
  it('renders without crashing once game state arrives (board/bank rendering is manual-QA only, see docs/superpowers/specs/2026-12-22-threejs-board-visuals.md)', () => {
    const state = makeState();
    const gameClient = makeGameClient(state);

    render(<GameBoard gameClient={gameClient} myPlayerId="p1" />);

    expect(screen.getByText('게임 보드')).toBeInTheDocument();
  });

  it('lets the current player pick 3 token colors and take them', async () => {
    const user = userEvent.setup();
    const state = makeState();
    const gameClient = makeGameClient(state);

    render(<GameBoard gameClient={gameClient} myPlayerId="p1" />);
    await user.click(screen.getByRole('checkbox', { name: 'diamond' }));
    await user.click(screen.getByRole('checkbox', { name: 'sapphire' }));
    await user.click(screen.getByRole('checkbox', { name: 'emerald' }));
    await user.click(screen.getByRole('button', { name: '토큰 가져오기' }));

    expect(gameClient.takeTokens).toHaveBeenCalledWith(['diamond', 'sapphire', 'emerald']);
  });

  it('hides action controls when it is not this player\'s turn', () => {
    const state = makeState({ currentPlayerIndex: 1 });
    const gameClient = makeGameClient(state);

    render(<GameBoard gameClient={gameClient} myPlayerId="p1" />);

    expect(screen.getByText('상대방 차례입니다.')).toBeInTheDocument();
  });

  it('shows discard controls for this player and submits the chosen amounts', async () => {
    const user = userEvent.setup();
    const state = makeState({
      pendingDiscard: { playerId: 'p1', excess: 1 },
    });
    state.players[0].tokens.ruby = 1;
    const gameClient = makeGameClient(state);

    render(<GameBoard gameClient={gameClient} myPlayerId="p1" />);
    await user.type(screen.getByLabelText('ruby 반납 개수'), '1');
    await user.click(screen.getByRole('button', { name: '반납하기' }));

    expect(gameClient.discardTokens).toHaveBeenCalledWith({ ruby: 1 });
  });

  it('shows the winner once the game has finished', () => {
    const state = makeState({ status: 'finished', winnerId: 'p1' });
    const gameClient = makeGameClient(state);

    render(<GameBoard gameClient={gameClient} myPlayerId="p1" />);

    expect(screen.getByText('게임 종료! 승자: 호스트')).toBeInTheDocument();
  });

  it('exits only after the player confirms the exit prompt', async () => {
    const user = userEvent.setup();
    const state = makeState();
    const gameClient = makeGameClient(state);
    const onExit = vi.fn();
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);

    render(<GameBoard gameClient={gameClient} myPlayerId="p1" onExit={onExit} />);
    await user.click(screen.getByRole('button', { name: '나가기' }));

    expect(confirmSpy).toHaveBeenCalled();
    expect(onExit).not.toHaveBeenCalled();

    confirmSpy.mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: '나가기' }));

    expect(onExit).toHaveBeenCalled();
    confirmSpy.mockRestore();
  });

  it('does not show an exit button when no onExit handler is provided', () => {
    const state = makeState();
    const gameClient = makeGameClient(state);

    render(<GameBoard gameClient={gameClient} myPlayerId="p1" />);

    expect(screen.queryByRole('button', { name: '나가기' })).not.toBeInTheDocument();
  });
});
