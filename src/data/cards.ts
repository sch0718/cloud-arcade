// 여행 장소·먹거리를 카드 하나의 모양으로 맞춘다(짝 맞추기·주사위판 맛집 카드에서 씀).
import { foodArt, placeArt } from './art';
import { CITY_NAMES, FOODS, PLACES, type City } from './trip';

export interface CardInfo {
  id: string;
  name: string;
  emoji: string;
  art: string | null;
  text: string;
  city: City;
  cityName: string;
}

const ALL = new Map<string, CardInfo>();
for (const p of PLACES)
  ALL.set(p.id, { id: p.id, name: p.name, emoji: p.icon, art: placeArt(p.id), text: p.fact, city: p.city, cityName: CITY_NAMES[p.city] });
for (const f of FOODS)
  ALL.set(f.id, { id: f.id, name: f.name, emoji: f.emoji, art: foodArt(f.id), text: f.blurb, city: f.city, cityName: CITY_NAMES[f.city] });

export function card(id: string): CardInfo {
  return ALL.get(id)!;
}

export const FOOD_IDS = FOODS.filter((f) => foodArt(f.id)).map((f) => f.id);
export const PLACE_IDS = PLACES.filter((p) => placeArt(p.id)).map((p) => p.id);
