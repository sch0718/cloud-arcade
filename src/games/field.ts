// 가로로 그린 놀이판을 세로 화면에서는 돌려 그린다(왼쪽 → 아래).
// 판 좌표는 늘 가로 기준(w×h)이고, 눌린 곳은 돌린 그룹 기준으로 되돌려 읽는다.
export function fieldBox(w: number, h: number, portrait: boolean) {
  return portrait ? { vb: `0 0 ${h} ${w}`, t: `translate(0 ${w}) rotate(-90)` } : { vb: `0 0 ${w} ${h}`, t: '' };
}

export function toLocal(g: SVGGraphicsElement, e: { clientX: number; clientY: number }) {
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(g.getScreenCTM()!.inverse());
  return { x: p.x, y: p.y };
}

export type Level = 'easy' | 'normal' | 'hard';
export const LEVELS: { id: Level; label: string }[] = [
  { id: 'easy', label: '쉬움' },
  { id: 'normal', label: '보통' },
  { id: 'hard', label: '어려움' },
];
