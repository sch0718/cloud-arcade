import type { CharId } from '../../data/characters';

export type ShellId = 'yarn' | 'churu' | 'carrot' | 'hop' | 'seed' | 'cheek' | 'snow' | 'ice' | 'acorn' | 'foxfire' | 'honey' | 'bees';
export type ShellKind = 'plain' | 'split3' | 'bounce' | 'slide' | 'swarm';

export interface ShellDef {
  id: ShellId;
  name: string;
  note: string;
  kind: ShellKind;
  wind: number;
  speed: number;
  grav: number;
  blast: number;
  crater: number;
  dmg: number;
  fx: string;
}

const standard = { kind: 'plain', wind: 1, speed: 1, grav: 1, blast: 60, crater: 34, dmg: 40 } as const;

export const SHELLS: Record<ShellId, ShellDef> = {
  yarn: { ...standard, id: 'yarn', name: '털실 공', note: '표준', fx: '#ff9eb5' },
  churu: { ...standard, id: 'churu', name: '츄르 세 갈래', note: '작은 탄 3발이 부채꼴로', kind: 'split3', blast: 40, crater: 22, dmg: 20, fx: '#ff9e7a' },
  carrot: { ...standard, id: 'carrot', name: '당근', note: '바람을 절반만', wind: 0.5, dmg: 38, fx: '#ff8a3d' },
  hop: { ...standard, id: 'hop', name: '깡총 당근', note: '한 번 더 튀고 터짐', kind: 'bounce', fx: '#f3b24a' },
  seed: { ...standard, id: 'seed', name: '해바라기씨', note: '멀리, 피해 조금 작게', speed: 1.12, blast: 54, crater: 30, dmg: 32, fx: '#3b3330' },
  cheek: { ...standard, id: 'cheek', name: '볼주머니 폭탄', note: '크게 터지고 깊게 팜', speed: 0.95, blast: 80, crater: 56, dmg: 42, fx: '#e8b97a' },
  snow: { ...standard, id: 'snow', name: '눈덩이', note: '표준', fx: '#f7fbff' },
  ice: { ...standard, id: 'ice', name: '얼음 미끄럼', note: '비탈 따라 미끄러져 터짐', kind: 'slide', fx: '#bfe8ff' },
  acorn: { ...standard, id: 'acorn', name: '도토리', note: '표준', fx: '#c8874a' },
  foxfire: { ...standard, id: 'foxfire', name: '여우불', note: '바람 없이 곧게', wind: 0, grav: 0.45, speed: 0.75, dmg: 36, fx: '#7fd3ff' },
  honey: { ...standard, id: 'honey', name: '꿀단지', note: '덜 날지만 피해 크게', speed: 0.85, dmg: 55, fx: '#ffd56a' },
  bees: { ...standard, id: 'bees', name: '벌떼', note: '흩어진 벌 5마리가 터짐', kind: 'swarm', blast: 32, crater: 16, dmg: 32, fx: '#ffd23f' },
};

export const CHAR_SHELLS: Record<CharId, [ShellId, ShellId]> = {
  cat: ['yarn', 'churu'],
  bunny: ['carrot', 'hop'],
  hamster: ['seed', 'cheek'],
  penguin: ['snow', 'ice'],
  fox: ['acorn', 'foxfire'],
  bear: ['honey', 'bees'],
};
