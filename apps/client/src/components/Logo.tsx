/** 게임 로고: 왕관 + 금색 세리프 제목 + 리본형 부제. 두 게임이 같은 스타일을 쓴다. */
export function Logo({ title = 'Splendor', sub = 'ONLINE' }: { title?: string; sub?: string }) {
  return (
    <div className="logo">
      <div className="logo__crown">♛</div>
      <div className={`logo__title${title.length > 8 || /[가-힣]/.test(title) ? ' logo__title--ko' : ''}`}>{title}</div>
      <div className="logo__sub">
        <span>—</span> {sub} <span>—</span>
      </div>
    </div>
  );
}
