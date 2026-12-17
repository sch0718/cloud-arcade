# 미니 골프 채·연못·조작판 구현 계획

> 실행: 한 작업씩 차례로 하고, 작업마다 시험을 돌린 뒤 커밋한다. 설계: `docs/superpowers/specs/2026-12-17-golf-clubs-design.md`(값과 규칙은 설계를 따른다).

**목표:** 채 세 가지(퍼터·웨지·드라이버), 연못 벌타, 방향·채·세기 게이지 조작판, 시안대로 그린 코스를 미니 골프에 넣는다.

**구조:** 규칙은 `sim.ts` 순수 함수(같은 입력 → 같은 결과), 화면·입력·애니메이션은 `View.svelte`. 폰 두 대는 `{k:'shot', c, a, p}`만 주고받는다.

## 전체 제약

- 고치는 파일: `src/games/golf/sim.ts`, `src/games/golf/sim.test.ts`, `src/games/golf/View.svelte`만. `help.ts`·README·다른 게임·`src/games/index.ts`는 건드리지 않는다.
- 외부 글꼴·CDN·새 의존성 없음. 그림은 `art/places/<이름>.png`(이미 있는 파일)만.
- `sim.ts`에서 `Math.random`·시각을 쓰지 않는다. 드라이버 흔들림은 `State.seed` 해시로.
- 규칙에 Svelte 상태를 넘길 때 `$state.snapshot`. 상대 수를 적용할 때 다시 보내지 않는다(`fromPeer`). `isLocal(p) = !p.cpu && !p.remote`.
- 사용자에게 보이는 글·주석·커밋 메시지는 한국어. 커밋 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`는 붙이지 않는다(상위 세션이 정리).
- 검증 명령: `npx vitest run src/games/golf`, `npm run check`(오류 0), `npx vite build`.

---

### 작업 1: 규칙 — 채·연못·벌타 (`sim.ts`, `sim.test.ts`)

**만드는 것(이후 작업이 쓰는 이름):**
- `export type Club = 'putter' | 'wedge' | 'driver'`
- `export const CLUBS: { id: Club; name: string }[]` — 순서 퍼터·웨지·드라이버, 이름 `퍼터`·`웨지`·`드라이버`
- `Course.water?: [number, number, number, number, number][]` — `[x, y, w, h, r]`
- `Roll` = `{ path: P[]; end: P; inCup: boolean; air: number; penalty: 'water' | 'out' | null }`
- `roll(hole, from, club, angle, power): Roll`
- `shoot(prev, club, angle, power): { s: State; roll: Roll; holeDone: boolean }`
- `State.seed: number`, `init(seed = 0)`
- `driverWobble(s: State): number` — 지금 치는 사람(`s.turn`) 기준 흔들림(rad, |값| ≤ 0.052)
- `aimLength(hole, from, angle): number`
- `inWater(c: Course, x, y): boolean`(둥근 사각형 안인지)
- `pointIn(poly, x, y)`를 `export`한다(시험에서 다각형 안인지 볼 때 쓴다).

**순서:**
- [ ] 시험 먼저 쓴다(`sim.test.ts`). 기존 시험은 `roll(h, from, 'putter', a, p)`·`shoot(s, 'putter', a, p)`처럼 새 서명으로 고친다. 더할 시험:
  - 거리 순서: 1홀(`COURSES[0]`)에서 범퍼를 피한 줄(`y = tee[1] + 60`)로 오른쪽(`angle 0`) 세기 0.3: `퍼터 이동거리 < 웨지 < 드라이버`(이동거리 = `end.x - from.x`). 드라이버는 흔들림 없는 `roll`로 잰다.
  - 웨지가 범퍼를 넘는다: 3홀의 위 작은 범퍼 `[700,150,28]` 바로 앞(왼쪽 60px)에서 오른쪽으로 세기 0.2로 쳤을 때 `air > 0`, `penalty === null`, `end.x > 728`.
  - 웨지가 연못을 넘는다: 3홀 분수 연못 왼쪽(`[380, 280]`)에서 오른쪽 세기 0.4로 쳐서 `end.x > 580`, `penalty === null`.
  - 퍼터 연못 벌타: 3홀 `[380, 280]`에서 오른쪽 세기 0.5 퍼터 → `roll.penalty === 'water'`, `shoot` 뒤 친 사람 `strokes === 2`, `pos`가 친 자리 그대로.
  - OB: 1홀에서 위쪽(`angle = -π/2`)으로 웨지 세기 1 → `penalty === 'out'`, `end`가 친 자리. 4홀 막힌 곳 `rect(330,60,34,300)` 안에 떨어지게 쳐도 `'out'`.
  - 드라이버 흔들림: 같은 `seed`·`State`면 `driverWobble` 같은 값, `|w| ≤ 0.052`; seed 1~50 중 값이 둘 이상 다르다. `shoot(s, 'driver', a, p)`를 두 번 하면 `roll.end`가 같다.
  - 모든 홀에서 두 실제 출발점 `[tee[0], tee[1] ± 16]`의 `pathDist`가 `1e8`보다 작다.
  - 드라이버 터널링 회귀: 1홀 `[160, 264]`에서 `roll(0, p, 'driver', 73° rad, 1)`의 path 모든 점과 `end`가 `outline` 안(`pointIn`)이다. 모든 홀 출발점에서 16방향 드라이버 세기 1의 path 모든 점이 `outline` 안이고 `blocks` 밖이다(4홀·6홀처럼 안쪽 벽이 있는 홀 포함).
  - 7타 상한: 3홀 State에서 상대는 이미 끝났고(`done` 참) 친 사람 `strokes`가 6일 때 `[380, 280]`에서 퍼터를 연못에 빠뜨리면 점수표 그 홀 칸이 7이다.
  - 연못 가장자리 착지: 3홀 `[411.9, 280]`에서 오른쪽 웨지 세기 0.3(착지 `[579.9, 280]`, 연못 안)이면 `penalty === 'water'`, `end`가 친 자리.
  - OB(걸침): 1홀에서 왼쪽 울타리(x=80) 안쪽 5px 지점(`x = 85`)에 떨어지게 왼쪽으로 웨지를 치면 `penalty === 'out'`.
- [ ] `npx vitest run src/games/golf` → 새 시험이 실패하는지 본다.
- [ ] 구현:
  - 하위 스텝: 매 `DT` 단계에서 `n = max(1, ceil(속도 × DT / 4))`로 나눠(범퍼 반발 1.05배 뒤에도 5px을 넘지 않게 4로 나눈다) `n`번 이동·벽·범퍼·연못·홀컵 검사를 하고, 감속·정지 판정은 지금처럼 `DT` 단위로 한 번 한다(퍼터·웨지 결과는 거의 그대로).
  - 상수: `PUTTER = 0.6`, `DRIVER = 1.3`, `WEDGE_CARRY = 560`, `WEDGE_LAND = 0.3`, `WOBBLE = 0.052`. 거리 순서 시험이 안 맞으면 웨지 상수만 조정한다.
  - `roll`의 굴리기 부분을 내부 함수 `rollFrom(hole, x, y, vx, vy, path)`로 떼고, 매 단계 `inWater`면 `penalty: 'water'`, `end: from`으로 끝낸다(path는 빠진 곳까지).
  - 웨지: 착지점 `L = from + dir × WEDGE_CARRY × power`. path에 `from`→`L` 직선 점(약 10px 간격, 최소 12점, 마지막 점이 `L`)을 넣고 `air = L의 인덱스`(점 수 − 1). 화면은 `k = air`에서 높이 0이 된다. `L`이 `outline` 밖(`pointIn`)이거나 `blocks` 안이면 `penalty: 'out'`, `end: from`. 착지점에서 바깥 울타리·blocks 선분까지 거리가 `BALL` 미만이어도 `'out'`. 아니면 `L`에서 `VMAX × power × WEDGE_LAND` 빠르기로 `rollFrom`. 굴리기 전에 착지점이 `inWater`면 바로 `penalty: 'water'`, `end: from`.
  - `shoot`: 드라이버면 `angle + driverWobble(prev)`. 타수 `= min(MAX_STROKES, 타수 + (penalty ? 2 : 1))`. 나머지 흐름은 그대로. 새 홀로 넘어갈 때 `seed`는 그대로 둔다.
  - `driverWobble`: `seed`, `hole`, `turn`, `strokes[turn]`을 정수 해시(예: `Math.imul` 섞기, `makeRng(hash)()` 한 번)해서 `(r × 2 − 1) × WOBBLE`.
  - `aimLength`: 2px 간격으로 앞으로 나가며 벽 선분·범퍼까지 거리가 `BALL` 미만이 되는 첫 지점까지의 거리, 최대 `W`.
  - 코스: 2홀 `water: [[480, 250, 92, 76, 34]]`, 3홀 `bumps`에서 `[500,280,85]`를 빼고 `water: [[420, 200, 160, 160, 80]]`.
  - `distField`: `inWater`인 칸도 막는다.
- [ ] 호출부 임시 맞춤: `aim` 안의 `roll` 호출과 `View.svelte`의 `shoot` 호출에 우선 `'putter'`를 넘기고, `View.svelte`의 `init()`은 그대로 둔다(기본값 0). CPU 시험은 작업 2 전까지 `shoot(s, 'putter', …)`.
- [ ] `npx vitest run src/games/golf`와 `npm run check`(오류 0) 통과.
- [ ] 커밋: `미니 골프 규칙: 채 세 가지와 연못 벌타`

### 작업 2: CPU 채 고르기 (`sim.ts`, `sim.test.ts`)

**쓰는 것:** 작업 1의 `Club`, `roll`, `inWater`, `pathDist`. **만드는 것:** `pickClub(s: State): Club`, `aim(s, rnd, level): { club: Club; angle: number; power: number }`.

- [ ] 시험: `pickClub` — 3홀 출발(가운데 분수 연못이 홀컵 쪽 곧은 선을 막음) → `'wedge'`; 1홀 홀컵 바로 옆 50px → `'putter'`; 4홀 출발(멀고 곧은 선에 연못·범퍼 없음) → `'driver'`. 어려움 CPU 여섯 홀 시험은 `const a = aim(...); shoot(s, a.club, a.angle, a.power)`로 바꾸고 기준(24타 미만)을 유지한다.
- [ ] 구현: 곧은 선 판정은 선분과 원(범퍼 반지름 + `BALL`) 거리, 연못은 선분 위 4px 간격 점이 `inWater`인지. 탐색은 고른 채로 64방향 × 세기 `0.08~1.0` 12단계. 결과 점수: `inCup → -1`, 벌타 → `pathDist(from) + 200`, 그 외 `pathDist(end)`. 빗나감은 지금 `AIM_ERR` 그대로.
- [ ] `npx vitest run src/games/golf`와 `npm run check` 통과. 64방향은 그대로 둔다.
- [ ] 커밋: `미니 골프 CPU 채 고르기`

### 작업 3: 조작판과 폰 두 대 (`View.svelte`)

**쓰는 것:** `CLUBS`, `Club`, `aimLength`, `init(seed)`, `shoot(s, club, a, p)`, `aim`이 돌려주는 `club`.

- [ ] 시드: `const seed = net?.seed ?? newSeed()`, `init(seed)`, CPU rng `makeRng(seed ^ 0x51ed27)`.
- [ ] 메시지 `type Msg = { k: 'shot'; c: Club; a: number; p: number }`. `doShot(c, a, p, fromPeer = false)`에서 `shoot($state.snapshot(s) as State, c, a, p)`, `!fromPeer && isLocal(...)`일 때만 `net.send`. 대기열은 `doShot(x.c, x.a, x.p, true)`.
- [ ] 상태: `clubs = $state<[Club, Club]>(['putter','putter'])`(새 홀에서 둘 다 퍼터), `angle = $state(0)`(차례·홀이 바뀌면 `atan2(cup − 공)`), `gauge = $state<{ t: number } | null>(null)`, 조준을 바꿀 수 있는지 한 곳에서 정한다: `canAim = mine && !paused && !gauge`(포인터·단추·←→·1·2·3이 모두 이 조건을 쓴다)(rAF 루프에서 `paused`가 아니면 `t += dt`, 값 `v = 1 − |((t / 0.8) mod 2) − 1|`, 최소 0.05).
- [ ] 입력: 판 `pointerdown/move`로 `angle = atan2(손가락 − 공)`(`mine`이고 게이지가 멈췄을 때만, 놓아도 치지 않음). 조작판: 채 단추 3개(시안 `.seg.clubs` 단추의 인라인 SVG 그대로), 방향 `−`/`+`(1° = π/180), 표시는 `Math.round(deg)` 0~359. 「치기」 첫 누름 게이지 시작, 두 번째 누름은 세기 `v`를 읽고 `gauge = null`로 바꾼 뒤 `doShot(clubs[turn], angle, v)`(차례가 바뀌거나 홀이 바뀔 때도 `gauge = null`). 게이지 중에는 채·방향 단추 `disabled`. 키: `ArrowLeft/Right` ±1°, `Digit1/2/3` 채, `Space`·`Enter` 치기 단추와 같은 동작. `e.repeat`이면 아무것도 하지 않되 `Space`·`Enter` 반복은 `preventDefault`로 기본 동작도 막는다. 반복이 아닌 `Space`·`Enter`는 `e.target`이 `button`이나 `summary`면 전역에서 처리하지 않는다(기본 동작에 맡김). 내 차례가 아니면 조작판을 `disabled`로 두고 안내 글을 보인다.
- [ ] 점수표: `<details class="card"><summary>점수표</summary><table>`, 행 기준·1P·2P(선수 이름), 열 1~6홀과 합. 합 칸 `합계 (±n)`(끝낸 홀만 기준과 비교, 0이면 `±0`). 진행 중 홀은 지금 타수를 `class="now"`로 흐리게.
- [ ] `npm run check` 오류 0, `npx vitest run src/games/golf` 통과.
- [ ] 커밋: `미니 골프 조작판: 채·방향·세기 게이지·점수표`

### 작업 4: 그래픽 (`View.svelte`)

- [ ] `<defs>`: 시안의 `mow`, `grassbg`, `water`, `sh`(feDropShadow), `ballg`, `bump` 그대로(아이디 앞에 `golf-`를 붙여 겹치지 않게).
- [ ] 배경 `grassbg` 사각형, 홀별 명소 그림 `DECOR: { src: string; x: number; y: number; s: number }[][]`(설계의 그림 이름, 코스 밖 빈 곳에 1~2개, 투명도 0.9). 이어서 울타리 그림자 다각형 → 나무 테두리(22px `#c49a6c`) → 밝은 윗면(8px `#e0bf93`, `translate(-2 -3)`) → `mow` 잔디. 막힌 곳도 같은 세 겹.
- [ ] 모래(점무늬), 연못(그라디언트 둥근 사각형 + 흰 테두리 + 물결 두 줄, CSS `@keyframes`로 좌우 6px 천천히), 분수 연못 가운데 작은 물줄기 장식, 범퍼(그라디언트 + 그림자).
- [ ] 홀컵: 두 타원(`#2c2a28`, `#4a463f`), 흰 깃대 90px, 깃발 path와 홀 번호, 깃발 CSS 펄럭임(`transform-box: fill-box; transform-origin: left center; scaleX 0.9↔1` 1.2초). 깃대 그림자 타원.
- [ ] 공: 그림자 타원(`rx 11 ry 5`, 불투명 0.2) → 공. 애니메이션 중에는 친 공의 지나간 path를 흐린 흰 점선으로. 웨지 공중 구간(`k < air`)이면 `h = sin(π·min(k, air)/air) × 70`(`k ≥ air`면 0, 벌타로 착지 즉시 끝나도 마지막 프레임은 땅 위), 공을 가로판 `(0, −h)`, 세로판 `(+h, 0)`만큼 옮기고 반지름 `BALL × (1 + h/140)`, 그림자는 제자리.
- [ ] 조준선: 퍼터 `aimLength(hole, 공, angle)`, 다른 채 90px. 점선, 선수 색.
- [ ] 홀 시작 카드: `intro = $state<string | null>()`, 처음과 홀이 바뀔 때 `` `${n}홀 · ${이름} · 기준 ${par}타` ``를 1.4초. `busy`에 포함. 벌타면 애니메이션 끝에 공 자리에 `퐁당! +1타`/`OB! +1타`를 0.9초(`busy`에 포함). 글자는 지금처럼 `rotate({upright})`.
- [ ] `npm run check` 오류 0, `npx vite build` 성공, `npx vitest run` 전체 통과.
- [ ] 커밋: `미니 골프 그래픽: 줄무늬 잔디·나무 울타리·연못·깃발·공 그림자`

## 끝난 뒤 확인(이 세션)

- `npm test`, `npm run check`, `npx vite build`.
- diff를 읽어 결정성(같은 입력 → 같은 결과, `Math.random` 없음, 상대 수 다시 보내지 않음) 확인.
- 화면 확인(상위 세션): 그래픽, 채, 게이지, 폰 세로, 개발용 두 탭 연결(`src/net/link.ts`)로 한쪽이 홀 카드·벌타 안내 중일 때 상대 드라이버 샷이 한 번만 적용되고 양쪽 공·타수·차례가 같은지.
