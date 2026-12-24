import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Lobby from '../Lobby';
import { PLAYER_NAME_STORAGE_KEY } from '../playerName';
import type { Room, RoomClient } from '../roomClient';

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

describe('Lobby', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('shows the name input when no name is stored yet', () => {
    render(<Lobby roomClient={makeRoomClient()} onRoomReady={vi.fn()} />);

    expect(screen.getByLabelText('내 이름')).toBeInTheDocument();
  });

  it('always shows the name input, pre-filled with the stored name if there is one', () => {
    window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, '호스트');

    render(<Lobby roomClient={makeRoomClient()} onRoomReady={vi.fn()} />);

    expect(screen.getByLabelText('내 이름')).toHaveValue('호스트');
  });

  it('does not show a back button', () => {
    render(<Lobby roomClient={makeRoomClient()} onRoomReady={vi.fn()} />);

    expect(screen.queryByRole('button', { name: '뒤로가기' })).not.toBeInTheDocument();
  });

  it('does not show a divider between creating and joining a room', () => {
    render(<Lobby roomClient={makeRoomClient()} onRoomReady={vi.fn()} />);

    expect(screen.queryByText('또는')).not.toBeInTheDocument();
  });

  it('starts a singleplayer game against the chosen NPC count and difficulty', async () => {
    const user = userEvent.setup();
    const onRoomReady = vi.fn();
    const singlePlayerRoom: Room = {
      code: 'SOLO',
      hostId: 'p1',
      players: [
        { id: 'p1', name: '호스트', ready: false },
        { id: 'npc1', name: 'NPC 1', ready: true, isNpc: true, difficulty: 'hard' },
      ],
      started: true,
    };
    const roomClient = makeRoomClient({
      createSinglePlayerRoom: vi.fn().mockResolvedValue(singlePlayerRoom),
    });

    render(<Lobby roomClient={roomClient} onRoomReady={onRoomReady} />);
    await user.type(screen.getByLabelText('내 이름'), '호스트');
    await user.selectOptions(screen.getByLabelText('NPC 수'), '1명');
    await user.click(screen.getByRole('radio', { name: '어려움' }));
    await user.click(screen.getByRole('button', { name: 'AI와 대전 시작' }));

    expect(roomClient.createSinglePlayerRoom).toHaveBeenCalledWith('호스트', 1, 'hard');
    await waitFor(() => expect(onRoomReady).toHaveBeenCalledWith(singlePlayerRoom, 'p1'));
  });

  it('creates a room with the typed name, saves it, and hands off the result', async () => {
    const user = userEvent.setup();
    const onRoomReady = vi.fn();
    const createdRoom: Room = {
      code: 'AB12',
      hostId: 'p1',
      players: [{ id: 'p1', name: '호스트', ready: false }],
      started: false,
    };
    const roomClient = makeRoomClient({ createRoom: vi.fn().mockResolvedValue(createdRoom) });

    render(<Lobby roomClient={roomClient} onRoomReady={onRoomReady} />);
    await user.type(screen.getByLabelText('내 이름'), '호스트');
    await user.click(screen.getByRole('button', { name: '방 만들기' }));

    await waitFor(() => expect(onRoomReady).toHaveBeenCalledWith(createdRoom, 'p1'));
    expect(roomClient.createRoom).toHaveBeenCalledWith('호스트');
    expect(window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY)).toBe('호스트');
  });

  it('tries to resume a saved session before treating a room code as a new join', async () => {
    const user = userEvent.setup();
    const onRoomReady = vi.fn();
    const resumedRoom: Room = {
      code: 'AB12',
      hostId: 'p1',
      players: [
        { id: 'p1', name: '호스트', ready: false },
        { id: 'p2', name: '참가자', ready: false },
      ],
      started: true,
    };
    const roomClient = makeRoomClient({
      rejoinRoom: vi.fn().mockResolvedValue({ room: resumedRoom, playerId: 'p2' }),
    });

    render(<Lobby roomClient={roomClient} onRoomReady={onRoomReady} />);
    await user.type(screen.getByLabelText('코드로 참가하기'), 'AB12');
    await user.click(screen.getByRole('button', { name: '입장하기' }));

    await waitFor(() => expect(onRoomReady).toHaveBeenCalledWith(resumedRoom, 'p2'));
    expect(roomClient.joinRoom).not.toHaveBeenCalled();
  });

  it('joins an existing room by code and hands off the result', async () => {
    const user = userEvent.setup();
    const onRoomReady = vi.fn();
    const joinedRoom: Room = {
      code: 'AB12',
      hostId: 'p1',
      players: [
        { id: 'p1', name: '호스트', ready: false },
        { id: 'p2', name: '참가자', ready: false },
      ],
      started: false,
    };
    const roomClient = makeRoomClient({ joinRoom: vi.fn().mockResolvedValue(joinedRoom) });

    render(<Lobby roomClient={roomClient} onRoomReady={onRoomReady} />);
    await user.type(screen.getByLabelText('내 이름'), '참가자');
    await user.type(screen.getByLabelText('코드로 참가하기'), 'AB12');
    await user.click(screen.getByRole('button', { name: '입장하기' }));

    await waitFor(() => expect(onRoomReady).toHaveBeenCalledWith(joinedRoom, 'p2'));
    expect(roomClient.joinRoom).toHaveBeenCalledWith('AB12', '참가자');
  });

  it('shows an error message when the room code does not exist', async () => {
    const user = userEvent.setup();
    const roomClient = makeRoomClient({
      joinRoom: vi.fn().mockRejectedValue(new Error('ROOM_NOT_FOUND')),
    });

    render(<Lobby roomClient={roomClient} onRoomReady={vi.fn()} />);
    await user.type(screen.getByLabelText('내 이름'), '참가자');
    await user.type(screen.getByLabelText('코드로 참가하기'), 'ZZZZ');
    await user.click(screen.getByRole('button', { name: '입장하기' }));

    await waitFor(() =>
      expect(screen.getByText('존재하지 않는 방 코드입니다.')).toBeInTheDocument(),
    );
  });

  it('shows the open room list and only offers to join joinable rooms', async () => {
    const user = userEvent.setup();
    const onRoomReady = vi.fn();
    const openRoom: Room = {
      code: 'OPEN',
      hostId: 'p1',
      players: [{ id: 'p1', name: '호스트', ready: false }],
      started: false,
    };
    const fullRoom: Room = {
      code: 'FULL',
      hostId: 'p2',
      players: [
        { id: 'p2', name: 'A', ready: false },
        { id: 'p3', name: 'B', ready: false },
        { id: 'p4', name: 'C', ready: false },
        { id: 'p5', name: 'D', ready: false },
      ],
      started: false,
    };
    const startedRoom: Room = {
      code: 'GOGO',
      hostId: 'p6',
      players: [{ id: 'p6', name: 'E', ready: false }],
      started: true,
    };
    const roomClient = makeRoomClient({
      onRoomListUpdate: vi.fn((listener) => {
        listener([openRoom, fullRoom, startedRoom]);
        return () => undefined;
      }),
      joinRoom: vi.fn().mockResolvedValue({ ...openRoom, players: [...openRoom.players, { id: 'p9', name: '참가자' }] }),
    });

    render(<Lobby roomClient={roomClient} onRoomReady={onRoomReady} />);
    await user.type(screen.getByLabelText('내 이름'), '참가자');

    expect(screen.getByText(/OPEN/)).toBeInTheDocument();
    expect(screen.getByText(/FULL/)).toBeInTheDocument();
    expect(screen.getByText(/GOGO/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: '입장' })).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: '입장' }));

    expect(roomClient.joinRoom).toHaveBeenCalledWith('OPEN', '참가자');
    await waitFor(() => expect(onRoomReady).toHaveBeenCalled());
  });
});
