/**
 * 효과음: 외부 음원 파일 없이 Web Audio로 짧은 비프음을 합성한다.
 * 음소거 여부는 localStorage에 저장돼 새로고침해도 유지된다.
 */
const MUTE_KEY = 'splender.muted';

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function isMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    /* 저장 못 해도 이번 세션 음소거는 상태로만 유지 */
  }
}

/** 짧은 사인파 톤 하나를 재생한다. */
function beep(freq: number, duration: number, delay = 0, volume = 0.16): void {
  if (isMuted()) return;
  const ac = audio();
  if (!ac) return;
  const start = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/** 보석/카드를 선택했을 때 */
export function playSelect(): void {
  beep(660, 0.09);
}

/** 선택을 해제했을 때 */
export function playDeselect(): void {
  beep(330, 0.08);
}

/** 보석을 가져가거나 카드를 사고/예약하는 행동이 확정됐을 때 */
export function playTake(): void {
  beep(523, 0.1);
  beep(784, 0.14, 0.07);
}
