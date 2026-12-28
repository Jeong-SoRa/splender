import type { TokenColor } from '@splender/shared';

export const GEM_FILL: Record<TokenColor, { base: string; light: string; dark: string }> = {
  diamond: { base: '#eef2fb', light: '#ffffff', dark: '#b9c3d8' },
  sapphire: { base: '#2e6fe4', light: '#7fb0ff', dark: '#1a3f93' },
  emerald: { base: '#22a35a', light: '#6fe39a', dark: '#11643a' },
  ruby: { base: '#e0333d', light: '#ff8a8f', dark: '#8f1520' },
  onyx: { base: '#34343e', light: '#7a7a88', dark: '#141418' },
  gold: { base: '#f2c230', light: '#ffe68a', dark: '#b07d0a' },
};

/** 면이 나뉜 보석 아이콘 (골드는 동전 모양) */
export function Gem({ color, size = 20, className }: { color: TokenColor; size?: number; className?: string }) {
  const f = GEM_FILL[color];
  if (color === 'gold') {
    return (
      <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-label="골드">
        <circle cx="12" cy="12" r="11" fill={f.dark} />
        <circle cx="12" cy="12" r="9.5" fill={f.base} />
        <circle cx="12" cy="12" r="6.5" fill="none" stroke={f.dark} strokeWidth="1.2" opacity="0.6" />
        <path d="M12 7.5l1.4 2.9 3.1.4-2.3 2.1.6 3.1L12 14.5l-2.8 1.5.6-3.1-2.3-2.1 3.1-.4z" fill={f.light} />
      </svg>
    );
  }
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" aria-label={color}>
      <polygon points="12,1.5 21.5,7 21.5,17 12,22.5 2.5,17 2.5,7" fill={f.dark} />
      <polygon points="12,3.5 19.6,8 19.6,16 12,20.5 4.4,16 4.4,8" fill={f.base} />
      <polygon points="12,3.5 19.6,8 12,10.5 4.4,8" fill={f.light} opacity="0.85" />
      <polygon points="12,10.5 19.6,8 19.6,16 12,20.5" fill={f.dark} opacity="0.35" />
      <polygon points="12,10.5 15.5,12 12,16.5 8.5,12" fill={f.light} opacity="0.45" />
    </svg>
  );
}

/** 은행/플레이어 토큰 칩 (포커칩 스타일) */
export function Chip({ color, size = 56 }: { color: TokenColor; size?: number }) {
  const f = GEM_FILL[color];
  return (
    <svg width={size} height={size} viewBox="0 0 60 60" aria-hidden>
      <circle cx="30" cy="30" r="28" fill={f.dark} />
      <circle cx="30" cy="30" r="25" fill={f.base} />
      {[0, 60, 120, 180, 240, 300].map((deg) => (
        <rect key={deg} x="27" y="3" width="6" height="7" rx="1.5" fill="#fff" opacity={color === 'diamond' ? 0.9 : 0.55} transform={`rotate(${deg} 30 30)`} />
      ))}
      <circle cx="30" cy="30" r="15" fill={f.light} opacity="0.35" />
      <g transform="translate(18 18)">
        <Gem color={color} size={24} />
      </g>
    </svg>
  );
}
