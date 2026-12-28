/** 이름은 브라우저에 기억(REQ-011), 방 세션 토큰은 탭마다 따로(같은 브라우저 두 탭으로도 테스트 가능) */
const NAME_KEY = 'splender.name';
const SESSION_KEY = 'splender.session';
const RECENT_KEY = 'splender.recent';

export interface Session {
  code: string;
  token: string;
}
export interface RecentRoom {
  code: string;
  name: string;
  at: number;
}

export const storage = {
  getName: () => localStorage.getItem(NAME_KEY) ?? '',
  setName: (name: string) => localStorage.setItem(NAME_KEY, name),
  getSession(): Session | null {
    try {
      return JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null');
    } catch {
      return null;
    }
  },
  setSession: (s: Session) => sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)),
  clearSession: () => sessionStorage.removeItem(SESSION_KEY),
  getRecent(): RecentRoom[] {
    try {
      return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    } catch {
      return [];
    }
  },
  addRecent(r: Omit<RecentRoom, 'at'>) {
    const list = storage.getRecent().filter((x) => x.code !== r.code);
    list.unshift({ ...r, at: Date.now() });
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 10)));
  },
};
