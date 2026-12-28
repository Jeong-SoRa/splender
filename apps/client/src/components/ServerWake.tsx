import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { TokenColor } from '@splender/shared';
import { SERVER_URL, socket } from '../socket';
import { Gem } from './Gem';
import { Mascot } from './Mascot';

/** 이 시간이 지나도 못 깨우면 다시 시도 버튼을 보여 준다 */
export const WAKE_RETRY_AFTER_S = 75;
const POLL_MS = 3000;
const GEMS: TokenColor[] = ['ruby', 'sapphire', 'emerald', 'diamond', 'onyx', 'gold'];

/**
 * 서버(Render 무료 플랜)가 잠들어 있을 때 깨어날 때까지 보여 주는 화면.
 * /api/health 를 주기적으로 불러 서버를 깨우고, 대답이 오면 소켓을 다시 붙인다. 소켓이 붙으면 App 이 이 화면을 내린다.
 */
export function ServerWake({ onLocal }: { onLocal?: () => void }) {
  const [start, setStart] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [awake, setAwake] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    let stop = false;
    const ping = async () => {
      if (busy.current || stop) return;
      busy.current = true;
      try {
        const ctl = new AbortController();
        const t = window.setTimeout(() => ctl.abort(), 10_000);
        const res = await fetch(`${SERVER_URL}/api/health`, { cache: 'no-store', signal: ctl.signal });
        window.clearTimeout(t);
        if (res.ok && !stop) {
          setAwake(true);
          if (!socket.connected) socket.connect();
        }
      } catch {
        /* 아직 잠들어 있음 */
      } finally {
        busy.current = false;
      }
    };
    void ping();
    const iv = window.setInterval(ping, POLL_MS);
    return () => {
      stop = true;
      window.clearInterval(iv);
    };
  }, [start]);

  const sec = Math.max(0, Math.floor((now - start) / 1000));
  const late = sec >= WAKE_RETRY_AFTER_S;
  const pct = Math.min(96, Math.round((1 - Math.exp(-sec / 22)) * 100));
  const msg = awake
    ? '서버가 깼어요! 로비로 들어가는 중이에요.'
    : sec < 6
      ? '서버에 연결하는 중이에요…'
      : late
        ? '평소보다 오래 걸리고 있어요.'
        : '잠든 서버를 깨우는 중이에요. 최대 1분쯤 걸릴 수 있어요.';
  const retry = () => {
    socket.disconnect();
    socket.connect();
    setAwake(false);
    setStart(Date.now());
    setNow(Date.now());
  };

  return (
    <div className="wake" role="status" aria-live="polite">
      <div className="panel wake__panel">
        <div className="wake__stage" aria-hidden>
          <div className="wake__glow" />
          <div className="wake__orbit">
            {GEMS.map((g, i) => (
              <span key={g} className="wake__gem" style={{ '--i': i } as CSSProperties}>
                <Gem color={g} size={30} />
              </span>
            ))}
          </div>
          <div className="wake__mascot">
            <Mascot />
          </div>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`wake__spark wake__spark--${i}`}>
              ✦
            </span>
          ))}
        </div>
        <h2 className="wake__title">{awake ? '준비 완료!' : '보석 상자를 여는 중'}</h2>
        <p className="wake__msg">{msg}</p>
        <div className="wake__bar" aria-hidden>
          <div className="wake__fill" style={{ width: `${awake ? 100 : pct}%` }} />
        </div>
        <div className="wake__time">{sec}초 지났어요</div>
        {late && !awake && (
          <>
            <p className="wake__hint">인터넷 연결을 확인하고 다시 시도해 주세요. 그동안에도 한 화면 모드는 할 수 있어요.</p>
            <button className="btn btn--gold" onClick={retry}>
              ↻ 다시 시도
            </button>
          </>
        )}
        {onLocal && (
          <button className="btn btn--cream wake__local" onClick={onLocal}>
            기다리는 동안 한 화면에서 함께 하기
          </button>
        )}
      </div>
    </div>
  );
}
