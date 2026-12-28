import { SHAPES, edgesOf, type Edges, type GoalContent, type ShapeKey } from '@splender/molemine';

/** 길 타일 그림 (정사각, SVG). 원작 그림 없이 이 게임용으로 단순하게 그린다. */
const SAND = '#f2d49b';
const SAND_EDGE = '#c99a55';
const ROCK = '#7b5435';
const ROCK_2 = '#8f6440';

// 칸 가장자리 중점 [N, E, S, W]
const EDGE_PT = [
  [50, 0],
  [100, 50],
  [50, 100],
  [0, 50],
];
const PEBBLES = [
  [16, 18, 4],
  [82, 22, 3],
  [20, 84, 3.5],
  [84, 80, 4.5],
  [70, 10, 2.5],
  [10, 64, 2.5],
];

function Rock() {
  return (
    <>
      <rect x="0" y="0" width="100" height="100" rx="8" fill={ROCK} />
      <rect x="4" y="4" width="92" height="92" rx="6" fill={ROCK_2} />
      {PEBBLES.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill="#6a452a" opacity="0.7" />
      ))}
    </>
  );
}

function Tunnels({ edges, through }: { edges: Edges; through: boolean }) {
  const end = (d: number, len: number) => {
    const [ex, ey] = EDGE_PT[d];
    return [ex + (50 - ex) * len, ey + (50 - ey) * len];
  };
  return (
    <g strokeLinecap="butt">
      {edges.map((open, d) => {
        if (!open) return null;
        const [x2, y2] = through ? [50, 50] : end(d, 0.55);
        const [ex, ey] = EDGE_PT[d];
        return (
          <g key={d}>
            <line x1={ex} y1={ey} x2={x2} y2={y2} stroke={SAND_EDGE} strokeWidth="38" />
            <line x1={ex} y1={ey} x2={x2} y2={y2} stroke={SAND} strokeWidth="30" />
            <line x1={ex} y1={ey} x2={x2} y2={y2} stroke="#b98a4c" strokeWidth="3" strokeDasharray="6 6" />
          </g>
        );
      })}
      {through && edges.some(Boolean) && (
        <>
          <circle cx="50" cy="50" r="19" fill={SAND_EDGE} />
          <circle cx="50" cy="50" r="15" fill={SAND} />
        </>
      )}
      {!through && (
        <g>
          <circle cx="50" cy="50" r="20" fill="#6e6a73" stroke="#45414a" strokeWidth="3" />
          <circle cx="44" cy="44" r="6" fill="#8c8891" />
          <path d="M38 58 Q50 64 62 56" stroke="#45414a" strokeWidth="3" fill="none" />
        </g>
      )}
    </g>
  );
}

export function PathTile({ shape, rot }: { shape: ShapeKey; rot: number }) {
  return (
    <svg className="mm-tile" viewBox="0 0 100 100" aria-label={SHAPES[shape].name}>
      <Rock />
      <Tunnels edges={edgesOf(shape, rot)} through={SHAPES[shape].through} />
    </svg>
  );
}

const ALL: Edges = [true, true, true, true];

export function StartTile() {
  return (
    <svg className="mm-tile" viewBox="0 0 100 100" aria-label="출발">
      <Rock />
      <Tunnels edges={ALL} through />
      <circle cx="50" cy="50" r="24" fill="#f4c64f" stroke="#a8761a" strokeWidth="4" />
      <text x="50" y="61" textAnchor="middle" fontSize="30">🪜</text>
    </svg>
  );
}

/** 목표 카드: 뒤집히기 전엔 보라 뒷면, 뒤집히면 보물/빈 굴 */
export function GoalTile({ revealed, content, peeked }: { revealed: boolean; content: GoalContent; peeked?: GoalContent | null }) {
  if (!revealed) {
    return (
      <svg className="mm-tile" viewBox="0 0 100 100" aria-label="목표 카드">
        <rect x="0" y="0" width="100" height="100" rx="10" fill="#c98a16" />
        <rect x="4" y="4" width="92" height="92" rx="8" fill="#5a3ea8" />
        <rect x="11" y="11" width="78" height="78" rx="6" fill="none" stroke="#f2c34b" strokeWidth="2.5" strokeDasharray="5 4" />
        <text x="50" y="66" textAnchor="middle" fontSize="46" fontWeight="900" fill="#ffe07a" fontFamily="Georgia, serif">?</text>
        {peeked && (
          <g>
            <circle cx="80" cy="20" r="17" fill="#fffaf0" stroke="#c98a16" strokeWidth="3" />
            <text x="80" y="28" textAnchor="middle" fontSize="20">{peeked === 'gold' ? '💰' : '🪨'}</text>
          </g>
        )}
      </svg>
    );
  }
  return (
    <svg className="mm-tile" viewBox="0 0 100 100" aria-label={content === 'gold' ? '보물' : '빈 굴'}>
      <Rock />
      <Tunnels edges={ALL} through />
      {content === 'gold' ? (
        <>
          <circle cx="50" cy="50" r="30" fill="#ffe07a" opacity="0.85" />
          <text x="50" y="64" textAnchor="middle" fontSize="40">💰</text>
        </>
      ) : (
        <text x="50" y="63" textAnchor="middle" fontSize="34">🪨</text>
      )}
    </svg>
  );
}
