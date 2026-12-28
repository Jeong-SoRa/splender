import { useMemo, useState } from 'react';
import type { Card, MineState, MineView } from '@splender/molemine';
import type { RoomView } from '@splender/shared';
import { api } from '../socket';
import { Table, type Ui } from './MineApp';

/**
 * 보물굴 탐험대 온라인 화면. 서버가 보낸 내 시점 뷰(남의 역할·손패, 안 뒤집힌 목표는 빠져 있음)를
 * 한 화면 버전과 같은 Table 로 그린다. 가림 화면 없이 각자 자기 기기에서 본다.
 */
export function viewToState(v: MineView): MineState {
  const hidden = (prefix: string, n: number): Card[] => Array.from({ length: n }, (_, k) => ({ id: `${prefix}-${k}`, kind: 'peek' }));
  return {
    version: 1,
    players: v.players.map((p, i) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      role: p.role ?? 'explorer',
      hand: p.hand ?? hidden(`hand${i}`, p.handCount),
      broken: p.broken,
      coins: p.coins,
      seen: p.seen,
    })),
    round: v.round,
    totalRounds: v.totalRounds,
    deck: hidden('deck', v.deckCount),
    discards: v.discards,
    board: v.board,
    goals: v.goals.map((g) => ({ x: g.x, y: g.y, revealed: g.revealed, content: g.content ?? 'stone' })),
    current: v.current,
    roundStarter: v.roundStarter,
    phase: v.phase,
    leftoverRole: v.leftoverRole ?? 'explorer',
    rng: 0,
    log: v.log,
    results: v.results,
  };
}

export function MineOnline({ room, onLeave, notify }: { room: RoomView; onLeave: () => void; notify: (m: string) => void }) {
  const view = room.mine!;
  const state = useMemo(() => viewToState(view), [view]);
  const [ui, setUi] = useState<Ui>({ mode: 'turn' });
  const offline = room.players.filter((p) => !p.connected).map((p) => p.id);
  return (
    <div className="mm mm-online">
      <Table
        state={state}
        ui={ui}
        setUi={(u) => setUi(u.mode === 'peek' ? u : { mode: 'turn' })}
        setState={() => {}}
        notify={notify}
        onQuit={onLeave}
        onRematch={() => {}}
        online={{
          you: view.you,
          isHost: room.hostId === room.you,
          offline,
          act: (a) => api.mineAct(a),
          rematch: () => void api.rematch().then((r) => !r.ok && notify(r.error)),
        }}
      />
    </div>
  );
}
