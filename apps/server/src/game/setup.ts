import { CARDS_BY_LEVEL, type DevelopmentCard } from './cards';
import { GEM_COLORS, GOLD } from './colors';
import { ALL_NOBLES } from './nobles';
import { emptyTokenBank, type GameState, type PlayerGameState } from './state';

const GEM_TOKEN_COUNT_BY_PLAYERS: Record<number, number> = { 2: 4, 3: 5, 4: 7 };
const GOLD_TOKEN_COUNT = 5;
const BOARD_SIZE = 4;

export interface SetupOptions {
  readonly shuffle?: <T>(items: readonly T[]) => T[];
}

function defaultShuffle<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function setupGame(
  players: ReadonlyArray<{ id: string; name: string }>,
  options: SetupOptions = {},
): GameState {
  const gemTokenCount = GEM_TOKEN_COUNT_BY_PLAYERS[players.length];
  if (gemTokenCount === undefined) {
    throw new Error(`Unsupported player count: ${players.length}`);
  }

  const shuffle = options.shuffle ?? defaultShuffle;

  const tokens = emptyTokenBank();
  GEM_COLORS.forEach((color) => {
    tokens[color] = gemTokenCount;
  });
  tokens[GOLD] = GOLD_TOKEN_COUNT;

  const shuffledDecks: Record<1 | 2 | 3, DevelopmentCard[]> = {
    1: shuffle(CARDS_BY_LEVEL[1]),
    2: shuffle(CARDS_BY_LEVEL[2]),
    3: shuffle(CARDS_BY_LEVEL[3]),
  };

  const board: Record<1 | 2 | 3, Array<DevelopmentCard | null>> = {
    1: shuffledDecks[1].splice(0, BOARD_SIZE),
    2: shuffledDecks[2].splice(0, BOARD_SIZE),
    3: shuffledDecks[3].splice(0, BOARD_SIZE),
  };

  const nobles = shuffle(ALL_NOBLES).slice(0, players.length + 1);

  const playerStates: PlayerGameState[] = players.map((player) => ({
    id: player.id,
    name: player.name,
    tokens: emptyTokenBank(),
    reserved: [],
    purchased: [],
    nobles: [],
  }));

  return {
    players: playerStates,
    tokens,
    decks: shuffledDecks,
    board,
    nobles,
    currentPlayerIndex: 0,
    finalRoundTriggeredBy: null,
    winnerId: null,
    status: 'in_progress',
    pendingDiscard: null,
  };
}
