/** 한 화면 모드에서 게임(스플렌더·사보타지·로또 번호 뽑기)을 오가는 전환 버튼 */
export type GameKind = 'splendor' | 'mine' | 'lotto';
export const LOCAL_GAMES: GameKind[] = ['splendor', 'mine', 'lotto'];

const KEY = 'arcade.game';
export function loadGameKind(): GameKind {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'mine' || v === 'lotto' ? v : 'splendor';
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

export const GAME_LABELS: Record<GameKind, string> = { splendor: '💎 스플렌더', mine: '⛏️ 사보타지', lotto: '🍀 로또' };
/** 게임 중 메뉴의 "○○로 바꾸기" 버튼 글자 */
export const SWITCH_LABELS: Record<GameKind, string> = { splendor: '💎 스플렌더로 바꾸기', mine: '⛏️ 사보타지로 바꾸기', lotto: '🍀 로또 번호 뽑기로 바꾸기' };

export function GameSwitch<K extends GameKind>({ value, onChange, kinds = LOCAL_GAMES as K[] }: { value: K; onChange: (k: K) => void; kinds?: K[] }) {
  return (
    <div className="game-switch" role="tablist" aria-label="게임 고르기">
      {kinds.map((k) => (
        <button key={k} role="tab" aria-selected={value === k} className={`game-switch__btn${value === k ? ' is-on' : ''}`} onClick={() => value !== k && onChange(k)}>
          {GAME_LABELS[k]}
        </button>
      ))}
    </div>
  );
}
