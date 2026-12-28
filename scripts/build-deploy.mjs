/**
 * 배포용 두 갈래를 만든다 (npm run deploy:build)
 *   deploy/web-cafe24     : Cafe24 정적 웹호스팅에 FTP로 그대로 올리는 파일 (config.js 의 serverUrl 만 고치면 됨)
 *   deploy/server-render  : Render Web Service 로 올리는 서버 (server.mjs 하나 + package.json + render.yaml)
 */
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'deploy');
const web = path.join(out, 'web-cafe24');
const srv = path.join(out, 'server-render');
rmSync(out, { recursive: true, force: true });
mkdirSync(web, { recursive: true });
mkdirSync(srv, { recursive: true });

// 1) 웹: 상대 경로 정적 빌드
execSync('npm run build -w @splender/client', { cwd: root, stdio: 'inherit' });
cpSync(path.join(root, 'apps/client/dist'), web, { recursive: true });
// Cafe24 웹이 붙을 Render 서버 주소 (DEPLOY_SERVER_URL 로 바꿀 수 있음)
const serverUrl = process.env.DEPLOY_SERVER_URL ?? 'https://splender-server.onrender.com';
const cfg = path.join(web, 'config.js');
writeFileSync(cfg, readFileSync(cfg, 'utf8').replace("serverUrl: ''", `serverUrl: '${serverUrl}'`));

// 2) 서버: 공유 규칙 엔진까지 한 파일로 묶고 express·socket.io 만 설치
await build({
  entryPoints: [path.join(root, 'apps/server/src/index.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  external: ['express', 'socket.io'],
  outfile: path.join(srv, 'server.mjs'),
  logLevel: 'info',
});
const serverPkg = JSON.parse(readFileSync(path.join(root, 'apps/server/package.json'), 'utf8'));
writeFileSync(
  path.join(srv, 'package.json'),
  JSON.stringify(
    {
      name: 'splender-server',
      version: '0.1.0',
      private: true,
      type: 'module',
      engines: { node: '>=20' },
      scripts: { start: 'node server.mjs' },
      dependencies: { express: serverPkg.dependencies.express, 'socket.io': serverPkg.dependencies['socket.io'] },
    },
    null,
    2,
  ) + '\n',
);
cpSync(path.join(root, 'deploy-templates/render.yaml'), path.join(srv, 'render.yaml'));
cpSync(path.join(root, 'deploy-templates/server-README.md'), path.join(srv, 'README.md'));
cpSync(path.join(root, 'deploy-templates/web-README.txt'), path.join(web, 'README.txt'));
console.log('\n완료: deploy/web-cafe24, deploy/server-render');
