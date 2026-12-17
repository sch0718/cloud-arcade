# 작업 지침

- 전제: 사용자 2명, 맥북 한 대와 안드로이드 폰, 무료, 인터넷 없이 돈다. 웹판은 https://cloud-arcade.sch0718.dev(정적 파일, `sh scripts/deploy-web.sh`)로 공개하고 저장소도 공개다. 설계는 `docs/superpowers/specs/2026-12-15-cloud-arcade-design.md`.
- 규칙은 순수 함수(`rules.ts`·`sim.ts`)로 두고 Vitest로 시험한다. 화면에서 규칙에 Svelte 상태를 넘길 때는 `$state.snapshot`으로 바꾼다(`structuredClone`이 프록시를 못 복사함).
- 외부 글꼴·CDN을 쓰지 않는다(오프라인).
- 폰 두 대 대전 게임은 무작위 값을 `net.seed`로만 만들고, 손으로 둔 수는 `net.send`로 보낸다. 상대 수를 적용할 때 다시 보내지 않는다(`fromPeer`).
- 안드로이드 빌드는 `source scripts/android-env.sh` 뒤에. Kotlin 플러그인은 JS에서 `plugin:` 대신 앱 명령 `nearby_call`로 부른다(앱 안 플러그인은 권한 목록이 없어 막힘).
- 저장소·웹판이 공개라 동행·여행 날짜·숙소·예약·가족·주소를 넣지 않는다. 실제 방문 날짜는 커밋하지 않는 `src/data/visit-dates.local.ts`에만 두고(앱 빌드에만 붙음), 웹판은 커밋된 코드로만 만든다. 새 사실은 출처를 `docs/trip-sources.md`에 적는다.
- 그림 원본은 `~/01.workspace/media/game-assets/cloud-arcade/`에 두고 쓰는 것만 `public/art/`로 복사한다.
- 게임을 더하거나 규칙·조작을 바꾸면 `src/games/help.ts`(앱의 「하는 법」 창)와 README 게임 표를 같이 고치고, 게임 수가 바뀌면 `node scripts/readme/build-hero.mjs`로 소개 그림을 다시 만든다.
- 할 일은 금붕어 T-0240(라벨 `cloud-arcade`), 기록은 개인 위키 `projects/cloud-arcade/`.
