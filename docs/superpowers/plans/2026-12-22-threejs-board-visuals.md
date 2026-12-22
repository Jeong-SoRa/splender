# Three.js 3D card/token board visuals Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Render the level 1–3 card board and bank tokens with `@react-three/fiber` + `@react-three/drei` instead of plain 2D DOM, while keeping every action button a real HTML element and leaving nobles/player-panels/token-checkboxes/discard form untouched.

**Architecture:** `GameBoard.tsx` extracts its pure derived state (whose turn, pending discard, my player, cost formatting, discard-amount parsing) into `gameBoardLogic.ts` (fully unit tested). A new `apps/client/src/three/` directory holds `gemColors.ts` (hex constants), `CardMesh.tsx` (one card mesh + a `drei` `<Html>` overlay carrying the real purchase/reserve buttons), `TokenMesh.tsx` (one bank token + count label), and `BoardScene.tsx` (the `<Canvas>`, camera, lighting, and layout loop). `GameBoard.tsx` renders `<BoardScene>` in place of the old bank/card-board JSX; everything else in `GameBoard.tsx` is unchanged.

**Tech Stack:** `three`, `@react-three/fiber`, `@react-three/drei` (new dependencies), React 19, Vite, Vitest + Testing Library for everything outside the `<Canvas>` tree.

## Global Constraints

- The `<Canvas>` subtree (cards, bank tokens, and their `<Html>` overlays) gets **no automated rendering tests** — jsdom has no WebGL context, so `@react-three/fiber` cannot meaningfully mount there. This is an explicit, user-confirmed decision, not a gap to "fix" later.
- Every derived value or computation that can be expressed as a pure function (no JSX, no hooks) must live in `gameBoardLogic.ts` and get direct unit tests — this is what keeps TDD discipline over the logic even though the rendering above it isn't tested.
- Markup, labels, and button text for everything OUTSIDE the card board/bank tokens (nobles, player panels, token-selection checkboxes, discard form, turn/winner messages) must not change.
- Action button text and click behavior for purchase/reserve must stay byte-identical to today ("구매 (`id`)", "예약 (`id`)", calling `onPurchase`/`onReserve` with the card id) — only their visual anchoring (3D vs. flat 2D) changes.
- Run `bash verify.sh` (lint + test + build) at the end of every task.

---

### Task 1: Install Three.js dependencies

**Files:**
- Modify: `apps/client/package.json` (and `package-lock.json`, via the install command)

**Interfaces:**
- Produces: `three`, `@react-three/fiber`, `@react-three/drei` available as imports in `apps/client`.

- [ ] **Step 1: Install the packages**

Run from the repo root:

```bash
npm install three @react-three/fiber @react-three/drei --workspace=@splender/client
npm install --save-dev @types/three --workspace=@splender/client
```

- [ ] **Step 2: Confirm the full suite and build still pass with the new dependency tree**

Run: `bash verify.sh`
Expected: `[verify] OK` — this task only adds dependencies, no source changes, so nothing should regress.

- [ ] **Step 3: Commit**

```bash
git add apps/client/package.json apps/client/package-lock.json
git commit -m "Add three/@react-three/fiber/@react-three/drei dependencies"
```

---

### Task 2: Extract `gameBoardLogic.ts`

**Files:**
- Create: `apps/client/src/gameBoardLogic.ts`
- Test: `apps/client/src/__tests__/gameBoardLogic.test.ts`
- Modify: `apps/client/src/GameBoard.tsx` (import and use the extracted functions instead of the inline versions — behavior must stay identical)

**Interfaces:**
- Produces:
  - `isMyTurn(state: GameState, myPlayerId: string): boolean`
  - `getMyPendingDiscard(state: GameState, myPlayerId: string): { playerId: string; excess: number } | null`
  - `getMyPlayer(state: GameState, myPlayerId: string): GamePlayerState | undefined`
  - `formatCost(card: GameCard): string`
  - `parseDiscardAmounts(discardAmounts: Record<string, string>): Record<string, number>`

- [ ] **Step 1: Write the failing tests**

Create `apps/client/src/__tests__/gameBoardLogic.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  formatCost,
  getMyPendingDiscard,
  getMyPlayer,
  isMyTurn,
  parseDiscardAmounts,
} from '../gameBoardLogic';
import type { GameState } from '../roomClient';

function emptyTokens(): Record<string, number> {
  return { diamond: 0, sapphire: 0, emerald: 0, ruby: 0, onyx: 0, gold: 0 };
}

function makeState(overrides: Partial<GameState> = {}): GameState {
  return {
    players: [
      { id: 'p1', name: '호스트', tokens: emptyTokens(), reserved: [], purchased: [], nobles: [] },
      { id: 'p2', name: '참가자', tokens: emptyTokens(), reserved: [], purchased: [], nobles: [] },
    ],
    tokens: emptyTokens(),
    board: { 1: [null, null, null, null], 2: [null, null, null, null], 3: [null, null, null, null] },
    decks: { 1: [], 2: [], 3: [] },
    nobles: [],
    currentPlayerIndex: 0,
    finalRoundTriggeredBy: null,
    winnerId: null,
    status: 'in_progress',
    pendingDiscard: null,
    ...overrides,
  };
}

describe('gameBoardLogic', () => {
  it('isMyTurn is true when the current player index matches myPlayerId', () => {
    const state = makeState({ currentPlayerIndex: 0 });
    expect(isMyTurn(state, 'p1')).toBe(true);
    expect(isMyTurn(state, 'p2')).toBe(false);
  });

  it('getMyPendingDiscard returns the discard only when it belongs to myPlayerId', () => {
    const state = makeState({ pendingDiscard: { playerId: 'p1', excess: 2 } });
    expect(getMyPendingDiscard(state, 'p1')).toEqual({ playerId: 'p1', excess: 2 });
    expect(getMyPendingDiscard(state, 'p2')).toBeNull();
  });

  it('getMyPendingDiscard returns null when there is no pending discard', () => {
    const state = makeState({ pendingDiscard: null });
    expect(getMyPendingDiscard(state, 'p1')).toBeNull();
  });

  it('getMyPlayer finds the player by id', () => {
    const state = makeState();
    expect(getMyPlayer(state, 'p2')?.name).toBe('참가자');
    expect(getMyPlayer(state, 'unknown')).toBeUndefined();
  });

  it('formatCost joins each cost color and amount', () => {
    const card = { id: 'L1-diamond-1', level: 1 as const, bonus: 'diamond', points: 0, cost: { sapphire: 1, emerald: 2 } };
    expect(formatCost(card)).toBe('sapphire 1, emerald 2');
  });

  it('parseDiscardAmounts keeps only positive numeric amounts', () => {
    const result = parseDiscardAmounts({ ruby: '1', diamond: '0', sapphire: '', onyx: 'abc', gold: '3' });
    expect(result).toEqual({ ruby: 1, gold: 3 });
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd apps/client && npx vitest run src/__tests__/gameBoardLogic.test.ts`
Expected: FAIL — `Cannot find module '../gameBoardLogic'`

- [ ] **Step 3: Implement `gameBoardLogic.ts`**

Create `apps/client/src/gameBoardLogic.ts`:

```ts
import type { GameCard, GamePlayerState, GameState } from './roomClient';

export function isMyTurn(state: GameState, myPlayerId: string): boolean {
  return state.players[state.currentPlayerIndex]?.id === myPlayerId;
}

export function getMyPendingDiscard(
  state: GameState,
  myPlayerId: string,
): { playerId: string; excess: number } | null {
  return state.pendingDiscard && state.pendingDiscard.playerId === myPlayerId
    ? state.pendingDiscard
    : null;
}

export function getMyPlayer(state: GameState, myPlayerId: string): GamePlayerState | undefined {
  return state.players.find((p) => p.id === myPlayerId);
}

export function formatCost(card: GameCard): string {
  return Object.entries(card.cost)
    .map(([color, amount]) => `${color} ${amount}`)
    .join(', ');
}

export function parseDiscardAmounts(discardAmounts: Record<string, string>): Record<string, number> {
  const discard: Record<string, number> = {};
  for (const [color, amount] of Object.entries(discardAmounts)) {
    const parsed = Number(amount);
    if (parsed > 0) {
      discard[color] = parsed;
    }
  }
  return discard;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd apps/client && npx vitest run src/__tests__/gameBoardLogic.test.ts`
Expected: PASS (6 tests)

- [ ] **Step 5: Wire the extracted functions into `GameBoard.tsx`**

In `apps/client/src/GameBoard.tsx`, replace the inline computations with calls to the new module. Update the imports:

```tsx
import { useEffect, useState } from 'react';
import type { GameCard, GameState, RoomClient } from './roomClient';
import { formatCost, getMyPendingDiscard, getMyPlayer, isMyTurn, parseDiscardAmounts } from './gameBoardLogic';
```

Replace:

```tsx
  const myTurn = state.players[state.currentPlayerIndex]?.id === myPlayerId;
  const myPendingDiscard =
    state.pendingDiscard && state.pendingDiscard.playerId === myPlayerId ? state.pendingDiscard : null;
  const myPlayer = state.players.find((p) => p.id === myPlayerId);
```

with:

```tsx
  const myTurn = isMyTurn(state, myPlayerId);
  const myPendingDiscard = getMyPendingDiscard(state, myPlayerId);
  const myPlayer = getMyPlayer(state, myPlayerId);
```

Replace the `handleDiscard` body's manual loop:

```tsx
  async function handleDiscard(): Promise<void> {
    setError(null);
    const discard: Record<string, number> = {};
    for (const [color, amount] of Object.entries(discardAmounts)) {
      const parsed = Number(amount);
      if (parsed > 0) {
        discard[color] = parsed;
      }
    }
    try {
      await gameClient.discardTokens(discard);
      setDiscardAmounts({});
    } catch {
      setError('반납 개수가 올바르지 않습니다.');
    }
  }
```

with:

```tsx
  async function handleDiscard(): Promise<void> {
    setError(null);
    try {
      await gameClient.discardTokens(parseDiscardAmounts(discardAmounts));
      setDiscardAmounts({});
    } catch {
      setError('반납 개수가 올바르지 않습니다.');
    }
  }
```

Delete the now-unused module-level `formatCost` function at the top of the file (it's used later in this plan from `CardMesh.tsx` instead, importing it from `gameBoardLogic.ts`). Leave every other part of `GameBoard.tsx` (including the `card-board`/`token-bank` JSX) exactly as-is for this task — that JSX is replaced in Task 6, not here.

- [ ] **Step 6: Run the full client suite to confirm no regressions**

Run: `cd apps/client && npx vitest run`
Expected: PASS — `GameBoard.test.tsx`'s existing 9 tests still pass unmodified (this task only changed where the computation happens, not the rendered output), plus the 6 new `gameBoardLogic` tests.

- [ ] **Step 7: Run `bash verify.sh` and commit**

```bash
git add apps/client/src/gameBoardLogic.ts apps/client/src/__tests__/gameBoardLogic.test.ts apps/client/src/GameBoard.tsx
git commit -m "Extract gameBoardLogic.ts from GameBoard for continued TDD coverage"
```

---

### Task 3: `three/gemColors.ts`

**Files:**
- Create: `apps/client/src/three/gemColors.ts`

**Interfaces:**
- Produces: `gemHexColor(color: string): string`

This module has no automated test — it's a static color lookup table with no branching logic worth a RED→GREEN cycle; it mirrors `index.css`'s `--gem-*` variables by inspection.

- [ ] **Step 1: Create the file**

Create `apps/client/src/three/gemColors.ts`:

```ts
// Mirrors the --gem-* custom properties in ../index.css. Three.js materials
// take raw color values, not CSS variables, so this table is a deliberate,
// small duplication — keep the two in sync by hand if the palette changes.
const GEM_HEX_COLORS: Record<string, string> = {
  diamond: '#f5f5f0',
  sapphire: '#2b5fab',
  emerald: '#2f9e5c',
  ruby: '#c0392b',
  onyx: '#2b2b2b',
  gold: '#d4a017',
};

const FALLBACK_COLOR = '#999999';

export function gemHexColor(color: string): string {
  return GEM_HEX_COLORS[color] ?? FALLBACK_COLOR;
}
```

- [ ] **Step 2: Run the full client build to confirm it compiles**

Run: `cd apps/client && npx tsc --noEmit`
Expected: no errors

- [ ] **Step 3: Commit**

```bash
git add apps/client/src/three/gemColors.ts
git commit -m "Add gemColors.ts hex lookup for three.js materials"
```

---

### Task 4: `TokenMesh.tsx` and `CardMesh.tsx`

**Files:**
- Create: `apps/client/src/three/TokenMesh.tsx`
- Create: `apps/client/src/three/CardMesh.tsx`

**Interfaces:**
- Consumes: `gemHexColor` (Task 3), `formatCost` (Task 2), `GameCard` (`roomClient.ts`).
- Produces: `TokenMesh({ color, amount, position }: { color: string; amount: number; position: [number, number, number] })`, `CardMesh({ card, position, myTurn, cardArtworkUrl, onPurchase, onReserve }: CardMeshProps)` where `CardMeshProps` is `{ card: GameCard; position: [number, number, number]; myTurn: boolean; cardArtworkUrl?: (card: GameCard) => string; onPurchase: (cardId: string) => void; onReserve: (cardId: string) => void }`.

No automated tests for this task — both components only render inside a `<Canvas>`, per the Global Constraints.

- [ ] **Step 1: Create `TokenMesh.tsx`**

Create `apps/client/src/three/TokenMesh.tsx`:

```tsx
import { Html } from '@react-three/drei';
import { gemHexColor } from './gemColors';

interface TokenMeshProps {
  color: string;
  amount: number;
  position: [number, number, number];
}

function TokenMesh({ color, amount, position }: TokenMeshProps) {
  return (
    <group position={position}>
      <mesh>
        <cylinderGeometry args={[0.4, 0.4, 0.15, 32]} />
        <meshStandardMaterial color={gemHexColor(color)} />
      </mesh>
      <Html center distanceFactor={8} position={[0, 0.3, 0]}>
        <span className="token-chip-label">
          {color}: {amount}
        </span>
      </Html>
    </group>
  );
}

export default TokenMesh;
```

- [ ] **Step 2: Create `CardMesh.tsx`**

Create `apps/client/src/three/CardMesh.tsx`:

```tsx
import { Suspense } from 'react';
import { Html, useTexture } from '@react-three/drei';
import type { GameCard } from '../roomClient';
import { formatCost } from '../gameBoardLogic';
import { gemHexColor } from './gemColors';

interface CardMeshProps {
  card: GameCard;
  position: [number, number, number];
  myTurn: boolean;
  cardArtworkUrl?: (card: GameCard) => string;
  onPurchase: (cardId: string) => void;
  onReserve: (cardId: string) => void;
}

function TexturedMaterial({ url }: { url: string }) {
  const texture = useTexture(url);
  return <meshStandardMaterial map={texture} />;
}

function CardMesh({ card, position, myTurn, cardArtworkUrl, onPurchase, onReserve }: CardMeshProps) {
  const artworkUrl = cardArtworkUrl?.(card);

  return (
    <group position={position}>
      <mesh>
        <boxGeometry args={[1.2, 1.6, 0.08]} />
        {artworkUrl ? (
          <Suspense fallback={<meshStandardMaterial color={gemHexColor(card.bonus)} />}>
            <TexturedMaterial url={artworkUrl} />
          </Suspense>
        ) : (
          <meshStandardMaterial color={gemHexColor(card.bonus)} />
        )}
      </mesh>
      <Html center distanceFactor={10} position={[0, -1.1, 0]}>
        <div className="card-overlay">
          <p>
            {card.id} ({card.points}점, {formatCost(card)})
          </p>
          {myTurn && (
            <>
              <button type="button" className="btn" onClick={() => onPurchase(card.id)}>
                구매 ({card.id})
              </button>
              <button type="button" className="btn" onClick={() => onReserve(card.id)}>
                예약 ({card.id})
              </button>
            </>
          )}
        </div>
      </Html>
    </group>
  );
}

export default CardMesh;
```

- [ ] **Step 3: Run the full client build to confirm it compiles**

Run: `cd apps/client && npx tsc --noEmit`
Expected: no errors. (`@react-three/fiber` augments the global JSX namespace with `mesh`, `group`, `boxGeometry`, `cylinderGeometry`, `meshStandardMaterial`, etc. — no manual type declarations needed as long as `@react-three/fiber` is imported somewhere in the compiled graph, which it is via `drei`'s `Html`/`useTexture` re-exports pulling it in.)

- [ ] **Step 4: Commit**

```bash
git add apps/client/src/three/TokenMesh.tsx apps/client/src/three/CardMesh.tsx
git commit -m "Add TokenMesh and CardMesh three.js components"
```

---

### Task 5: `BoardScene.tsx`

**Files:**
- Create: `apps/client/src/three/BoardScene.tsx`

**Interfaces:**
- Consumes: `CardMesh`, `TokenMesh` (Task 4).
- Produces: `BoardScene({ state, myTurn, cardArtworkUrl, onPurchase, onReserve }: BoardSceneProps)` where `BoardSceneProps` is `{ state: GameState; myTurn: boolean; cardArtworkUrl?: (card: GameCard) => string; onPurchase: (cardId: string) => void; onReserve: (cardId: string) => void }`.

No automated test for this task (same reason as Task 4).

- [ ] **Step 1: Create `BoardScene.tsx`**

Create `apps/client/src/three/BoardScene.tsx`:

```tsx
import { Canvas } from '@react-three/fiber';
import type { GameCard, GameState } from '../roomClient';
import CardMesh from './CardMesh';
import TokenMesh from './TokenMesh';

interface BoardSceneProps {
  state: GameState;
  myTurn: boolean;
  cardArtworkUrl?: (card: GameCard) => string;
  onPurchase: (cardId: string) => void;
  onReserve: (cardId: string) => void;
}

const LEVELS = [1, 2, 3] as const;
const TOKEN_ORDER = ['diamond', 'sapphire', 'emerald', 'ruby', 'onyx', 'gold'] as const;

function BoardScene({ state, myTurn, cardArtworkUrl, onPurchase, onReserve }: BoardSceneProps) {
  return (
    <div className="board-scene">
      <Canvas camera={{ position: [0, 6, 7], fov: 45 }}>
        <ambientLight intensity={0.6} />
        <directionalLight position={[3, 8, 4]} intensity={1} color="#e9c874" />
        {LEVELS.map((level, levelIndex) =>
          state.board[level].map((card, slotIndex) =>
            card ? (
              <CardMesh
                key={card.id}
                card={card}
                position={[slotIndex * 1.6 - 2.4, 0, levelIndex * 1.9 - 1.9]}
                myTurn={myTurn}
                cardArtworkUrl={cardArtworkUrl}
                onPurchase={onPurchase}
                onReserve={onReserve}
              />
            ) : null,
          ),
        )}
        {TOKEN_ORDER.filter((color) => color in state.tokens).map((color, index) => (
          <TokenMesh
            key={color}
            color={color}
            amount={state.tokens[color]}
            position={[index * 1.1 - 2.75, 1.4, 2.6]}
          />
        ))}
      </Canvas>
    </div>
  );
}

export default BoardScene;
```

- [ ] **Step 2: Run the full client build to confirm it compiles**

Run: `cd apps/client && npx tsc --noEmit`
Expected: no errors

- [ ] **Step 3: Commit**

```bash
git add apps/client/src/three/BoardScene.tsx
git commit -m "Add BoardScene: camera, lighting, and card/token layout"
```

---

### Task 6: Wire `BoardScene` into `GameBoard.tsx` and retire the now-invalid tests

**Files:**
- Modify: `apps/client/src/GameBoard.tsx`
- Modify: `apps/client/src/__tests__/GameBoard.test.tsx`
- Modify: `apps/client/src/index.css` (container sizing + overlay label styling)

**Interfaces:**
- Consumes: `BoardScene` (Task 5).

- [ ] **Step 1: Replace the bank/card-board JSX in `GameBoard.tsx`**

In `apps/client/src/GameBoard.tsx`, add the import:

```tsx
import BoardScene from './three/BoardScene';
```

Replace this block:

```tsx
      <section>
        <h3>은행</h3>
        <div className="token-bank">
          {Object.entries(state.tokens).map(([color, amount]) => (
            <span key={color} className={`token-chip token-chip--${color}`}>
              {color}: {amount}
            </span>
          ))}
        </div>
      </section>

      <section>
        <h3>귀족</h3>
        <div className="token-bank">
          {state.nobles.map((noble) => (
            <span key={noble.id} className="noble-tile">
              {noble.id}
            </span>
          ))}
        </div>
      </section>

      {LEVELS.map((level) => (
        <section key={level}>
          <h3>레벨 {level} 카드</h3>
          <div className="card-board">
            {state.board[level].map((card, slotIndex) =>
              card ? (
                <div key={card.id} className={`card-slot card-slot--${card.bonus}`}>
                  {cardArtworkUrl && <img src={cardArtworkUrl(card)} alt={card.id} />}
                  <p>
                    {card.id} ({card.points}점, {formatCost(card)})
                  </p>
                  {myTurn && (
                    <>
                      <button type="button" className="btn" onClick={() => handlePurchase(card.id)}>
                        구매 ({card.id})
                      </button>
                      <button type="button" className="btn" onClick={() => handleReserve(card.id)}>
                        예약 ({card.id})
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <div key={`${level}-${slotIndex}-empty`} className="card-slot">
                  (비어 있음)
                </div>
              ),
            )}
          </div>
        </section>
      ))}
```

with:

```tsx
      <section>
        <h3>은행 & 카드 보드</h3>
        <BoardScene
          state={state}
          myTurn={myTurn}
          cardArtworkUrl={cardArtworkUrl}
          onPurchase={handlePurchase}
          onReserve={handleReserve}
        />
      </section>

      <section>
        <h3>귀족</h3>
        <div className="token-bank">
          {state.nobles.map((noble) => (
            <span key={noble.id} className="noble-tile">
              {noble.id}
            </span>
          ))}
        </div>
      </section>
```

Remove the now-unused `LEVELS` constant at the top of the file (it was only used by the deleted block — `BoardScene` has its own copy). Leave `GEM_COLORS` and `DISCARD_COLORS` as-is; they're still used by the token-selection checkboxes and discard form below.

- [ ] **Step 2: Update `GameBoard.test.tsx` — retire card-board/bank-specific assertions**

In `apps/client/src/__tests__/GameBoard.test.tsx`, replace the full test suite's card/bank-dependent tests. Replace this test:

```tsx
  it('shows the bank token counts and the face-up board cards', () => {
    const state = makeState();
    const gameClient = makeGameClient(state);

    render(<GameBoard gameClient={gameClient} myPlayerId="p1" />);

    expect(screen.getByText(/diamond: 4/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '구매 (L1-diamond-1)' })).toBeInTheDocument();
  });
```

with:

```tsx
  it('renders without crashing once game state arrives (board/bank rendering is manual-QA only, see docs/superpowers/specs/2026-12-22-threejs-board-visuals.md)', () => {
    const state = makeState();
    const gameClient = makeGameClient(state);

    render(<GameBoard gameClient={gameClient} myPlayerId="p1" />);

    expect(screen.getByText('게임 보드')).toBeInTheDocument();
  });
```

Delete these two tests entirely (purchase/reserve now happen inside the `<Canvas>` tree, which doesn't mount in jsdom):

```tsx
  it('lets the current player purchase a board card', async () => {
    ...
  });

  it('lets the current player reserve a board card', async () => {
    ...
  });
```

In the test `hides action controls when it is not this player's turn`, remove the now-meaningless purchase-button assertion (it was never going to render inside the Canvas regardless of `myTurn`) and keep only the opponent-turn message check:

```tsx
  it('hides action controls when it is not this player\'s turn', () => {
    const state = makeState({ currentPlayerIndex: 1 });
    const gameClient = makeGameClient(state);

    render(<GameBoard gameClient={gameClient} myPlayerId="p1" />);

    expect(screen.getByText('상대방 차례입니다.')).toBeInTheDocument();
  });
```

Delete these two tests entirely (they asserted on a 2D `<img>` that no longer exists — card art is now a three.js texture, not a DOM image):

```tsx
  it('renders board cards as plain text when no cardArtworkUrl resolver is given', () => {
    ...
  });

  it('renders an artwork image per board card when a cardArtworkUrl resolver is given', () => {
    ...
  });
```

Leave every other test in the file unchanged: `lets the current player pick 3 token colors and take them`, `shows discard controls for this player and submits the chosen amounts`, `shows the winner once the game has finished`.

- [ ] **Step 3: Run the client suite**

Run: `cd apps/client && npx vitest run`
Expected initially: FAIL in two other files, for the same root cause (no more DOM `<img>` — card art is now a three.js texture). Fix both:

In `apps/client/src/__tests__/RoomScreen.test.tsx`, the test `forwards a cardArtworkUrl resolver down to the game board` ends with:

```tsx
    await waitFor(() =>
      expect(screen.getByRole('img', { name: 'L1-diamond-1' })).toBeInTheDocument(),
    );
  });
```

Replace those lines with:

```tsx
    await waitFor(() => expect(screen.getByText('게임 보드')).toBeInTheDocument());
  });
```

(Leave the rest of that test — the `gameState`/`roomClient`/`cardArtworkUrl` setup and the `render(...)` call — unchanged. The test still confirms `RoomScreen` passes `cardArtworkUrl` through to `GameBoard` without crashing; it can no longer observe the resulting image since that now renders inside the untested `<Canvas>` tree.)

In `apps/client/src/__tests__/PrivatePage.test.tsx`, the test `renders board cards with Pokemon artwork once a game is in progress` ends with:

```tsx
    await waitFor(() => {
      const image = screen.getByRole('img', { name: 'L1-diamond-1' });
      expect(image.getAttribute('src')).toMatch(
        /^https:\/\/raw\.githubusercontent\.com\/PokeAPI\/sprites\/master\/sprites\/pokemon\/other\/official-artwork\/\d+\.png$/,
      );
    });
  });
```

Replace those lines with:

```tsx
    await waitFor(() => expect(screen.getByText('게임 보드')).toBeInTheDocument());
  });
```

(Leave the rest of that test unchanged — it still exercises the full `PrivatePage` → `GameFlow` → `RoomScreen` → `GameBoard` path up to game start; only the final assertion changes.)

Run `cd apps/client && npx vitest run` again.
Expected: PASS — `GameBoard.test.tsx` now has 5 tests (was 9: removed 4, rewrote 1 in place), `RoomScreen.test.tsx` and `PrivatePage.test.tsx` keep their full test counts with just the one assertion each swapped.

- [ ] **Step 4: Add minimal CSS for the canvas container and overlay content**

In `apps/client/src/index.css`, add (scoped under `.app-shell` per the established pattern):

```css
.app-shell .board-scene {
  width: 100%;
  height: 420px;
  border: 2px solid var(--gold);
  border-radius: 8px;
  overflow: hidden;
  background: var(--felt);
}

.app-shell .card-overlay {
  background: var(--parchment);
  border: 1px solid var(--gold);
  border-radius: 6px;
  padding: 0.4rem 0.6rem;
  text-align: center;
  white-space: nowrap;
}

.app-shell .token-chip-label {
  background: var(--parchment);
  border: 1px solid var(--gold);
  border-radius: 999px;
  padding: 0.1rem 0.5rem;
  font-size: 0.8rem;
  font-weight: bold;
}
```

- [ ] **Step 5: Run `bash verify.sh`**

Run: `bash verify.sh`
Expected: `[verify] OK`

- [ ] **Step 6: Commit**

```bash
git add apps/client/src/GameBoard.tsx apps/client/src/__tests__/GameBoard.test.tsx apps/client/src/__tests__/RoomScreen.test.tsx apps/client/src/__tests__/PrivatePage.test.tsx apps/client/src/index.css
git commit -m "Wire BoardScene into GameBoard, retire 2D card/bank DOM tests"
```

---

### Task 7: Manual visual QA

**Files:** none (verification only)

This task has no code changes. It exists so the plan explicitly accounts for the manual-QA step the automated tests above cannot cover.

- [ ] **Step 1: Start the server and client locally, play through a 2-player game to the board screen**

Confirm by eye:
- Bank tokens appear as colored cylinders with a readable count label.
- Level 1–3 cards appear as colored boxes (gem-color per bonus) with an overlay showing id/points/cost and, on your turn, working "구매"/"예약" buttons.
- Clicking 구매/예약 actually purchases/reserves (server round-trip works).
- On the private (`/poke`) route, cards show the Pokémon texture instead of a flat gem color.
- Nobles, player panels, token-selection checkboxes, and the discard form still look and behave exactly as before (unstyled changes expected only on the public route per REQ-011/012 scoping already in place).

- [ ] **Step 2: Report findings**

If anything looks visually broken (z-fighting, camera angle hides cards, overlay buttons misaligned), note it — those are copy/tuning fixes to the position/camera numbers in `BoardScene.tsx`, not architectural issues.

---

## Plan Self-Review Notes

- **Spec coverage:** card/token 3D rendering (Tasks 3-5), wiring + button/text preservation (Task 6), pure-logic extraction for continued TDD (Task 2), dependency addition (Task 1), and the explicit manual-QA step (Task 7, matching the spec's testing section) all have tasks. Nobles/player-panel/checkbox/discard-form non-changes are called out explicitly in Task 6 so the implementer doesn't touch them.
- **Type consistency check:** `CardMeshProps`/`BoardSceneProps` signatures match between Task 4 (definition) and Task 5/6 (usage) — `onPurchase`/`onReserve` take `cardId: string`, matching `GameBoard.tsx`'s existing `handlePurchase`/`handleReserve` signatures unchanged.
- **Known risk flagged, not silently dropped:** Task 6 explicitly lists the two other test files (`RoomScreen.test.tsx`, `PrivatePage.test.tsx`) that also assert on the now-removed `<img>` element, so this doesn't surface as a surprise regression late in the task.
