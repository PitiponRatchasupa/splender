export type GemType = 'diamond' | 'ruby' | 'sapphire' | 'emerald' | 'amethyst' | 'gold' | 'crystal' | 'amber';
type BusinessArt = `cards/business-${1|2|3}-${1|2|3|4|5}`;
export type AssetPath = BusinessArt | `gems/${GemType}` | 'backgrounds/main-menu' | 'backgrounds/game-table' | 'cards/tier-1' | 'cards/tier-2' | 'cards/tier-3';
export const artwork: Record<AssetPath, string> = {
  'gems/diamond': 'Diamond.png',
  'gems/ruby': 'Ruby.png',
  'gems/sapphire': 'Sapphire.png',
  'gems/emerald': 'Emerald.png',
  'gems/amethyst': 'Amethyst.png',
  'gems/gold': 'Gold.png',
  'gems/amber': 'Amber.png',
  'gems/crystal': 'Crystal.png',
  'backgrounds/main-menu': 'main-menu.jpeg',
  'backgrounds/game-table': 'game-table.jpeg',
  'cards/tier-1': 'การ์ด Tier 1.jpeg',
  'cards/tier-2': 'การ์ด Tier 2.jpeg',
  'cards/tier-3': 'การ์ด Tier 3.jpeg',
  'cards/business-1-1': 'business/1-1.png',
  'cards/business-1-2': 'business/1-2.png',
  'cards/business-1-3': 'business/1-3.png',
  'cards/business-1-4': 'business/1-4.png',
  'cards/business-1-5': 'business/1-5.png',
  'cards/business-2-1': 'business/2-1.png',
  'cards/business-2-2': 'business/2-2.png',
  'cards/business-2-3': 'business/2-3.png',
  'cards/business-2-4': 'business/2-4.png',
  'cards/business-2-5': 'business/2-5.png',
  'cards/business-3-1': 'business/3-1.png',
  'cards/business-3-2': 'business/3-2.png',
  'cards/business-3-3': 'business/3-3.png',
  'cards/business-3-4': 'business/3-4.png',
  'cards/business-3-5': 'business/3-5.png',
};
export const asset = (path: AssetPath) => '/assets/' + path + '.webp';
export const gemNames: Record<GemType,string> = {
  diamond:'เพชร',ruby:'ทับทิม',sapphire:'ไพลิน',emerald:'มรกต',amethyst:'อเมทิสต์',gold:'ทอง',crystal:'คริสตัล',amber:'อำพัน',
};

export function cardAsset(tier:1|2|3,id:string) {
  const index=Number(id.split('-').at(-1))%5+1;
  return Number.isInteger(index)&&index>=1&&index<=5 ? asset(`cards/business-${tier}-${index}` as BusinessArt) : asset(`cards/tier-${tier}`);
}
