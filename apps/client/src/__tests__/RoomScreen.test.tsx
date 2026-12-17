import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import RoomScreen from '../RoomScreen';
import type { RoomClient } from '../roomClient';

function makeRoomClient(overrides: Partial<RoomClient> = {}): RoomClient {
  return {
    createRoom: vi.fn(),
    joinRoom: vi.fn(),
    startGame: vi.fn(),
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

    await waitFor(() => expect(screen.getByText('게임이 시작되었습니다.')).toBeInTheDocument());
    expect(roomClient.startGame).toHaveBeenCalledWith('AB12');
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
});
