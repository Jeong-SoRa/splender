import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PrivatePage from '../PrivatePage';
import { PRIVATE_TOKEN_STORAGE_KEY } from '../privateAccess';
import type { Room } from '../roomClient';

vi.mock('../three/BoardScene', () => ({
  default: ({ cardArtworkUrl }: { cardArtworkUrl?: (card: { id: string; bonus: string }) => string }) => {
    if (!cardArtworkUrl) {
      return null;
    }
    return <div data-testid="board-scene-stub">{cardArtworkUrl({ id: 'probe-card', bonus: 'diamond' })}</div>;
  },
}));

function makeRoomClient() {
  return {
    createRoom: vi.fn(),
    joinRoom: vi.fn(),
    rejoinRoom: vi.fn(),
    leaveRoom: vi.fn(),
    createSinglePlayerRoom: vi.fn(),
    startGame: vi.fn(),
    setReady: vi.fn(),
    onRoomUpdate: vi.fn().mockReturnValue(() => undefined),
    onGameState: vi.fn().mockReturnValue(() => undefined),
    onConnectionStatus: vi.fn((listener: (status: 'connecting' | 'connected' | 'reconnecting') => void) => {
      listener('connected');
      return () => undefined;
    }),
    listRooms: vi.fn().mockResolvedValue([]),
    onRoomListUpdate: vi.fn().mockReturnValue(() => undefined),
    takeTokens: vi.fn(),
    discardTokens: vi.fn(),
    purchaseCard: vi.fn(),
    reserveBoardCard: vi.fn(),
    reserveFromDeck: vi.fn(),
    chooseNoble: vi.fn(),
  };
}

describe('PrivatePage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('prompts for a password and reveals the room screen once verified', async () => {
    const user = userEvent.setup();
    const verifyPassword = vi.fn().mockResolvedValue('token-abc');
    const createRoomClient = vi.fn().mockReturnValue(makeRoomClient());

    render(<PrivatePage verifyPassword={verifyPassword} createRoomClient={createRoomClient} />);

    await user.type(screen.getByLabelText('비밀번호'), 'friends-only');
    await user.click(screen.getByRole('button', { name: '입장' }));

    await waitFor(() => expect(screen.getByLabelText('내 이름')).toBeInTheDocument());
    expect(verifyPassword).toHaveBeenCalledWith('friends-only');
    expect(createRoomClient).toHaveBeenCalledWith('token-abc');
  });

  it('shows an error message for an incorrect password and does not create a room client', async () => {
    const user = userEvent.setup();
    const verifyPassword = vi.fn().mockRejectedValue(new Error('INVALID_PASSWORD'));
    const createRoomClient = vi.fn();

    render(<PrivatePage verifyPassword={verifyPassword} createRoomClient={createRoomClient} />);

    await user.type(screen.getByLabelText('비밀번호'), 'wrong');
    await user.click(screen.getByRole('button', { name: '입장' }));

    await waitFor(() =>
      expect(screen.getByText('비밀번호가 올바르지 않습니다.')).toBeInTheDocument(),
    );
    expect(createRoomClient).not.toHaveBeenCalled();
  });

  it('skips the password prompt when a token is already stored', () => {
    window.localStorage.setItem(PRIVATE_TOKEN_STORAGE_KEY, 'stored-token');
    const verifyPassword = vi.fn();
    const createRoomClient = vi.fn().mockReturnValue(makeRoomClient());

    render(<PrivatePage verifyPassword={verifyPassword} createRoomClient={createRoomClient} />);

    expect(screen.getByLabelText('내 이름')).toBeInTheDocument();
    expect(createRoomClient).toHaveBeenCalledWith('stored-token');
  });

  it('renders board cards with Pokemon artwork once a game is in progress', async () => {
    window.localStorage.setItem(PRIVATE_TOKEN_STORAGE_KEY, 'stored-token');
    const user = userEvent.setup();
    const gameState = {
      players: [{ id: 'p1', name: '호스트', tokens: {}, reserved: [], purchased: [], nobles: [] }],
      tokens: {},
      board: {
        1: [
          { id: 'L1-diamond-1', level: 1, bonus: 'diamond', points: 0, cost: {} },
          null,
          null,
          null,
        ],
        2: [null, null, null, null],
        3: [null, null, null, null],
      },
      decks: { 1: [], 2: [], 3: [] },
      nobles: [],
      currentPlayerIndex: 0,
      finalRoundTriggeredBy: null,
      winnerId: null,
      status: 'in_progress' as const,
      pendingDiscard: null,
    };
    let roomUpdateListener: ((room: Room) => void) | undefined;
    const startedRoom: Room = {
      code: 'AB12',
      hostId: 'p1',
      players: [{ id: 'p1', name: '호스트', ready: false }],
      started: true,
    };
    const roomClient = {
      ...makeRoomClient(),
      createRoom: vi.fn().mockResolvedValue({
        code: 'AB12',
        hostId: 'p1',
        players: [{ id: 'p1', name: '호스트' }],
        started: false,
      }),
      onRoomUpdate: vi.fn((listener: (room: Room) => void) => {
        roomUpdateListener = listener;
        return () => undefined;
      }),
      startGame: vi.fn().mockImplementation(async () => {
        // Mirrors the real socket roomClient: the server broadcasts a
        // `room:update` event (-> onRoomUpdate) to all room members
        // after `room:start` resolves. GameFlow now relies on that push
        // to learn the room has started, rather than on the resolved
        // startGame() value directly.
        roomUpdateListener?.(startedRoom);
        return startedRoom;
      }),
      onGameState: vi.fn((listener: (state: typeof gameState) => void) => {
        listener(gameState);
        return () => undefined;
      }),
    };
    const createRoomClient = vi.fn().mockReturnValue(roomClient);

    render(
      <PrivatePage verifyPassword={vi.fn()} createRoomClient={createRoomClient} />,
    );

    await user.type(screen.getByLabelText('내 이름'), '호스트');
    await user.click(screen.getByRole('button', { name: '방 만들기' }));
    await waitFor(() => expect(screen.getByText('AB12')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: '게임 시작' }));

    await waitFor(() => {
      const stub = screen.getByTestId('board-scene-stub');
      expect(stub.textContent).toMatch(
        /^https:\/\/raw\.githubusercontent\.com\/PokeAPI\/sprites\/master\/sprites\/pokemon\/other\/official-artwork\/\d+\.png$/,
      );
    });
  });
});
