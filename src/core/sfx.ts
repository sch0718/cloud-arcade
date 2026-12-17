// WebAudio로 효과음을 합성한다(소리 파일 없음).
import { load, save } from './save';

let ctx: AudioContext | null = null;
let muted = load('muted', false);

export function isMuted(): boolean {
  return muted;
}

export function setMuted(v: boolean): void {
  muted = v;
  save('muted', v);
}

type Note = { f: number; d: number; t?: number; type?: OscillatorType; v?: number; slide?: number };

const SOUNDS: Record<string, Note[]> = {
  click: [{ f: 660, d: 0.05, type: 'triangle', v: 0.15 }],
  place: [{ f: 520, d: 0.08, type: 'sine', v: 0.25, slide: 700 }],
  flip: [{ f: 880, d: 0.05, type: 'triangle', v: 0.12, slide: 1200 }],
  coin: [
    { f: 988, d: 0.07, type: 'square', v: 0.08 },
    { f: 1319, d: 0.16, t: 0.07, type: 'square', v: 0.08 },
  ],
  bad: [{ f: 300, d: 0.25, type: 'sawtooth', v: 0.08, slide: 160 }],
  dice: [
    { f: 400, d: 0.03, type: 'square', v: 0.06 },
    { f: 500, d: 0.03, t: 0.06, type: 'square', v: 0.06 },
    { f: 450, d: 0.03, t: 0.12, type: 'square', v: 0.06 },
  ],
  hit: [{ f: 180, d: 0.08, type: 'square', v: 0.07, slide: 90 }],
  pop: [{ f: 400, d: 0.1, type: 'sine', v: 0.2, slide: 900 }],
  win: [
    { f: 523, d: 0.12, type: 'triangle', v: 0.2 },
    { f: 659, d: 0.12, t: 0.12, type: 'triangle', v: 0.2 },
    { f: 784, d: 0.12, t: 0.24, type: 'triangle', v: 0.2 },
    { f: 1047, d: 0.35, t: 0.36, type: 'triangle', v: 0.2 },
  ],
};

export type SoundName = keyof typeof SOUNDS;

export function play(name: SoundName): void {
  if (muted) return;
  try {
    ctx ??= new AudioContext();
    const now = ctx.currentTime;
    for (const n of SOUNDS[name]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const t0 = now + (n.t ?? 0);
      o.type = n.type ?? 'sine';
      o.frequency.setValueAtTime(n.f, t0);
      if (n.slide) o.frequency.exponentialRampToValueAtTime(n.slide, t0 + n.d);
      g.gain.setValueAtTime(n.v ?? 0.2, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + n.d);
      o.connect(g).connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + n.d + 0.02);
    }
  } catch {
    /* 오디오를 못 쓰면 소리 없이 */
  }
}
