import { useMemo, useState } from 'react';
import RoomScreen from './RoomScreen';
import type { GameCard, RoomClient } from './roomClient';
import { getStoredPrivateToken, setStoredPrivateToken } from './privateAccess';
import { pokemonArtworkUrl, type CardColor } from './pokemonArt';

function cardArtworkUrl(card: GameCard): string {
  return pokemonArtworkUrl(card.bonus as CardColor, card.id);
}

interface PrivatePageProps {
  verifyPassword: (password: string) => Promise<string>;
  createRoomClient: (token: string) => RoomClient;
}

function PrivatePage({ verifyPassword, createRoomClient }: PrivatePageProps) {
  const [token, setToken] = useState<string | null>(() => getStoredPrivateToken());
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const roomClient = useMemo(() => (token ? createRoomClient(token) : null), [token, createRoomClient]);

  async function handleSubmit(): Promise<void> {
    setError(null);
    try {
      const issuedToken = await verifyPassword(password);
      setStoredPrivateToken(issuedToken);
      setToken(issuedToken);
    } catch {
      setError('비밀번호가 올바르지 않습니다.');
    }
  }

  if (token && roomClient) {
    return <RoomScreen roomClient={roomClient} cardArtworkUrl={cardArtworkUrl} />;
  }

  return (
    <div>
      <label htmlFor="private-password">비밀번호</label>
      <input
        id="private-password"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <button type="button" onClick={handleSubmit}>
        입장
      </button>
      {error && <p>{error}</p>}
    </div>
  );
}

export default PrivatePage;
