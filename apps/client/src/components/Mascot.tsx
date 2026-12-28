import { useState } from 'react';
import { assetUrl } from '../assetUrl';
import { Gem } from './Gem';

/** 로비 마스코트: public/assets/mascot/lobby-mascot.png, 없으면 이모지 고양이 + 보석 상자 */
export function Mascot() {
  const [broken, setBroken] = useState(false);
  if (!broken) {
    return <img className="mascot__img" src={assetUrl('/assets/mascot/lobby-mascot.png')} alt="보석 상자 옆의 고양이 마스코트" onError={() => setBroken(true)} />;
  }
  return (
    <div className="mascot__chest">
      <span className="mascot__cat">🐱</span>
      <span className="mascot__gems">
        <Gem color="ruby" size={26} />
        <Gem color="sapphire" size={26} />
        <Gem color="emerald" size={26} />
        <Gem color="diamond" size={26} />
      </span>
    </div>
  );
}
