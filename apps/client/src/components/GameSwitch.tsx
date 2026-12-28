/** 한 화면 모드에서 두 게임을 오가는 전환 버튼 */
export type GameKind = 'splendor' | 'mine';

const KEY = 'arcade.game';
export function loadGameKind(): GameKind {
  try {
    return localStorage.getItem(KEY) === 'mine' ? 'mine' : 'splendor';
  } catch {
    return 'splendor';
  }
}
export function saveGameKind(k: GameKind) {
  try {
    localStorage.setItem(KEY, k);
  } catch {
    /* 저장 못 해도 전환은 된다 */
  }
}

export const GAME_LABELS: Record<GameKind, string> = { splendor: '💎 스플렌더', mine: '⛏️ 보물굴 탐험대' };

export function GameSwitch({ value, onChange }: { value: GameKind; onChange: (k: GameKind) => void }) {
  return (
    <div className="game-switch" role="tablist" aria-label="게임 고르기">
      {(Object.keys(GAME_LABELS) as GameKind[]).map((k) => (
        <button key={k} role="tab" aria-selected={value === k} className={`game-switch__btn${value === k ? ' is-on' : ''}`} onClick={() => value !== k && onChange(k)}>
          {GAME_LABELS[k]}
        </button>
      ))}
    </div>
  );
}
