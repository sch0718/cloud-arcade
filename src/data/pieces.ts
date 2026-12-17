// 보드게임 말. 그림이 있으면 public/art/pieces/<id>.png를 쓴다.
export interface PieceInfo {
  id: string;
  name: string;
  emoji: string;
  color: string;
  art: boolean;
}

export const PIECES: Record<string, PieceInfo> = {
  croissant: { id: 'croissant', name: '크루아상', emoji: '🥐', color: '#f2c46d', art: true },
  churro: { id: 'churro', name: '추로스', emoji: '🍫', color: '#8b5a3c', art: true },
  pink: { id: 'pink', name: '딸기 마카롱', emoji: '🩷', color: '#ff9fc2', art: true },
  mint: { id: 'mint', name: '민트 마카롱', emoji: '🩵', color: '#8fe3cf', art: true },
};
