import {legal,payment,tokens} from '../engine.mjs';
import assert from 'node:assert/strict';
export function choose(game, random, strategy) {
  const p=game.players[game.turn];
  const cards=[...game.market.flat(),...p.reserved];
  const distance=(card,gems)=>Math.max(0,colorsNeeded(card,gems)-gems.gold);
  const colorsNeeded=(card,gems)=>Object.entries(card.cost).reduce((sum,[c,n])=>sum+Math.max(0,n-p.bonuses[c]-gems[c]),0);
  const weight=c=>strategy===0?c.points*1.8:strategy===1?c.points*.8:c.points*1.2;
  const need=gems=>Math.max(...cards.map(c=>weight(c)-distance(c,gems)*1.5),0);
  const before=need(p.gems);
  return legal(game).map(action=>{
    let score=-5;
    const card=cards.find(c=>c.id===action.id);
    if(action.type==='buy') score=12+weight(card)-payment(p,card).gold*.3+
      (strategy===1 && p.bonuses[card.color]<2?2:0);
    if(action.type==='collect') {
      const gems={...p.gems};
      for(const c of action.colors) gems[c]++;
      score=3+need(gems)-before;
    }
    if(action.type==='reserve' || action.type==='blind') {
      score=(game.bank.gold && Object.values(p.gems).reduce((a,b)=>a+b,0)<9?3.5:-6)
        + (card?weight(card)*.15:0);
    }
    if(action.type==='return') score=-2-(p.gems[action.color]===1?1:0);
    return {action,score:score+random()*(strategy===2?2:.7)};
  }).sort((a,b)=>b.score-a.score)[0].action;
}
export function verify(game,count) {
  for(const c of tokens) {
    assert.equal(game.bank[c]+game.players.reduce((n,p)=>n+p.gems[c],0),c==='gold'?5:count+2);
    assert.ok(game.bank[c]>=0);
  }
  const ids=[...game.market.flat(),...game.decks.flat(),...game.players.flatMap(p=>[...p.owned,...p.reserved])].map(c=>c.id);
  assert.equal(ids.length,60);
  assert.equal(new Set(ids).size,60);
  for(const p of game.players) {
    assert.ok(Object.values(p.gems).every(n=>n>=0));
    assert.ok(Object.values(p.gems).reduce((a,b)=>a+b,0)<=9);
    assert.ok(p.reserved.length<=2);
  }
}
export function seeded(seed) {
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
