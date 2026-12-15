import {newGame,play,legal,payment} from '../engine.mjs';
import {choose,verify,seeded} from './strategy.mjs';
import assert from 'node:assert/strict';
for(const n of [2,3,4]){
  const stats={players:n,matches:500,moves:0,minMoves:Infinity,maxMoves:0,turnLimit:0,passes:0,
    noCollect:0,noBuy:0,emptyColor:0,emptyGold:0,affordableMarketByTier:[0,0,0],
    purchasedByTier:[0,0,0],reservedPurchases:0,contracts:0,goldPurchases:0,discountedPurchases:0,scores:{},wins:[0,0,0]};
  for(let i=0;i<500;i++){
    const random=seeded(n*10000+i);
    const game=newGame(Array.from({length:n},(_,j)=>j),random);
    while(!game.rankings){
      const p=game.players[game.turn], options=legal(game);
      stats.noCollect+=Number(!options.some(a=>a.type==='collect'));
      stats.noBuy+=Number(!options.some(a=>a.type==='buy'));
      stats.emptyColor+=Number(Object.values(game.bank).slice(0,4).includes(0));
      stats.emptyGold+=Number(game.bank.gold===0);
      const buyIds=new Set(options.filter(a=>a.type==='buy').map(a=>a.id));
      game.market.forEach((row,tier)=>{
        stats.affordableMarketByTier[tier]+=Number(row.some(card=>buyIds.has(card.id)));
      });
      const a=choose(game,random,(i+p.id)%3);
      if(a.type==='buy'){
        const card=[...game.market.flat(),...p.reserved].find(c=>c.id===a.id);
        stats.purchasedByTier[card.tier-1]++;
        stats.reservedPurchases+=Number(p.reserved.some(c=>c.id===card.id));
        stats.goldPurchases+=Number(payment(p,card).gold>0);
        stats.discountedPurchases+=Number(Object.keys(card.cost).some(c=>card.cost[c]>0&&p.bonuses[c]>0));
      }
      stats.passes+=Number(a.type==='pass');
      play(game,p.id,a,game.version);
      verify(game,n);
      assert.ok(game.moves<=45*n);
    }
    stats.turnLimit+=Number(!game.finalRound);
    stats.contracts+=4-game.contracts.length;
    stats.moves+=game.moves;
    stats.minMoves=Math.min(stats.minMoves,game.moves);
    stats.maxMoves=Math.max(stats.maxMoves,game.moves);
    for(const r of game.rankings){
      stats.scores[r.score]=(stats.scores[r.score]??0)+1;
      if(r.rank===1)stats.wins[(i+r.id)%3]++;
    }
  }
  console.log(JSON.stringify(stats));
}

const capped=newGame(['a','b'],seeded(44));
while(!capped.rankings){
  const options=legal(capped);
  const action=options.find(a=>a.type==='return')??options.find(a=>a.type==='collect');
  play(capped,capped.players[capped.turn].id,action,capped.version);
  verify(capped,2);
}
assert.equal(capped.moves,90);
assert.equal(capped.finalRound,false);
assert.deepEqual(capped.rankings.map(r=>r.rank),[1,1]);
console.log('PASS 45-round cap and shared final rank in scoreless match');

