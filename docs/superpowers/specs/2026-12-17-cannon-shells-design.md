# 간식 대포: 이동 게이지와 캐릭터별 포탄 설계

- 날짜: 2026-12-17
- 그림 시안: `docs/mockups/2026-12-17-art.html`의 「1. 간식 대포」(사용자 승인)
- 전제: 사용자 2명, 맥과 안드로이드 폰, 무료, 오프라인. 폰 두 대 대전은 같은 입력이면 같은 판이 나와야 한다.
- 이미 있는 것으로 안 되는 이유: 지금은 포탄이 한 가지이고 자리를 옮길 수 없어 판이 단조롭다(사용자 요청).

## 1. 이동 게이지

- `State`에 `move: number`(이번 차례에 남은 이동량)를 더한다. `init`과 `fire`(차례가 넘어갈 때)에서 `MOVE = 100`으로 채운다.
- 순수 함수 `walk(s, dir: -1 | 1, dt): State`를 `sim.ts`에 둔다. 차례인 사람(`s.turn`)만 움직인다.
  - 걷는 빠르기 `WALK_V = 70`(px/초). 한 걸음 `dx = dir * WALK_V * dt`.
  - 가파름: 지금 발 높이와 `8px` 앞 발 높이를 비교해, 오르는 높이가 `8 * MAX_SLOPE`(`MAX_SLOPE = 1.1`)보다 크면 움직이지 않는다. 내리막은 언제나 걸을 수 있다.
  - 비용: `|dx| * FLAT_COST + 오른 높이 * CLIMB_COST`(`FLAT_COST = 0.8`, `CLIMB_COST = 2`). 평지에서 100으로 약 125px 걷는다.
  - 남은 이동량이 비용보다 적으면 남은 만큼만(비례로 줄여) 걷고 0이 된다. 0이면 걷지 않는다.
  - 판 끝: `x`는 `[BODY, W - BODY]` 안. 상대 몸과 `2 * BODY + 4`보다 가까워지지 않는다.
  - 게임이 끝났으면(`over`) 아무것도 바꾸지 않는다.
- 발밑이 파이면 지금처럼 `body()`가 `groundAt`으로 몸 높이를 정하므로 저절로 내려간다.

## 2. 포탄 표 `src/games/cannon/shells.ts`

```ts
export type ShellId = 'yarn' | 'churu' | 'carrot' | 'hop' | 'seed' | 'cheek' | 'snow' | 'ice' | 'acorn' | 'foxfire' | 'honey' | 'bees';
export type ShellKind = 'plain' | 'split3' | 'bounce' | 'slide' | 'swarm';
export interface ShellDef {
  id: ShellId; name: string; note: string; kind: ShellKind;
  wind: number;  // 바람 배율
  speed: number; // 속도 배율
  grav: number;  // 중력 배율
  blast: number; crater: number; dmg: number; // 터지는 반경, 파이는 반경, 최대 피해(조각 하나 기준)
  fx: string;    // 터질 때 작은 조각 색
}
export const SHELLS: Record<ShellId, ShellDef>;
export const CHAR_SHELLS: Record<CharId, [ShellId, ShellId]>; // ① 기본탄, ② 특수탄
```

| 캐릭터 | ① | ② | 성질(처음 값, 균형 시험으로 조정 가능) |
|---|---|---|---|
| 모찌 | 털실 공 `yarn` | 츄르 세 갈래 `churu` | yarn 표준(바람1·속도1·중력1·blast60·crater34·dmg40). churu `split3`: 각도 −7°, 0, +7°로 3발, 각 blast40·crater22·dmg20 |
| 솜이 | 당근 `carrot` | 깡총 당근 `hop` | carrot 바람0.5·dmg38. hop `bounce`: 땅에 처음 닿으면 `vy = -0.55|vy|`, `vx *= 0.75`로 한 번 튀고 두 번째 닿을 때 터짐, dmg40 |
| 콩이 | 해바라기씨 `seed` | 볼주머니 폭탄 `cheek` | seed 속도1.12·blast54·crater30·dmg32. cheek 속도0.95·blast80·crater56·dmg42 |
| 펭구 | 눈덩이 `snow` | 얼음 미끄럼 `ice` | snow 표준. ice `slide`: 닿은 뒤 비탈 아래로 미끄러지다 멈춘 곳에서 터짐, dmg40 |
| 단풍 | 도토리 `acorn` | 여우불 `foxfire` | acorn 표준. foxfire 바람0·중력0.45·속도0.75·dmg36 |
| 곰도리 | 꿀단지 `honey` | 벌떼 `bees` | honey 속도0.85·dmg55. bees `swarm`: 떨어진 곳에서 벌 5마리가 ±80px 안으로 흩어져 각각 터짐, 각 blast32·crater16·dmg14 |

- 몸에 바로 맞으면 더하는 피해는 그 조각 `dmg`의 3/8(반올림). 표준탄이면 지금처럼 15.
- 미끄럼: 닿은 순간 미끄럼 속도 `v = vx * 0.6`에서 시작해, 매 `DT`마다 `v += 기울기 * 900 * DT`(기울기 = `(groundAt(x+4) - groundAt(x-4)) / 8`, 아래로 가는 쪽이 +), `v *= 0.985`, `x += v * DT`, `y = groundAt(x)`. `|v| < 12`가 되거나 240걸음이 지나면 그 자리에서 터진다. 몸에 닿으면 바로 터지고, 판 밖으로 나가면 터지지 않는다.
- 벌떼 퍼짐은 `makeRng((s.seed ^ Math.imul(s.shot + 1, 2654435761)) >>> 0)`로 정한다. `Math.random`은 쓰지 않는다. 벌마다 떨어진 곳에서 목표 `x`까지 작은 포물선 경로를 만들고 끝에서 `groundAt` 높이로 터진다.

## 3. 쏘기 결과 모양

```ts
export interface Boom { x: number; y: number; blast: number; crater: number; dmg: number; direct: Side | null }
export interface Part { path: [number, number][]; delay: number; boom: Boom | null; art: string }
export interface Shot { parts: Part[] }
export function trace(s, angle, power, shell: ShellId = 'yarn', from = s.turn): Shot
export function fire(prev, angle, power, shell: ShellId = 'yarn'): { s; shot; dmg }
```

- `Part.delay`는 그 조각이 몇 프레임 뒤에 출발하는지다. 세 갈래는 3조각 모두 0, 벌떼는 본체 1조각(`boom: null`) 뒤에 벌 5조각이 본체 경로 길이만큼 늦게 출발한다. 깡총·미끄럼은 한 조각 안에서 경로가 이어진다.
- 날기 계산은 지금 `trace`와 같고, `vx += s.wind * shell.wind * DT`, `vy += G * shell.grav * DT`, 처음 속도에 `shell.speed`를 곱한다.
- `fire`는 조각 순서대로 피해를 더하고 땅을 판다. 피해는 쏘기 전 판의 몸 위치로 잰다. 차례를 넘기면서 `move = MOVE`.
- 같은 `(s, angle, power, shell)`이면 `fire` 결과가 늘 같다.

## 4. 화면 `View.svelte`

- 그림: `ShellArt.svelte`(`id`를 받아 64×64 좌표의 `<g>`를 그림)에 시안 SVG를 옮긴다. 고르기 단추에는 시안 그대로의 그림을 쓰고, 날아가는 조각은 `Part.art`로 그린다(`churu-1` 츄르 한 개, `bee` 벌 한 마리, 나머지는 포탄 id). 날아가는 그림은 30px쯤으로 줄인다.
- 조작판(시안 「판 화면과 조작판」): `◀ [이동 게이지] ▶ 이동 64` · `[① 그림 이름] [② 그림 이름]` · `각도 48° · 힘 [게이지]`. 각도·힘 ± 단추와 「발사!」 단추는 없앤다.
- 맥: ←→ 누르고 있는 동안 걷기(화면 루프에서 `walk`), ↑↓ 각도 1°, 스페이스를 누르면 힘이 0부터 1.6초에 1까지 차고 떼면 발사, Enter는 지금 힘으로 발사, 1·2는 포탄 고르기.
- 폰: ◀▶ 단추를 누르고 있는 동안 걷기(pointerdown/up/cancel/leave). 쏘기는 지금처럼 판을 뒤로 당겼다 놓기.
- 걷는 동안 캐릭터 아래에 「걷는 중」 글자를 띄운다. 터질 때 포탄 `fx` 색의 작은 조각 6개가 흩어지는 짧은 효과를 넣는다.
- 각 사람의 포탄 선택(①/②)은 `aims[i].shell`(0|1)에 두고 판 내내 유지한다.

## 5. 폰 두 대

- 메시지: `{ k: 'walk', x, m }`(걷는 동안 0.1초마다, 멈출 때 한 번), `{ k: 'fire', x, shell, a, p }`.
- 받은 메시지는 모두 지금의 `pending` 대기열에 차례대로 넣고, 날아가는 중이 아닐 때 하나씩 적용한다.
  - `walk`: 지금 차례가 상대(`players[s.turn].remote`)일 때만 `s.x[s.turn] = x`, `s.move = m`. 보이기용이다.
  - `fire`: `s.x[s.turn] = x`로 놓은 뒤 `fire(…, shell)`. 그래서 걷는 메시지가 빠져도 두 폰의 판이 같다.
- 상대 메시지를 적용할 때는 다시 보내지 않는다(`fromPeer`). 무작위 값은 `net.seed`와 판 상태로만 만든다.

## 6. CPU

- 차례가 오면 `rng`로 정한다: 30%는 ② 특수탄, 30%는 왼쪽·오른쪽으로 0.3~0.8초 걷기(화면 루프에서 `walk`로 보이게 걷는다).
- 걷기가 끝나면 고른 포탄으로 `aim(s, rnd, level, shell)`을 한다. `aim`은 각 시도의 조각 터짐 중 상대에 가장 가까운 것을 거리로 쓰고, 터짐이 없으면 마지막 경로 점을 쓴다. 제 몸 근처 터짐은 지금처럼 벌점.

## 7. 시험 `sim.test.ts`

- 걸으면 `move`가 줄고 `x`가 바뀐다. `move`가 0이면 `x`가 그대로다. 오르막이 같은 거리 평지보다 더 많이 줄인다.
- 벽처럼 가파른 땅 앞에서는 못 오른다. 판 끝을 넘지 않는다.
- `carrot`은 같은 바람에서 `yarn`보다 덜 밀린다(바람 절반). `foxfire`는 바람이 달라도 경로가 같다.
- `churu`는 터짐이 3번, `bees`는 5번(판 안에 떨어질 때).
- `hop`은 첫 닿은 곳보다 멀리에서 터진다(경로에 땅에 닿은 뒤 다시 올라가는 점이 있다).
- `ice`는 비탈에 떨어지면 닿은 곳보다 낮은(y가 큰) 곳에서 터진다(직접 만든 비탈 땅으로).
- 같은 입력이면 `fire` 결과가 같다(포탄 12가지 모두).
- 균형: 어려운 CPU로 씨앗 1~8 평균 피해가 포탄마다 `yarn`의 0.5~1.6배 안이다.
- 차례가 넘어가면 `move`가 100으로 찬다.

## 범위 밖

다른 게임, `help.ts`, README, 소개 그림, 앱 빌드, 웹 배포.
