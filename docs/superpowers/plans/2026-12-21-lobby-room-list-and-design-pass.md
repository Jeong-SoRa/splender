# Lobby/room-list split + board-game design pass Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Split the public/private game screens into a Lobby (open-room list, create, join-by-code, remembered name) and a Play flow (waiting room + `GameBoard`), then apply a board-game visual theme to the public route only.

**Architecture:** Server gains `RoomManager.listRooms()` plus a `room:list` ack and a `room:listUpdate` namespace-wide broadcast fired after create/join/start. Client gains a `playerName.ts` localStorage helper and two new `roomClient.ts` methods, a new `Lobby` component (name + room list + create/join), a new `GameFlow` wrapper (owns the Lobby↔RoomScreen switch and the existing cold-start connection banner), and a trimmed, purely props-driven `RoomScreen` (waiting room + `GameBoard`). `App.tsx`/`PrivatePage.tsx` swap their `<RoomScreen>` for `<GameFlow>`. A final task adds one global stylesheet and className hooks (no markup/text changes) for the public route only.

**Tech Stack:** TypeScript, React 19, Vite, socket.io / socket.io-client, Vitest + Testing Library. No new dependencies.

## Global Constraints

- Markup structure, accessible roles, labels, and visible text used by existing RTL queries (`getByLabelText`, `getByRole`, `getByText`) must not change unless a task explicitly says so — other components/tests depend on them.
- Every `RoomClient` mock object in test files must implement the full interface (TypeScript structural typing requires every method, even ones the test under file doesn't exercise) — adding a method to the interface means patching every existing mock factory in the same task.
- `roomClient.ts`'s real socket wiring has no dedicated unit tests anywhere in this codebase (verified: no `roomClient.test.ts` exists for any of its existing methods) — new methods there follow that same convention; their behavior is exercised indirectly through component tests with a hand-built `RoomClient` mock.
- Run `bash verify.sh` (lint + test + build) at the end of every task, not just the step-local test command, since TypeScript interface changes can break compilation in files the task didn't directly touch.
- Private (`/poke`) route gets the same functional behavior (room list, name persistence) as the public route in every task below; only the final visual styling task (Task 9) is public-route-only, per explicit decision.

---

### Task 1: `RoomManager.listRooms()`

**Files:**
- Modify: `apps/server/src/rooms.ts`
- Test: `apps/server/src/__tests__/rooms.test.ts`

**Interfaces:**
- Produces: `RoomManager.listRooms(): Room[]` — snapshot of every room currently held by that manager instance, in the same `Room` shape (`code`, `hostId`, `players`, `started`) already returned by `createRoom`/`joinRoom`/`getRoom`.

- [ ] **Step 1: Write the failing tests**

Add to the end of `apps/server/src/__tests__/rooms.test.ts` (inside the existing `describe('RoomManager', ...)` block, right before the closing `});`):

```ts
  it('listRooms returns every room created on this manager', () => {
    const manager = new RoomManager();
    const first = manager.createRoom('호스트1');
    const second = manager.createRoom('호스트2');

    const rooms = manager.listRooms();

    expect(rooms.map((r) => r.code).sort()).toEqual([first.code, second.code].sort());
  });

  it('listRooms on one manager instance never sees rooms from another instance', () => {
    const managerA = new RoomManager();
    const managerB = new RoomManager();
    managerA.createRoom('공개방 호스트');

    expect(managerA.listRooms()).toHaveLength(1);
    expect(managerB.listRooms()).toHaveLength(0);
  });
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd apps/server && npx vitest run src/__tests__/rooms.test.ts`
Expected: FAIL with `TypeError: manager.listRooms is not a function`

- [ ] **Step 3: Implement `listRooms()`**

In `apps/server/src/rooms.ts`, add the method to the `RoomManager` class, right after `getRoom`:

```ts
  getRoom(code: string): Room {
    return this.toRoom(this.getRoomOrThrow(code));
  }

  listRooms(): Room[] {
    return [...this.rooms.values()].map((room) => this.toRoom(room));
  }
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd apps/server && npx vitest run src/__tests__/rooms.test.ts`
Expected: PASS (10 tests — 8 existing + 2 new)

- [ ] **Step 5: Commit**

```bash
git add apps/server/src/rooms.ts apps/server/src/__tests__/rooms.test.ts
git commit -m "Add RoomManager.listRooms() for the open-rooms lobby"
```

---

### Task 2: `room:list` ack + `room:listUpdate` broadcast

**Files:**
- Modify: `apps/server/src/socketServer.ts`
- Test: `apps/server/src/__tests__/socketServer.test.ts`

**Interfaces:**
- Consumes: `RoomManager.listRooms(): Room[]` (Task 1).
- Produces: socket event `room:list` (client emits `{}`, server acks `Room[]`); socket event `room:listUpdate` (server broadcasts `Room[]` to every connected socket on that `io`/`Namespace`, fired after `room:create`, `room:join`, and `room:start` succeed).

- [ ] **Step 1: Write the failing tests**

Add to `apps/server/src/__tests__/socketServer.test.ts`, right after the existing `'issues a shareable room code when the host creates a room'` test (inside the same `describe('room socket handlers', ...)` block):

```ts
  it('returns the current room list on request', async () => {
    const host = connect();
    await new Promise((resolve) => host.emit('room:create', { hostName: '호스트' }, resolve));

    const rooms = await new Promise<Array<{ code: string }>>((resolve) =>
      host.emit('room:list', {}, resolve),
    );

    expect(rooms).toHaveLength(1);
  });

  it('broadcasts the updated room list to everyone when a room is created', async () => {
    const host = connect();
    const listUpdate = new Promise<Array<{ code: string }>>((resolve) =>
      host.once('room:listUpdate', resolve),
    );

    await new Promise((resolve) => host.emit('room:create', { hostName: '호스트' }, resolve));

    const rooms = await listUpdate;
    expect(rooms).toHaveLength(1);
  });

  it('broadcasts the updated room list to everyone when a second player joins', async () => {
    const host = connect();
    const guest = connect();
    const created = await new Promise<{ code: string }>((resolve) =>
      host.emit('room:create', { hostName: '호스트' }, resolve),
    );

    const listUpdate = new Promise<Array<{ code: string; players: unknown[] }>>((resolve) =>
      host.once('room:listUpdate', resolve),
    );
    guest.emit('room:join', { code: created.code, playerName: '참가자' }, () => undefined);

    const rooms = await listUpdate;
    expect(rooms[0]?.players).toHaveLength(2);
  });
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd apps/server && npx vitest run src/__tests__/socketServer.test.ts`
Expected: the three new tests time out / fail — `room:list` and `room:listUpdate` don't exist yet.

- [ ] **Step 3: Implement the broadcast and the ack handler**

In `apps/server/src/socketServer.ts`, add a helper right after the `toErrorCode` function and before `export function attachRoomHandlers`:

```ts
function toErrorCode(error: unknown): string {
  for (const [ErrorClass, code] of ERROR_CODES) {
    if (error instanceof ErrorClass) {
      return code;
    }
  }
  throw error;
}

export function attachRoomHandlers(
  io: Server | Namespace,
  roomManager: RoomManager,
  gameManager: GameManager,
  reconnectRegistry: ReconnectRegistry,
): void {
  function broadcastRoomList(): void {
    io.emit('room:listUpdate', roomManager.listRooms());
  }

  io.on('connection', (socket) => {
```

(This replaces the existing `export function attachRoomHandlers(...) { io.on('connection', (socket) => {` opening — the body that follows is unchanged.)

Then update the three existing handlers to call it. First, `room:create`:

```ts
    socket.on('room:create', (payload: CreateRoomPayload, ack: (room: unknown) => void) => {
      const room = roomManager.createRoom(payload.hostName);
      const playerId = room.players[0].id;
      socket.data.playerId = playerId;
      socket.data.roomCode = room.code;
      void socket.join(room.code);
      const reconnectToken = reconnectRegistry.issueToken(room.code, playerId);
      ack({ ...room, playerId, reconnectToken });
      io.to(room.code).emit('room:update', room);
      broadcastRoomList();
    });
```

Then `room:join`:

```ts
    socket.on('room:join', (payload: JoinRoomPayload, ack: (result: unknown) => void) => {
      try {
        const room = roomManager.joinRoom(payload.code, payload.playerName);
        const joinedPlayer = room.players[room.players.length - 1];
        socket.data.playerId = joinedPlayer.id;
        socket.data.roomCode = room.code;
        void socket.join(room.code);
        const reconnectToken = reconnectRegistry.issueToken(room.code, joinedPlayer.id);
        ack({ ...room, playerId: joinedPlayer.id, reconnectToken });
        io.to(room.code).emit('room:update', room);
        broadcastRoomList();
      } catch (error) {
        ack({ error: toErrorCode(error) });
      }
    });
```

Then `room:start`:

```ts
    socket.on('room:start', (payload: StartGamePayload, ack: (result: unknown) => void) => {
      try {
        const room = roomManager.startGame(payload.code);
        const gameState = gameManager.startGame(room.code, room.players);
        ack(room);
        io.to(room.code).emit('room:update', room);
        io.to(room.code).emit('game:state', gameState);
        broadcastRoomList();
      } catch (error) {
        ack({ error: toErrorCode(error) });
      }
    });
```

Finally, add the new ack-based handler right after `room:start` and before `function boundIdentity()`:

```ts
    socket.on('room:list', (_payload: unknown, ack: (rooms: unknown) => void) => {
      ack(roomManager.listRooms());
    });

    function boundIdentity(): { playerId: string; roomCode: string } | null {
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd apps/server && npx vitest run src/__tests__/socketServer.test.ts`
Expected: PASS (all tests, existing + 3 new)

- [ ] **Step 5: Run the full server suite and verify no regressions**

Run: `cd apps/server && npx vitest run`
Expected: PASS (99 tests — 96 existing + 3 new)

- [ ] **Step 6: Commit**

```bash
git add apps/server/src/socketServer.ts apps/server/src/__tests__/socketServer.test.ts
git commit -m "Broadcast the open-room list on create/join/start"
```

---

### Task 3: `playerName.ts` localStorage helper

**Files:**
- Create: `apps/client/src/playerName.ts`
- Test: `apps/client/src/__tests__/playerName.test.ts`

**Interfaces:**
- Produces: `getStoredPlayerName(): string | null`, `setStoredPlayerName(name: string): void`, `PLAYER_NAME_STORAGE_KEY: string`.

- [ ] **Step 1: Write the failing test**

Create `apps/client/src/__tests__/playerName.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest';
import { PLAYER_NAME_STORAGE_KEY, getStoredPlayerName, setStoredPlayerName } from '../playerName';

describe('playerName', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('returns null when no name has been stored yet', () => {
    expect(getStoredPlayerName()).toBeNull();
  });

  it('stores and retrieves the player name via localStorage', () => {
    setStoredPlayerName('호스트');

    expect(getStoredPlayerName()).toBe('호스트');
    expect(window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY)).toBe('호스트');
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd apps/client && npx vitest run src/__tests__/playerName.test.ts`
Expected: FAIL — `Cannot find module '../playerName'`

- [ ] **Step 3: Implement `playerName.ts`**

Create `apps/client/src/playerName.ts`:

```ts
export const PLAYER_NAME_STORAGE_KEY = 'splender:playerName';

export function getStoredPlayerName(): string | null {
  return window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY);
}

export function setStoredPlayerName(name: string): void {
  window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, name);
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd apps/client && npx vitest run src/__tests__/playerName.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 5: Commit**

```bash
git add apps/client/src/playerName.ts apps/client/src/__tests__/playerName.test.ts
git commit -m "Add localStorage-backed player name storage"
```

---

### Task 4: `roomClient.ts` — `listRooms()` + `onRoomListUpdate()`

**Files:**
- Modify: `apps/client/src/roomClient.ts`
- Modify: `apps/client/src/__tests__/GameBoard.test.tsx` (mock factory — add stub for the new interface methods)
- Modify: `apps/client/src/__tests__/PrivatePage.test.tsx` (mock factory — same)
- Modify: `apps/client/src/__tests__/RoomScreen.test.tsx` (mock factory — same; this file is fully rewritten in Task 5, this is a minimal patch to keep the build green in the meantime)

**Interfaces:**
- Consumes: server events `room:list` (ack) and `room:listUpdate` (broadcast) from Task 2.
- Produces: `RoomClient.listRooms(): Promise<Room[]>`, `RoomClient.onRoomListUpdate(listener: (rooms: Room[]) => void): () => void` (pushes the current snapshot immediately on subscribe, same shape as the existing `onGameState`).

- [ ] **Step 1: Add the methods to the `RoomClient` interface**

In `apps/client/src/roomClient.ts`, update the interface:

```ts
export interface RoomClient {
  createRoom(hostName: string): Promise<Room>;
  joinRoom(code: string, playerName: string): Promise<Room>;
  rejoinRoom(code: string): Promise<RejoinResult | null>;
  startGame(code: string): Promise<Room>;
  onRoomUpdate(listener: (room: Room) => void): () => void;
  onGameState(listener: (state: GameState) => void): () => void;
  onConnectionStatus(listener: (status: ConnectionStatus) => void): () => void;
  listRooms(): Promise<Room[]>;
  onRoomListUpdate(listener: (rooms: Room[]) => void): () => void;
  takeTokens(colors: string[]): Promise<void>;
  discardTokens(discard: Record<string, number>): Promise<void>;
  purchaseCard(cardId: string): Promise<void>;
  reserveBoardCard(cardId: string): Promise<void>;
  reserveFromDeck(level: 1 | 2 | 3): Promise<void>;
  chooseNoble(nobleId: string): Promise<void>;
}
```

- [ ] **Step 2: Implement them in `createSocketRoomClient`**

Add state and a shared fetch helper right after the existing `connectionStatusListeners` declaration:

```ts
  let connectionStatus: ConnectionStatus = socket.connected ? 'connected' : 'connecting';
  const connectionStatusListeners = new Set<(status: ConnectionStatus) => void>();
  let lastRoomList: Room[] = [];

  function fetchRoomList(): Promise<Room[]> {
    return new Promise((resolve) => {
      socket.emit('room:list', {}, (rooms: Room[]) => {
        lastRoomList = rooms;
        resolve(rooms);
      });
    });
  }
```

Add a listener that keeps `lastRoomList` fresh from broadcasts, right after the existing `socket.on('disconnect', ...)` block:

```ts
  socket.on('disconnect', () => {
    setConnectionStatus('reconnecting');
  });

  socket.on('room:listUpdate', (rooms: Room[]) => {
    lastRoomList = rooms;
  });
```

Add the two methods to the returned object, right after `onConnectionStatus`:

```ts
    onConnectionStatus(listener: (status: ConnectionStatus) => void): () => void {
      listener(connectionStatus);
      connectionStatusListeners.add(listener);
      return () => {
        connectionStatusListeners.delete(listener);
      };
    },
    listRooms(): Promise<Room[]> {
      return fetchRoomList();
    },
    onRoomListUpdate(listener: (rooms: Room[]) => void): () => void {
      socket.on('room:listUpdate', listener);
      listener(lastRoomList);
      void fetchRoomList().then(listener);
      return () => {
        socket.off('room:listUpdate', listener);
      };
    },
```

- [ ] **Step 3: Patch the three existing mock factories so the build stays green**

In `apps/client/src/__tests__/GameBoard.test.tsx`, inside `makeGameClient`, add right after the existing `onConnectionStatus` stub:

```ts
    onConnectionStatus: vi.fn((listener) => {
      listener('connected');
      return () => undefined;
    }),
    listRooms: vi.fn().mockResolvedValue([]),
    onRoomListUpdate: vi.fn().mockReturnValue(() => undefined),
```

In `apps/client/src/__tests__/PrivatePage.test.tsx`, inside `makeRoomClient`, add right after the existing `onConnectionStatus` stub:

```ts
    onConnectionStatus: vi.fn((listener: (status: 'connecting' | 'connected' | 'reconnecting') => void) => {
      listener('connected');
      return () => undefined;
    }),
    listRooms: vi.fn().mockResolvedValue([]),
    onRoomListUpdate: vi.fn().mockReturnValue(() => undefined),
```

In `apps/client/src/__tests__/RoomScreen.test.tsx`, inside `makeRoomClient`, add the same two lines right after its existing `onConnectionStatus` stub.

- [ ] **Step 4: Run the full client suite and verify no regressions**

Run: `cd apps/client && npx vitest run`
Expected: PASS (35 tests — 33 existing + 2 new from Task 3)

- [ ] **Step 5: Run the full build to confirm type correctness**

Run: `bash verify.sh`
Expected: `[verify] OK` (this file has no dedicated unit test of its own — consistent with every other method on `roomClient.ts` — correctness is confirmed by the build's type check plus the component tests in Tasks 6-7 that exercise it through a mock.)

- [ ] **Step 6: Commit**

```bash
git add apps/client/src/roomClient.ts apps/client/src/__tests__/GameBoard.test.tsx apps/client/src/__tests__/PrivatePage.test.tsx apps/client/src/__tests__/RoomScreen.test.tsx
git commit -m "Add roomClient.listRooms()/onRoomListUpdate()"
```

---

### Task 5: Trim `RoomScreen` to a props-driven waiting-room + play view

**Files:**
- Modify: `apps/client/src/RoomScreen.tsx`
- Modify: `apps/client/src/__tests__/RoomScreen.test.tsx` (full rewrite)

**Interfaces:**
- Consumes: `RoomClient` (Task 4's shape), `Room`, `GameCard` from `roomClient.ts`.
- Produces: `RoomScreen` now takes `{ roomClient, room, myPlayerId, cardArtworkUrl? }` instead of owning `name`/`code`/`room`/`myPlayerId` state itself. No more `onRoomUpdate`/`onConnectionStatus` subscriptions here — those move to `GameFlow` (Task 7), which will pass a fresh `room` prop down on every update.

- [ ] **Step 1: Write the failing tests (full replacement)**

Replace the entire contents of `apps/client/src/__tests__/RoomScreen.test.tsx`:

```tsx
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import RoomScreen from '../RoomScreen';
import type { Room, RoomClient } from '../roomClient';

function makeRoomClient(overrides: Partial<RoomClient> = {}): RoomClient {
  return {
    createRoom: vi.fn(),
    joinRoom: vi.fn(),
    rejoinRoom: vi.fn().mockResolvedValue(null),
    startGame: vi.fn(),
    onRoomUpdate: vi.fn().mockReturnValue(() => undefined),
    onGameState: vi.fn().mockReturnValue(() => undefined),
    onConnectionStatus: vi.fn((listener) => {
      listener('connected');
      return () => undefined;
    }),
    listRooms: vi.fn().mockResolvedValue([]),
    onRoomListUpdate: vi.fn().mockReturnValue(() => undefined),
    takeTokens: vi.fn(),
    discardTokens: vi.fn(),
    purchaseCard: vi.fn(),
    reserveBoardCard: vi.fn(),
    reserveFromDeck: vi.fn(),
    chooseNoble: vi.fn(),
    ...overrides,
  };
}

function makeRoom(overrides: Partial<Room> = {}): Room {
  return {
    code: 'AB12',
    hostId: 'p1',
    players: [{ id: 'p1', name: '호스트' }],
    started: false,
    ...overrides,
  };
}

describe('RoomScreen', () => {
  it('shows the room code and player list, with a start button before the game starts', () => {
    const roomClient = makeRoomClient();

    render(<RoomScreen roomClient={roomClient} room={makeRoom()} myPlayerId="p1" />);

    expect(screen.getByText('AB12')).toBeInTheDocument();
    expect(screen.getByText('호스트')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '게임 시작' })).toBeInTheDocument();
  });

  it('calls startGame with the room code when the start button is clicked', async () => {
    const user = userEvent.setup();
    const roomClient = makeRoomClient({ startGame: vi.fn().mockResolvedValue(makeRoom({ started: true })) });

    render(<RoomScreen roomClient={roomClient} room={makeRoom()} myPlayerId="p1" />);
    await user.click(screen.getByRole('button', { name: '게임 시작' }));

    expect(roomClient.startGame).toHaveBeenCalledWith('AB12');
  });

  it('shows an error when starting the game without enough players', async () => {
    const user = userEvent.setup();
    const roomClient = makeRoomClient({
      startGame: vi.fn().mockRejectedValue(new Error('NOT_ENOUGH_PLAYERS')),
    });

    render(<RoomScreen roomClient={roomClient} room={makeRoom()} myPlayerId="p1" />);
    await user.click(screen.getByRole('button', { name: '게임 시작' }));

    await waitFor(() =>
      expect(screen.getByText('최소 2명이 있어야 게임을 시작할 수 있습니다.')).toBeInTheDocument(),
    );
  });

  it('shows GameBoard once the room has started', () => {
    const roomClient = makeRoomClient();

    render(
      <RoomScreen roomClient={roomClient} room={makeRoom({ started: true })} myPlayerId="p1" />,
    );

    expect(screen.getByText('게임 상태를 불러오는 중...')).toBeInTheDocument();
  });

  it('forwards a cardArtworkUrl resolver down to the game board', async () => {
    const gameState = {
      players: [{ id: 'p1', name: '호스트', tokens: {}, reserved: [], purchased: [], nobles: [] }],
      tokens: {},
      board: {
        1: [
          { id: 'L1-diamond-1', level: 1, bonus: 'diamond', points: 0, cost: {} },
          null,
          null,
          null,
        ],
        2: [null, null, null, null],
        3: [null, null, null, null],
      },
      decks: { 1: [], 2: [], 3: [] },
      nobles: [],
      currentPlayerIndex: 0,
      finalRoundTriggeredBy: null,
      winnerId: null,
      status: 'in_progress' as const,
      pendingDiscard: null,
    };
    const roomClient = makeRoomClient({
      onGameState: vi.fn((listener) => {
        listener(gameState);
        return () => undefined;
      }),
    });
    const cardArtworkUrl = vi.fn().mockReturnValue('https://example.com/pikachu.png');

    render(
      <RoomScreen
        roomClient={roomClient}
        room={makeRoom({ started: true })}
        myPlayerId="p1"
        cardArtworkUrl={cardArtworkUrl}
      />,
    );

    await waitFor(() =>
      expect(screen.getByRole('img', { name: 'L1-diamond-1' })).toBeInTheDocument(),
    );
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd apps/client && npx vitest run src/__tests__/RoomScreen.test.tsx`
Expected: FAIL — `RoomScreen` doesn't accept `room`/`myPlayerId` props yet (TypeScript error) and still renders name/code inputs.

- [ ] **Step 3: Rewrite `RoomScreen.tsx`**

Replace the entire contents of `apps/client/src/RoomScreen.tsx`:

```tsx
import { useState } from 'react';
import GameBoard from './GameBoard';
import type { GameCard, Room, RoomClient } from './roomClient';

interface RoomScreenProps {
  roomClient: RoomClient;
  room: Room;
  myPlayerId: string;
  cardArtworkUrl?: (card: GameCard) => string;
}

function RoomScreen({ roomClient, room, myPlayerId, cardArtworkUrl }: RoomScreenProps) {
  const [error, setError] = useState<string | null>(null);

  async function handleStartGame(): Promise<void> {
    setError(null);
    try {
      await roomClient.startGame(room.code);
    } catch {
      setError('최소 2명이 있어야 게임을 시작할 수 있습니다.');
    }
  }

  return (
    <div>
      <p>{room.code}</p>
      <ul>
        {room.players.map((player) => (
          <li key={player.id}>{player.name}</li>
        ))}
      </ul>
      {room.started ? (
        <GameBoard gameClient={roomClient} myPlayerId={myPlayerId} cardArtworkUrl={cardArtworkUrl} />
      ) : (
        <button type="button" onClick={handleStartGame}>
          게임 시작
        </button>
      )}
      {error && <p>{error}</p>}
    </div>
  );
}

export default RoomScreen;
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd apps/client && npx vitest run src/__tests__/RoomScreen.test.tsx`
Expected: PASS (5 tests)

- [ ] **Step 5: Commit**

```bash
git add apps/client/src/RoomScreen.tsx apps/client/src/__tests__/RoomScreen.test.tsx
git commit -m "Trim RoomScreen to a props-driven waiting-room + play view"
```

---

### Task 6: `Lobby.tsx` — name capture, room list, create/join

**Files:**
- Create: `apps/client/src/Lobby.tsx`
- Test: `apps/client/src/__tests__/Lobby.test.tsx`

**Interfaces:**
- Consumes: `RoomClient` (Task 4), `getStoredPlayerName`/`setStoredPlayerName` (Task 3).
- Produces: `Lobby({ roomClient, onRoomReady }: { roomClient: RoomClient; onRoomReady: (room: Room, myPlayerId: string) => void })`.

- [ ] **Step 1: Write the failing tests**

Create `apps/client/src/__tests__/Lobby.test.tsx`:

```tsx
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Lobby from '../Lobby';
import { PLAYER_NAME_STORAGE_KEY } from '../playerName';
import type { Room, RoomClient } from '../roomClient';

function makeRoomClient(overrides: Partial<RoomClient> = {}): RoomClient {
  return {
    createRoom: vi.fn(),
    joinRoom: vi.fn(),
    rejoinRoom: vi.fn().mockResolvedValue(null),
    startGame: vi.fn(),
    onRoomUpdate: vi.fn().mockReturnValue(() => undefined),
    onGameState: vi.fn().mockReturnValue(() => undefined),
    onConnectionStatus: vi.fn((listener) => {
      listener('connected');
      return () => undefined;
    }),
    listRooms: vi.fn().mockResolvedValue([]),
    onRoomListUpdate: vi.fn().mockReturnValue(() => undefined),
    takeTokens: vi.fn(),
    discardTokens: vi.fn(),
    purchaseCard: vi.fn(),
    reserveBoardCard: vi.fn(),
    reserveFromDeck: vi.fn(),
    chooseNoble: vi.fn(),
    ...overrides,
  };
}

describe('Lobby', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('shows the name input when no name is stored yet', () => {
    render(<Lobby roomClient={makeRoomClient()} onRoomReady={vi.fn()} />);

    expect(screen.getByLabelText('내 이름')).toBeInTheDocument();
  });

  it('does not show the name input when a name is already stored', () => {
    window.localStorage.setItem(PLAYER_NAME_STORAGE_KEY, '호스트');

    render(<Lobby roomClient={makeRoomClient()} onRoomReady={vi.fn()} />);

    expect(screen.queryByLabelText('내 이름')).not.toBeInTheDocument();
  });

  it('creates a room with the typed name, saves it, and hands off the result', async () => {
    const user = userEvent.setup();
    const onRoomReady = vi.fn();
    const createdRoom: Room = {
      code: 'AB12',
      hostId: 'p1',
      players: [{ id: 'p1', name: '호스트' }],
      started: false,
    };
    const roomClient = makeRoomClient({ createRoom: vi.fn().mockResolvedValue(createdRoom) });

    render(<Lobby roomClient={roomClient} onRoomReady={onRoomReady} />);
    await user.type(screen.getByLabelText('내 이름'), '호스트');
    await user.click(screen.getByRole('button', { name: '방 만들기' }));

    await waitFor(() => expect(onRoomReady).toHaveBeenCalledWith(createdRoom, 'p1'));
    expect(roomClient.createRoom).toHaveBeenCalledWith('호스트');
    expect(window.localStorage.getItem(PLAYER_NAME_STORAGE_KEY)).toBe('호스트');
  });

  it('tries to resume a saved session before treating a room code as a new join', async () => {
    const user = userEvent.setup();
    const onRoomReady = vi.fn();
    const resumedRoom: Room = {
      code: 'AB12',
      hostId: 'p1',
      players: [
        { id: 'p1', name: '호스트' },
        { id: 'p2', name: '참가자' },
      ],
      started: true,
    };
    const roomClient = makeRoomClient({
      rejoinRoom: vi.fn().mockResolvedValue({ room: resumedRoom, playerId: 'p2' }),
    });

    render(<Lobby roomClient={roomClient} onRoomReady={onRoomReady} />);
    await user.type(screen.getByLabelText('방 코드'), 'AB12');
    await user.click(screen.getByRole('button', { name: '입장하기' }));

    await waitFor(() => expect(onRoomReady).toHaveBeenCalledWith(resumedRoom, 'p2'));
    expect(roomClient.joinRoom).not.toHaveBeenCalled();
  });

  it('joins an existing room by code and hands off the result', async () => {
    const user = userEvent.setup();
    const onRoomReady = vi.fn();
    const joinedRoom: Room = {
      code: 'AB12',
      hostId: 'p1',
      players: [
        { id: 'p1', name: '호스트' },
        { id: 'p2', name: '참가자' },
      ],
      started: false,
    };
    const roomClient = makeRoomClient({ joinRoom: vi.fn().mockResolvedValue(joinedRoom) });

    render(<Lobby roomClient={roomClient} onRoomReady={onRoomReady} />);
    await user.type(screen.getByLabelText('내 이름'), '참가자');
    await user.type(screen.getByLabelText('방 코드'), 'AB12');
    await user.click(screen.getByRole('button', { name: '입장하기' }));

    await waitFor(() => expect(onRoomReady).toHaveBeenCalledWith(joinedRoom, 'p2'));
    expect(roomClient.joinRoom).toHaveBeenCalledWith('AB12', '참가자');
  });

  it('shows an error message when the room code does not exist', async () => {
    const user = userEvent.setup();
    const roomClient = makeRoomClient({
      joinRoom: vi.fn().mockRejectedValue(new Error('ROOM_NOT_FOUND')),
    });

    render(<Lobby roomClient={roomClient} onRoomReady={vi.fn()} />);
    await user.type(screen.getByLabelText('내 이름'), '참가자');
    await user.type(screen.getByLabelText('방 코드'), 'ZZZZ');
    await user.click(screen.getByRole('button', { name: '입장하기' }));

    await waitFor(() =>
      expect(screen.getByText('존재하지 않는 방 코드입니다.')).toBeInTheDocument(),
    );
  });

  it('shows the open room list and only offers to join joinable rooms', async () => {
    const user = userEvent.setup();
    const onRoomReady = vi.fn();
    const openRoom: Room = {
      code: 'OPEN',
      hostId: 'p1',
      players: [{ id: 'p1', name: '호스트' }],
      started: false,
    };
    const fullRoom: Room = {
      code: 'FULL',
      hostId: 'p2',
      players: [
        { id: 'p2', name: 'A' },
        { id: 'p3', name: 'B' },
        { id: 'p4', name: 'C' },
        { id: 'p5', name: 'D' },
      ],
      started: false,
    };
    const startedRoom: Room = {
      code: 'GOGO',
      hostId: 'p6',
      players: [{ id: 'p6', name: 'E' }],
      started: true,
    };
    const roomClient = makeRoomClient({
      onRoomListUpdate: vi.fn((listener) => {
        listener([openRoom, fullRoom, startedRoom]);
        return () => undefined;
      }),
      joinRoom: vi.fn().mockResolvedValue({ ...openRoom, players: [...openRoom.players, { id: 'p9', name: '참가자' }] }),
    });

    render(<Lobby roomClient={roomClient} onRoomReady={onRoomReady} />);
    await user.type(screen.getByLabelText('내 이름'), '참가자');

    expect(screen.getByText(/OPEN/)).toBeInTheDocument();
    expect(screen.getByText(/FULL/)).toBeInTheDocument();
    expect(screen.getByText(/GOGO/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: '입장' })).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: '입장' }));

    expect(roomClient.joinRoom).toHaveBeenCalledWith('OPEN', '참가자');
    await waitFor(() => expect(onRoomReady).toHaveBeenCalled());
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd apps/client && npx vitest run src/__tests__/Lobby.test.tsx`
Expected: FAIL — `Cannot find module '../Lobby'`

- [ ] **Step 3: Implement `Lobby.tsx`**

Create `apps/client/src/Lobby.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { getStoredPlayerName, setStoredPlayerName } from './playerName';
import type { Room, RoomClient } from './roomClient';

interface LobbyProps {
  roomClient: RoomClient;
  onRoomReady: (room: Room, myPlayerId: string) => void;
}

function roomStatusLabel(room: Room): string {
  return room.started ? '진행중' : '대기중';
}

function isJoinable(room: Room): boolean {
  return !room.started && room.players.length < 4;
}

function Lobby({ roomClient, onRoomReady }: LobbyProps) {
  const [name, setName] = useState(() => getStoredPlayerName() ?? '');
  const [nameIsStored, setNameIsStored] = useState(() => getStoredPlayerName() !== null);
  const [code, setCode] = useState('');
  const [rooms, setRooms] = useState<Room[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => roomClient.onRoomListUpdate(setRooms), [roomClient]);

  async function handleCreateRoom(): Promise<void> {
    setError(null);
    setStoredPlayerName(name);
    setNameIsStored(true);
    const created = await roomClient.createRoom(name);
    onRoomReady(created, created.players[0].id);
  }

  async function handleJoinRoom(targetCode: string): Promise<void> {
    setError(null);
    try {
      const resumed = await roomClient.rejoinRoom(targetCode);
      if (resumed) {
        onRoomReady(resumed.room, resumed.playerId);
        return;
      }

      setStoredPlayerName(name);
      setNameIsStored(true);
      const joined = await roomClient.joinRoom(targetCode, name);
      onRoomReady(joined, joined.players[joined.players.length - 1].id);
    } catch {
      setError('존재하지 않는 방 코드입니다.');
    }
  }

  return (
    <div>
      {!nameIsStored && (
        <>
          <label htmlFor="player-name">내 이름</label>
          <input id="player-name" value={name} onChange={(e) => setName(e.target.value)} />
        </>
      )}

      <label htmlFor="room-code">방 코드</label>
      <input id="room-code" value={code} onChange={(e) => setCode(e.target.value)} />

      <button type="button" onClick={handleCreateRoom}>
        방 만들기
      </button>
      <button type="button" onClick={() => handleJoinRoom(code)}>
        입장하기
      </button>

      {error && <p>{error}</p>}

      <ul>
        {rooms.map((room) => (
          <li key={room.code}>
            {room.code} ({room.players.length}/4명, {roomStatusLabel(room)})
            {isJoinable(room) && (
              <button type="button" onClick={() => handleJoinRoom(room.code)}>
                입장
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default Lobby;
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd apps/client && npx vitest run src/__tests__/Lobby.test.tsx`
Expected: PASS (8 tests)

- [ ] **Step 5: Commit**

```bash
git add apps/client/src/Lobby.tsx apps/client/src/__tests__/Lobby.test.tsx
git commit -m "Add Lobby: open-room list, create/join, remembered name"
```

---

### Task 7: `GameFlow.tsx` — Lobby↔RoomScreen switch + connection banner

**Files:**
- Create: `apps/client/src/GameFlow.tsx`
- Test: `apps/client/src/__tests__/GameFlow.test.tsx`

**Interfaces:**
- Consumes: `Lobby` (Task 6), `RoomScreen` (Task 5), `RoomClient.onRoomUpdate`/`onConnectionStatus` (existing).
- Produces: `GameFlow({ roomClient, cardArtworkUrl? }: { roomClient: RoomClient; cardArtworkUrl?: (card: GameCard) => string })` — the component `App.tsx`/`PrivatePage.tsx` will render instead of `RoomScreen` directly (Task 8).

- [ ] **Step 1: Write the failing tests**

Create `apps/client/src/__tests__/GameFlow.test.tsx`:

```tsx
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import GameFlow from '../GameFlow';
import type { ConnectionStatus, Room, RoomClient } from '../roomClient';

function makeRoomClient(overrides: Partial<RoomClient> = {}): RoomClient {
  return {
    createRoom: vi.fn(),
    joinRoom: vi.fn(),
    rejoinRoom: vi.fn().mockResolvedValue(null),
    startGame: vi.fn(),
    onRoomUpdate: vi.fn().mockReturnValue(() => undefined),
    onGameState: vi.fn().mockReturnValue(() => undefined),
    onConnectionStatus: vi.fn((listener: (status: ConnectionStatus) => void) => {
      listener('connected');
      return () => undefined;
    }),
    listRooms: vi.fn().mockResolvedValue([]),
    onRoomListUpdate: vi.fn().mockReturnValue(() => undefined),
    takeTokens: vi.fn(),
    discardTokens: vi.fn(),
    purchaseCard: vi.fn(),
    reserveBoardCard: vi.fn(),
    reserveFromDeck: vi.fn(),
    chooseNoble: vi.fn(),
    ...overrides,
  };
}

describe('GameFlow', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the lobby first', () => {
    render(<GameFlow roomClient={makeRoomClient()} />);

    expect(screen.getByLabelText('내 이름')).toBeInTheDocument();
  });

  it('does not show a connection notice while the connection is still fresh', () => {
    const roomClient = makeRoomClient({
      onConnectionStatus: vi.fn((listener: (status: ConnectionStatus) => void) => {
        listener('connecting');
        return () => undefined;
      }),
    });

    render(<GameFlow roomClient={roomClient} />);

    expect(screen.queryByText(/서버를 깨우는 중/)).not.toBeInTheDocument();
  });

  it('shows a notice mentioning the server may be waking up if connecting takes a while, then clears it once connected', () => {
    vi.useFakeTimers();
    let statusListener: ((status: ConnectionStatus) => void) | undefined;
    const roomClient = makeRoomClient({
      onConnectionStatus: vi.fn((listener: (status: ConnectionStatus) => void) => {
        statusListener = listener;
        listener('connecting');
        return () => undefined;
      }),
    });

    render(<GameFlow roomClient={roomClient} />);

    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(screen.getByText(/서버를 깨우는 중/)).toBeInTheDocument();

    act(() => {
      statusListener?.('connected');
    });
    expect(screen.queryByText(/서버를 깨우는 중/)).not.toBeInTheDocument();
  });

  it('shows the same notice again if the connection drops and reconnection is in progress', () => {
    vi.useFakeTimers();
    let statusListener: ((status: ConnectionStatus) => void) | undefined;
    const roomClient = makeRoomClient({
      onConnectionStatus: vi.fn((listener: (status: ConnectionStatus) => void) => {
        statusListener = listener;
        listener('connected');
        return () => undefined;
      }),
    });

    render(<GameFlow roomClient={roomClient} />);

    act(() => {
      statusListener?.('reconnecting');
    });
    act(() => {
      vi.advanceTimersByTime(3000);
    });

    expect(screen.getByText(/서버를 깨우는 중/)).toBeInTheDocument();
  });

  it('switches from the lobby to the room screen once a room is entered', async () => {
    const user = userEvent.setup();
    const createdRoom: Room = {
      code: 'AB12',
      hostId: 'p1',
      players: [{ id: 'p1', name: '호스트' }],
      started: false,
    };
    const roomClient = makeRoomClient({ createRoom: vi.fn().mockResolvedValue(createdRoom) });

    render(<GameFlow roomClient={roomClient} />);
    await user.type(screen.getByLabelText('내 이름'), '호스트');
    await user.click(screen.getByRole('button', { name: '방 만들기' }));

    expect(await screen.findByText('AB12')).toBeInTheDocument();
    expect(screen.queryByLabelText('방 코드')).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd apps/client && npx vitest run src/__tests__/GameFlow.test.tsx`
Expected: FAIL — `Cannot find module '../GameFlow'`

- [ ] **Step 3: Implement `GameFlow.tsx`**

Create `apps/client/src/GameFlow.tsx`:

```tsx
import { useEffect, useState } from 'react';
import Lobby from './Lobby';
import RoomScreen from './RoomScreen';
import type { ConnectionStatus, GameCard, Room, RoomClient } from './roomClient';

const SLOW_CONNECTION_NOTICE_DELAY_MS = 3000;

interface GameFlowProps {
  roomClient: RoomClient;
  cardArtworkUrl?: (card: GameCard) => string;
}

function GameFlow({ roomClient, cardArtworkUrl }: GameFlowProps) {
  const [room, setRoom] = useState<Room | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [showSlowConnectionNotice, setShowSlowConnectionNotice] = useState(false);

  useEffect(() => roomClient.onRoomUpdate(setRoom), [roomClient]);
  useEffect(() => roomClient.onConnectionStatus(setConnectionStatus), [roomClient]);

  useEffect(() => {
    if (connectionStatus === 'connected') {
      setShowSlowConnectionNotice(false);
      return;
    }
    const timer = setTimeout(() => setShowSlowConnectionNotice(true), SLOW_CONNECTION_NOTICE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [connectionStatus]);

  function handleRoomReady(enteredRoom: Room, playerId: string): void {
    setRoom(enteredRoom);
    setMyPlayerId(playerId);
  }

  return (
    <div>
      {showSlowConnectionNotice && (
        <p>서버를 깨우는 중입니다. 잠시 쉬고 있었다면 최대 1분 정도 걸릴 수 있어요.</p>
      )}
      {room && myPlayerId ? (
        <RoomScreen
          roomClient={roomClient}
          room={room}
          myPlayerId={myPlayerId}
          cardArtworkUrl={cardArtworkUrl}
        />
      ) : (
        <Lobby roomClient={roomClient} onRoomReady={handleRoomReady} />
      )}
    </div>
  );
}

export default GameFlow;
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd apps/client && npx vitest run src/__tests__/GameFlow.test.tsx`
Expected: PASS (5 tests)

- [ ] **Step 5: Commit**

```bash
git add apps/client/src/GameFlow.tsx apps/client/src/__tests__/GameFlow.test.tsx
git commit -m "Add GameFlow: Lobby/RoomScreen switch + connection banner"
```

---

### Task 8: Wire `App.tsx` / `PrivatePage.tsx` to `GameFlow`

**Files:**
- Modify: `apps/client/src/App.tsx`
- Modify: `apps/client/src/PrivatePage.tsx`
- Modify: `apps/client/src/__tests__/App.test.tsx`
- Modify: `apps/client/src/__tests__/PrivatePage.test.tsx`

**Interfaces:**
- Consumes: `GameFlow` (Task 7).

- [ ] **Step 1: Update the failing assertions first**

In `apps/client/src/__tests__/App.test.tsx`, add a `beforeEach` that clears `localStorage` (the Lobby's name-input visibility now depends on it) — replace the top of the file:

```tsx
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App, { APP_TITLE } from '../App';

describe('App', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.history.pushState({}, '', '/');
  });
```

(The rest of the file — the three existing `it(...)` blocks — is unchanged; they already assert `getByLabelText('내 이름')` and `getByLabelText('비밀번호')`, both still true with `GameFlow` rendering `Lobby` first.)

In `apps/client/src/__tests__/PrivatePage.test.tsx`, the existing `makeRoomClient()` (used by the 4th test, "renders board cards with Pokemon artwork once a game is in progress") needs the two new stub methods — add them right after its existing `onConnectionStatus` stub:

```ts
    onConnectionStatus: vi.fn((listener: (status: 'connecting' | 'connected' | 'reconnecting') => void) => {
      listener('connected');
      return () => undefined;
    }),
    listRooms: vi.fn().mockResolvedValue([]),
    onRoomListUpdate: vi.fn().mockReturnValue(() => undefined),
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd apps/client && npx vitest run src/__tests__/App.test.tsx src/__tests__/PrivatePage.test.tsx`
Expected: FAIL / TS error — `App.tsx`/`PrivatePage.tsx` still import `RoomScreen`, and the mock factory is still missing the stubs until Step 1's edit lands (should already pass after Step 1; this step confirms no other regressions before the component swap).

- [ ] **Step 3: Swap `RoomScreen` for `GameFlow` in `App.tsx`**

In `apps/client/src/App.tsx`:

```tsx
import PrivatePage from './PrivatePage';
import GameFlow from './GameFlow';
import { verifyPrivatePassword } from './privateAccess';
import { createSocketRoomClient } from './roomClient';

export const APP_TITLE = 'Splender';

const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? 'http://localhost:4000';

function App() {
  if (window.location.pathname.startsWith('/poke')) {
    return (
      <PrivatePage
        verifyPassword={(password) => verifyPrivatePassword(SERVER_URL, password)}
        createRoomClient={(token) =>
          createSocketRoomClient(SERVER_URL, { namespace: '/private', token })
        }
      />
    );
  }

  const roomClient = createSocketRoomClient(SERVER_URL);

  return (
    <div>
      <h1>{APP_TITLE}</h1>
      <GameFlow roomClient={roomClient} />
    </div>
  );
}

export default App;
```

- [ ] **Step 4: Swap `RoomScreen` for `GameFlow` in `PrivatePage.tsx`**

In `apps/client/src/PrivatePage.tsx`, change the import and the one render call:

```tsx
import { useMemo, useState } from 'react';
import GameFlow from './GameFlow';
import type { GameCard, RoomClient } from './roomClient';
import { getStoredPrivateToken, setStoredPrivateToken } from './privateAccess';
import { pokemonArtworkUrl, type CardColor } from './pokemonArt';
```

and later:

```tsx
  if (token && roomClient) {
    return <GameFlow roomClient={roomClient} cardArtworkUrl={cardArtworkUrl} />;
  }
```

(Everything else in `PrivatePage.tsx` — the password prompt branch — is unchanged.)

- [ ] **Step 5: Run the full client suite**

Run: `cd apps/client && npx vitest run`
Expected: PASS (all tests — existing suite plus everything added in Tasks 3-7)

- [ ] **Step 6: Run the full build**

Run: `bash verify.sh`
Expected: `[verify] OK`

- [ ] **Step 7: Commit**

```bash
git add apps/client/src/App.tsx apps/client/src/PrivatePage.tsx apps/client/src/__tests__/App.test.tsx apps/client/src/__tests__/PrivatePage.test.tsx
git commit -m "Wire App/PrivatePage to GameFlow instead of RoomScreen directly"
```

---

### Task 9: Board-game visual design pass (public route only)

**Files:**
- Create: `apps/client/src/index.css`
- Modify: `apps/client/src/main.tsx` (import the stylesheet)
- Modify: `apps/client/src/Lobby.tsx` (className hooks only — no markup/text changes)
- Modify: `apps/client/src/RoomScreen.tsx` (className hooks only)
- Modify: `apps/client/src/GameBoard.tsx` (className hooks only)
- Modify: `apps/client/src/App.tsx` (wrap the public branch in the themed shell class)

This task is purely visual — no new tests. Labels, roles, and visible text are unchanged, so every test from Tasks 1-8 keeps passing unmodified. Verification is `bash verify.sh` (lint+test+build) plus a manual look in the browser.

- [ ] **Step 1: Create the stylesheet**

Create `apps/client/src/index.css`:

```css
:root {
  --felt: #1b4332;
  --parchment: #f3e9d2;
  --parchment-dark: #e4d6b0;
  --ink: #2b2b2b;
  --gold: #c99a2e;
  --gold-light: #e9c874;
  --gem-diamond: #f5f5f0;
  --gem-sapphire: #2b5fab;
  --gem-emerald: #2f9e5c;
  --gem-ruby: #c0392b;
  --gem-onyx: #2b2b2b;
  --gem-gold: #d4a017;
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  font-family: 'Segoe UI', system-ui, sans-serif;
  background: var(--felt);
  color: var(--ink);
}

.app-shell {
  min-height: 100vh;
  padding: 2rem 1rem;
}

.app-shell h1 {
  text-align: center;
  color: var(--gold-light);
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.panel {
  max-width: 640px;
  margin: 0 auto;
  background: var(--parchment);
  border: 2px solid var(--gold);
  border-radius: 12px;
  padding: 1.5rem;
}

.btn {
  font: inherit;
  padding: 0.5rem 1.25rem;
  border-radius: 8px;
  border: 2px solid var(--gold);
  background: var(--parchment-dark);
  color: var(--ink);
  cursor: pointer;
  margin: 0.25rem 0.5rem 0.25rem 0;
}

.btn:hover {
  background: var(--gold-light);
}

.input-field {
  display: block;
  margin-bottom: 1rem;
}

.input-field input {
  display: block;
  font: inherit;
  padding: 0.4rem 0.6rem;
  border-radius: 6px;
  border: 1px solid var(--gold);
  margin-top: 0.25rem;
}

.notice {
  background: #fff3cd;
  border: 1px solid var(--gold);
  border-radius: 8px;
  padding: 0.75rem 1rem;
  max-width: 640px;
  margin: 0 auto 1rem;
}

.room-list {
  list-style: none;
  padding: 0;
}

.room-list-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: white;
  border: 1px solid var(--gold);
  border-radius: 8px;
  padding: 0.5rem 0.75rem;
  margin-bottom: 0.5rem;
}

.roster-list {
  list-style: none;
  padding: 0;
}

.roster-list li {
  background: white;
  border-radius: 6px;
  padding: 0.4rem 0.6rem;
  margin-bottom: 0.3rem;
}

.token-bank {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.token-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 3rem;
  height: 3rem;
  border-radius: 999px;
  border: 2px solid var(--gold);
  font-weight: bold;
  color: white;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
}

.token-chip--diamond {
  background: var(--gem-diamond);
  color: var(--ink);
  text-shadow: none;
}
.token-chip--sapphire {
  background: var(--gem-sapphire);
}
.token-chip--emerald {
  background: var(--gem-emerald);
}
.token-chip--ruby {
  background: var(--gem-ruby);
}
.token-chip--onyx {
  background: var(--gem-onyx);
}
.token-chip--gold {
  background: var(--gem-gold);
}

.card-board {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.card-slot {
  width: 9rem;
  min-height: 7rem;
  background: var(--parchment-dark);
  border-radius: 8px;
  border: 3px solid var(--gold);
  padding: 0.5rem;
}

.card-slot--diamond {
  border-color: var(--gem-diamond);
}
.card-slot--sapphire {
  border-color: var(--gem-sapphire);
}
.card-slot--emerald {
  border-color: var(--gem-emerald);
}
.card-slot--ruby {
  border-color: var(--gem-ruby);
}
.card-slot--onyx {
  border-color: var(--gem-onyx);
}

.card-slot img {
  max-width: 100%;
  border-radius: 4px;
}

.noble-tile {
  background: var(--gold-light);
  border: 2px solid var(--gold);
  border-radius: 8px;
  padding: 0.5rem 0.75rem;
}

.player-panel {
  border: 1px solid var(--gold);
  border-radius: 8px;
  padding: 0.5rem 0.75rem;
  background: white;
}

.player-panel--active {
  border-color: var(--gem-gold);
  border-width: 3px;
  box-shadow: 0 0 0 2px var(--gold-light);
}
```

- [ ] **Step 2: Import it once from the entry point**

In `apps/client/src/main.tsx`, add the import at the top:

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
```

- [ ] **Step 3: Wrap the public shell in `App.tsx`**

In `apps/client/src/App.tsx`, give the public-route wrapper the shell class (the `/poke` branch is untouched — Task REQ-012 territory):

```tsx
  return (
    <div className="app-shell">
      <h1>{APP_TITLE}</h1>
      <GameFlow roomClient={roomClient} />
    </div>
  );
```

- [ ] **Step 4: Add className hooks to `Lobby.tsx`**

In `apps/client/src/Lobby.tsx`, wrap the return value with the shared classes without changing any label/button text:

```tsx
  return (
    <div className="panel">
      {!nameIsStored && (
        <div className="input-field">
          <label htmlFor="player-name">내 이름</label>
          <input id="player-name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
      )}

      <div className="input-field">
        <label htmlFor="room-code">방 코드</label>
        <input id="room-code" value={code} onChange={(e) => setCode(e.target.value)} />
      </div>

      <button type="button" className="btn" onClick={handleCreateRoom}>
        방 만들기
      </button>
      <button type="button" className="btn" onClick={() => handleJoinRoom(code)}>
        입장하기
      </button>

      {error && <p>{error}</p>}

      <ul className="room-list">
        {rooms.map((room) => (
          <li key={room.code} className="room-list-item">
            <span>
              {room.code} ({room.players.length}/4명, {roomStatusLabel(room)})
            </span>
            {isJoinable(room) && (
              <button type="button" className="btn" onClick={() => handleJoinRoom(room.code)}>
                입장
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
```

- [ ] **Step 5: Add className hooks to `RoomScreen.tsx`**

In `apps/client/src/RoomScreen.tsx`:

```tsx
  return (
    <div className="panel">
      <p>{room.code}</p>
      <ul className="roster-list">
        {room.players.map((player) => (
          <li key={player.id}>{player.name}</li>
        ))}
      </ul>
      {room.started ? (
        <GameBoard gameClient={roomClient} myPlayerId={myPlayerId} cardArtworkUrl={cardArtworkUrl} />
      ) : (
        <button type="button" className="btn" onClick={handleStartGame}>
          게임 시작
        </button>
      )}
      {error && <p>{error}</p>}
    </div>
  );
```

- [ ] **Step 6: Add className hooks to `GameBoard.tsx`**

In `apps/client/src/GameBoard.tsx`, update the bank, board, noble, and player-list sections (token checkboxes/discard inputs/buttons keep their existing text and behavior, only wrapper classes and the bonus-colored card-slot/token-chip classes are added):

```tsx
      <section>
        <h3>은행</h3>
        <div className="token-bank">
          {Object.entries(state.tokens).map(([color, amount]) => (
            <span key={color} className={`token-chip token-chip--${color}`}>
              {amount}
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

and the player list near the bottom:

```tsx
      <section>
        <h3>플레이어</h3>
        <ul className="roster-list">
          {state.players.map((player, index) => (
            <li
              key={player.id}
              className={index === state.currentPlayerIndex ? 'player-panel player-panel--active' : 'player-panel'}
            >
              {player.name} {index === state.currentPlayerIndex ? '(현재 차례)' : ''}
            </li>
          ))}
        </ul>
      </section>
```

- [ ] **Step 7: Run the full verification**

Run: `bash verify.sh`
Expected: `[verify] OK` — lint, all tests (unchanged pass/fail status from Task 8), and build all succeed, since no label/role/text changed.

- [ ] **Step 8: Manual check**

Run: `cd apps/client && npx vite` and open the dev server URL. Confirm: felt background, parchment panel, gold-accented buttons, gem-colored token chips and card borders, current-turn player highlighted. Stop the dev server afterward.

- [ ] **Step 9: Commit**

```bash
git add apps/client/src/index.css apps/client/src/main.tsx apps/client/src/App.tsx apps/client/src/Lobby.tsx apps/client/src/RoomScreen.tsx apps/client/src/GameBoard.tsx
git commit -m "Apply board-game visual theme to the public route"
```

---

## Plan Self-Review Notes

- **Spec coverage:** Server room listing (Tasks 1-2), name persistence (Task 3), client room-list API (Task 4), Lobby/RoomScreen split (Tasks 5-6), connection-banner relocation + switch (Task 7), wiring (Task 8), and the visual design pass (Task 9) — every REQ-011 acceptance clause has a task. REQ-012 (private-route Pokémon theme) is explicitly out of scope for this plan, matching the design doc.
- **Scope-out reminder carried from the spec:** joining an already-started room isn't newly prevented at the deep `RoomManager.joinRoom` level — the Lobby just doesn't render an "입장" button for such rooms (Task 6). A friend with a direct code could still technically hit the pre-existing gap; unchanged from before this plan.
- **Type consistency check:** `onRoomReady(room: Room, myPlayerId: string)` signature is identical across Lobby (Task 6, caller) and GameFlow (Task 7, handler) and matches `Room`/playerId types already defined in `roomClient.ts`. `RoomScreen`'s new props (`room`, `myPlayerId`, `roomClient`, `cardArtworkUrl?`) are consistent between Task 5's implementation and Task 7's usage.
