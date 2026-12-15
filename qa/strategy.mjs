import {legal,payment,tokens,colors,total} from '../engine.mjs';
import assert from 'node:assert/strict';
export function choose(game,random,strategy,options=legal(game)){
  const p=game.players[game.turn],cards=[...game.market.flat(),...p.reserved];
  if(game.phase==='noble')return options[0];
  if(game.phase==='return'){
    const target=[...cards].sort((a,b)=>payment(p,a).gold-payment(p,b).gold||b.points-a.points)[0];
    return [...options].sort((a,b)=>{
      const surplus=c=>p.gems[c]-Math.max(0,(target?.cost[c]??0)-p.bonuses[c]);
      return (a.color==='gold')-(b.color==='gold')||surplus(b.color)-surplus(a.color);
    })[0];
  }
  const weight=c=>c.points*(strategy===0?2:strategy===1?1.4:2.5);
  const distance=(card,gems)=>Math.max(0,Object.entries(card.cost).reduce((s,[c,n])=>s+Math.max(0,n-p.bonuses[c]-gems[c]),0)-gems.gold);
  const need=gems=>Math.max(...cards.map(c=>weight(c)-distance(c,gems)*1.4),0);
  const before=need(p.gems);
  return options.map(action=>{
    let score=-20;const card=cards.find(c=>c.id===action.id);
    if(action.type==='buy')score=14+weight(card)-payment(p,card).gold*.3+(strategy===1&&p.bonuses[card.color]<4?2:0);
    if(action.type==='collect'){
      const gems={...p.gems};for(const c of action.colors)gems[c]++;
      score=3+need(gems)-before-Math.max(0,total(gems)-10)*1.8;
    }
    if(action.type==='reserve'||action.type==='blind')score=(game.bank.gold&&total(p.gems)<10?2.5:-8)+(card?weight(card)*.15:0);
    return {action,score:score+random()*(strategy===2?1.8:.5)};
  }).sort((a,b)=>b.score-a.score)[0].action;
}
export function verify(game,count){
  for(const c of tokens){
    assert.equal(game.bank[c]+game.players.reduce((n,p)=>n+p.gems[c],0),c==='gold'?5:count===4?7:count+2);
    assert.ok(game.bank[c]>=0);
  }
  const all=[...game.market.flat(),...game.decks.flat(),...game.players.flatMap(p=>[...p.owned,...p.reserved])];
  assert.equal(all.length,90);assert.equal(new Set(all.map(c=>c.id)).size,90);
  for(const tier of [1,2,3])assert.equal(all.filter(c=>c.tier===tier).length,[40,30,20][tier-1]);
  const nobles=[...game.contracts,...game.players.flatMap(p=>p.nobles)];
  assert.equal(nobles.length,count+1);assert.equal(new Set(nobles.map(n=>n.id)).size,count+1);
  for(const p of game.players){
    assert.equal(p.score,p.owned.reduce((s,c)=>s+c.points,0)+p.nobles.reduce((s,n)=>s+n.points,0));
    for(const color of tokens)assert.equal(p.bonuses[color],p.owned.filter(c=>c.color===color).length);
    assert.ok(Object.values(p.gems).every(n=>Number.isInteger(n)&&n>=0));
    assert.ok(total(p.gems)<=(game.phase==='return'&&game.players[game.turn].id===p.id?13:10));
    assert.ok(p.reserved.length<=3);
  }
}
export function seeded(seed){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);}
