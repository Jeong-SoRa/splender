# Three.js 3D card/token board visuals

Date: 2026-12-22
Status: approved, not yet implemented

## Context

The game board (`GameBoard.tsx`) is currently plain 2D DOM — flat card
"slots" and a text-based token bank. The user asked for "a bit of 3D feel,
premium look" across the UI, then — after being shown the tradeoffs — scoped
it specifically to the card board and bank tokens, rendered with
`@react-three/fiber`.

This is the first external rendering dependency and the first component in
this codebase whose core visual output cannot be exercised by the existing
jsdom/RTL test setup. Both of those facts are deliberate, user-confirmed
tradeoffs, not oversights — recorded here so they don't get silently
"fixed" later.

## Scope

In scope:
- Level 1–3 card board and bank tokens rendered via `@react-three/fiber` +
  `@react-three/drei` inside a `<Canvas>`.
- Per-card "구매"/"예약" buttons stay real HTML `<button>` elements
  (`drei`'s `<Html>`), anchored to each card's 3D position — same text,
  same click handlers, same disabled-when-not-your-turn behavior as today.
- Card art: gem-color material by default (public route), or the existing
  `cardArtworkUrl` image applied as a texture (private/Pokémon route) —
  both routes share `GameBoard`, so both get the 3D treatment automatically.
- Extracting the board's derived logic (purchasable-card check, discard
  total, etc. — whatever is pure computation today) into a separate,
  still-fully-TDD'd module.

Out of scope (explicitly deferred):
- Nobles, player panels (tokens/cards/nobles owned), the token-selection
  checkboxes, and the discard form — all stay exactly as they are today,
  plain HTML, plain tests.
- Any route-specific 3D behavior — this isn't a REQ-012 (private Pokémon
  theme) deliverable; the Pokémon texture-on-3D-card behavior falls out of
  `GameBoard` being shared, not new route-aware code.
- Automated rendering tests for the `<Canvas>` tree. jsdom has no WebGL
  context, so `@react-three/fiber`'s `<Canvas>` cannot meaningfully mount
  in the existing Vitest/jsdom setup. This was raised explicitly and the
  user chose manual browser QA for the 3D layer over adding a WebGL
  mock/headless-GL test harness.

## Design

### New files

- `apps/client/src/three/gemColors.ts` — hex color constants mirroring
  `index.css`'s `--gem-*` CSS custom properties. Three.js materials take
  raw color values, not CSS variables, so this is a small, deliberately
  duplicated source of truth; a comment will point back to `index.css` so
  the two don't silently drift.
- `apps/client/src/three/CardMesh.tsx` — one card: a thin rounded box
  geometry, material = gem color (public) or a texture loaded from
  `cardArtworkUrl(card)` (private route), plus a `drei` `<Html>` overlay
  with the existing "구매 (`id`)" / "예약 (`id`)" buttons when it's the
  viewer's turn.
- `apps/client/src/three/TokenMesh.tsx` — one bank token: a cylinder in
  the matching gem color with a `drei` `<Html>` (or `<Text>`) count badge.
- `apps/client/src/three/BoardScene.tsx` — the `<Canvas>` wrapper: camera
  (angled top-down perspective), lighting (ambient + directional, tuned
  toward the purple/gold palette), and the layout loop that places
  `CardMesh`/`TokenMesh` instances from `GameState.board` / `GameState.tokens`.
- `apps/client/src/gameBoardLogic.ts` — pure functions extracted from
  `GameBoard.tsx`'s current inline logic (e.g. "is it my turn",
  "which cards can I act on", discard total computation) so they keep
  getting direct unit tests independent of how the board renders.

### Modified files

- `GameBoard.tsx` — replace the 2D bank/card-board JSX with
  `<BoardScene state={state} myTurn={myTurn} onPurchase={...}
  onReserve={...} cardArtworkUrl={cardArtworkUrl} />`. Nobles, player
  panels, token-selection checkboxes, and the discard form are untouched.
  Logic that moves to `gameBoardLogic.ts` is imported back in, not
  duplicated.
- `apps/client/package.json` — add `three`, `@react-three/fiber`,
  `@react-three/drei`.

### Testing

- `gameBoardLogic.ts` gets full TDD coverage (RED→GREEN), same rigor as
  every other module in this codebase.
- Nobles/player-panel/token-checkbox/discard-form tests in
  `GameBoard.test.tsx` that don't depend on the 3D canvas keep passing
  unmodified.
- Tests that currently assert on the 2D bank/card-board DOM (e.g.
  `getByText(/diamond: 4/)`, the purchase/reserve button presence checks
  tied to `<Canvas>`-rendered cards) are retired — rendering `GameBoard`
  in jsdom will no longer meaningfully exercise that part of the tree.
  Manual browser QA (take a screenshot, play through a purchase/reserve,
  confirm the right buttons appear for the current turn) replaces them for
  the 3D-rendered portion specifically.

## Follow-up (not scheduled)

If a WebGL headless-test setup is wanted later to restore some automated
coverage of the 3D layer, that's a separate, explicitly-opted-into
decision — not assumed here.
