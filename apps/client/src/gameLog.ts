import type { GameState } from './roomClient';

export interface LogEntry {
  readonly id: string;
  readonly text: string;
}

function tokenTotal(tokens: Record<string, number>): number {
  return Object.values(tokens).reduce((sum, amount) => sum + amount, 0);
}

/**
 * Derives human-readable log lines purely by comparing two successive
 * game:state snapshots — no server/socket changes needed to add a game log.
 */
export function diffGameStates(prev: GameState | null, next: GameState): LogEntry[] {
  if (!prev) {
    return [];
  }

  const entries: LogEntry[] = [];

  next.players.forEach((player) => {
    const prevPlayer = prev.players.find((p) => p.id === player.id);
    if (!prevPlayer) {
      return;
    }

    if (player.purchased.length > prevPlayer.purchased.length) {
      entries.push({ id: `${player.id}-purchase-${player.purchased.length}`, text: `${player.name}님이 카드를 구매했습니다.` });
    } else if (player.reserved.length > prevPlayer.reserved.length) {
      entries.push({ id: `${player.id}-reserve-${player.reserved.length}`, text: `${player.name}님이 카드를 예약했습니다.` });
    } else if (tokenTotal(player.tokens) > tokenTotal(prevPlayer.tokens)) {
      entries.push({ id: `${player.id}-tokens-${tokenTotal(player.tokens)}`, text: `${player.name}님이 보석을 가져갔습니다.` });
    }

    if (player.nobles.length > prevPlayer.nobles.length) {
      entries.push({ id: `${player.id}-noble-${player.nobles.length}`, text: `${player.name}님이 귀족을 획득했습니다.` });
    }
  });

  if (next.status === 'finished' && prev.status !== 'finished') {
    const winner = next.players.find((p) => p.id === next.winnerId);
    entries.push({ id: 'game-finished', text: `게임 종료! 승자: ${winner?.name ?? '알 수 없음'}` });
  }

  return entries;
}
