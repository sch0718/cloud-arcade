# 간식 팡팡·골목 막기 구현계획

설계: `docs/superpowers/specs/2026-12-29-swap-alley-design.md`

- [x] 1. 간식 팡팡 규칙 `src/games/swap/rules.ts`, CPU `ai.ts`, 시험 `rules.test.ts`
- [x] 2. 골목 막기 규칙 `src/games/alley/rules.ts`, CPU `ai.ts`, 시험 `rules.test.ts`
- [x] 3. 임시 그림 6장(`public/art/pieces/*.svg`)과 그림 목록 `src/data/gameArt.ts`
- [x] 4. 간식 팡팡 화면: 밀기·누르기, 터짐·떨어짐, CPU, 폰 두 대, 쉬기, 끝
- [x] 5. 골목 막기 화면: 걷기·담장 미리보기, CPU, 차례 시간, 폰 두 대에서 판 돌리기
- [x] 6. 게임 목록·「하는 법」·README·`docs/two-phones.md`·소개 그림
- [x] 7. 확인: `npm test`, `npm run check`, `npx vite build`, 브라우저에서 CPU전과 탭 두 개 대결
- [ ] 8. 정식 그림: `2026-12-29-art-handoff.md` (커서가 있는 기기)
- [ ] 9. 안드로이드 APK를 만들어 실제 폰 두 대에서 확인: 밀기 느낌, 블루투스 지연, 쉬기, 「한 판 더」
- [ ] 10. 실제로 해 보고 CPU 수준과 90초가 알맞은지 정하기
