export type Resource = 'diamond'|'azure'|'jade'|'ruby'|'onyx'|'gold'|'amber';
export type Tier = 1|2|3;
export const resources: Resource[] = ['diamond','azure','jade','ruby','onyx','gold'];
export const legacyResources:Resource[]=['jade','ruby','azure','amber','gold'];
export type Stock = Partial<Record<Resource,number>>;
export type Card = {id:string;tier:Tier;color:Resource;points:number;cost:Stock};
export type Action = {type:'collect'|'buy'|'reserve'|'blind'|'return'|'noble'|'pass';id?:string;tier?:Tier;colors?:Resource[];color?:Resource;payment?:Stock};
export type Member = {id:string;name:string;ready:boolean;online:boolean};
export type Noble={id:string;points:number;cost?:Stock;colors?:Resource[]};
export type Player = {id:string;gems:Stock;bonuses:Stock;reserved:(Card|null)[];owned:Card[];nobles?:Noble[];score:number};
export type Ranking = {id:string;rank:number;score:number;cards:number};
export type Game = {rulesVersion?:string;phase?:'action'|'return'|'noble';players:Player[];market:Card[][];decks:number[];bank:Stock;contracts:Noble[];
  turn:number;turnDeadline:number|null;version:number;moves:number;finalRound:boolean;rankings:Ranking[]|null;legal:Action[];
  last:{type:string;id:string;paid:Stock|null;reason?:'offline'|'timeout'}|null};
export type Room = {code:string;id:string;host:string;serverNow:number;members:Member[];game:Game|null;token?:string};
export type Session = {code:string;token:string};
export type RequestData = {op:string;[key:string]:unknown};
export const sum = (stock:Stock) => Object.values(stock).reduce((total,value)=>total+value,0);

export function quote(player:Player,card:Card,goldInstead:Stock={}) {
  const discounts:Stock={}, colored:Stock={}, missing:Stock={};
  let goldLeft=player.gems.gold??0;
  for(const color of [...resources.filter(c=>c!=='gold'),'amber'] as Resource[]){
    const cost=card.cost[color]??0;
    const discount=Math.min(cost,player.bonuses[color]??0);
    const cash=Math.max(0,Math.min(cost-discount,player.gems[color]??0)-(goldInstead[color]??0));
    const gold=Math.min(goldLeft,cost-discount-cash);
    if(discount)discounts[color]=discount;
    if(cash)colored[color]=cash;
    if(cost-discount-cash-gold)missing[color]=cost-discount-cash-gold;
    goldLeft-=gold;
  }
  const used=(player.gems.gold??0)-goldLeft;
  return {discounts,payment:{...colored,...(used?{gold:used}:{})},missing,goldAvailable:player.gems.gold??0};
}
