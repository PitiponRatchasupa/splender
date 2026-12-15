import assert from 'node:assert/strict';
import {createRoomHandler} from '../netlify/lib/rooms.mjs';
import {verify} from './strategy.mjs';

// Independent function invocations share only this ETag-aware storage mock.
class AtomicStore {
  values=new Map();sequence=0;failWrites=false;
  async list({prefix}){return {blobs:[...this.values.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))};}
  async getWithMetadata(key){await Promise.resolve();return structuredClone(this.values.get(key)??null);}
  async setJSON(key,data,options={}){
    await new Promise(resolve=>setTimeout(resolve,0));
    if(this.failWrites)throw Error('storage unavailable');
    const current=this.values.get(key);
    if(options.onlyIfNew&&current||options.onlyIfMatch&&current?.etag!==options.onlyIfMatch)return {modified:false};
    const etag=String(++this.sequence);this.values.set(key,{data:structuredClone(data),etag});
    return {modified:true,etag};
  }
}
const store=new AtomicStore();let now=1_000_000;
const call=async(input,session={})=>{
  const handler=createRoomHandler(store,{clock:()=>now});
  const response=await handler(new Request('http://localhost/api',{method:'POST',body:JSON.stringify({...session,...input})}));
  return {status:response.status,data:await response.json(),cache:response.headers.get('cache-control')};
};
const read=async session=>{
  const result=await call({op:'state'},session);assert.equal(result.status,200);return result.data;
};
const made=await call({op:'create',name:'Host',discoverable:true});
assert.equal(made.status,200);assert.equal(made.cache,'no-store');
const host={code:made.data.code,token:made.data.token};
const joined=await call({op:'join',code:host.code,name:'Guest'});
const guest={code:host.code,token:joined.data.token};
assert.equal(joined.status,200);
assert.equal((await call({op:'state',code:host.code,token:'invalid'})).status,403);
assert.equal((await call({op:'state',code:'000000',token:'invalid'})).status,404);
const browse=await call({op:'browse'});
assert.deepEqual(browse.data.rooms,[{code:host.code,members:2}]);
assert.ok(!JSON.stringify(browse.data).includes(host.token));
assert.ok(!(await read(host)).members.some(m=>'token' in m||'lastSeen' in m));
const ready=await Promise.all([call({op:'ready',ready:true},host),call({op:'ready',ready:true},guest)]);
assert.deepEqual(ready.map(r=>r.status),[200,200]);
assert.ok((await read(host)).members.every(m=>m.ready));
assert.equal((await call({op:'start'},guest)).status,400);
const start=await call({op:'start'},host);assert.equal(start.status,200);
assert.equal(start.data.game.turnDeadline,now+60000);
const collect=start.data.game.legal.find(a=>a.type==='collect');
const duplicates=await Promise.all([0,1].map(()=>call({op:'action',action:collect,version:start.data.game.version},host)));
assert.deepEqual(duplicates.map(r=>r.status).sort(),[200,400]);
assert.equal((await read(host)).game.moves,1);
const active=await read(guest);
assert.equal((await call({op:'action',action:{type:'blind',tier:1},version:active.game.version},guest)).status,200);
assert.deepEqual((await read(host)).game.players[1].reserved,[null]);
assert.equal((await read(guest)).game.players[1].reserved[0].tier,1);
verify((await store.getWithMetadata('rooms/'+host.code)).data.game,2);
console.log('PASS persisted multi-client rooms, concurrent readiness, one winning duplicate move and reservation privacy');

const oldDeadline=(await read(host)).game.turnDeadline;
now+=5000;await read(host);
assert.equal((await read(host)).game.turnDeadline,oldDeadline,'Polling does not extend the deadline');
// A different invocation sees the old presence, migrates the host and skips it.
now+=12001;
const skipped=await read(guest);
assert.equal(skipped.host,skipped.id);
assert.equal(skipped.game.turn,1);assert.equal(skipped.game.last.reason,'offline');
assert.equal(skipped.game.turnDeadline,now+60000);
const beforeTimeout=skipped.game.version;
now+=60001;
const stale=await call({op:'action',action:{type:'blind',tier:1},version:beforeTimeout},guest);
assert.equal(stale.status,400);
const afterTimeout=await read(guest);
assert.equal(afterTimeout.game.turn,1);
assert.equal(afterTimeout.game.moves,skipped.game.moves+2);
assert.equal(afterTimeout.game.turnDeadline,now+60000);
verify((await store.getWithMetadata('rooms/'+host.code)).data.game,2);
console.log('PASS cold invocation presence, automatic offline skip, timeout persistence and stale rejection');

const publicRoom=await call({op:'create',name:'Capacity'});
const guests=await Promise.all(Array.from({length:5},(_,i)=>call({op:'join',code:publicRoom.data.code,name:'Seat '+i})));
assert.equal(guests.filter(r=>r.status===200).length,3);
assert.equal(guests.filter(r=>r.status===400).length,2);
const capHost={code:publicRoom.data.code,token:publicRoom.data.token};
assert.equal((await read(capHost)).members.length,4);
const last=guests.find(r=>r.status===200).data;
assert.equal((await call({op:'kick',id:last.id},capHost)).status,200);
assert.equal((await call({op:'state'},{code:last.code,token:last.token})).status,403);
console.log('PASS simultaneous joins respect four seats; kicked token is revoked');

const setup=await call({op:'create',name:'Phase Host'});
const phaseHost={code:setup.data.code,token:setup.data.token};
const phaseJoined=await call({op:'join',name:'First Player',code:phaseHost.code});
const phaseGuest={code:phaseHost.code,token:phaseJoined.data.token};
await call({op:'ready',ready:true},phaseHost);await call({op:'ready',ready:true},phaseGuest);
const phaseStart=await call({op:'start',firstPlayer:phaseJoined.data.id},phaseHost);
assert.equal(phaseStart.data.game.players[0].id,phaseJoined.data.id);
const phaseEntry=await store.getWithMetadata('rooms/'+phaseHost.code);
for(const [c,n] of Object.entries({diamond:4,azure:4,jade:2})){
  phaseEntry.data.game.bank[c]-=n;phaseEntry.data.game.players[0].gems[c]+=n;
}
await store.setJSON('rooms/'+phaseHost.code,phaseEntry.data,{onlyIfMatch:phaseEntry.etag});
const deadline=phaseEntry.data.game.turnDeadline;now+=2000;
const reservedPhase=await call({op:'action',action:{type:'blind',tier:1},version:phaseStart.data.game.version},phaseGuest);
assert.equal(reservedPhase.status,200);assert.equal(reservedPhase.data.game.phase,'return');
assert.equal(reservedPhase.data.game.moves,0);assert.equal(reservedPhase.data.game.turnDeadline,deadline);
now+=3000;
const returned=await call({op:'action',action:{type:'return',color:'gold'},version:reservedPhase.data.game.version},phaseGuest);
assert.equal(returned.status,200);assert.equal(returned.data.game.moves,1);
assert.equal(returned.data.game.turnDeadline,now+60000);
console.log('PASS chosen first player and same-turn return keeps original clock until turn completion');

const entry=await store.getWithMetadata('rooms/'+host.code);
entry.data.game.rankings=[];await store.setJSON('rooms/'+host.code,entry.data,{onlyIfMatch:entry.etag});
const oldVersion=entry.data.game.version;
assert.equal((await call({op:'rematch'},guest)).status,200);
assert.equal((await read(guest)).game,null);
await call({op:'ready',ready:true},host);await call({op:'ready',ready:true},guest);
const replay=await call({op:'start'},guest);
assert.equal(replay.status,200);assert.ok(replay.data.game.version>oldVersion);
assert.equal((await call({op:'action',action:collect,version:oldVersion},host)).status,400);
const handler=createRoomHandler(store);
assert.equal((await handler(new Request('http://localhost/api'))).status,405);
assert.equal((await handler(new Request('http://localhost/api',{method:'POST',body:'not json'}))).status,400);
assert.equal((await handler(new Request('http://localhost/api',{method:'POST',body:'x'.repeat(16001)}))).status,413);
store.failWrites=true;
const failed=await call({op:'ready',ready:true},capHost);
assert.equal(failed.status,503);assert.ok(!JSON.stringify(failed.data).includes(capHost.token));
console.log('PASS rematch versions, malformed/oversized requests and storage failures');
