import type { CardDef } from '@splender/shared';
import { assetUrl } from './assetUrl';

/** 레벨별 프레임 이미지 수 (level{L}-1.png ~ level{L}-3.png) */
export const FRAME_VARIANTS = 3;

/** FNV-1a 32bit — 같은 카드 ID는 항상 같은 프레임을 받는다 */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function frameVariant(cardId: string): number {
  return (hashString(cardId) % FRAME_VARIANTS) + 1;
}

export function getCardFrameUrl(card: Pick<CardDef, 'id' | 'level'>): string {
  return assetUrl(`/assets/cards/level${card.level}-${frameVariant(card.id)}.png`);
}

/** 덱 뒷면에 쓸 대표 프레임 */
export function getDeckFrameUrl(level: number): string {
  return assetUrl(`/assets/cards/level${level}-1.png`);
}
