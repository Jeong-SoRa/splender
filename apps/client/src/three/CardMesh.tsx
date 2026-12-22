import { Suspense } from 'react';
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

function CardMesh({ card, position, myTurn, cardArtworkUrl, onPurchase, onReserve }: CardMeshProps) {
  const artworkUrl = cardArtworkUrl?.(card);

  return (
    <group position={position}>
      <mesh>
        <boxGeometry args={[1.2, 1.6, 0.08]} />
        {artworkUrl ? (
          <Suspense fallback={<meshStandardMaterial color={gemHexColor(card.bonus)} />}>
            <TexturedMaterial url={artworkUrl} />
          </Suspense>
        ) : (
          <meshStandardMaterial color={gemHexColor(card.bonus)} />
        )}
      </mesh>
      <Html center distanceFactor={10} position={[0, -1.1, 0]}>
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
