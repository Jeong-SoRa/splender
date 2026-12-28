import { useState } from 'react';
import { GEM_COLORS, getNoble } from '@splender/shared';
import { getNobleImageUrl } from '../nobleAssets';
import { Gem } from './Gem';

/**
 * 귀족 타일: 개발 카드처럼 세로 카드 비율로 그림을 꽉 채우고, 그 위에 승점과
 * 요구 보너스(보석 아이콘 + 개수)를 아래쪽 반투명 띠로 겹쳐 그린다.
 * 보석은 2열(3색은 2+1, 4색은 2×2)로 놓아 작은 폰 화면에서도 잘리지 않게 한다.
 * 이미지가 없으면 금색 그라데이션 + ID.
 */
/** 귀족 그림(480×480 안에 세로 카드가 가운데) 의 카드 부분 비율: 폭 282 / 높이 480 */
export const NOBLE_CARD_RATIO = 282 / 480;

/** size = 타일 높이. 폭은 카드 그림 비율로 정해서 좌우 빈 여백 없이 카드 그림이 꽉 차게 보인다. */
export function NobleTile({ nobleId, size = 120, highlight, onClick }: { nobleId: string; size?: number; highlight?: boolean; onClick?: () => void }) {
  const noble = getNoble(nobleId);
  const [broken, setBroken] = useState(false);
  const width = Math.round(size * NOBLE_CARD_RATIO);
  const s = width / 72;
  const reqs = GEM_COLORS.filter((c) => noble.requires[c] > 0);
  return (
    <button
      type="button"
      className={`noble${highlight ? ' noble--pick' : ''}`}
      style={{ width, ['--s' as string]: s }}
      onClick={onClick}
      disabled={!onClick}
      title={`귀족 ${noble.points}점 · 필요한 카드 보너스: ${reqs.map((c) => `${c} ${noble.requires[c]}`).join(', ')}`}
    >
      <span className="noble__art" style={{ height: size }}>
        {broken ? (
          <span className="noble__fallback">{noble.id}</span>
        ) : (
          <img className="noble__img" src={getNobleImageUrl(noble)} alt="" draggable={false} onError={() => setBroken(true)} />
        )}
        <span className="noble__points">
          <i>★</i>
          {noble.points}
        </span>
        <span className="noble__reqs">
          {reqs.map((c) => (
            <span key={c} className="noble__req">
              <Gem color={c} size={Math.max(10, 14 * s)} />
              <b>{noble.requires[c]}</b>
            </span>
          ))}
        </span>
      </span>
    </button>
  );
}
