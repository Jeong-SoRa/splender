import type { NobleDef } from '@splender/shared';
import { assetUrl } from './assetUrl';

/** 귀족 타일 이미지: 파일명 = noble.id + '.png' */
export function getNobleImageUrl(noble: Pick<NobleDef, 'id'>): string {
  return assetUrl(`/assets/nobles/${noble.id}.png`);
}
