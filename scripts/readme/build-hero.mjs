// README 소개 그림(docs/readme/hero-light.svg·hero-dark.svg)을 만든다.
// 게임 목록은 src/games/index.ts에서 읽고, 래스터 그림은 Pillow로 줄여 넣는다.
// 실행: node scripts/readme/build-hero.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const OUT = path.join(ROOT, 'docs/readme');

// ── 게임 목록(이름·그림·폰 두 대 여부)
const src = fs.readFileSync(path.join(ROOT, 'src/games/index.ts'), 'utf8');
const games = [...src.matchAll(/\{\s*\n\s*id: '([^']+)',([\s\S]*?)load:/g)].map(([, id, body]) => ({
  id,
  name: /name: '([^']+)'/.exec(body)[1],
  art: /art: '([^']+)'/.exec(body)[1],
  duo: /duo: true/.test(body),
}));
if (games.length < 10) throw new Error(`게임 목록을 못 읽었습니다(${games.length}개)`);
const byId = Object.fromEntries(games.map((g) => [g.id, g]));

// ── 그림: 작게 줄인 WebP를 data URI로(Python Pillow)
const SHRINK = `import sys,io,base64
from PIL import Image
im=Image.open(sys.argv[1]).convert('RGBA'); im.thumbnail((int(sys.argv[2]),)*2)
b=io.BytesIO(); im.save(b,'WEBP',quality=82); print(base64.b64encode(b.getvalue()).decode())`;
const uris = new Map();
function uri(art, px = 112) {
  if (!uris.has(art)) {
    const file = path.join(ROOT, 'public', art);
    if (art.endsWith('.svg')) {
      uris.set(art, 'data:image/svg+xml;base64,' + fs.readFileSync(file).toString('base64'));
    } else {
      const b64 = execFileSync('python3', ['-c', SHRINK, file, String(px)]).toString().trim();
      uris.set(art, 'data:image/webp;base64,' + b64);
    }
  }
  return uris.get(art);
}

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
const text = (x, y, v, size, fill, weight = 400, anchor = 'middle') =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" font-weight="${weight}" text-anchor="${anchor}">${esc(v)}</text>`;
const delay = (scene, off = 0) => `style="animation-delay:${(scene * 4 + off).toFixed(2)}s"`;
const img = (art, x, y, s) => `<image href="${uri(art)}" x="${x - s / 2}" y="${y - s / 2}" width="${s}" height="${s}"/>`;

function css() {
  // showcase가 첫 미디어 블록의 규칙만 꺼내 정지 장면을 만든다. 안쪽에 중첩 블록을 두지 않는다.
  return `text{font-family:'Apple SD Gothic Neo','Noto Sans KR',system-ui,sans-serif}
.sc{opacity:0;animation:scene 16s linear infinite backwards}
.pop{opacity:0;transform-box:fill-box;transform-origin:center;animation:pop 16s ease-out infinite backwards}
.fl{animation:fl 6s ease-in-out infinite alternate}
@keyframes scene{0%{opacity:0}2.188%,22.813%{opacity:1}25%,100%{opacity:0}}
@keyframes pop{0%{opacity:0;transform:scale(.6)}1.875%{opacity:1;transform:scale(1.08)}2.813%,22%{opacity:1;transform:none}25%,100%{opacity:0}}
@keyframes fl{to{transform:translateX(40px)}}
@media (prefers-reduced-motion:reduce){
*{animation:none!important}
.sc{opacity:0}
.s0{opacity:1}
.pop{opacity:1;transform:none}
}`;
}

const THEMES = {
  light: { sky: ['#cfe8ff', '#ffe9f3'], ink: '#5b4636', soft: '#8a7262', card: '#ffffff', cloud: '#ffffff', line: '#f4a6c0' },
  dark: { sky: ['#1f2547', '#3b2b4f'], ink: '#f6eefc', soft: '#c9b8dc', card: '#3b3766', cloud: '#4a4672', line: '#f4a6c0' },
};

/** 게임 카드 한 장(그림 + 이름) */
function card(t, g, x, y, scene, i) {
  return `<g class="pop" ${delay(scene, 0.15 + i * 0.12)}>
<rect x="${x - 62}" y="${y - 58}" width="124" height="128" rx="22" fill="${t.card}" opacity=".92"/>
${img(g.art, x, y - 8, 76)}
${text(x, y + 52, g.name, g.name.length > 8 ? 12 : 14, t.ink, 700)}
</g>`;
}
function row(t, ids, y, scene) {
  const gap = 140;
  const x0 = 480 - ((ids.length - 1) * gap) / 2;
  return ids.map((id, i) => card(t, byId[id], x0 + i * gap, y, scene, i)).join('\n');
}

function scenes(t) {
  const duo = games.filter((g) => g.duo);
  const phone = (x) => `<rect x="${x - 60}" y="150" width="120" height="210" rx="20" fill="${t.card}" stroke="${t.soft}" stroke-width="4"/>
<rect x="${x - 46}" y="172" width="92" height="160" rx="8" fill="${t.sky[0]}"/>`;
  return [
    // 0: 제목
    `<g class="sc s0" ${delay(0)}>
${img('art/chars/bunny-happy.png', 150, 300, 170)}
${img('art/chars/bear-happy.png', 810, 300, 170)}
${text(480, 170, '구름 위 놀이터', 64, t.ink, 800)}
${text(480, 222, `비행기에서 둘이 하는 미니게임 ${games.length}가지`, 24, t.soft, 600)}
${text(480, 262, '인터넷 없이 · 맥 한 대로 또는 안드로이드 폰 두 대로', 18, t.soft)}
${['macaron', 'croissant', 'churros'].map((f, i) => `<g class="pop" ${delay(0, 0.3 + i * 0.15)}>${img(`art/food/${f}.png`, 400 + i * 80, 335, 64)}</g>`).join('\n')}
</g>`,
    // 1: 판 위 머리싸움
    `<g class="sc s1" ${delay(1)}>
${text(480, 74, '차례로 두는 머리싸움', 34, t.ink, 800)}
${text(480, 108, '두는 시간이 정해져 있고, 혼자일 땐 CPU가 상대해요', 17, t.soft)}
${row(t, ['trip-board', 'memory', 'reversi', 'gomoku', 'baseball', 'sudoku'], 205, 1)}
${row(t, ['golf', 'bowling', 'cannon', 'alley'], 345, 1)}
</g>`,
    // 2: 손이 바쁜 대결
    `<g class="sc s2" ${delay(2)}>
${text(480, 74, '손이 바쁜 실시간 대결', 34, t.ink, 800)}
${text(480, 108, '한 기기를 나눠 잡거나 각자 폰으로', 17, t.soft)}
${row(t, ['hockey', 'slap', 'party', 'lane'], 205, 2)}
${row(t, ['blocks', 'triple', 'pop', 'swap'], 345, 2)}
</g>`,
    // 3: 폰 두 대
    `<g class="sc s3" ${delay(3)}>
${text(480, 74, '폰 두 대를 블루투스로', 34, t.ink, 800)}
${text(480, 108, '와이파이도 데이터도 없는 기내에서 각자 폰으로 대전해요', 17, t.soft)}
${phone(150)}${phone(810)}
${img('art/chars/bunny-happy.png', 150, 252, 90)}${img('art/chars/bear-happy.png', 810, 252, 90)}
<path d="M230 255 H340 M620 255 H730" stroke="${t.line}" stroke-width="5" stroke-dasharray="4 14" stroke-linecap="round"/>
${duo.map((g, i) => { const half = Math.ceil(duo.length / 2); const col = duo.length > 8 ? Math.floor(i / half) : 0; const row = duo.length > 8 ? i % half : i; const x = duo.length > 8 ? 410 + col * 140 : 480; return `<g class="pop" ${delay(3, 0.2 + i * 0.08)}>${text(x, 172 + row * 28, g.name, 16, t.ink, 700)}</g>`; }).join('\n')}
</g>`,
  ];
}

function svg(theme) {
  const t = THEMES[theme];
  const desc = `구름 위 놀이터의 게임 ${games.length}가지를 차례로 보여 줍니다: 차례로 두는 판 게임, 한 기기로 하는 실시간 대결, 폰 두 대 블루투스 대전.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="440" viewBox="0 0 960 440" role="img" aria-labelledby="hero-title hero-desc">
<title id="hero-title">구름 위 놀이터 — 비행기에서 둘이 하는 미니게임 모음</title>
<desc id="hero-desc">${esc(desc)}</desc>
<style>${css()}</style>
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t.sky[0]}"/><stop offset="1" stop-color="${t.sky[1]}"/></linearGradient></defs>
<rect width="960" height="440" rx="28" fill="url(#sky)"/>
<g class="fl" fill="${t.cloud}" opacity=".7"><ellipse cx="90" cy="70" rx="60" ry="22"/><ellipse cx="130" cy="58" rx="40" ry="22"/><ellipse cx="820" cy="400" rx="70" ry="22"/><ellipse cx="870" cy="388" rx="44" ry="22"/></g>
${scenes(t).join('\n')}
</svg>
`;
}

fs.mkdirSync(OUT, { recursive: true });
for (const theme of Object.keys(THEMES)) fs.writeFileSync(path.join(OUT, `hero-${theme}.svg`), svg(theme));
console.log(`게임 ${games.length}개, 그림 ${uris.size}장 → docs/readme/hero-light.svg·hero-dark.svg`);
