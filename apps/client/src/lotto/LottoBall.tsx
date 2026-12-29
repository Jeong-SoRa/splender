import type { CSSProperties } from 'react';
import { GEM_FILL } from '../components/Gem';
import { ballColor } from './lotto';

/** 보석 색 로또 공. 번호 구간마다 색이 정해져 있다 (1~10 노랑 … 41~45 초록). */
/** size를 빼면 CSS(.lotto-ball, 줄마다 --ls)가 크기를 정한다 */
export function LottoBall({ n, size, fresh, className }: { n: number | null; size?: number; fresh?: boolean; className?: string }) {
  const dim: CSSProperties = size ? { width: size, height: size, fontSize: Math.round(size * 0.4) } : {};
  if (n == null) {
    return <span className={`lotto-ball lotto-ball--empty${className ? ` ${className}` : ''}`} style={dim} aria-hidden />;
  }
  const f = GEM_FILL[ballColor(n)];
  const style = {
    ...dim,
    '--b-base': f.base,
    '--b-light': f.light,
    '--b-dark': f.dark,
  } as unknown as CSSProperties;
  return (
    <span className={`lotto-ball${fresh ? ' lotto-ball--fresh' : ''}${className ? ` ${className}` : ''}`} style={style}>
      <span className="lotto-ball__num">{n}</span>
    </span>
  );
}
