import { useState, type MouseEvent } from 'react';
import { GEM_COLORS, getCard, type CardLevel } from '@splender/shared';
import { getCardFrameUrl, getDeckFrameUrl } from '../cardAssets';
import { GEM_FILL, Gem } from './Gem';

/** 개발 카드: 레벨별 프레임 이미지 위에 점수·보너스·코스트를 오버레이로 그린다. 이미지가 없으면 보너스 색 단색 박스. */
export function GameCard({
  cardId,
  width = 112,
  highlight,
  dim,
  onClick,
  title,
}: {
  cardId: string;
  width?: number;
  highlight?: 'buy' | 'reserve' | null;
  dim?: boolean;
  onClick?: (e: MouseEvent<HTMLButtonElement>) => void;
  title?: string;
}) {
  const card = getCard(cardId);
  const [broken, setBroken] = useState(false);
  const fill = GEM_FILL[card.bonus];
  const costs = GEM_COLORS.filter((c) => card.cost[c] > 0);
  const s = width / 112;
  return (
    <button
      type="button"
      className={`card card--l${card.level}${highlight ? ` card--${highlight}` : ''}${dim ? ' card--dim' : ''}`}
      style={{ width, height: width * (4 / 3), ['--s' as string]: s }}
      onClick={onClick}
      disabled={!onClick}
      title={title}
    >
      {broken ? (
        <div className="card__fallback" style={{ background: `linear-gradient(160deg, ${fill.light}, ${fill.base} 55%, ${fill.dark})` }} />
      ) : (
        <img className="card__img" src={getCardFrameUrl(card)} alt="" draggable={false} onError={() => setBroken(true)} />
      )}
      <div className="card__top" title={`승점 ${card.points}점 · 보너스 보석`}>
        {card.points > 0 ? (
          <span className="card__points" aria-label={`승점 ${card.points}점`}>
            <i>★</i>
            {card.points}
          </span>
        ) : (
          <span />
        )}
        <span className="card__bonus" aria-label="보너스 보석">
          <Gem color={card.bonus} size={22 * s} />
        </span>
      </div>
      <div className="card__costs" aria-label="비용">
        {costs.map((c) => (
          <span key={c} className={`cost cost--${c}`}>
            <Gem color={c} size={17 * s} />
            <b>{card.cost[c]}</b>
          </span>
        ))}
      </div>
    </button>
  );
}

export function CardBack({
  level,
  count,
  width = 112,
  highlight,
  onClick,
}: {
  level: CardLevel;
  count?: number;
  width?: number;
  highlight?: boolean;
  onClick?: (e: MouseEvent<HTMLButtonElement>) => void;
}) {
  const [broken, setBroken] = useState(false);
  return (
    <button
      type="button"
      className={`card card-back card-back--l${level}${highlight ? ' card--reserve' : ''}`}
      style={{ width, height: width * (4 / 3) }}
      onClick={onClick}
      disabled={!onClick}
      title={count !== undefined ? `레벨 ${level} 덱 (${count}장)` : `레벨 ${level}`}
    >
      {!broken && <img className="card__img card-back__img" src={getDeckFrameUrl(level)} alt="" onError={() => setBroken(true)} />}
      <div className="card-back__shade" />
      <div className="card-back__label">
        <span className="card-back__brand">Splendor</span>
        <span className="card-back__level">{'◆'.repeat(level)}</span>
        {count !== undefined && <span className="card-back__count">{count}장</span>}
      </div>
    </button>
  );
}
