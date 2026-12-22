import { Canvas } from '@react-three/fiber';
import type { GameCard, GameState } from '../roomClient';
import CardMesh from './CardMesh';
import TokenMesh from './TokenMesh';

interface BoardSceneProps {
  state: GameState;
  myTurn: boolean;
  cardArtworkUrl?: (card: GameCard) => string;
  onPurchase: (cardId: string) => void;
  onReserve: (cardId: string) => void;
}

const LEVELS = [1, 2, 3] as const;
const TOKEN_ORDER = ['diamond', 'sapphire', 'emerald', 'ruby', 'onyx', 'gold'] as const;

function BoardScene({ state, myTurn, cardArtworkUrl, onPurchase, onReserve }: BoardSceneProps) {
  return (
    <div className="board-scene">
      <Canvas camera={{ position: [0, 6, 7], fov: 45 }}>
        <ambientLight intensity={0.6} />
        <directionalLight position={[3, 8, 4]} intensity={1} color="#e9c874" />
        {LEVELS.map((level, levelIndex) =>
          state.board[level].map((card, slotIndex) =>
            card ? (
              <CardMesh
                key={card.id}
                card={card}
                position={[slotIndex * 1.6 - 2.4, 0, levelIndex * 1.9 - 1.9]}
                myTurn={myTurn}
                cardArtworkUrl={cardArtworkUrl}
                onPurchase={onPurchase}
                onReserve={onReserve}
              />
            ) : null,
          ),
        )}
        {TOKEN_ORDER.filter((color) => color in state.tokens).map((color, index) => (
          <TokenMesh
            key={color}
            color={color}
            amount={state.tokens[color]}
            position={[index * 1.1 - 2.75, 1.4, 2.6]}
          />
        ))}
      </Canvas>
    </div>
  );
}

export default BoardScene;
