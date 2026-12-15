import assert from 'node:assert/strict';
import data from '../splendor-data.json' with {type:'json'};
import {newGame,legal,play,empty,colors,total,expireTurn,playerOrder} from '../engine.mjs';
import {seeded} from './strategy.mjs';
import * as legacy from '../legacy-engine.mjs';
const game=(n=2)=>newGame(Array.from({length:n},(_,i)=>String(i)),seeded(99));
const act=(g,a)=>play(g,g.players[g.turn].id,a,g.version);
const collect=g=>legal(g).find(a=>a.type==='collect'&&new Set(a.colors).size===3);
function give(g,stock){for(const [c,n] of Object.entries(stock)){g.bank[c]-=n;g.players[g.turn].gems[c]+=n;}}
for(const n of [2,3,4]){
  const g=game(n);assert.equal(g.rulesVersion,'splendor-base-v1');
  assert.deepEqual(g.decks.map((d,i)=>d.length+g.market[i].length),[40,30,20]);
  assert.equal(g.contracts.length,n+1);assert.equal(g.bank.gold,5);
  for(const c of colors)assert.equal(g.bank[c],n===4?7:n+2);
  const actions=legal(g).filter(a=>a.type==='collect');assert.equal(actions.length,15);
  assert.equal(actions.filter(a=>new Set(a.colors).size===1).length,5);
}
assert.equal(data.nobles.length,10);
for(const [tier,count] of [[1,8],[2,6],[3,4]])for(const c of colors)assert.equal(data.cards.filter(card=>card.tier===tier&&card.color===c).length,count);
assert.deepEqual(playerOrder(['a','b','c'],'b'),['b','c','a']);
assert.throws(()=>playerOrder(['a','b'],'x'));
{
  const g=game();give(g,{ruby:1});
  assert.ok(!legal(g).some(a=>a.type==='return'));
  const bad={type:'collect',colors:['ruby','ruby','ruby']},before=structuredClone(g);
  assert.throws(()=>act(g,bad));assert.deepEqual(g,before);
  assert.ok(!legal(g).some(a=>a.type==='collect'&&a.colors.join()==='ruby,ruby'));
  const double=legal(g).find(a=>a.type==='collect'&&a.colors.join()==='jade,jade');
  act(g,double);assert.equal(g.players[0].gems.jade,2);assert.equal(g.moves,1);
  g.bank.diamond=0;g.bank.azure=0;g.bank.onyx=0;
  const scarce=legal(g).filter(a=>a.type==='collect'&&new Set(a.colors).size>1);
  assert.ok(scarce.every(a=>a.colors.length===2));
}
{
  const g=game();give(g,{diamond:3,azure:3,jade:3});
  act(g,collect(g));assert.equal(g.phase,'return');assert.equal(g.moves,0);assert.equal(g.turn,0);
  assert.equal(total(g.players[0].gems),12);
  assert.ok(legal(g).every(a=>a.type==='return'));
  act(g,{type:'return',color:'diamond'});assert.equal(g.phase,'return');assert.equal(g.moves,0);
  act(g,{type:'return',color:'diamond'});assert.equal(g.phase,'action');assert.equal(g.moves,1);assert.equal(g.turn,1);
  assert.equal(total(g.players[0].gems),10);
}
{
  const g=game();give(g,{diamond:4,azure:4,jade:2});
  act(g,{type:'blind',tier:1});assert.equal(g.players[0].gems.gold,1);assert.equal(g.phase,'return');
  act(g,{type:'return',color:'gold'});assert.equal(g.bank.gold,5);assert.equal(g.moves,1);
  const h=game();h.bank.gold=0;
  act(h,{type:'blind',tier:1});assert.equal(h.players[0].reserved.length,1);assert.equal(h.players[0].gems.gold,0);
  const cap=game();cap.players[0].reserved=cap.decks[0].splice(0,3);
  assert.ok(!legal(cap).some(a=>a.type==='reserve'||a.type==='blind'));
}
{
  const g=game();g.contracts=structuredClone(data.nobles.slice(0,3));
  for(const c of colors)g.players[0].bonuses[c]=4;
  act(g,collect(g));assert.equal(g.phase,'noble');assert.equal(g.moves,0);
  assert.equal(legal(g).length,3);assert.equal(g.players[0].score,0);
  act(g,legal(g)[1]);assert.equal(g.players[0].nobles.length,1);assert.equal(g.players[0].score,3);
  assert.equal(g.contracts.length,2);assert.equal(g.moves,1);
  const h=game();h.contracts=structuredClone(data.nobles.slice(0,3));
  for(const [c,n] of Object.entries(h.contracts[0].cost))h.players[0].bonuses[c]=n;
  act(h,collect(h));assert.equal(h.players[0].nobles.length,1);assert.equal(h.moves,1,'Nobles are checked after collecting too');
}
{
  const g=game(),p=g.players[0],card=g.market[0][0];
  give(g,{...card.cost,gold:2});
  const paid={...card.cost},color=Object.keys(card.cost)[0];paid[color]--;paid.gold=1;
  const bad={...paid,gold:2},before=structuredClone(g);
  assert.throws(()=>act(g,{type:'buy',id:card.id,payment:bad}));assert.deepEqual(g,before);
  act(g,{type:'buy',id:card.id,payment:paid});
  assert.equal(p.gems[color],1);assert.equal(p.gems.gold,1);assert.equal(p.bonuses[card.color],1);
  assert.equal(p.score,card.points);assert.equal(g.last.paid.gold,1);
}
{
  const g=game(3);g.players[0].score=15;
  act(g,collect(g));assert.equal(g.finalRound,true);assert.equal(g.rankings,null);
  act(g,collect(g));assert.equal(g.rankings,null);
  act(g,collect(g));assert.equal(g.moves,3);assert.equal(g.rankings[0].id,'0');
  const h=game();h.players[0].score=15;h.players[1].score=15;h.players[0].owned=[{},{}];h.players[1].owned=[{}];
  act(h,collect(h));act(h,collect(h));assert.equal(h.rankings[0].id,'1');
  const tie=game();tie.players.forEach(p=>p.score=15);act(tie,collect(tie));act(tie,collect(tie));
  assert.deepEqual(tie.rankings.map(r=>r.rank),[1,1]);
}
{
  const g=game();give(g,{diamond:4,azure:4,jade:2});
  act(g,{type:'blind',tier:1});expireTurn(g,'timeout');
  assert.equal(g.moves,1);assert.equal(g.turn,1);assert.equal(total(g.players[0].gems),10);
  assert.equal(g.last.type,'blind');assert.equal(g.last.autoCompleted,true);
  const h=game();h.contracts=structuredClone(data.nobles.slice(0,3));
  for(const c of colors)h.players[0].bonuses[c]=4;
  act(h,collect(h));expireTurn(h,'offline');
  assert.equal(h.moves,1);assert.equal(h.players[0].nobles.length,1);assert.equal(h.players[0].score,3);
}
console.log('PASS official setup, 3/double collection, same-turn returns, reserve/gold limits, one noble, optional gold, final round, ties and timeout settlement');
const old=legacy.newGame(['old-a','old-b'],seeded(1));
const oldAction=legal(old).find(a=>a.type==='collect');
assert.equal(oldAction.colors.length,2);
play(old,'old-a',oldAction,0);assert.equal(old.moves,1);
assert.equal(total(old.players[0].gems),2);
console.log('PASS ongoing legacy matches retain their old rules');
