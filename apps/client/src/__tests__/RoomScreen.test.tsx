import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import RoomScreen from '../RoomScreen';
import type { ConnectionStatus, RoomClient } from '../roomClient';

function makeRoomClient(overrides: Partial<RoomClient> = {}): RoomClient {
  return {
    createRoom: vi.fn(),
    joinRoom: vi.fn(),
    rejoinRoom: vi.fn().mockResolvedValue(null),
    startGame: vi.fn(),
    onRoomUpdate: vi.fn().mockReturnValue(() => undefined),
    onGameState: vi.fn().mockReturnValue(() => undefined),
    onConnectionStatus: vi.fn((listener: (status: ConnectionStatus) => void) => {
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

describe('RoomScreen', () => {
  it('creates a room and displays the shareable code the host receives', async () => {
    const user = userEvent.setup();
    const roomClient = makeRoomClient({
      createRoom: vi.fn().mockResolvedValue({
        code: 'AB12',
        hostId: 'p1',
        players: [{ id: 'p1', name: '호스트' }],
      }),
    });

    render(<RoomScreen roomClient={roomClient} />);

    await user.type(screen.getByLabelText('내 이름'), '호스트');
    await user.click(screen.getByRole('button', { name: '방 만들기' }));

    await waitFor(() => expect(screen.getByText('AB12')).toBeInTheDocument());
    expect(roomClient.createRoom).toHaveBeenCalledWith('호스트');
  });

  it('live-updates the player list when the server broadcasts room:update', async () => {
    const user = userEvent.setup();
    let roomUpdateListener: ((room: unknown) => void) | undefined;
    const roomClient = makeRoomClient({
      createRoom: vi.fn().mockResolvedValue({
        code: 'AB12',
        hostId: 'p1',
        players: [{ id: 'p1', name: '호스트' }],
        started: false,
      }),
      onRoomUpdate: vi.fn((listener) => {
        roomUpdateListener = listener;
        return () => undefined;
      }),
    });

    render(<RoomScreen roomClient={roomClient} />);

    await user.type(screen.getByLabelText('내 이름'), '호스트');
    await user.click(screen.getByRole('button', { name: '방 만들기' }));
    await waitFor(() => expect(screen.getByText('AB12')).toBeInTheDocument());

    roomUpdateListener?.({
      code: 'AB12',
      hostId: 'p1',
      players: [
        { id: 'p1', name: '호스트' },
        { id: 'p2', name: '참가자' },
      ],
      started: false,
    });

    await waitFor(() => expect(screen.getByText('참가자')).toBeInTheDocument());
  });

  it('tries to resume a saved session before treating a room code as a brand-new join', async () => {
    const user = userEvent.setup();
    const roomClient = makeRoomClient({
      rejoinRoom: vi.fn().mockResolvedValue({
        room: {
          code: 'AB12',
          hostId: 'p1',
          players: [
            { id: 'p1', name: '호스트' },
            { id: 'p2', name: '참가자' },
          ],
          started: true,
        },
        playerId: 'p2',
      }),
    });

    render(<RoomScreen roomClient={roomClient} />);

    await user.type(screen.getByLabelText('방 코드'), 'AB12');
    await user.click(screen.getByRole('button', { name: '입장하기' }));

    await waitFor(() =>
      expect(screen.getByText('게임 상태를 불러오는 중...')).toBeInTheDocument(),
    );
    expect(roomClient.rejoinRoom).toHaveBeenCalledWith('AB12');
    expect(roomClient.joinRoom).not.toHaveBeenCalled();
  });

  it('joins an existing room by code and shows the updated player list', async () => {
    const user = userEvent.setup();
    const roomClient = makeRoomClient({
      joinRoom: vi.fn().mockResolvedValue({
        code: 'AB12',
        hostId: 'p1',
        players: [
          { id: 'p1', name: '호스트' },
          { id: 'p2', name: '참가자' },
        ],
      }),
    });

    render(<RoomScreen roomClient={roomClient} />);

    await user.type(screen.getByLabelText('내 이름'), '참가자');
    await user.type(screen.getByLabelText('방 코드'), 'AB12');
    await user.click(screen.getByRole('button', { name: '입장하기' }));

    await waitFor(() => expect(screen.getByText('호스트')).toBeInTheDocument());
    expect(screen.getByText('참가자')).toBeInTheDocument();
    expect(roomClient.joinRoom).toHaveBeenCalledWith('AB12', '참가자');
  });

  it('shows an error message when the room code does not exist', async () => {
    const user = userEvent.setup();
    const roomClient = makeRoomClient({
      joinRoom: vi.fn().mockRejectedValue(new Error('ROOM_NOT_FOUND')),
    });

    render(<RoomScreen roomClient={roomClient} />);

    await user.type(screen.getByLabelText('내 이름'), '참가자');
    await user.type(screen.getByLabelText('방 코드'), 'ZZZZ');
    await user.click(screen.getByRole('button', { name: '입장하기' }));

    await waitFor(() =>
      expect(screen.getByText('존재하지 않는 방 코드입니다.')).toBeInTheDocument(),
    );
  });

  it('starts the game once 2 or more players are in the room', async () => {
    const user = userEvent.setup();
    const roomClient = makeRoomClient({
      createRoom: vi.fn().mockResolvedValue({
        code: 'AB12',
        hostId: 'p1',
        players: [
          { id: 'p1', name: '호스트' },
          { id: 'p2', name: '참가자' },
        ],
        started: false,
      }),
      startGame: vi.fn().mockResolvedValue({
        code: 'AB12',
        hostId: 'p1',
        players: [
          { id: 'p1', name: '호스트' },
          { id: 'p2', name: '참가자' },
        ],
        started: true,
      }),
    });

    render(<RoomScreen roomClient={roomClient} />);

    await user.type(screen.getByLabelText('내 이름'), '호스트');
    await user.click(screen.getByRole('button', { name: '방 만들기' }));
    await waitFor(() => expect(screen.getByText('AB12')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: '게임 시작' }));

    await waitFor(() =>
      expect(screen.getByText('게임 상태를 불러오는 중...')).toBeInTheDocument(),
    );
    expect(roomClient.startGame).toHaveBeenCalledWith('AB12');
  });

  it('passes the host\'s own player id down so the game board recognizes their turn', async () => {
    const user = userEvent.setup();
    const gameState = {
      players: [
        { id: 'p1', name: '호스트', tokens: {}, reserved: [], purchased: [], nobles: [] },
        { id: 'p2', name: '참가자', tokens: {}, reserved: [], purchased: [], nobles: [] },
      ],
      tokens: {},
      board: { 1: [null, null, null, null], 2: [null, null, null, null], 3: [null, null, null, null] },
      decks: { 1: [], 2: [], 3: [] },
      nobles: [],
      currentPlayerIndex: 0,
      finalRoundTriggeredBy: null,
      winnerId: null,
      status: 'in_progress' as const,
      pendingDiscard: null,
    };
    const roomClient = makeRoomClient({
      createRoom: vi.fn().mockResolvedValue({
        code: 'AB12',
        hostId: 'p1',
        players: [{ id: 'p1', name: '호스트' }],
        started: false,
      }),
      startGame: vi.fn().mockResolvedValue({
        code: 'AB12',
        hostId: 'p1',
        players: [
          { id: 'p1', name: '호스트' },
          { id: 'p2', name: '참가자' },
        ],
        started: true,
      }),
      onGameState: vi.fn((listener) => {
        listener(gameState);
        return () => undefined;
      }),
    });

    render(<RoomScreen roomClient={roomClient} />);

    await user.type(screen.getByLabelText('내 이름'), '호스트');
    await user.click(screen.getByRole('button', { name: '방 만들기' }));
    await waitFor(() => expect(screen.getByText('AB12')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: '게임 시작' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: '토큰 가져오기' })).toBeInTheDocument(),
    );
  });

  it('forwards a cardArtworkUrl resolver down to the game board', async () => {
    const user = userEvent.setup();
    const gameState = {
      players: [
        { id: 'p1', name: '호스트', tokens: {}, reserved: [], purchased: [], nobles: [] },
      ],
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
      createRoom: vi.fn().mockResolvedValue({
        code: 'AB12',
        hostId: 'p1',
        players: [{ id: 'p1', name: '호스트' }],
        started: false,
      }),
      startGame: vi.fn().mockResolvedValue({
        code: 'AB12',
        hostId: 'p1',
        players: [{ id: 'p1', name: '호스트' }],
        started: true,
      }),
      onGameState: vi.fn((listener) => {
        listener(gameState);
        return () => undefined;
      }),
    });
    const cardArtworkUrl = vi.fn().mockReturnValue('https://example.com/pikachu.png');

    render(<RoomScreen roomClient={roomClient} cardArtworkUrl={cardArtworkUrl} />);

    await user.type(screen.getByLabelText('내 이름'), '호스트');
    await user.click(screen.getByRole('button', { name: '방 만들기' }));
    await waitFor(() => expect(screen.getByText('AB12')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: '게임 시작' }));

    await waitFor(() =>
      expect(screen.getByRole('img', { name: 'L1-diamond-1' })).toBeInTheDocument(),
    );
  });

  it('shows an error when starting the game without enough players', async () => {
    const user = userEvent.setup();
    const roomClient = makeRoomClient({
      createRoom: vi.fn().mockResolvedValue({
        code: 'AB12',
        hostId: 'p1',
        players: [{ id: 'p1', name: '호스트' }],
        started: false,
      }),
      startGame: vi.fn().mockRejectedValue(new Error('NOT_ENOUGH_PLAYERS')),
    });

    render(<RoomScreen roomClient={roomClient} />);

    await user.type(screen.getByLabelText('내 이름'), '호스트');
    await user.click(screen.getByRole('button', { name: '방 만들기' }));
    await waitFor(() => expect(screen.getByText('AB12')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: '게임 시작' }));

    await waitFor(() =>
      expect(screen.getByText('최소 2명이 있어야 게임을 시작할 수 있습니다.')).toBeInTheDocument(),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not show a connection notice while the connection is still fresh', () => {
    const roomClient = makeRoomClient({
      onConnectionStatus: vi.fn((listener: (status: ConnectionStatus) => void) => {
        listener('connecting');
        return () => undefined;
      }),
    });

    render(<RoomScreen roomClient={roomClient} />);

    expect(screen.queryByText(/연결/)).not.toBeInTheDocument();
  });

  it('shows a notice mentioning the server may be waking up if connecting takes a while, then clears it once connected', () => {
    vi.useFakeTimers();
    let statusListener: ((status: ConnectionStatus) => void) | undefined;
    const roomClient = makeRoomClient({
      onConnectionStatus: vi.fn((listener: (status: ConnectionStatus) => void) => {
        statusListener = listener;
        listener('connecting');
        return () => undefined;
      }),
    });

    render(<RoomScreen roomClient={roomClient} />);

    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(screen.getByText(/서버를 깨우는 중/)).toBeInTheDocument();

    act(() => {
      statusListener?.('connected');
    });

    expect(screen.queryByText(/서버를 깨우는 중/)).not.toBeInTheDocument();
  });

  it('shows the same notice again if the connection drops and reconnection is in progress', () => {
    vi.useFakeTimers();
    let statusListener: ((status: ConnectionStatus) => void) | undefined;
    const roomClient = makeRoomClient({
      onConnectionStatus: vi.fn((listener: (status: ConnectionStatus) => void) => {
        statusListener = listener;
        listener('connected');
        return () => undefined;
      }),
    });

    render(<RoomScreen roomClient={roomClient} />);

    act(() => {
      statusListener?.('reconnecting');
    });
    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(screen.getByText(/서버를 깨우는 중/)).toBeInTheDocument();
  });
});
