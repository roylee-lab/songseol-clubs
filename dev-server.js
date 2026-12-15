// 내 컴퓨터에서 개발할 때 API를 띄우는 작은 서버 (Vercel에 배포할 때는 쓰이지 않음)
// 사용법: npm run dev  (Vite 화면 + 이 API 서버가 같이 켜짐)
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import rpc from './api/rpc.js';
import poster from './api/poster.js';

// .env.local 파일의 값을 환경변수로 읽기
for (const file of ['.env.local', '.env']) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/.exec(line);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
}

const PORT = Number(process.env.API_PORT || 3001);
http
  .createServer((req, res) => {
    if (req.url.startsWith('/api/rpc')) return rpc(req, res);
    if (req.url.startsWith('/api/poster')) return poster(req, res);
    res.statusCode = 404;
    res.end('not found');
  })
  .listen(PORT, () => console.log(`API 서버: http://localhost:${PORT}`));
