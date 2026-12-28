/**
 * 정적 에셋 경로. 보통은 페이지 기준 상대 경로(./assets/...)로 바꿔서,
 * Cafe24 같은 정적 호스팅의 하위 폴더에 올려도 이미지가 깨지지 않게 한다.
 * 미리보기용 단일 HTML 빌드에서는 window.__SPLENDER_ASSET_MAP__ 에 넣어 둔 데이터 URL을 쓴다.
 */
export function assetUrl(path: string): string {
  const map = (globalThis as { __SPLENDER_ASSET_MAP__?: Record<string, string> }).__SPLENDER_ASSET_MAP__;
  return map?.[path] ?? (path.startsWith('/') ? `.${path}` : path);
}
