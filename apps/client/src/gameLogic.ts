import { GEM_COLORS, type GameAction, type GemColor, type TokenMap } from '@splender/shared';

/**
 * 보석 선택 UI 판정 (화면에서 버튼 활성화용 — 실제 판정은 서버가 한다).
 * 반환: 확정 가능한 행동, 또는 아직 고르는 중이면 안내 문구.
 */
export function takeSelection(bank: TokenMap, sel: GemColor[]): { action: GameAction | null; hint: string } {
  const available = GEM_COLORS.filter((c) => bank[c] > 0).length;
  const required = Math.min(3, available);
  if (sel.length === 2 && sel[0] === sel[1]) {
    return bank[sel[0]] >= 4
      ? { action: { type: 'takeSame', color: sel[0] }, hint: '같은 색 2개를 가져갑니다.' }
      : { action: null, hint: '같은 색 2개는 4개 이상 남은 색만 가능합니다.' };
  }
  if (new Set(sel).size !== sel.length) return { action: null, hint: '서로 다른 색을 골라 주세요.' };
  if (required === 0) return { action: null, hint: '가져갈 수 있는 보석이 없습니다.' };
  if (sel.length === required) return { action: { type: 'takeDifferent', colors: sel }, hint: `서로 다른 ${required}색을 가져갑니다.` };
  return { action: null, hint: `서로 다른 색 ${required}개, 또는 4개 이상 남은 색 2개를 고르세요.` };
}

/** 보석 칩 클릭 시 다음 선택 상태 */
export function toggleGem(bank: TokenMap, sel: GemColor[], color: GemColor): GemColor[] {
  if (bank[color] <= 0 && !sel.includes(color)) return sel;
  // 같은 색을 한 번 더 누르면: 혼자 선택돼 있고 4개 이상이면 2개로, 아니면 해제
  if (sel.includes(color)) {
    if (sel.length === 1 && bank[color] >= 4) return [color, color];
    const idx = sel.indexOf(color);
    return sel.length === 2 && sel[0] === sel[1] ? [] : sel.filter((_, i) => i !== idx);
  }
  if (sel.length === 2 && sel[0] === sel[1]) return [color];
  if (sel.length >= 3) return sel;
  return [...sel, color];
}
