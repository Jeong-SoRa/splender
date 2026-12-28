import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MineApp } from './MineApp';
import '../styles.css';
import './mine.css';

/** 페이지가 새 버전으로 다시 열릴 때 진행 중인 판을 이어 가도록 claude.hot 이 있으면 먼저 기다린다 */
const render = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <MineApp />
    </StrictMode>,
  );
const hot = (globalThis as { claude?: { hot?: { ready?: (f: () => void) => void } } }).claude?.hot;
if (hot?.ready) hot.ready(render);
else render();
