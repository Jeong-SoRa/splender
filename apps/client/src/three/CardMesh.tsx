import { Component, Suspense, type ReactNode } from 'react';
import { Html, useTexture } from '@react-three/drei';
import type { GameCard } from '../roomClient';
import { formatCost } from '../gameBoardLogic';
import { gemHexColor } from './gemColors';

interface CardMeshProps {
  card: GameCard;
  position: [number, number, number];
  myTurn: boolean;
  cardArtworkUrl?: (card: GameCard) => string;
  onPurchase: (cardId: string) => void;
  onReserve: (cardId: string) => void;
}

function TexturedMaterial({ url }: { url: string }) {
  const texture = useTexture(url);
  return <meshStandardMaterial map={texture} />;
}

interface TextureErrorBoundaryProps {
  fallbackColor: string;
  children: ReactNode;
}

interface TextureErrorBoundaryState {
  hasError: boolean;
}

// useTexture suspends on a pending load (caught by <Suspense> below), but
// re-throws on a rejected load (404/network/CORS). Suspense does not catch
// thrown errors, so without this boundary a single bad card image would
// unmount the whole BoardScene. Scoped to just this card's material so one
// failed texture falls back to the gem-color material instead of blanking
// the board.
class TextureErrorBoundary extends Component<TextureErrorBoundaryProps, TextureErrorBoundaryState> {
  state: TextureErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): TextureErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return <meshStandardMaterial color={this.props.fallbackColor} />;
    }
    return this.props.children;
  }
}

function CardMesh({ card, position, myTurn, cardArtworkUrl, onPurchase, onReserve }: CardMeshProps) {
  const artworkUrl = cardArtworkUrl?.(card);

  return (
    <group position={position}>
      <mesh>
        <boxGeometry args={[1.2, 1.6, 0.08]} />
        {artworkUrl ? (
          <TextureErrorBoundary fallbackColor={gemHexColor(card.bonus)}>
            <Suspense fallback={<meshStandardMaterial color={gemHexColor(card.bonus)} />}>
              <TexturedMaterial url={artworkUrl} />
            </Suspense>
          </TextureErrorBoundary>
        ) : (
          <meshStandardMaterial color={gemHexColor(card.bonus)} />
        )}
      </mesh>
      <Html center distanceFactor={6} position={[0, -1.3, 0]}>
        <div className="card-overlay">
          <p>
            {card.id} ({card.points}점, {formatCost(card)})
          </p>
          {myTurn && (
            <>
              <button type="button" className="btn" onClick={() => onPurchase(card.id)}>
                구매 ({card.id})
              </button>
              <button type="button" className="btn" onClick={() => onReserve(card.id)}>
                예약 ({card.id})
              </button>
            </>
          )}
        </div>
      </Html>
    </group>
  );
}

export default CardMesh;
