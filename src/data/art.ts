// 여행 자료 id → 그림 파일(public/art/). 그림이 없으면 이모지로 대신한다.
const PLACE_ART: Record<string, string> = {
  'paris-saintechapelle': 'cite',
  'paris-louvre': 'louvre',
  'paris-montmartre': 'montmartre',
  'paris-garnier': 'opera',
  'paris-lafayette': 'lafayette',
  'paris-eiffel': 'eiffel',
  'paris-versailles': 'versailles',
  'paris-orsay': 'orsay',
  'paris-champs': 'champs',
  'sevilla-alcazar': 'alcazar',
  'sevilla-catedral': 'cathedral',
  'sevilla-plazaespana': 'plaza-espana',
  'sevilla-torredeloro': 'torre-oro',
  'sevilla-santacruz': 'santa-cruz',
  'sevilla-triana': 'triana',
  'sevilla-setas': 'setas',
  'bcn-sagrada': 'sagrada',
  'bcn-batllo': 'batllo',
  'bcn-guell': 'guell',
  'bcn-bunkers': 'bunkers',
  'bcn-boqueria': 'boqueria',
  'bcn-montjuic': 'montjuic',
  'bcn-gotic': 'gothic',
};

const FOOD_ART: Record<string, string> = {
  'food-croissant': 'croissant',
  'food-macaron': 'macaron',
  'food-baguette': 'baguette',
  'food-chocolatchaud': 'chocolat',
  'food-crepe': 'crepe',
  'food-montblanc': 'montblanc',
  'food-churros': 'churros',
  'food-jamon': 'jamon',
  'food-tapas': 'tapas',
  'food-salmorejo': 'salmorejo',
  'food-sevilleorange': 'orange',
  'food-gazpacho': 'gazpacho',
  'food-paella': 'paella',
  'food-pantomate': 'pan-tomate',
  'food-cremacatalana': 'crema-catalana',
  'food-croqueta': 'croquetas',
  'food-turron': 'turron',
};

export function placeArt(id: string): string | null {
  return PLACE_ART[id] ? `art/places/${PLACE_ART[id]}.png` : null;
}

export function foodArt(id: string): string | null {
  return FOOD_ART[id] ? `art/food/${FOOD_ART[id]}.png` : null;
}
