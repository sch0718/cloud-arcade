# 간식 대포 이동·포탄 구현계획

> 설계: `docs/superpowers/specs/2026-12-17-cannon-shells-design.md`(이하 「설계」). 수치·규칙·메시지 모양은 설계를 그대로 따른다. 이 계획은 파일·순서·검증만 적는다.

**목표:** 차례마다 이동 게이지로 걷고, 캐릭터마다 포탄 두 가지를 골라 쏜다. 폰 두 대에서도 같은 판이 나온다.

**기술:** Svelte 5 runes, TypeScript, Vitest. 외부 글꼴·CDN 금지.

## 지켜야 할 것

- 규칙은 순수 함수(`sim.ts`, `shells.ts`)에 두고 Vitest로 시험한다. 화면이 규칙에 상태를 넘길 때는 `$state.snapshot(s) as State`.
- 무작위 값은 판 상태(`s.seed`, `s.shot`)나 CPU 전용 `rng`로만 만든다. `sim.ts`·`shells.ts`에서 `Math.random` 금지.
- 상대 폰 메시지를 적용할 때 `net.send`를 다시 부르지 않는다(`fromPeer`).
- 건드리지 않는 파일: `src/games/index.ts`, `src/games/help.ts`, `src/games/bowling/`, `src/games/land/`, `src/games/golf/`, README.
- 사용자에게 보이는 글과 주석은 한국어.
- 검사 명령: `npx vitest run src/games/cannon`, `npm test`, `npm run check`(오류 0), `npx vite build`. Codex 샌드박스에서 실패하면 그대로 두고 상위 세션이 돌린다.

## 파일

| 파일 | 할 일 |
|---|---|
| `src/games/cannon/shells.ts` (새) | `ShellId`, `ShellKind`, `ShellDef`, `SHELLS`, `CHAR_SHELLS`(설계 2절 표) |
| `src/games/cannon/sim.ts` | `State.move`, `walk`, `Boom`/`Part`/`Shot`, `trace`/`fire`에 `shell`, 깡총·미끄럼·세 갈래·벌떼, `aim`에 `shell` |
| `src/games/cannon/sim.test.ts` | 설계 7절 시험. 기존 시험은 새 `Shot` 모양에 맞게 고친다(`shot.boom` → `shot.parts[0].boom` 등) |
| `src/games/cannon/ShellArt.svelte` (새) | 시안 SVG를 `id`별 `<g>`로. 날아가는 조각용 `churu-1`, `bee` 포함 |
| `src/games/cannon/View.svelte` | 조작판, 키·단추 걷기, 스페이스 힘 모으기, 포탄 고르기, 조각별 애니메이션·효과, 폰 두 대 메시지, CPU 걷기·포탄 |

## Task 1: 포탄 표와 이동 규칙

1. `shells.ts`를 설계 2절대로 만든다. `CHAR_SHELLS`: cat `['yarn','churu']`, bunny `['carrot','hop']`, hamster `['seed','cheek']`, penguin `['snow','ice']`, fox `['acorn','foxfire']`, bear `['honey','bees']`. `name`·`note`는 시안 글자(예: 털실 공/표준, 당근/바람을 절반만).
2. `sim.ts`에 `MOVE`, `WALK_V`, `MAX_SLOPE`, `FLAT_COST`, `CLIMB_COST`와 `State.move`를 더하고 `init`에서 `move: MOVE`.
3. 먼저 시험을 쓴다(`sim.test.ts`, `describe('이동')`):
   - 평지에서 `walk(s, 1, 0.1)` → `x` 증가, `move` 감소.
   - `move: 0`이면 `x` 그대로.
   - 같은 `dx`에서 오르막이 평지보다 `move`를 더 줄인다(땅 배열을 직접 만든 `State`로).
   - 앞에 벽(높이 차 60px)이 있으면 몇 번 걸어도 벽 앞을 못 넘는다.
   - 판 끝(`x = BODY`)에서 `dir = -1`로 걸어도 `BODY` 아래로 안 간다. 상대 몸 `2 * BODY + 4` 안으로 못 들어간다.
   - 같은 구간을 `walk(s, 1, 0.5)` 한 번과 `walk(…, 1, 0.05)` 열 번으로 걸으면 `x`·`move`가 ±2 안에서 같다. 땅 두 가지로: 오르내림이 있는 땅, 그리고 `x = 100`에서 `x = 116`부터 60px 높아지는 벽(둘 다 `x = 108`에서 멈춰야 한다).
4. `walk`를 설계 1절대로 구현한다. 작은 걸음은 열 경계(`COL`의 배수)를 넘지 않게 자른다: 한 걸음은 지금 `x`에서 다음 열 경계까지와 남은 `dx` 중 짧은 쪽. 걸음마다 1~4를 되풀이하고, 가파름에 막히면 그 자리에서 끝낸다. 그래서 `dt`를 어떻게 나눠도 같은 열 경계에서 멈춘다. 새 `State`를 돌려주고 입력을 바꾸지 않는다.
5. `npx vitest run src/games/cannon` 통과 확인 후 커밋: `대포: 이동 게이지 규칙과 포탄 표`.

## Task 2: 포탄 날기와 터짐

1. 먼저 시험(`describe('포탄')`):
   - `carrot`은 바람 60과 0의 터진 x 차이가 `yarn`보다 작다(대략 절반). 지형은 평지(`ground` 전부 380)로 만들고, 두 탄 모두 땅에 떨어지는 입력(45°, 0.5)으로 비교한다.
   - `foxfire`는 `wind: -60`과 `wind: 60`의 경로가 같다.
   - `churu`는 터짐이 있는 조각이 3개, `bees`는 5개(`init(1)`, 45°, 0.55처럼 판 안에 떨어지는 입력).
   - `hop`은 경로에 땅에 닿은 뒤 y가 다시 작아지는 구간이 있고, 터진 x가 첫 닿은 x보다 쏜 방향으로 멀다. 높이 380 평지·바람 0·20°·0.5(첫 닿음이 땅 아래로 들어가는 경우)도 같은 시험에 넣는다.
   - `ice`: `x: [150, 850]`, 바람 0, `ground[k] = 320 + 0.12 * k`, 30°, 힘 0.5로 turn 0과 1 모두(1은 오르막 쪽으로 쏜 경우) 터짐이 판 안에 있고 그 y가 첫 닿은 점 y보다 크다.
   - `bees`: 본체가 판 밖으로 나가면 터짐 0번. 벌 목표는 `[0, W - 1]` 안.
   - 12가지 포탄 모두 같은 입력 두 번의 `fire` 결과가 `toEqual`.
   - `move: 17`인 상태로 `fire`하면 결과 `s.move === MOVE`이고 입력 상태의 `move`는 17 그대로.
   - 균형: `aim(s, () => 0.5, 'hard', shell)`로 고른 값을 같은 `shell`로 `fire`해, 씨앗 1~8, turn 0과 1 모두(turn 1은 `{ ...init(seed), turn: 1 }`) 상대 피해 `dmg[1 - s.turn]` 평균이 포탄마다 `yarn`의 0.5~1.6배. 안 맞으면 설계 2절 수치를 조정하고 바꾼 값을 설계 문서 표에도 고친다.
2. `Boom`, `Part`, `Shot`, `trace(s, angle, power, shell = 'yarn', from = s.turn)`, `fire(prev, angle, power, shell = 'yarn')`를 설계 3절대로 구현한다. 날기 한 조각은 내부 함수 `fly(s, x, y, vx, vy, def, from, opts)`로 두고 `split3`·`bounce`·`slide`·`swarm`이 그것을 부른다.
3. 기존 시험을 새 모양에 맞게 고친다(뜻은 그대로). `View.svelte`의 `shot.path`·`shot.boom` 참조와 미리 보기의 `t.path`도 `parts[0]`으로 최소한만 옮겨 `npm run check`가 오류 0으로 남게 한다(제대로 된 화면은 Task 4).
4. `damageOf(s, shot): [number, number]`를 `fire`에서 떼어 내 `fire`와 `aim`이 같이 쓴다. 배열은 플레이어 번호 순서(`[0번 피해, 1번 피해]`)이고, CPU 점수는 내 피해 `dmg[s.turn]`, 상대 피해 `dmg[1 - s.turn]`으로 읽는다. `aim(s, rnd, level, shell = 'yarn')`은 설계 6절의 점수로 고른다.
5. `npx vitest run src/games/cannon`과 `npm run check` 통과 확인 후 커밋: `대포: 캐릭터별 포탄 두 가지`.

## Task 3: 포탄 그림

1. `ShellArt.svelte`: `let { id }: { id: string } = $props()`. 시안 `docs/mockups/2026-12-17-art.html` 「1. 간식 대포」의 포탄 12가지 `<svg viewBox="0 0 64 64">` 안쪽을 `{#if id === …}` 갈래로 옮긴다. `churu-1`은 츄르 막대 하나(가운데 것), `bee`는 벌 한 마리(벌떼 그림의 첫 마리를 `translate(32 32)`로 64×64 가운데에).
2. `{@html}`은 쓰지 않는다. 시안의 `<text>꿀</text>`도 그대로 둔다.
3. `npm run check` 오류 0 확인 후 커밋: `대포: 포탄 그림`.

## Task 4: 화면과 조작

1. `aims`를 `{ a, p, shell: 0 | 1 }[]`로 바꾸고 두 칸 모두 `shell: 0`으로 시작한다. 각도·힘을 바꾸는 모든 곳(`doFire`, `pmove`, 키)은 `aims[i] = { ...aims[i], a, p }`처럼 `shell`을 보존한다. 내 포탄 id는 `CHAR_SHELLS[players[i].char][aims[i].shell]`. 이 Task에서 `doFire(a, p, shell, x, fromPeer = false)`로 바꿔 로컬 발사·CPU 발사에 포탄을 넘기고, `anim`에 `shell`을 담아 효과에 쓴다. 같은 Task에서 `fire` 메시지도 `{ k: 'fire', x, shell, a, p }`로 바꾸고 받는 쪽은 `doFire(m.a, m.p, m.shell, m.x, true)`로 부른다(Task 5 2번과 받은 값 확인을 여기서 먼저 한다). 두 폰 판이 갈리는 중간 상태를 만들지 않기 위해서다.
2. 조작판을 시안 「판 화면과 조작판」대로 바꾼다: 이동(◀ 게이지 ▶, `이동 {Math.round(s.move)}`), 포탄 고르기 두 단추(`<svg viewBox="0 0 64 64" width="26" height="26"><ShellArt id=…/></svg>` + `①/② 이름`), `각도 N° · 힘 [게이지]`. 각도·힘 ± 단추와 「발사!」 단추는 지운다. 시안의 `.move`, `.gauge`, `.seg` CSS를 가져온다. 지금 `svg { width: 100%; height: 100% }` 규칙은 놀이판 SVG에만 걸리게 클래스(`.board`)로 좁힌다. 날아가는 그림은 판 안에서 `<g transform="translate(x-15 y-15) scale(30/64)">`로 30px.
3. 걷기: `walking = $state<-1 | 0 | 1>(0)`. 멈춤은 키·단추 해제와 입력 취소가 모두 같은 `stopWalk()`를 부른다. `stopWalk()`는 실제로 걷던 중이면 `walking = 0` 뒤 그 차례의 마지막 `x`·`move`로 `walk` 메시지를 한 번 보낸다(Task 5에서 `net` 연결). 발사로 멈출 때는 `fire` 메시지보다 먼저 보낸다. 화면 루프(`loop`)에서 `mine && walking && !drag && !charging`이면 `s = walk($state.snapshot(s) as State, walking, dt)`. ◀▶ 단추는 `onpointerdown`→걷기 시작, `onpointerup/cancel/leave`→멈춤. 맥 ←→ `keydown`(반복 무시)→시작, `keyup`→멈춤. 걷는 사람 아래에 「걷는 중」 글자.
4. 힘 모으기: 스페이스 `keydown`(반복 무시)→`charging = { turn: s.shot }`, `aims[i].p = 0`; 루프에서 `p = min(1, p + dt / 1.6)`; `keyup`→`charging`이 살아 있고 `charging.turn === s.shot && mine && !paused`일 때만 지금 `p` 그대로 발사(최소 힘은 `sim`이 자른다), 어느 경우든 `charging = null`. 취소되면 `charging = null`이라 다시 놓아도 쏘지 않는다. Enter는 지금 힘으로 발사. ↑↓ 각도 ±1. `1`·`2` 키는 포탄 고르기.
5. 애니메이션: `anim.k`는 전체 프레임. 조각마다 `k - part.delay`가 경로 안이면 `ShellArt id={part.art}`를 30px로 그린다. 조각 경로 끝에 닿으면 그 `boom`을 `boom.blast` 반지름 원으로 보이고 `play('hit')`, `SHELLS[shell].fx` 색 작은 원 6개가 흩어지는 CSS 효과. 마지막 조각이 끝나면(`delay + path.length` 최댓값) 합산 피해 숫자를 한 번 띄우고, 여운(터짐 있으면 0.7초, 없으면 0.2초) 뒤 `s = next`.
6. 미리 보기 점선은 고른 포탄으로 `trace({ ...s, wind: 0 }, a, p, shell)`의 가운데 조각(세 갈래는 `parts[1]`, 그 밖은 `parts[0]`) 앞부분.
7. 입력 취소(설계 4절): `paused`가 켜질 때·`window` blur·차례 바뀜·`anim` 시작 때 `stopWalk()`, `charging = null`, `drag = null`. 놓을 때(`pup`, 스페이스 keyup)도 `mine && !paused`를 다시 본다. 힘 모으는 중 Enter 무시.
8. 수동 확인은 상위 세션이 한다. `npm run check` 오류 0 확인 후 커밋: `대포: 이동·포탄 조작판`.

## Task 5: 폰 두 대와 CPU

1. `Msg = { k: 'fire'; x: number; shell: ShellId; a: number; p: number } | { k: 'walk'; x: number; m: number }`.
2. `doFire(a, p, shell: ShellId, x, fromPeer = false)`: 받은 값 확인 뒤 `s.x[i] = x`로 화면 상태에 먼저 놓고, `const snap = $state.snapshot(s) as State` 뒤 `fire(snap, a, p, shell)`. 내가 쏠 때 `x`는 `s.x[i]`. 로컬일 때만 `net?.send({ k: 'fire', x, shell, a, p })`.
3. 걷기 보내기: 로컬이 걷는 동안 0.1초마다, 멈출 때 한 번 `net?.send({ k: 'walk', x: s.x[i], m: s.move })`.
4. 받기(설계 5절 받은 값 확인 포함: `x`·`m` 자르기, `Number.isFinite`, 모르는 `shell`은 ①): 모든 메시지를 `pending`에 넣고, `!anim && !paused`일 때 하나씩 적용한다. `walk`는 `players[s.turn].remote`일 때만 `x`·`move`를 바꾸고 보내지 않는다. `fire`는 `doFire(m.a, m.p, m.shell, m.x, true)`.
5. CPU: 차례마다 한 번만 `rng`로 `shell`(30% ②)과 걷기(30%, 방향 ±1, 0.3~0.8초)를 정해 `cpuPlan = { shot: s.shot, shell, dir, left }`에 둔다(`cpuPlan.shot !== s.shot`일 때만 새로 정한다. `s`를 읽는 `$effect`가 걷는 동안 다시 돌아도 다시 뽑지 않게). 걷기는 화면 루프에서 `cpuPlan.left`를 줄이며 `walk`로 진행하고, 0이 되면 조준 타이머를 한 번만 건다: 1.1초 뒤 `cpuAim(snapshot, rng, level, shellId)` 후 `doFire`. 일시정지·판 끝·차례 바뀜에서 타이머를 치운다.
6. 기존 `doFire` 막기 조건(`anim`, `s.over`, 로컬·CPU 아닌데 fromPeer 아님)을 유지한다.
7. `npm test`, `npm run check`, `npx vite build` 확인 후 커밋: `대포: 폰 두 대 걷기·포탄 메시지와 CPU`.

## 끝 검증

- `npm test` 전부 통과, `npm run check` 오류 0, `npx vite build` 성공.
- 상위 세션 화면 확인(`npm run dev`로 두 탭을 열어 탭 대전): 맥 ←→ 걷기와 게이지 감소, 스페이스 꾹 눌러 발사, 포탄 그림이 날아감, 폰 ◀▶ 걷기, 탭 두 개 대전에서 걷는 모습과 같은 결과, 도움말을 열었다 닫은 뒤 스페이스를 놓아도 쏘지 않음.
