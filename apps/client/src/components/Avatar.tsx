import { useState } from 'react';
import { assetUrl } from '../assetUrl';

/** 플레이어 캐릭터 6종. id = public/assets/avatars/{id}.png */
export const AVATAR_IDS = ['avatar-01', 'avatar-02', 'avatar-03', 'avatar-04', 'avatar-05', 'avatar-06'] as const;

const FALLBACK: Record<string, { emoji: string; label: string }> = {
  'avatar-01': { emoji: '🐱', label: '고양이' },
  'avatar-02': { emoji: '🐰', label: '토끼' },
  'avatar-03': { emoji: '🐧', label: '펭귄' },
  'avatar-04': { emoji: '🦊', label: '여우' },
  'avatar-05': { emoji: '🐻', label: '곰' },
  'avatar-06': { emoji: '🐿️', label: '다람쥐' },
  // 예전 저장 데이터 호환
  cat: { emoji: '🐱', label: '고양이' },
  rabbit: { emoji: '🐰', label: '토끼' },
  penguin: { emoji: '🐧', label: '펭귄' },
  fox: { emoji: '🦊', label: '여우' },
};
const BG = ['#fff4dc,#f3d9a9', '#ffe3ef,#f7b6cf', '#dfe9ff,#9fb6e8', '#ffe8d2,#f2b07a', '#f3e6d6,#d9b58f', '#ffeedd,#f0c08f'];

function legacyToId(avatar: string): string {
  const legacy = ['cat', 'rabbit', 'penguin', 'fox'].indexOf(avatar);
  return legacy >= 0 ? AVATAR_IDS[legacy] : avatar;
}

export function Avatar({
  avatar,
  size = 56,
  crown,
  active,
  dim,
}: {
  avatar: string;
  size?: number;
  crown?: boolean;
  active?: boolean;
  dim?: boolean;
}) {
  const id = legacyToId(avatar);
  const idx = Math.max(0, AVATAR_IDS.indexOf(id as (typeof AVATAR_IDS)[number]));
  const f = FALLBACK[id] ?? FALLBACK['avatar-01'];
  const [broken, setBroken] = useState(false);
  const [a, b] = BG[idx].split(',');
  return (
    <div
      className={`avatar${active ? ' avatar--active' : ''}${dim ? ' avatar--dim' : ''}`}
      style={{ width: size, height: size, background: `linear-gradient(160deg,${a},${b})`, fontSize: size * 0.58 }}
      title={f.label}
    >
      {crown && <span className="avatar__crown">👑</span>}
      {broken ? (
        <span className="avatar__face">{f.emoji}</span>
      ) : (
        <img className="avatar__img" src={assetUrl(`/assets/avatars/${id}.png`)} alt={f.label} draggable={false} onError={() => setBroken(true)} />
      )}
    </div>
  );
}
