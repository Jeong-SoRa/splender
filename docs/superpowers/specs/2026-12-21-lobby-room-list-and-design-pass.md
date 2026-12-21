# Lobby/room-list split + visual design pass

Date: 2026-12-21
Status: approved, not yet implemented

## Context

The client is currently unstyled (zero CSS anywhere). Before applying visual
design, the user asked to restructure the flow: separate a "lobby" page
(create a room, browse currently-open rooms) from the "play" page
(`GameBoard`), and move player-name entry to the point where a player
actually enters a room, remembering the name in `localStorage` so it isn't
re-typed on return visits.

This is a functional change (new server capability: listing open rooms),
not just a styling change, so it gets a REQ id per this project's blank-pm
preset rule ("요구사항은 REQ ID로 등록한 뒤 작업 시작").

## Scope

In scope:
- Server: list currently-open rooms, per namespace (public / `/private`).
- Client: player name persisted in `localStorage`, prompted only when
  entering a room (create, click-to-join from the list, or manual code
  entry) and only if not already stored.
- Client: split today's `RoomScreen` into `Lobby` (name + room list +
  create/join) and a trimmed `RoomScreen` (waiting room + `GameBoard`),
  wired together by a new `GameFlow` wrapper that also owns the existing
  "server might be asleep" connection-status banner.
- Visual design pass (board-game theme) applied to the public route only,
  once the structural split above is implemented and tested.

Out of scope (explicitly deferred, not part of this REQ):
- Any URL-based routing (`/room/:code`) — confirmed not needed; view
  switching stays in-memory, matching the existing `/poke` path-check
  pattern in `App.tsx`.
- Visual design pass on the private (`/poke`) route — tracked as a
  separate follow-up task (see Follow-up below), themed around Pokémon
  artwork instead of the public route's board-game theme, to be started
  only after the public route's design pass is complete.
- Queue-based auto-matching (`REQ-006`, unrelated mechanism — browsing a
  list and clicking in is a different feature from an auto-match queue).
- Preventing joins into an already-started room — this gap already exists
  today (`RoomManager.joinRoom` doesn't check `started`); the lobby will
  just disable the "입장" action for rooms shown as full/in-progress
  without fixing the deeper gap, since that's pre-existing and unrelated.

## Design

### Server (`apps/server/src/rooms.ts`, `socketServer.ts`)

- `RoomManager.listRooms(): Room[]` — returns a snapshot of all rooms
  currently held by that manager instance.
- New socket event `room:list` (ack-based): returns the current snapshot,
  used for the lobby's initial load.
- After `room:create`, `room:join`, and `room:start` succeed, broadcast
  `room:listUpdate` with the fresh snapshot to **every** socket connected
  to that namespace (not just members of the affected room), so lobby
  viewers see live updates.
- The public namespace and the `/private` namespace already use separate
  `RoomManager` instances, so this naturally keeps private rooms out of
  the public list and vice versa — no new isolation logic needed.

### Client

- `apps/client/src/playerName.ts` (new): `getStoredPlayerName()` /
  `setStoredPlayerName()` against `localStorage`, mirroring the existing
  pattern in `privateAccess.ts` (`getStoredPrivateToken` /
  `setStoredPrivateToken`).
- `roomClient.ts`: add `listRooms(): Promise<Room[]>` and
  `onRoomListUpdate(listener): () => void` (same "push current snapshot
  immediately, then push on change" shape as `onGameState`).
- `Lobby.tsx` (new): shows the room list (code, player count, waiting/
  in-progress status), a "방 만들기" button, and a manual code-entry
  field (kept per explicit decision). Before calling `createRoom` /
  `joinRoom`, if no name is stored yet, shows an inline name prompt; once
  provided it's saved via `playerName.ts` and reused silently afterward.
  Calls `onRoomReady(room, playerId)` when a room is successfully entered.
- `RoomScreen.tsx` (trimmed): drops the name/code inputs and
  `createRoom`/`joinRoom` calls (moved into `Lobby`). Keeps: room code
  display, player list, "게임 시작" button, and `GameBoard` once
  `started`. Takes `room`, `myPlayerId`, `roomClient`, `cardArtworkUrl`
  as props instead of owning that state itself.
- `GameFlow.tsx` (new): owns the connection-status banner (today's
  "서버를 깨우는 중" notice) and the `room`/`myPlayerId` state that used
  to live in `RoomScreen`. Renders `<Lobby>` until a room exists, then
  `<RoomScreen>`. `App.tsx` and `PrivatePage.tsx` swap their existing
  `<RoomScreen roomClient={...} .../>` for `<GameFlow roomClient={...}
  .../>` — a one-line change at each call site.

### Visual design (public route only, after the structural split lands)

Board-game theme, as presented and approved earlier in this conversation:
- Palette keyed off the five Splendor gem colors + gold, dark felt-green
  page background, cream/parchment panels for cards and UI chrome, gold
  accents on buttons/borders.
- `Lobby`: centered panel, "Splender" title, name prompt (when shown),
  room list as card-style rows (code, N/4 players, status badge),
  "방 만들기" button and code-entry field styled consistently.
- `RoomScreen` waiting view: room code + player list as a roster card,
  host badge, "게임 시작" button in the shared button style.
- `GameBoard`: gem-colored circular token chips, bonus-color-bordered
  card panels for the three board levels, gold-bordered noble tiles,
  per-player panels with a gold highlight on the current turn.
- Implementation: a single global stylesheet
  `apps/client/src/index.css` (CSS variables for the palette + reset +
  shared button/input/card classes), imported once from `main.tsx`. No
  new dependency. Markup structure (labels, roles, visible text) stays
  unchanged so existing RTL queries keep working.

### Testing

New server/client behavior gets TDD coverage (RED→GREEN), matching every
prior REQ in this repo:
- `RoomManager.listRooms()` unit tests.
- `socketServer.ts`: `room:list` ack and `room:listUpdate` broadcast
  (including that public/private stay isolated).
- `playerName.ts` unit tests (mirrors `privateAccess.ts` test shape).
- `Lobby.tsx`: name prompt shown only when no stored name, room list
  rendering, create/join wiring, code-entry fallback.
- `RoomScreen.tsx`: existing tests updated for the trimmed props-driven
  shape (no more internal name/code input assertions there — those move
  to `Lobby.test.tsx`).
- `GameFlow.tsx`: Lobby↔RoomScreen switch, connection banner still shows
  at the right times (reuses today's `RoomScreen` connection-banner tests,
  relocated).

The visual design pass itself is non-behavioral (className/CSS only) and
gets no new tests — `verify.sh` (lint+test+build) is run after to confirm
no regressions, same as the earlier CSS-adjacent work this session.

## Follow-up (tracked, not started now)

Once the public-route design pass above is done, a separate follow-up
task applies visual design to the private (`/poke`) route, themed around
the existing Pokémon artwork integration (`pokemonArt.ts`) rather than the
public route's board-game theme. Not scheduled yet; recorded here per the
user's explicit request to keep it from being lost.
