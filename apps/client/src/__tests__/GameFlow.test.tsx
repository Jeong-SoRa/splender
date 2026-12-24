import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import GameFlow from '../GameFlow';
import type { ConnectionStatus, Room, RoomClient } from '../roomClient';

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

describe('GameFlow', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the lobby first', () => {
    render(<GameFlow roomClient={makeRoomClient()} />);

    expect(screen.getByLabelText('내 이름')).toBeInTheDocument();
  });

  it('does not show a connection notice while the connection is still fresh', () => {
    const roomClient = makeRoomClient({
      onConnectionStatus: vi.fn((listener: (status: ConnectionStatus) => void) => {
        listener('connecting');
        return () => undefined;
      }),
    });

    render(<GameFlow roomClient={roomClient} />);

    expect(screen.queryByText(/서버를 깨우는 중/)).not.toBeInTheDocument();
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

    render(<GameFlow roomClient={roomClient} />);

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

    render(<GameFlow roomClient={roomClient} />);

    act(() => {
      statusListener?.('reconnecting');
    });
    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(screen.getByText(/서버를 깨우는 중/)).toBeInTheDocument();
  });

  it('switches from the lobby to the room screen once a room is entered', async () => {
    const user = userEvent.setup();
    const createdRoom: Room = {
      code: 'AB12',
      hostId: 'p1',
      players: [{ id: 'p1', name: '호스트', ready: false }],
      started: false,
    };
    const roomClient = makeRoomClient({ createRoom: vi.fn().mockResolvedValue(createdRoom) });

    render(<GameFlow roomClient={roomClient} />);
    await user.type(screen.getByLabelText('내 이름'), '호스트');
    await user.click(screen.getByRole('button', { name: '방 만들기' }));

    expect(await screen.findByText('AB12')).toBeInTheDocument();
    expect(screen.queryByLabelText('코드로 참가하기')).not.toBeInTheDocument();
  });

  it('returns to the lobby on exit, tells the room client to leave, and ignores late updates for the exited room', async () => {
    window.localStorage.clear();
    const user = userEvent.setup();
    const createdRoom: Room = {
      code: 'AB12',
      hostId: 'p1',
      players: [{ id: 'p1', name: '호스트', ready: false }],
      started: false,
    };
    let roomUpdateListener: ((room: Room) => void) | undefined;
    const roomClient = makeRoomClient({
      createRoom: vi.fn().mockResolvedValue(createdRoom),
      onRoomUpdate: vi.fn((listener: (room: Room) => void) => {
        roomUpdateListener = listener;
        return () => undefined;
      }),
      leaveRoom: vi.fn(),
    createSinglePlayerRoom: vi.fn(),
    });

    render(<GameFlow roomClient={roomClient} />);
    await user.type(screen.getByLabelText('내 이름'), '호스트');
    await user.click(screen.getByRole('button', { name: '방 만들기' }));
    expect(await screen.findByText('AB12')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '뒤로가기' }));

    expect(roomClient.leaveRoom).toHaveBeenCalledWith('AB12');
    expect(screen.getByRole('button', { name: '방 만들기' })).toBeInTheDocument();
    expect(screen.queryByText('AB12')).not.toBeInTheDocument();

    act(() => {
      roomUpdateListener?.({
        ...createdRoom,
        players: [...createdRoom.players, { id: 'p2', name: '참가자', ready: false }],
      });
    });

    expect(screen.getByRole('button', { name: '방 만들기' })).toBeInTheDocument();
    expect(screen.queryByText('AB12')).not.toBeInTheDocument();
  });
});
