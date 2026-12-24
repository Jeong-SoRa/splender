import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import RoomScreen from '../RoomScreen';
import type { Room, RoomClient } from '../roomClient';

vi.mock('../three/BoardScene', () => ({
  default: ({ cardArtworkUrl }: { cardArtworkUrl?: (card: { id: string; bonus: string }) => string }) => {
    if (!cardArtworkUrl) {
      return null;
    }
    return <div data-testid="board-scene-stub">{cardArtworkUrl({ id: 'probe-card', bonus: 'diamond' })}</div>;
  },
}));

function makeRoomClient(overrides: Partial<RoomClient> = {}): RoomClient {
  return {
    createRoom: vi.fn(),
    joinRoom: vi.fn(),
    rejoinRoom: vi.fn().mockResolvedValue(null),
    leaveRoom: vi.fn(),
    createSinglePlayerRoom: vi.fn(),
    startGame: vi.fn(),
    setReady: vi.fn(),
    onRoomUpdate: vi.fn().mockReturnValue(() => undefined),
    onGameState: vi.fn().mockReturnValue(() => undefined),
    onConnectionStatus: vi.fn((listener) => {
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
    ...overrides,
  };
}

function makeRoom(overrides: Partial<Room> = {}): Room {
  return {
    code: 'AB12',
    hostId: 'p1',
    players: [{ id: 'p1', name: '호스트', ready: false }],
    started: false,
    ...overrides,
  };
}

describe('RoomScreen', () => {
  it('shows the room code and player list, with a start button before the game starts', () => {
    const roomClient = makeRoomClient();

    render(<RoomScreen roomClient={roomClient} room={makeRoom()} myPlayerId="p1" onExit={vi.fn()} />);

    expect(screen.getByText('AB12')).toBeInTheDocument();
    expect(screen.getByText('호스트')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '게임 시작' })).toBeInTheDocument();
  });

  it('shows a back button before the game starts and calls onExit when clicked', async () => {
    const user = userEvent.setup();
    const onExit = vi.fn();

    render(<RoomScreen roomClient={makeRoomClient()} room={makeRoom()} myPlayerId="p1" onExit={onExit} />);
    await user.click(screen.getByRole('button', { name: '뒤로가기' }));

    expect(onExit).toHaveBeenCalled();
  });

  it('hides the waiting-room back button once the game has started', () => {
    render(
      <RoomScreen
        roomClient={makeRoomClient()}
        room={makeRoom({ started: true })}
        myPlayerId="p1"
        onExit={vi.fn()}
      />,
    );

    expect(screen.queryByRole('button', { name: '뒤로가기' })).not.toBeInTheDocument();
  });

  it('labels an NPC player with its difficulty instead of a ready toggle', () => {
    const room = makeRoom({
      players: [
        { id: 'p1', name: '호스트', ready: false },
        { id: 'npc1', name: 'NPC 1', ready: true, isNpc: true, difficulty: 'easy' },
      ],
    });

    render(<RoomScreen roomClient={makeRoomClient()} room={room} myPlayerId="p1" onExit={vi.fn()} />);

    expect(screen.getByText('(NPC·쉬움)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '준비 완료' })).not.toBeInTheDocument();
  });

  it('calls startGame with the room code when the start button is clicked', async () => {
    const user = userEvent.setup();
    const roomClient = makeRoomClient({ startGame: vi.fn().mockResolvedValue(makeRoom({ started: true })) });

    render(<RoomScreen roomClient={roomClient} room={makeRoom()} myPlayerId="p1" onExit={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: '게임 시작' }));

    expect(roomClient.startGame).toHaveBeenCalledWith('AB12');
  });

  it('shows an error when starting the game without enough players', async () => {
    const user = userEvent.setup();
    const roomClient = makeRoomClient({
      startGame: vi.fn().mockRejectedValue(new Error('NOT_ENOUGH_PLAYERS')),
    });

    render(<RoomScreen roomClient={roomClient} room={makeRoom()} myPlayerId="p1" onExit={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: '게임 시작' }));

    await waitFor(() =>
      expect(screen.getByText('최소 2명이 있어야 게임을 시작할 수 있습니다.')).toBeInTheDocument(),
    );
  });

  it('labels the host and does not offer them a ready toggle', () => {
    const roomClient = makeRoomClient();

    render(<RoomScreen roomClient={roomClient} room={makeRoom()} myPlayerId="p1" onExit={vi.fn()} />);

    expect(screen.getByText('호스트')).toBeInTheDocument();
    expect(screen.getByText('(방장)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '준비 완료' })).not.toBeInTheDocument();
  });

  it("shows a non-host participant's ready status and a toggle button for the current player", () => {
    const roomClient = makeRoomClient();
    const room = makeRoom({
      players: [
        { id: 'p1', name: '호스트', ready: false },
        { id: 'p2', name: '참가자', ready: false },
      ],
    });

    render(<RoomScreen roomClient={roomClient} room={room} myPlayerId="p2" onExit={vi.fn()} />);

    expect(screen.getByText('(대기중)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '준비 완료' })).toBeInTheDocument();
  });

  it('lets the current non-host player toggle their ready state', async () => {
    const user = userEvent.setup();
    const roomClient = makeRoomClient({ setReady: vi.fn().mockResolvedValue(makeRoom()) });
    const room = makeRoom({
      players: [
        { id: 'p1', name: '호스트', ready: false },
        { id: 'p2', name: '참가자', ready: false },
      ],
    });

    render(<RoomScreen roomClient={roomClient} room={room} myPlayerId="p2" onExit={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: '준비 완료' }));

    expect(roomClient.setReady).toHaveBeenCalledWith(true);
  });

  it('shows a specific error when starting before every participant is ready', async () => {
    const user = userEvent.setup();
    const roomClient = makeRoomClient({
      startGame: vi.fn().mockRejectedValue(new Error('PLAYERS_NOT_READY')),
    });
    const room = makeRoom({
      players: [
        { id: 'p1', name: '호스트', ready: false },
        { id: 'p2', name: '참가자', ready: false },
      ],
    });

    render(<RoomScreen roomClient={roomClient} room={room} myPlayerId="p1" onExit={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: '게임 시작' }));

    await waitFor(() =>
      expect(
        screen.getByText('모든 참가자가 준비를 완료해야 시작할 수 있습니다.'),
      ).toBeInTheDocument(),
    );
  });

  it('shows GameBoard once the room has started', () => {
    const roomClient = makeRoomClient();

    render(
      <RoomScreen
        roomClient={roomClient}
        room={makeRoom({ started: true })}
        myPlayerId="p1"
        onExit={vi.fn()}
      />,
    );

    expect(screen.getByText('게임 상태를 불러오는 중...')).toBeInTheDocument();
  });

  it('forwards a cardArtworkUrl resolver down to the game board', async () => {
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
    const roomClient = makeRoomClient({
      onGameState: vi.fn((listener) => {
        listener(gameState);
        return () => undefined;
      }),
    });
    const cardArtworkUrl = vi.fn().mockReturnValue('https://example.com/pikachu.png');

    render(
      <RoomScreen
        roomClient={roomClient}
        room={makeRoom({ started: true })}
        myPlayerId="p1"
        cardArtworkUrl={cardArtworkUrl}
        onExit={vi.fn()}
      />,
    );

    await waitFor(() =>
      expect(screen.getByText('https://example.com/pikachu.png')).toBeInTheDocument(),
    );
  });
});
