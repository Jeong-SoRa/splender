import { Html } from '@react-three/drei';
import { gemHexColor } from './gemColors';

interface TokenMeshProps {
  color: string;
  amount: number;
  position: [number, number, number];
}

function TokenMesh({ color, amount, position }: TokenMeshProps) {
  return (
    <group position={position}>
      <mesh>
        <cylinderGeometry args={[0.4, 0.4, 0.15, 32]} />
        <meshStandardMaterial color={gemHexColor(color)} />
      </mesh>
      <Html center distanceFactor={6} position={[0, 0.3, 0]}>
        <span className="token-chip-label">
          {color}: {amount}
        </span>
      </Html>
    </group>
  );
}

export default TokenMesh;
