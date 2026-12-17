// 여행 내용 자료(파리·세비야·바르셀로나).
// 실제 방문 날짜는 공개 저장소·웹판에 넣지 않는다. 커밋하지 않는 visit-dates.local.ts가 있으면 앱 빌드에만 붙는다.
// 사실마다 출처는 docs/trip-sources.md에 항목 id별로 적어 두었다.
export type City = 'paris' | 'sevilla' | 'barcelona';

export interface Place {
  id: string;
  city: City;
  name: string;
  date?: string; // 방문일 'MM/DD'(visit-dates.local.ts가 있을 때만)
  blurb: string; // 40자 안팎 한 줄 설명
  fact: string; // 60자 안팎 역사·문화 사실 한두 문장
  price: number; // 게임 속 땅값(유로)
  icon: string; // 대표 이모지 하나
}

export interface Food {
  id: string;
  city: City;
  name: string;
  emoji: string;
  blurb: string; // 50자 안팎: 무엇인지와 먹는 법·유래
}

export interface Quiz {
  id: string;
  city: City;
  q: string;
  choices: [string, string, string, string];
  answer: 0 | 1 | 2 | 3;
  explain: string; // 50자 안팎
}

export const CITY_NAMES: Record<City, string> = { paris: '파리', sevilla: '세비야', barcelona: '바르셀로나' };

const LOCAL = import.meta.glob<{ DATES: Record<string, string> }>('./visit-dates.local.ts', { eager: true });
const DATES: Record<string, string> = Object.assign({}, ...Object.values(LOCAL).map((m) => m.DATES));

const PLACE_LIST: Omit<Place, 'date'>[] = [
  // 파리
  {
    id: 'paris-saintechapelle', city: 'paris', name: '시테 섬·생트샤펠',
    blurb: '파리가 시작된 작은 섬, 스테인드글라스가 반짝이는 성당이에요.',
    fact: '루이 9세가 가시 면류관 같은 성유물을 모시려고 지었고, 1248년에 봉헌됐어요.',
    price: 100, icon: '⛪',
  },
  {
    id: 'paris-louvre', city: 'paris', name: '루브르',
    blurb: '모나리자가 사는 세계에서 가장 유명한 미술관이에요.',
    fact: '원래 12세기 말 필리프 2세가 지은 요새였어요. 1793년에 미술관으로 문을 열었어요.',
    price: 120, icon: '🖼️',
  },
  {
    id: 'paris-montmartre', city: 'paris', name: '몽마르트·사크레쾨르',
    blurb: '언덕 꼭대기에 새하얀 성당이 기다리는 동네예요.',
    fact: '사크레쾨르의 돌은 비를 맞으면 방해석이 배어 나와 더 하얘져요. 1919년에 봉헌됐어요.',
    price: 140, icon: '🎨',
  },
  {
    id: 'paris-garnier', city: 'paris', name: '오페라 가르니에',
    blurb: '금빛 장식과 샹들리에가 반짝이는 오페라 극장이에요.',
    fact: '샤를 가르니에가 설계해 1875년에 문을 열었어요. 소설 『오페라의 유령』의 무대예요.',
    price: 170, icon: '🎭',
  },
  {
    id: 'paris-lafayette', city: 'paris', name: '갤러리 라파예트',
    blurb: '알록달록 유리 돔 아래에서 쇼핑하는 백화점이에요.',
    fact: '높이 43m 유리 돔은 1912년에 완성됐어요. 1976년부터 해마다 돔에 트리를 매달아요.',
    price: 190, icon: '🛍️',
  },
  {
    id: 'paris-eiffel', city: 'paris', name: '에펠탑',
    blurb: '밤마다 반짝반짝, 철로 만든 파리의 상징이에요.',
    fact: '1889년 만국박람회의 주인공으로 지었어요. 녹슬지 않게 7년마다 새로 칠해요.',
    price: 210, icon: '🗼',
  },
  {
    id: 'paris-versailles', city: 'paris', name: '베르사유 궁전',
    blurb: '거울의 방이 눈부신 루이 14세의 화려한 궁전이에요.',
    fact: '원래 루이 13세의 사냥 별장이었어요. 1682년부터 왕과 궁정이 이곳에서 살았어요.',
    price: 230, icon: '👑',
  },
  {
    id: 'paris-orsay', city: 'paris', name: '오르세 미술관',
    blurb: '커다란 시계 아래 인상파 그림이 가득한 미술관이에요.',
    fact: '1900년 만국박람회에 맞춰 지은 기차역이었어요. 1986년에 미술관으로 다시 태어났어요.',
    price: 260, icon: '🕰️',
  },
  {
    id: 'paris-champs', city: 'paris', name: '샹젤리제',
    blurb: '콩코르드 광장에서 개선문까지 이어진 반짝이 거리예요.',
    fact: '이름은 그리스 신화 속 영웅들의 낙원 「엘리시온 들판」이란 뜻이에요. 길이는 약 1.9km예요.',
    price: 280, icon: '✨',
  },
  // 세비야
  {
    id: 'sevilla-alcazar', city: 'sevilla', name: '알카사르',
    blurb: '타일과 정원이 예쁜 무데하르 양식 왕궁이에요.',
    fact: '1360년대 페드로 1세가 지은 궁전이 있어요. 지금도 왕실이 세비야에 오면 위층을 써요.',
    price: 160, icon: '🏰',
  },
  {
    id: 'sevilla-catedral', city: 'sevilla', name: '세비야 대성당·히랄다',
    blurb: '세상에서 가장 큰 고딕 성당과 종탑 히랄다예요.',
    fact: '히랄다는 원래 이슬람 사원의 첨탑이었어요. 성당 안에는 콜럼버스가 잠들어 있어요.',
    price: 180, icon: '🔔',
  },
  {
    id: 'sevilla-plazaespana', city: 'sevilla', name: '스페인 광장',
    blurb: '반달 모양 건물과 물길, 다리가 어우러진 광장이에요.',
    fact: '1929년 이베로아메리카 박람회를 위해 지었어요. 스페인 각 지방을 그린 타일 칸이 빙 둘러 있어요.',
    price: 210, icon: '🌉',
  },
  {
    id: 'sevilla-torredeloro', city: 'sevilla', name: '황금의 탑',
    blurb: '과달키비르강을 지키던 강가의 작은 탑이에요.',
    fact: '13세기 초 알모하드 왕조가 지었어요. 강물에 비친 금빛 때문에 이런 이름이 붙었대요.',
    price: 230, icon: '🌅',
  },
  {
    id: 'sevilla-santacruz', city: 'sevilla', name: '산타 크루스 지구',
    blurb: '구불구불 좁은 골목을 걷는 아기자기한 옛 동네예요.',
    fact: '세비야의 옛 유대인 지구(후데리아)였어요. 대성당과 히랄다가 바로 이 동네에 있어요.',
    price: 250, icon: '🌸',
  },
  {
    id: 'sevilla-triana', city: 'sevilla', name: '트리아나',
    blurb: '강 건너 도자기와 플라멩코의 동네예요.',
    fact: '옛날엔 뱃사람과 도공이 모여 살았어요. 지금도 타일·도자기를 굽는 전통이 이어져요.',
    price: 280, icon: '💃',
  },
  {
    id: 'sevilla-setas', city: 'sevilla', name: '메트로폴 파라솔(세타스)',
    blurb: '커다란 버섯처럼 생긴 나무 지붕 전망대예요.',
    fact: '독일 건축가 위르겐 마이어가 설계해 2011년에 완공됐어요. 지하에선 로마 유적을 볼 수 있어요.',
    price: 300, icon: '🍄',
  },
  // 바르셀로나
  {
    id: 'bcn-sagrada', city: 'barcelona', name: '사그라다 파밀리아',
    blurb: '100년 넘게 짓고 있는 가우디의 거대한 성당이에요.',
    fact: '1882년에 공사를 시작했고 이듬해 가우디가 맡았어요. 가우디는 이 성당 지하에 잠들어 있어요.',
    price: 220, icon: '⛪',
  },
  {
    id: 'bcn-batllo', city: 'barcelona', name: '카사 바트요',
    blurb: '뼈와 비늘을 닮은 장식이 신기한 가우디의 집이에요.',
    fact: '가우디가 1904~1906년에 고쳐 지었어요. 물결치는 지붕은 용의 등을 닮았대요.',
    price: 250, icon: '🐉',
  },
  {
    id: 'bcn-guell', city: 'barcelona', name: '구엘 공원',
    blurb: '알록달록 모자이크 도마뱀이 반겨 주는 언덕 공원이에요.',
    fact: '원래 고급 주택단지로 계획한 곳이었어요. 1926년에 모두의 공원으로 문을 열었어요.',
    price: 280, icon: '🦎',
  },
  {
    id: 'bcn-bunkers', city: 'barcelona', name: '벙커 델 카멜',
    blurb: '바르셀로나가 한눈에 내려다보이는 언덕 위 전망대예요.',
    fact: '스페인 내전 때 도시를 지키던 대공포 진지였어요. 언덕 높이는 262m예요.',
    price: 310, icon: '🌇',
  },
  {
    id: 'bcn-boqueria', city: 'barcelona', name: '보케리아 시장',
    blurb: '과일 주스와 하몬이 가득한 람블라스 거리의 시장이에요.',
    fact: '1217년 기록에 처음 나와요. 이름은 염소를 뜻하는 카탈루냐어 「복」에서 왔다고 해요.',
    price: 340, icon: '🍓',
  },
  {
    id: 'bcn-montjuic', city: 'barcelona', name: '몬주익',
    blurb: '분수와 성, 올림픽 경기장이 모여 있는 언덕이에요.',
    fact: '1929년 박람회 때 「마법의 분수」가 생겼고, 1992년 올림픽 주경기장도 이 언덕에 있어요.',
    price: 370, icon: '⛲',
  },
  {
    id: 'bcn-gotic', city: 'barcelona', name: '고딕 지구',
    blurb: '중세 골목과 대성당이 있는 바르셀로나의 옛 동네예요.',
    fact: '로마 성벽 흔적이 남은 가장 오래된 동네예요. 대성당 앞 성탄 시장은 1786년 기록에도 나와요.',
    price: 400, icon: '🏛️',
  },
];

export const PLACES: Place[] = PLACE_LIST.map((p) => ({ ...p, date: DATES[p.id] }));

export const FOODS: Food[] = [
  // 파리
  {
    id: 'food-croissant', city: 'paris', name: '크루아상', emoji: '🥐',
    blurb: '버터 반죽을 여러 번 접어 구운 초승달 빵이에요. 오스트리아 빵 「키펠」의 모양을 땄어요.',
  },
  {
    id: 'food-macaron', city: 'paris', name: '마카롱', emoji: '🍬',
    blurb: '아몬드 가루·달걀흰자로 구운 동글동글 과자 두 장 사이에 가나슈나 잼을 넣었어요.',
  },
  {
    id: 'food-baguette', city: 'paris', name: '바게트', emoji: '🥖',
    blurb: '밀가루·물·효모·소금으로 만드는 「막대기」 빵이에요. 2022년 유네스코 무형유산이 됐어요.',
  },
  {
    id: 'food-chocolatchaud', city: 'paris', name: '쇼콜라 쇼(핫초코)', emoji: '☕',
    blurb: '프랑스 아침의 따끈한 핫초코예요. 앙젤리나 찻집의 핫초코는 푸딩처럼 걸쭉하기로 유명해요.',
  },
  {
    id: 'food-crepe', city: 'paris', name: '크레프', emoji: '🥞',
    blurb: '얇게 부친 밀전병에 잼·설탕을 얹어 먹어요. 2월 2일 성촉절에 먹으면 1년이 행복하대요.',
  },
  {
    id: 'food-montblanc', city: 'paris', name: '몽블랑', emoji: '🌰',
    blurb: '달콤한 밤 퓌레를 국수처럼 짜고 생크림을 얹었어요. 눈 덮인 몽블랑산을 닮은 겨울 디저트예요.',
  },
  // 세비야
  {
    id: 'food-churros', city: 'sevilla', name: '추로스 콘 초콜라테', emoji: '🍫',
    blurb: '바삭하게 튀긴 추로스를 걸쭉한 핫초코에 콕 찍어 먹어요. 스페인의 대표 아침이에요.',
  },
  {
    id: 'food-jamon', city: 'sevilla', name: '하몬 이베리코', emoji: '🍖',
    blurb: '이베리코 흑돼지 뒷다리를 1년 넘게 숙성한 햄이에요. 최고급은 도토리를 먹고 자란 돼지예요.',
  },
  {
    id: 'food-tapas', city: 'sevilla', name: '타파스', emoji: '🍢',
    blurb: '술 한잔에 곁들이는 작은 요리예요. 잔을 「덮다(타파르)」라는 말에서 이름이 왔어요.',
  },
  {
    id: 'food-salmorejo', city: 'sevilla', name: '살모레호', emoji: '🍅',
    blurb: '토마토·빵·올리브유·마늘을 곱게 간 차가운 수프예요. 삶은 달걀과 하몬을 솔솔 얹어요.',
  },
  {
    id: 'food-sevilleorange', city: 'sevilla', name: '세비야 오렌지', emoji: '🍊',
    blurb: '날로 먹기엔 너무 쓴 오렌지예요. 대신 영국식 마멀레이드 재료로 아주 인기예요.',
  },
  {
    id: 'food-gazpacho', city: 'sevilla', name: '가스파초', emoji: '🥒',
    blurb: '토마토·오이·피망·빵을 갈아 만든 안달루시아의 차가운 수프예요. 여름에 시원하게 마셔요.',
  },
  // 바르셀로나
  {
    id: 'food-paella', city: 'barcelona', name: '파에야', emoji: '🥘',
    blurb: '「프라이팬」이란 뜻의 발렌시아 쌀 요리예요. 바닥의 누룽지 「소카라트」가 별미예요.',
  },
  {
    id: 'food-pantomate', city: 'barcelona', name: '판 콘 토마테', emoji: '🍞',
    blurb: '빵에 토마토를 쓱쓱 문지르고 올리브유·소금을 뿌린 카탈루냐 음식이에요. 하몬을 얹어도 좋아요.',
  },
  {
    id: 'food-cremacatalana', city: 'barcelona', name: '크레마 카탈라나', emoji: '🍮',
    blurb: '계피·레몬 향 커스터드 위 설탕을 바삭하게 그을린 디저트예요. 크렘 브륄레와 쌍둥이예요.',
  },
  {
    id: 'food-croqueta', city: 'barcelona', name: '크로케타', emoji: '🧆',
    blurb: '걸쭉한 베샤멜에 하몬이나 닭고기를 넣고 튀김옷을 입혀 튀겨요. 인기 만점 타파스예요.',
  },
  {
    id: 'food-turron', city: 'barcelona', name: '투론', emoji: '🍯',
    blurb: '꿀·설탕·달걀흰자에 아몬드를 섞은 크리스마스 과자예요. 딱딱한 것도 부드러운 것도 있어요.',
  },
  {
    id: 'food-escalivada', city: 'barcelona', name: '에스칼리바다', emoji: '🍆',
    blurb: '가지와 피망을 숯불 재에 구워 올리브유를 두른 카탈루냐 요리예요. 판 콘 토마테와 단짝이에요.',
  },
];

export const QUIZZES: Quiz[] = [
  // 파리
  {
    id: 'quiz-paris-eiffel', city: 'paris', q: '에펠탑이 완성된 해는 언제일까요?',
    choices: ['1789년', '1889년', '1900년', '1937년'], answer: 1,
    explain: '1889년 만국박람회의 주인공으로 지었어요. 귀스타브 에펠의 회사가 만들었어요.',
  },
  {
    id: 'quiz-paris-pyramid', city: 'paris', q: '루브르의 유리 피라미드를 설계한 건축가는 누구일까요?',
    choices: ['안도 다다오', '이오 밍 페이', '프랭크 게리', '자하 하디드'], answer: 1,
    explain: '미테랑 대통령이 직접 고른 이오 밍 페이의 작품이에요. 1989년에 문을 열었어요.',
  },
  {
    id: 'quiz-paris-buche', city: 'paris', q: '프랑스 크리스마스 케이크 「뷔슈 드 노엘」은 무슨 모양일까요?',
    choices: ['별', '눈사람', '통나무', '종'], answer: 2,
    explain: '겨울에 커다란 통나무를 태우던 풍습을 본떠 통나무 모양으로 만들어요.',
  },
  {
    id: 'quiz-paris-reveillon', city: 'paris', q: '프랑스에서 크리스마스이브에 밤늦게까지 함께 먹는 긴 저녁을 뭐라고 할까요?',
    choices: ['레베이용', '마티네', '갈레트', '아페리티프'], answer: 0,
    explain: '「깨어남(레베유)」에서 온 말이에요. 아침까지 깨어 있으며 즐겨요.',
  },
  {
    id: 'quiz-paris-phantom', city: 'paris', q: '오페라 가르니에가 무대인 소설은 무엇일까요?',
    choices: ['레 미제라블', '노트르담의 꼽추', '삼총사', '오페라의 유령'], answer: 3,
    explain: '가스통 르루가 1910년에 쓴 소설이에요. 실제 샹들리에 사고가 장면에 쓰였어요.',
  },
  {
    id: 'quiz-paris-orsay', city: 'paris', q: '오르세 미술관 건물은 원래 무엇이었을까요?',
    choices: ['기차역', '왕궁', '감옥', '시장'], answer: 0,
    explain: '1900년 만국박람회 때 지은 기차역이었어요. 1986년에 미술관이 됐어요.',
  },
  // 세비야
  {
    id: 'quiz-sevilla-giralda', city: 'sevilla', q: '세비야 대성당의 종탑 히랄다는 원래 무엇이었을까요?',
    choices: ['등대', '이슬람 사원의 첨탑', '성벽 감시탑', '시계탑'], answer: 1,
    explain: '이슬람 사원의 첨탑이었다가 성당의 종탑이 됐어요. 꼭대기엔 풍향계 조각이 있어요.',
  },
  {
    id: 'quiz-sevilla-columbus', city: 'sevilla', q: '세비야 대성당 안에 잠들어 있는 탐험가는 누구일까요?',
    choices: ['마젤란', '바스쿠 다가마', '콜럼버스', '아메리고 베스푸치'], answer: 2,
    explain: '크리스토퍼 콜럼버스와 아들 디에고가 이 성당에 묻혀 있어요.',
  },
  {
    id: 'quiz-sevilla-plaza', city: 'sevilla', q: '스페인 광장은 어떤 행사를 위해 지었을까요?',
    choices: ['1992년 세비야 엑스포', '1929년 이베로아메리카 박람회', '1888년 바르셀로나 만국박람회', '1982년 월드컵'], answer: 1,
    explain: '1929년 박람회를 위해 아니발 곤살레스가 설계했어요. 스타워즈에도 나왔어요.',
  },
  {
    id: 'quiz-sevilla-setas', city: 'sevilla', q: '메트로폴 파라솔의 별명 「세타스」는 무슨 뜻일까요?',
    choices: ['우산', '와플', '구름', '버섯'], answer: 3,
    explain: '스페인어로 「버섯」이에요. 세상에서 가장 큰 나무 구조물로 소개돼요.',
  },
  {
    id: 'quiz-sevilla-got', city: 'sevilla', q: '알카사르가 촬영지로 나온 드라마는 무엇일까요?',
    choices: ['왕좌의 게임', '셜록', '프렌즈', '기묘한 이야기'], answer: 0,
    explain: '「왕좌의 게임」 시즌 5 일부를 알카사르 등 세비야 곳곳에서 찍었어요.',
  },
  {
    id: 'quiz-sevilla-gordo', city: 'sevilla', q: '12월 22일 스페인 크리스마스 복권 추첨에서 당첨 번호를 노래로 불러 주는 사람은?',
    choices: ['오페라 가수', '산 일데폰소 학교 아이들', '왕실 근위대', '플라멩코 무용수'], answer: 1,
    explain: '산 일데폰소 학교 아이들이 번호와 당첨금을 노래로 불러요. 1등은 「엘 고르도」예요.',
  },
  // 바르셀로나
  {
    id: 'quiz-bcn-tio', city: 'barcelona', q: '카탈루냐 아이들의 크리스마스 친구 「카가 티오」는 무엇으로 만들었을까요?',
    choices: ['통나무', '눈', '초콜릿', '양털'], answer: 0,
    explain: '12월 8일부터 밥을 주고 담요를 덮어 줘요. 성탄에 두드리면 과자를 「싸」 줘요.',
  },
  {
    id: 'quiz-bcn-caganer', city: 'barcelona', q: '카탈루냐 구유 장식 속 인형 「카가네르」는 무엇을 하고 있을까요?',
    choices: ['기도', '응가', '낮잠', '춤'], answer: 1,
    explain: '빨간 모자 「바레티나」를 쓰고 바지를 내린 채 응가하는 농부 인형이에요.',
  },
  {
    id: 'quiz-bcn-sagrada', city: 'barcelona', q: '사그라다 파밀리아 공사가 시작된 해는 언제일까요?',
    choices: ['1782년', '1926년', '1882년', '1992년'], answer: 2,
    explain: '1882년 비야르가 시작했고 이듬해 가우디가 맡았어요. 지금도 짓는 중이에요.',
  },
  {
    id: 'quiz-bcn-olympics', city: 'barcelona', q: '몬주익 언덕에 주경기장이 있는 바르셀로나 올림픽은 몇 년에 열렸을까요?',
    choices: ['1988년', '1992년', '1996년', '2004년'], answer: 1,
    explain: '1992년 여름 올림픽 때 몬주익 주경기장을 중심으로 여러 경기장이 모였어요.',
  },
  {
    id: 'quiz-bcn-batllo', city: 'barcelona', q: '카사 바트요의 물결치는 지붕은 무엇의 등을 닮았다고 할까요?',
    choices: ['고래', '거북', '고양이', '용'], answer: 3,
    explain: '용의 등을 닮았대요. 지붕 십자가 탑은 산 조르디가 용을 찌른 창이라는 해석도 있어요.',
  },
  {
    id: 'quiz-bcn-drac', city: 'barcelona', q: '구엘 공원 모자이크 도마뱀의 별명 「엘 드락」은 무슨 뜻일까요?',
    choices: ['별', '해', '용', '꽃'], answer: 2,
    explain: '가우디의 모자이크 도마뱀을 사람들은 「엘 드락(용)」이라고 불러요.',
  },
];
