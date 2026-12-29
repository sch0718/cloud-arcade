# 그림 이어 그리기 (커서용)

간식 팡팡·골목 막기의 임시 SVG 6장을 정식 그림으로 바꾸는 일이다. 코드는 캐러멜 투명도 한 줄만 더하면 된다.

커서 채팅에 이렇게 적으면 된다:

> `docs/superpowers/plans/2026-12-29-art-handoff.md`를 읽고 그대로 해 줘.

## 1. 브랜치

```sh
git fetch origin claude/inspiring-franklin-onz9j4
git switch claude/inspiring-franklin-onz9j4
npm install
python3 -c "import PIL" || python3 -m pip install pillow
```

PR이 이미 합쳐졌으면 `main`에서 새 브랜치를 만든다.

## 2. 그림 한 장 그리기

커서의 그림 생성 기능으로 **시트 한 장**을 그린다. 참조 그림으로 `public/art/pieces/candy.png`, `public/art/pieces/mint.png`, `public/art/food/orange.png`를 붙인다(`~/01.workspace/media/game-assets/cloud-arcade/style-ref.png`가 있으면 함께).

요청문:

> 참조 그림과 똑같은 화풍(굵고 부드러운 갈색 외곽선, 파스텔 색, 스티커처럼 깔끔한 채색, 왼쪽 위 하이라이트)의 게임 조각 6개. 1536x1024 가로 그림을 3x2 같은 크기 칸으로 나누고 칸마다 하나씩, 칸의 75% 크기로 가운데에 정면에서 본 모습으로 그린다.
> 위 줄 왼쪽부터: 1 동그란 보라색 블루베리 마카롱, 위에 작은 별 모양 블루베리 장식(파란 기가 도는 보라, 분홍 기 없음). 2 양쪽 바깥을 가리키는 빨간 화살촉 두 개(‹ ›)만, 하얀 테두리, 두 화살촉 사이 가운데는 완전히 비움. 3 빨간 점선 고리 하나, 하얀 테두리, 고리 안쪽은 완전히 비움.
> 아래 줄 왼쪽부터: 4 여섯 색 무지개 도넛, 가운데에 노란 별. 5 네모난 간식을 위에서 덮으며 흘러내리는 캐러멜 시럽, 아래쪽 절반은 물방울처럼 갈라져 비어 있음. 6 분홍 꽃이 핀 주황 화분.
> 배경과 비운 곳은 모두 단색 자홍 #FF00FF로 채운다. 그림자·그러데이션 배경·칸 경계선·글자·숫자 없음. 조각에는 자홍색을 쓰지 않고, 캐러멜까지 모두 불투명하게 칠한다(반투명이면 자홍이 비친다).

`~/01.workspace/media/game-assets/cloud-arcade/05-snacks/out.png`로 저장한다. 원본과 탈락본은 저장소에 넣지 않는다.

확인할 점: 여섯 칸이 순서대로 있는가, 2·3번 가운데가 비었는가, 1번이 기존 분홍 별사탕·갈색 추로스와 작은 크기에서도 헷갈리지 않는가.

## 3. 잘라 넣기

```sh
python3 scripts/art/slice-new.py
```

자홍 배경을 지우고 `public/art/pieces/`에 PNG 6장을 넣는다. 코드의 그림 경로를 `.png`로 바꾸고 임시 SVG를 지운다. 배경이나 칸이 잘못됐으면 까닭을 알려 주고 멈춘다. 이때 저장소 파일은 바뀌지 않는다.

캐러멜은 겹쳐도 아래 간식 색이 보여야 한다. 시트에서는 불투명하게 그렸으므로 `src/games/swap/View.svelte`의 `<style>`에 `.lock { opacity: 0.7; }`을 더하고 값을 눈으로 맞춘다.

## 4. 확인하고 올리기

```sh
node scripts/readme/build-hero.mjs
npm test && npm run check && npx vite build
npm run dev   # http://localhost:5183
```

- 간식 팡팡: 여섯 간식이 구별되는지, 줄·폭탄 표시와 캐러멜이 간식 위에 맞게 겹치는지 본다.
- 골목 막기: 담장 가운데 화분이 가로·세로 담장에서 모두 바로 서 있는지 본다.
- README 「출처」에 새 그림 6장을 커서로 만들었다고 적는다.

```sh
git add public/art/pieces src/data/gameArt.ts src/games/index.ts src/games/swap/View.svelte docs/readme README.md
git commit -m "간식 팡팡·골목 막기 정식 그림"
git push
```
