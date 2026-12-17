# 구름 위 놀이터 구현 계획

설계: `docs/superpowers/specs/2026-12-15-cloud-arcade-design.md`. 전역 지침에 따라 파일·순서·검증 중심으로 짧게 쓴다.

**목표:** 맥 앱으로 미니게임 6개를 고르고 끝까지 할 수 있게 한다. 그 뒤 안드로이드·블루투스.

**공통 제약**
- 인터넷 없이 돈다(외부 글꼴·CDN 금지).
- 규칙은 `rules.ts` 순수 함수: `init(opts) → State`, `apply(state, action) → State`, `legal(state)`, `winner(state)`. 화면은 규칙을 부르기만 한다.
- 여행 내용은 장소·먹거리·역사만. 숙소·예약·가족·주소 금지.
- 무거운 작업(빌드·로컬 모델)은 한 번에 하나. Codex 그림은 동시에 여러 장 가능, 디스크 10GB 아래로 내려가면 멈춤.

## 순서

| # | 할 일 | 파일 | 검증 |
|---|---|---|---|
| 1 | 그림 1차 시작(백그라운드): 캐릭터 시트 → 표정·명소·먹거리·배경 | `~/01.workspace/media/game-assets/cloud-arcade/`, `scripts/art/*.sh` | 모아보기 시트를 사람이 아닌 내가 먼저 보고 고름 |
| 2 | 틀: Vite + Svelte 5 + TS + Vitest, 시작(캐릭터 고르기)·섬 지도·게임 틀(머리줄·일시정지·결과)·저장·효과음, 임시 그림(이모지) | `package.json`, `vite.config.ts`, `src/app/*`, `src/core/*`, `src/data/characters.ts` | `npm test`, 인앱 브라우저에서 고르기 → 섬 → 빈 게임 → 섬 |
| 3 | 여행 데이터와 출처 | `src/data/trip.ts`, `docs/trip-sources.md` | 퀴즈·설명마다 출처 링크 |
| 4 | 쿠키 뒤집기 | `src/games/reversi/{rules,ai}.ts`, `View.svelte`, `rules.test.ts` | 시작 둘 곳 4개, 넘김, 끝 판정 시험 + 한 판 |
| 5 | 마카롱 오목 | `src/games/gomoku/…` | 가로·세로·대각 5목 시험, CPU가 4목을 막음 |
| 6 | 짝 맞추기 | `src/games/memory/…` | 맞추면 한 번 더, 다 맞추면 끝 |
| 7 | 우리 여행 한 바퀴 | `src/games/trip-board/…` | 구매·통행료·독점 두 배·공항 이동·파산·바퀴 수 끝 시험 + CPU끼리 한 판 |
| 8 | 과일 스도쿠 | `src/games/sudoku/…` | 생성한 판의 해가 하나뿐, 완성 판정 |
| 9 | 동물 군단 줄 싸움 | `src/games/lane/{sim,ai}.ts`, `View.svelte`(Canvas) | 시뮬레이션 CPU끼리 끝까지 돌아 승부가 남(`npm run sim:lane`) + 직접 한 판 |
| 10 | 그림 넣기 | `public/art/`, `src/data/*` | 모든 화면에 임시 그림이 남지 않음 |
| 11 | 맥 앱 | `src-tauri/` | `npx tauri build` → `.app` 실행, 와이파이 끄고 6개 게임 열기 |
| 12 | 안드로이드·블루투스 | `src-tauri/gen/android`, 플러그인 | 디스크·SDK 설치는 사용자 승인 뒤. 두 폰 연결 확인은 사람 |

각 단계 끝에 커밋한다. 4~9는 서로 다른 폴더라 순서를 바꿔도 된다. 검토는 6개 게임이 다 들어간 뒤 1회.
