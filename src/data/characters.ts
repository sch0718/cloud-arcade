export type CharId = 'cat' | 'bunny' | 'hamster' | 'penguin' | 'fox' | 'bear';

export interface Character {
  id: CharId;
  name: string;
  animal: string;
  emoji: string;
  color: string;
  /** 그림이 생기면 public/art/chars/<id>-<표정>.png */
  art: boolean;
}

export const CHARACTERS: Character[] = [
  { id: 'cat', name: '모찌', animal: '고양이', emoji: '🐱', color: '#f6c98b', art: true },
  { id: 'bunny', name: '솜이', animal: '토끼', emoji: '🐰', color: '#f7a8c4', art: true },
  { id: 'hamster', name: '콩이', animal: '햄스터', emoji: '🐹', color: '#f4a259', art: true },
  { id: 'penguin', name: '펭구', animal: '펭귄', emoji: '🐧', color: '#6c8ebf', art: true },
  { id: 'fox', name: '단풍', animal: '여우', emoji: '🦊', color: '#e8743b', art: true },
  { id: 'bear', name: '곰도리', animal: '곰', emoji: '🐻', color: '#a47551', art: true },
];

export type Mood = 'idle' | 'happy' | 'sad' | 'think';

export function charById(id: CharId): Character {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}
