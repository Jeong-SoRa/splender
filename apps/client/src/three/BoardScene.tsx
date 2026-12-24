import { Canvas } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { gameTableBackgroundUrl } from '../backgroundAssets';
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
    <div className="board-scene" style={{ backgroundImage: `url(${gameTableBackgroundUrl()})` }}>
      <Canvas camera={{ position: [0, 11, 13], fov: 50 }}>
        <ambientLight intensity={0.6} />
        <directionalLight position={[3, 8, 4]} intensity={1} color="#e9c874" />
        {/*
          Workaround: the first <Html> mounted inside a Canvas can render with
          empty content (its nested React root's first commit is dropped) —
          reproducible even in production builds, unrelated to StrictMode.
          This invisible sacrificial Html absorbs that glitch so the real
          token/card overlays below always render their content correctly.
        */}
        <Html style={{ display: 'none' }} />
        {TOKEN_ORDER.filter((color) => color in state.tokens).map((color, index) => (
          <TokenMesh
            key={color}
            color={color}
            amount={state.tokens[color]}
            position={[index * 1.6 - 4, 0, -4.5]}
          />
        ))}
        {LEVELS.map((level, levelIndex) =>
          state.board[level].map((card, slotIndex) =>
            card ? (
              <CardMesh
                key={card.id}
                card={card}
                position={[slotIndex * 2.3 - 3.45, 0, levelIndex * 3.4 - 1.5]}
                myTurn={myTurn}
                cardArtworkUrl={cardArtworkUrl}
                onPurchase={onPurchase}
                onReserve={onReserve}
              />
            ) : null,
          ),
        )}
      </Canvas>
    </div>
  );
}

export default BoardScene;
