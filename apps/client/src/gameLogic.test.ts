import { describe, expect, it } from 'vitest';
import { emptyTokens } from '@splender/shared';
import { takeSelection, toggleGem } from './gameLogic';
import { frameVariant, getCardFrameUrl } from './cardAssets';
import { getNobleImageUrl } from './nobleAssets';

const bank = { ...emptyTokens(), diamond: 4, sapphire: 4, emerald: 4, ruby: 3, onyx: 0, gold: 5 };

describe('보석 선택', () => {
  it('3색을 고르면 확정 가능', () => {
    expect(takeSelection(bank, ['diamond', 'sapphire', 'ruby']).action).toEqual({ type: 'takeDifferent', colors: ['diamond', 'sapphire', 'ruby'] });
    expect(takeSelection(bank, ['diamond']).action).toBeNull();
  });
  it('같은 색 다시 누르면 2개 (4개 이상일 때만)', () => {
    expect(toggleGem(bank, ['diamond'], 'diamond')).toEqual(['diamond', 'diamond']);
    expect(takeSelection(bank, ['diamond', 'diamond']).action).toEqual({ type: 'takeSame', color: 'diamond' });
    expect(toggleGem(bank, ['ruby'], 'ruby')).toEqual([]);
    expect(toggleGem(bank, [], 'onyx')).toEqual([]);
    expect(toggleGem(bank, ['diamond', 'diamond'], 'ruby')).toEqual(['ruby']);
  });
});

describe('에셋 배정', () => {
  it('카드 ID 해시로 레벨별 1~3 프레임을 결정적으로 배정', () => {
    const v = frameVariant('2-ruby-03');
    expect(v).toBeGreaterThanOrEqual(1);
    expect(v).toBeLessThanOrEqual(3);
    expect(frameVariant('2-ruby-03')).toBe(v);
    expect(getCardFrameUrl({ id: '2-ruby-03', level: 2 })).toBe(`./assets/cards/level2-${v}.png`);
  });
  it('귀족 이미지 = id + .png', () => {
    expect(getNobleImageUrl({ id: 'noble-4c-2' })).toBe('./assets/nobles/noble-4c-2.png');
  });
});
