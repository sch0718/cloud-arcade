import type { Component } from 'svelte';
import type { GameProps } from '../app/types';

export type GameId = 'trip-board' | 'memory' | 'reversi' | 'gomoku' | 'sudoku' | 'lane' | 'baseball' | 'party' | 'slap' | 'blocks' | 'triple' | 'pop' | 'cannon' | 'hockey' | 'golf' | 'bowling' | 'swap' | 'alley';

export interface GameInfo {
  id: GameId;
  name: string;
  desc: string;
  icon: string;
  /** 섬 지도에 보이는 그림 */
  art: string;
  /** 협동 게임이면 승패 대신 '성공' */
  coop?: boolean;
  /** 혼자 할 때 CPU가 상대 */
  cpu: boolean;
  /** 폰 두 대 대전 됨 */
  duo?: boolean;
  load: () => Promise<{ default: Component<GameProps> }>;
}

export const GAMES: GameInfo[] = [
  {
    id: 'trip-board',
    duo: true,
    art: 'art/places/eiffel.png',
    name: '우리 여행 한 바퀴',
    desc: '파리·세비야·바르셀로나 명소를 사 모으는 주사위 여행',
    icon: '🎲',
    cpu: true,
    load: () => import('./trip-board/View.svelte'),
  },
  {
    id: 'memory',
    duo: true,
    art: 'art/food/macaron.png',
    name: '맛집 짝 맞추기',
    desc: '여행 먹거리·명소 카드의 짝을 찾아요',
    icon: '🃏',
    cpu: true,
    load: () => import('./memory/View.svelte'),
  },
  {
    id: 'reversi',
    duo: true,
    art: 'art/pieces/croissant.png',
    name: '쿠키 뒤집기',
    desc: '크루아상과 추로스, 사이에 끼우면 뒤집혀요',
    icon: '🥐',
    cpu: true,
    load: () => import('./reversi/View.svelte'),
  },
  {
    id: 'gomoku',
    duo: true,
    art: 'art/pieces/pink.png',
    name: '마카롱 오목',
    desc: '마카롱 다섯 개를 한 줄로!',
    icon: '🍬',
    cpu: true,
    load: () => import('./gomoku/View.svelte'),
  },
  {
    id: 'alley',
    duo: true,
    art: 'art/places/santa-cruz.png',
    name: '골목 막기',
    desc: '담장으로 길을 막으며 맞은편까지 먼저 가요',
    icon: '🪴',
    cpu: true,
    load: () => import('./alley/View.svelte'),
  },
  {
    id: 'sudoku',
    duo: true,
    art: 'art/food/orange.png',
    name: '과일 스도쿠',
    desc: '둘이 같이 푸는 협동 스도쿠',
    icon: '🍊',
    coop: true,
    cpu: false,
    load: () => import('./sudoku/View.svelte'),
  },
  {
    id: 'lane',
    art: 'art/chars/bear-happy.png',
    name: '동물 군단 줄 싸움',
    desc: '친구들을 불러 상대 성을 무너뜨려요',
    icon: '🏰',
    cpu: true,
    load: () => import('./lane/View.svelte'),
  },
  {
    id: 'baseball',
    duo: true,
    art: 'art/pieces/star.png',
    name: '숫자 야구',
    desc: '숨긴 세 자리 숫자를 스트라이크·볼로 맞혀요',
    icon: '⚾',
    cpu: true,
    load: () => import('./baseball/View.svelte'),
  },
  {
    id: 'party',
    art: 'art/food/churros.png',
    name: '파티 한마당',
    desc: '연타·멈추기·반응·박자! 먼저 세 판 이기면 승리',
    icon: '🎉',
    cpu: true,
    load: () => import('./party/View.svelte'),
  },
  {
    id: 'slap',
    art: 'art/chars/bunny-happy.png',
    name: '손바닥 짝!',
    desc: '앞뒤로 거리를 재다가 짝! 닿는 순간 몸을 빼서 피해요',
    icon: '✋',
    cpu: true,
    load: () => import('./slap/View.svelte'),
  },
  {
    id: 'blocks',
    duo: true,
    art: 'art/food/chocolat.png',
    name: '쿠키 블록 쌓기',
    desc: '줄을 채워 지우면 상대 판에 돌이 올라가요',
    icon: '🧱',
    cpu: true,
    load: () => import('./drop/blocks.svelte'),
  },
  {
    id: 'triple',
    duo: true,
    art: 'art/food/crepe.png',
    name: '간식 셋 맞추기',
    desc: '세 칸 기둥을 돌려 같은 간식 셋을 한 줄로',
    icon: '🍡',
    cpu: true,
    load: () => import('./drop/triple.svelte'),
  },
  {
    id: 'pop',
    duo: true,
    art: 'art/food/montblanc.png',
    name: '마카롱 퐁퐁',
    desc: '같은 색 넷을 붙여 터뜨리고 연쇄로 공격!',
    icon: '🫧',
    cpu: true,
    load: () => import('./drop/pop.svelte'),
  },
  {
    id: 'swap',
    duo: true,
    art: 'art/pieces/rainbow.svg',
    name: '간식 팡팡',
    desc: '이웃한 간식을 바꿔 팡! 90초 점수 대결',
    icon: '🍭',
    cpu: true,
    load: () => import('./swap/View.svelte'),
  },
  {
    id: 'cannon',
    duo: true,
    art: 'art/food/macaron.png',
    name: '간식 대포',
    desc: '걸어서 자리 잡고 캐릭터 특수탄을 쏴요. 바람을 읽어요',
    icon: '💥',
    cpu: true,
    load: () => import('./cannon/View.svelte'),
  },
  {
    id: 'hockey',
    art: 'art/food/macaron.png',
    name: '마카롱 에어하키',
    desc: '한 기기를 가운데 두고 마주 앉아 손가락으로 쳐요',
    icon: '🏒',
    cpu: true,
    load: () => import('./hockey/View.svelte'),
  },
  {
    id: 'golf',
    duo: true,
    art: 'art/places/eiffel.png',
    name: '여행 미니 골프',
    desc: '채 세 가지로 쳐요. 파리·세비야·바르셀로나 여섯 홀',
    icon: '⛳',
    cpu: true,
    load: () => import('./golf/View.svelte'),
  },
  {
    id: 'bowling',
    duo: true,
    art: 'art/pieces/bowling-pin.svg',
    name: '미니 볼링',
    desc: '위치·각도·휘기를 정하고 게이지를 보고 굴려요',
    icon: '🎳',
    cpu: true,
    load: () => import('./bowling/View.svelte'),
  },
];

export function gameById(id: GameId): GameInfo {
  return GAMES.find((g) => g.id === id)!;
}
