import { useCallback, useEffect, useState } from 'react';
import type { GameKind as RoomGameKind, RoomSummary, RoomView } from '@splender/shared';
import { api, socket } from './socket';
import { storage } from './storage';
import { Background } from './components/Background';
import { ServerWake } from './components/ServerWake';
import { Lobby } from './screens/Lobby';
import { WaitingRoom } from './screens/WaitingRoom';
import { Game } from './screens/Game';
import { LocalGame } from './screens/LocalGame';
import { MineApp } from './mine/MineApp';
import { MineOnline } from './mine/MineOnline';
import { LottoApp } from './lotto/LottoApp';
import { loadGameKind, saveGameKind, type GameKind } from './components/GameSwitch';
import './mine/mine.css';
import { DEMO_ROOMS, demoKind, demoRoom } from './demo';

/** 서버 없이 한 화면 모드만 쓰는 단일 페이지 빌드 (VITE_STANDALONE=1) */
const STANDALONE = import.meta.env.VITE_STANDALONE === '1';

const DEMO = demoKind();

export default function App() {
  const [connected, setConnected] = useState(socket.connected);
  const [rooms, setRooms] = useState<RoomSummary[]>(DEMO ? DEMO_ROOMS : []);
  const [room, setRoom] = useState<RoomView | null>(DEMO ? demoRoom(DEMO) : null);
  const [toast, setToast] = useState<string | null>(null);
  const [local, setLocal] = useState(STANDALONE);
  const [gameKind, setGameKindState] = useState<GameKind>(loadGameKind);
  const setGameKind = (k: GameKind) => {
    saveGameKind(k);
    setGameKindState(k);
  };

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 3200);
  }, []);

  useEffect(() => {
    if (DEMO || STANDALONE) return; // 미리보기·단독 모드: 서버에 연결하지 않음
    const onConnect = async () => {
      setConnected(true);
      socket.emit('lobby:subscribe');
      // 재접속 복귀 (REQ-005): 이 탭이 들어가 있던 방이 있으면 같은 자리로 다시 들어간다
      const session = storage.getSession();
      if (session) {
        const res = await api.joinRoom(session.code, storage.getName(), session.token);
        if (!res.ok) {
          storage.clearSession();
          setRoom(null);
          notify(res.error);
        }
      }
    };
    const onDisconnect = () => setConnected(false);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('lobby:rooms', setRooms);
    socket.on('room:state', setRoom);
    if (socket.connected) void onConnect();
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('lobby:rooms', setRooms);
      socket.off('room:state', setRoom);
    };
  }, [notify]);

  const enter = useCallback(
    async (kind: 'create' | 'join', name: string, code?: string, game?: RoomGameKind) => {
      const trimmed = name.trim();
      if (!trimmed) {
        notify('닉네임을 먼저 입력해 주세요.');
        return false;
      }
      storage.setName(trimmed);
      const res = kind === 'create' ? await api.createRoom(trimmed, undefined, game) : await api.joinRoom(code ?? '', trimmed);
      if (!res.ok) {
        notify(res.error);
        return false;
      }
      storage.setSession({ code: res.code, token: res.token });
      return true;
    },
    [notify],
  );

  useEffect(() => {
    if (room) storage.addRecent({ code: room.code, name: room.name });
  }, [room?.code, room?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  const leave = useCallback(async () => {
    await api.leaveRoom();
    storage.clearSession();
    setRoom(null);
  }, []);

  const inGame = room && room.status !== 'waiting' && (room.game || room.mine);

  if (local && gameKind === 'lotto') {
    return <LottoApp onSwitchGame={setGameKind} onExit={STANDALONE ? undefined : () => setLocal(false)} />;
  }

  if (local && gameKind === 'mine') {
    return <MineApp onSwitchGame={setGameKind} onExit={STANDALONE ? undefined : () => setLocal(false)} />;
  }

  if (local) {
    return (
      <div className="app">
        <Background dim />
        <LocalGame notify={notify} onExit={STANDALONE ? undefined : () => setLocal(false)} onSwitchGame={setGameKind} />
        {toast && <div className="toast">{toast}</div>}
      </div>
    );
  }

  return (
    <div className="app">
      <Background dim={!!inGame} />
      {inGame && room.kind === 'mine' && room.mine ? (
        <MineOnline room={room} onLeave={leave} notify={notify} />
      ) : inGame ? (
        <Game room={room} onLeave={leave} notify={notify} />
      ) : (
        <>
          <Lobby
            rooms={rooms}
            onEnter={enter}
            busy={!connected && !DEMO}
            onLocal={() => {
              // 로또에서 로비로 돌아온 뒤 '한 화면에서 함께 하기'를 누르면 스플렌더부터
              if (gameKind === 'lotto') setGameKind('splendor');
              setLocal(true);
            }}
            onLotto={() => {
              setGameKind('lotto');
              setLocal(true);
            }}
          />
          {room && <WaitingRoom room={room} onLeave={leave} notify={notify} />}
        </>
      )}
      {!connected && !DEMO && !room && <ServerWake onLocal={() => setLocal(true)} />}
      {!connected && !DEMO && room && <div className="conn-banner">서버에 다시 연결하는 중…</div>}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
