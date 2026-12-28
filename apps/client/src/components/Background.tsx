import { useState } from 'react';
import { assetUrl } from '../assetUrl';

/** 마을 풍경 배경: public/assets/background/town.jpg, 이미지가 없으면 SVG로 그린 풍경으로 대체 */
export function Background({ dim = false }: { dim?: boolean }) {
  const [broken, setBroken] = useState(false);
  if (!broken) {
    return (
      <div className={`bg${dim ? ' bg--dim' : ''}`} aria-hidden>
        <img className="bg__img" src={assetUrl('/assets/background/town.jpg')} alt="" onError={() => setBroken(true)} />
      </div>
    );
  }
  return <SvgBackground dim={dim} />;
}

function SvgBackground({ dim }: { dim: boolean }) {
  const tower = (x: number, y: number, w: number, h: number, roof: string, wall: string, key: string) => (
    <g key={key}>
      <rect x={x} y={y} width={w} height={h} fill={wall} />
      <polygon points={`${x - w * 0.15},${y} ${x + w / 2},${y - w * 1.3} ${x + w * 1.15},${y}`} fill={roof} />
      <rect x={x + w * 0.35} y={y + h * 0.18} width={w * 0.3} height={w * 0.45} rx={w * 0.15} fill="#6b5b8a" opacity="0.55" />
    </g>
  );
  return (
    <div className={`bg${dim ? ' bg--dim' : ''}`} aria-hidden>
      <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#9fc6ee" />
            <stop offset="0.55" stopColor="#f7e3c4" />
            <stop offset="1" stopColor="#f3c99a" />
          </linearGradient>
          <radialGradient id="sun" cx="0.75" cy="0.25" r="0.5">
            <stop offset="0" stopColor="#fff7dc" stopOpacity="0.95" />
            <stop offset="1" stopColor="#fff7dc" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="hill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#9cbf7a" />
            <stop offset="1" stopColor="#6c8f55" />
          </linearGradient>
        </defs>
        <rect width="1600" height="900" fill="url(#sky)" />
        <rect width="1600" height="900" fill="url(#sun)" />
        {[[180, 140, 1], [520, 90, 0.8], [1250, 160, 1.1], [900, 60, 0.7]].map(([x, y, s], i) => (
          <g key={i} transform={`translate(${x} ${y}) scale(${s})`} fill="#fff" opacity="0.8">
            <ellipse cx="0" cy="0" rx="70" ry="22" />
            <ellipse cx="40" cy="-14" rx="45" ry="24" />
            <ellipse cx="-35" cy="-8" rx="36" ry="18" />
          </g>
        ))}
        {/* 먼 성 */}
        <g opacity="0.75">
          {tower(1040, 330, 60, 260, '#7d6aa8', '#d9cde6', 'a')}
          {tower(1120, 260, 80, 330, '#6a58a0', '#e3d8ee', 'b')}
          {tower(1220, 300, 64, 290, '#7d6aa8', '#d9cde6', 'c')}
          {tower(1300, 350, 50, 240, '#8f7cb8', '#e6dcef', 'd')}
          <rect x="1030" y="440" width="340" height="150" fill="#e0d4ea" />
          {Array.from({ length: 11 }, (_, i) => (
            <rect key={i} x={1030 + i * 31} y="425" width="18" height="18" fill="#e0d4ea" />
          ))}
          {tower(260, 360, 54, 230, '#9a86c0', '#e8def0', 'e')}
          {tower(330, 320, 66, 270, '#8670b3', '#e3d8ee', 'f')}
        </g>
        <path d="M0 620 Q 300 540 600 600 T 1200 590 T 1600 610 V900 H0Z" fill="url(#hill)" opacity="0.85" />
        {/* 마을 집들 */}
        <g>
          {Array.from({ length: 14 }, (_, i) => {
            const x = i * 118 - 20 + (i % 2) * 18;
            const h = 90 + ((i * 37) % 50);
            const roof = ['#c9725b', '#8f6db8', '#d08a4e', '#6f86b8'][i % 4];
            return (
              <g key={i}>
                <rect x={x} y={760 - h} width="96" height={h + 140} fill="#f4e6cf" />
                <polygon points={`${x - 10},${760 - h} ${x + 48},${700 - h} ${x + 106},${760 - h}`} fill={roof} />
                <rect x={x + 18} y={790 - h} width="20" height="26" rx="3" fill="#7c6a8f" opacity="0.6" />
                <rect x={x + 58} y={790 - h} width="20" height="26" rx="3" fill="#ffd98a" opacity="0.8" />
              </g>
            );
          })}
        </g>
        <rect y="820" width="1600" height="80" fill="#caa173" />
      </svg>
    </div>
  );
}
