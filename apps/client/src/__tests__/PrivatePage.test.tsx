import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PrivatePage from '../PrivatePage';
import { PRIVATE_TOKEN_STORAGE_KEY } from '../privateAccess';

function makeRoomClient() {
  return {
    createRoom: vi.fn(),
    joinRoom: vi.fn(),
    rejoinRoom: vi.fn(),
    startGame: vi.fn(),
    onRoomUpdate: vi.fn().mockReturnValue(() => undefined),
    onGameState: vi.fn().mockReturnValue(() => undefined),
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
});
