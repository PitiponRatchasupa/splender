import {newGame,play,legal,payment,advance} from '../engine.mjs';
import {choose,verify,seeded} from './strategy.mjs';
import assert from 'node:assert/strict';
import {quote,sum} from '../src/game.ts';
for(const n of [2,3,4]){
  const stats={players:n,matches:500,moves:0,maxMoves:0,returns:0,nobleChoices:0,goldPurchases:0};
  for(let i=0;i<500;i++){
    const random=seeded(n*10000+i),game=newGame(Array.from({length:n},(_,j)=>j),random);
    let steps=0;
    while(!game.rankings){
      assert.ok(++steps<2000,'Simulation watchdog: match must make progress');
      const p=game.players[game.turn];
      for(const card of [...game.market.flat(),...p.reserved]){
        const preview=quote(p,card),paid=payment(p,card);
        assert.equal(sum(preview.missing),Math.max(0,paid.gold-p.gems.gold));
        if(paid.gold<=p.gems.gold)for(const c of Object.keys(paid))assert.equal(preview.payment[c]??0,paid[c]);
      }
      const action=choose(game,random,(i+p.id)%3);
      stats.returns+=Number(action.type==='return');stats.nobleChoices+=Number(action.type==='noble');
      if(action.type==='buy'){
        const card=[...game.market.flat(),...p.reserved].find(c=>c.id===action.id);
        stats.goldPurchases+=Number(payment(p,card).gold>0);
      }
      play(game,p.id,action,game.version);verify(game,n);
    }
    assert.ok(game.finalRound);assert.equal(game.moves%n,0);
    assert.ok(game.players.some(p=>p.score>=15));
    stats.moves+=game.moves;stats.maxMoves=Math.max(stats.maxMoves,game.moves);
  }
  console.log(JSON.stringify(stats));
}
const uncapped=newGame(['a','b'],seeded(44));
for(let i=0;i<100;i++)advance(uncapped,{type:'skip',id:uncapped.players[uncapped.turn].id,paid:null});
assert.equal(uncapped.moves,100);assert.equal(uncapped.rankings,null);
console.log('PASS 1,500 base-game matches, client quotes, token/card/noble conservation and no 45-round cap');
