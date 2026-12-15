import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {newGame,play,legal} from '../engine.mjs';
import {TURN_MS,OFFLINE_MS,startTurn,reconcileTurns} from '../turn-clock.mjs';
import {verify,seeded} from './strategy.mjs';

const room=()=>({game:newGame(['a','b','c'],seeded(42))});
const allOnline=()=>true;
{
  const r=room();startTurn(r.game,1000);
  assert.equal(r.game.turnDeadline,61000);
  assert.equal(reconcileTurns(r,60999,allOnline),false);
  assert.equal(reconcileTurns(r,61000,allOnline),true);
  assert.equal(r.game.turn,1);assert.equal(r.game.version,1);
  assert.equal(r.game.last.reason,'timeout');assert.equal(r.game.last.id,'a');
  assert.equal(r.game.turnDeadline,121000);
  assert.equal(reconcileTurns(r,61000,allOnline),false);
  const before=structuredClone(r.game);
  assert.throws(()=>play(r.game,'a',{type:'blind',tier:1},0));
  assert.deepEqual(r.game,before);
  play(r.game,'b',legal(r.game)[0],1);startTurn(r.game,62000);
  assert.equal(r.game.turnDeadline,122000);verify(r.game,3);
}
{
  const r=room();startTurn(r.game,1000);
  reconcileTurns(r,1001,id=>id==='c');
  assert.equal(r.game.turn,2);assert.equal(r.game.moves,2);
  assert.equal(r.game.last.reason,'offline');assert.equal(r.game.turnDeadline,61001);
  verify(r.game,3);
}
{
  const r=room();startTurn(r.game,1000);
  assert.equal(reconcileTurns(r,999999,()=>false),false);
  assert.equal(r.game.moves,0);
  reconcileTurns(r,999999,id=>id==='a');
  assert.equal(r.game.turn,0);assert.equal(r.game.moves,3);
  assert.equal(r.game.turnDeadline,1059999);
  assert.throws(()=>play(r.game,'a',{type:'blind',tier:1},0));
  verify(r.game,3);
}
{
  const r=room();startTurn(r.game,1000);
  assert.equal(reconcileTurns(r,1001,id=>id==='b',false),false,'Restart grace protects unseen peers');
  assert.equal(reconcileTurns(r,61000,id=>id==='b',false),true,'Grace does not disable deadlines');
  assert.equal(r.game.last.reason,'timeout');
}
{
  const r=room();
  assert.equal(reconcileTurns(r,5000,()=>false),true,'Older saved games get a deadline');
  assert.equal(r.game.turnDeadline,65000);
  assert.equal(reconcileTurns(r,5001,allOnline),false,'Polling never renews the deadline');
  r.game.turn=2;r.game.moves=134;r.game.players[2].score=15;startTurn(r.game,5000);
  reconcileTurns(r,65000,allOnline);
  assert.ok(r.game.rankings);assert.equal(r.game.turnDeadline,null);
  assert.equal(reconcileTurns(r,999999,allOnline),false);
  assert.equal(reconcileTurns({game:null},0,allOnline),false);
}
console.log('PASS exact 60-second boundary, reset, stale actions, offline chains, empty rooms, restart grace and endgame');

// Seed a saved game's deadline close to expiry; production duration stays 60s.
const root=await mkdtemp(join(tmpdir(),'gempire-clock-'));
let server;
const waitFor=async(fn,timeout=5000)=>{
  const end=Date.now()+timeout;
  while(Date.now()<end){if(await fn())return;await new Promise(r=>setTimeout(r,100));}
  throw Error('Clock integration condition timed out');
};
try {
  const game=newGame(['a','b'],seeded(2));startTurn(game,Date.now()-TURN_MS+2500);
  const deadline=game.turnDeadline;
  const fixture={code:'ABC123',host:'a',discoverable:false,members:[
    {id:'a',token:'ta',name:'A',ready:true},{id:'b',token:'tb',name:'B',ready:true}
  ],game};
  await writeFile(join(root,'rooms.json'),JSON.stringify({ABC123:fixture}));
  server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'0',GEMPIRE_DATA:root},stdio:['ignore','pipe','inherit']});
  const [address]=await once(server.stdout,'data');
  const base='http://127.0.0.1:'+ /port (\d+)/.exec(address.toString())[1];
  const call=async(token,input={op:'state'})=>{
    const response=await fetch(base+'/api',{method:'POST',body:JSON.stringify({code:'ABC123',token,...input})});
    return {status:response.status,data:await response.json()};
  };
  for(const token of ['ta','tb']){
    const {data}=await call(token);
    assert.equal(data.game.turnDeadline,deadline,'Saved deadline survives restart');
    assert.ok(Math.abs(data.serverNow-Date.now())<1000);
  }
  const disk=async()=>JSON.parse(await readFile(join(root,'rooms.json'),'utf8')).ABC123.game;
  await waitFor(async()=> (await disk()).moves===1);
  const timedOut=await disk();
  assert.equal(timedOut.last.reason,'timeout');assert.equal(timedOut.turn,1);
  assert.equal((await call('ta',{op:'action',action:{type:'blind',tier:1},version:0})).status,400);
  assert.equal((await call('ta',{op:'skip',version:1})).status,400);
  // Keep A online while active player B's last heartbeat expires.
  await waitFor(async()=>{
    await call('ta');return (await disk()).moves===2;
  },OFFLINE_MS+4000);
  const skipped=await disk();
  assert.equal(skipped.last.reason,'offline');assert.equal(skipped.last.id,'b');
  assert.equal(skipped.turn,0);verify(skipped,2);
  assert.equal((await call('tb',{op:'action',action:{type:'blind',tier:1},version:1})).status,400);
  console.log('PASS server ticker without polling, persisted deadlines and automatic offline skip');
} finally {
  if(server&&server.exitCode===null){const ended=once(server,'exit');server.kill();await ended;}
  await rm(root,{recursive:true,force:true});
}
