import data from './splendor-data.json' with {type:'json'};
import * as legacy from './legacy-engine.mjs';
export const RULES_VERSION='splendor-base-v1';
export const colors=['diamond','azure','jade','ruby','onyx'];
export const tokens=[...colors,'gold'];
export const empty=()=>Object.fromEntries(tokens.map(c=>[c,0]));
export const total=stock=>Object.values(stock).reduce((a,b)=>a+b,0);
export const standard=game=>game.rulesVersion===RULES_VERSION;
export function playerOrder(ids,first=ids[0]){
  const index=ids.indexOf(first);
  if(index<0)throw Error('Invalid first player');
  return [...ids.slice(index),...ids.slice(0,index)];
}
function shuffle(items,random){
  const result=structuredClone(items);
  for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}
  return result;
}
export function newGame(ids,random=Math.random){
  if(ids.length<2||ids.length>4||new Set(ids).size!==ids.length)throw Error('Requires 2-4 distinct players');
  const counts={};
  const cards=data.cards.map(card=>{
    const index=colors.indexOf(card.color),key=card.tier+'-'+index;
    return {...card,id:key+'-'+(counts[key]=(counts[key]??-1)+1)};
  });
  const decks=[1,2,3].map(tier=>shuffle(cards.filter(c=>c.tier===tier),random));
  return {rulesVersion:RULES_VERSION,phase:'action',pending:null,
    bank:{...Object.fromEntries(colors.map(c=>[c,ids.length===4?7:ids.length+2])),gold:5},
    decks,market:decks.map(d=>d.splice(0,4)),turn:0,version:0,moves:0,
    players:ids.map(id=>({id,gems:empty(),bonuses:empty(),reserved:[],owned:[],nobles:[],score:0})),
    contracts:shuffle(data.nobles,random).slice(0,ids.length+1),nobleTotal:ids.length+1,
    finalRound:false,rankings:null,last:null};
}
export function payment(player,card){
  const use=empty();
  for(const c of colors){
    const due=Math.max(0,(card.cost[c]??0)-(player.bonuses[c]??0));
    use[c]=Math.min(player.gems[c]??0,due);use.gold+=due-use[c];
  }
  // Compatibility for ongoing four-color matches.
  if(card.cost.amber!==undefined)return legacy.payment(player,card);
  return use;
}
export function eligibleNobles(game){
  const p=game.players[game.turn];
  return game.contracts.filter(n=>Object.entries(n.cost).every(([c,n])=>(p.bonuses[c]??0)>=n));
}
function combinations(items,n){
  if(!n)return [[]];
  return items.flatMap((c,i)=>combinations(items.slice(i+1),n-1).map(rest=>[c,...rest]));
}
export function legal(game){
  if(!standard(game))return legacy.legal(game);
  if(game.rankings)return [];
  const p=game.players[game.turn];
  if(game.phase==='return')return tokens.filter(c=>p.gems[c]>0).map(color=>({type:'return',color}));
  if(game.phase==='noble')return eligibleNobles(game).map(n=>({type:'noble',id:n.id}));
  const available=colors.filter(c=>game.bank[c]>0);
  const actions=combinations(available,Math.min(3,available.length)).filter(a=>a.length).map(colors=>({type:'collect',colors}));
  for(const c of colors)if(game.bank[c]>=4)actions.push({type:'collect',colors:[c,c]});
  for(const card of [...game.market.flat(),...p.reserved])if(payment(p,card).gold<=p.gems.gold)actions.push({type:'buy',id:card.id});
  if(p.reserved.length<3){
    for(const card of game.market.flat())actions.push({type:'reserve',id:card.id});
    game.decks.forEach((deck,i)=>{if(deck.length)actions.push({type:'blind',tier:i+1});});
  }
  // A forced pass is only available when no standard action exists.
  if(!actions.length)actions.push({type:'pass'});
  return actions;
}
function claim(game,id){
  const index=game.contracts.findIndex(n=>n.id===id),p=game.players[game.turn];
  const [noble]=game.contracts.splice(index,1);p.nobles.push(noble);p.score+=noble.points;
}
function finish(game){
  const p=game.players[game.turn];
  if(total(p.gems)>10){game.phase='return';game.version++;return;}
  const eligible=eligibleNobles(game);
  if(eligible.length>1){game.phase='noble';game.version++;return;}
  if(eligible.length===1)claim(game,eligible[0].id);
  advance(game,game.pending);
}
function validatedPayment(p,card,chosen){
  if(chosen===undefined)return payment(p,card);
  if(!chosen||typeof chosen!=='object'||Array.isArray(chosen)||Object.keys(chosen).some(c=>!tokens.includes(c)))throw Error('Invalid payment');
  const paid=empty();let gold=0;
  for(const c of tokens){
    const n=chosen[c]??0;
    if(!Number.isSafeInteger(n)||n<0||n>p.gems[c])throw Error('Invalid payment');
    paid[c]=n;
  }
  for(const c of colors){
    const due=Math.max(0,(card.cost[c]??0)-p.bonuses[c]);
    if(paid[c]>due)throw Error('Invalid payment');
    gold+=due-paid[c];
  }
  if(paid.gold!==gold)throw Error('Invalid payment');
  return paid;
}
export function play(game,id,action,version){
  if(!standard(game))return legacy.play(game,id,action,version);
  if(game.rankings||game.players[game.turn].id!==id||game.version!==version)throw Error('ตาเล่นเปลี่ยนแล้ว');
  const key=({type,id,tier,colors,color})=>JSON.stringify([type,id,tier,colors,color]);
  if(!action||!legal(game).some(a=>key(a)===key(action)))throw Error('การเล่นนี้ใช้ไม่ได้');
  const p=game.players[game.turn];
  if(action.type==='return'){p.gems[action.color]--;game.bank[action.color]++;finish(game);return;}
  if(action.type==='noble'){claim(game,action.id);advance(game,game.pending);return;}
  const card=action.type==='buy'?[...game.market.flat(),...p.reserved].find(c=>c.id===action.id):null;
  const paid=card?validatedPayment(p,card,action.payment):null;
  const getCard=()=>{
    for(const [i,row] of game.market.entries()){
      const index=row.findIndex(c=>c.id===action.id);
      if(index>=0){const card=row[index];if(game.decks[i].length)row[index]=game.decks[i].shift();else row.splice(index,1);return card;}
    }
    return p.reserved.splice(p.reserved.findIndex(c=>c.id===action.id),1)[0];
  };
  if(action.type==='collect')for(const c of action.colors){game.bank[c]--;p.gems[c]++;}
  if(action.type==='reserve'||action.type==='blind'){
    p.reserved.push(action.type==='blind'?game.decks[action.tier-1].shift():getCard());
    if(game.bank.gold){game.bank.gold--;p.gems.gold++;}
  }
  if(card){
    getCard();for(const c of tokens){p.gems[c]-=paid[c];game.bank[c]+=paid[c];}
    p.owned.push(card);p.bonuses[card.color]++;p.score+=card.points;
  }
  game.pending={type:action.type,id,paid};finish(game);
}
export function advance(game,last){
  if(!standard(game))return legacy.advance(game,last);
  game.last=last;game.pending=null;game.phase='action';game.version++;game.moves++;
  game.finalRound ||= game.players[game.turn].score>=15;
  game.turn=(game.turn+1)%game.players.length;
  if(game.turn===0&&game.finalRound){
    const sorted=game.players.map(p=>({id:p.id,score:p.score,cards:p.owned.length})).sort((a,b)=>b.score-a.score||a.cards-b.cards);
    game.rankings=sorted.map((p,i)=>({...p,rank:i+1}));
    for(let i=1;i<game.rankings.length;i++){
      const a=game.rankings[i-1],b=game.rankings[i];if(a.score===b.score&&a.cards===b.cards)b.rank=a.rank;
    }
  }
}
export function expireTurn(game,reason){
  if(!standard(game)||!game.pending){advance(game,{type:'skip',id:game.players[game.turn].id,paid:null,reason});return;}
  const p=game.players[game.turn];
  while(total(p.gems)>10){
    const c=[...colors,'gold'].filter(c=>p.gems[c]>0).sort((a,b)=>(a==='gold')-(b==='gold')||p.gems[b]-p.gems[a])[0];
    p.gems[c]--;game.bank[c]++;
  }
  const eligible=eligibleNobles(game);if(eligible.length)claim(game,eligible[0].id);
  advance(game,{...game.pending,reason,autoCompleted:true});
}
