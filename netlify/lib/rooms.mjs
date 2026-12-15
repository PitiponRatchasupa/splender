import {randomBytes,randomUUID} from 'node:crypto';
import {legal,newGame,play,playerOrder} from '../../engine.mjs';
import {OFFLINE_MS,reconcileTurns,startTurn} from '../../turn-clock.mjs';

class ApiError extends Error {
  constructor(status,message){super(message);this.status=status;}
}
const key=code=>'rooms/'+code;
const online=(member,now)=>Number.isFinite(member.lastSeen)&&now-member.lastSeen<OFFLINE_MS;
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
function state(room,id,now){
  const g=room.game;
  return {
    code:room.code,host:room.host,id,serverNow:now,
    members:room.members.map(m=>({id:m.id,name:m.name,ready:m.ready,online:online(m,now)})),
    game:g&&{...g,decks:g.decks.map(d=>d.length),players:g.players.map(p=>({
      ...p,reserved:p.id===id?p.reserved:p.reserved.map(()=>null)
    })),legal:g.players[g.turn].id===id?legal(g):[]}
  };
}
function sync(room,now){
  const isOnline=id=>online(room.members.find(m=>m.id===id)??{},now);
  if(!isOnline(room.host))room.host=room.members.find(m=>isOnline(m.id))?.id??room.host;
  reconcileTurns(room,now,isOnline);
}
function memberName(input){
  const name=typeof input.name==='string'?input.name.trim():'';
  if(!name||name.length>40)throw new ApiError(400,'กรอกชื่อ 1–40 ตัวอักษร');
  return name;
}
function join(room,input,now){
  const name=memberName(input);
  if(room.members.length>=4)throw new ApiError(400,'ห้องเต็ม');
  if(room.game)throw new ApiError(400,'เกมเริ่มแล้ว');
  const m={id:randomUUID(),token:randomUUID(),name,ready:false,lastSeen:now};
  room.members.push(m);room.host??=m.id;
  return m;
}
function act(room,member,input,now){
  const {op}=input;
  if(op==='state')return;
  if(op==='ready'&&!room.game)member.ready=typeof input.ready==='boolean'?input.ready:!member.ready;
  else if(op==='kick'&&!room.game&&room.host===member.id&&input.id!==member.id){
    room.members=room.members.filter(m=>m.id!==input.id);
  }else if(op==='transfer'&&!room.game&&room.host===member.id&&input.id!==member.id&&
      room.members.some(m=>m.id===input.id&&online(m,now))){
    room.host=input.id;
  }else if(op==='start'&&!room.game&&room.host===member.id&&room.members.length>=2&&
      room.members.every(m=>m.ready&&online(m,now))){
    room.game=newGame(playerOrder(room.members.map(m=>m.id),input.firstPlayer));room.game.version=room.version??0;startTurn(room.game,now);
  }else if(op==='action'&&room.game){
    const moves=room.game.moves;
    play(room.game,member.id,input.action,input.version);if(room.game.moves!==moves)startTurn(room.game,now);
  }else if(op==='rematch'&&room.game?.rankings&&room.host===member.id){
    room.version=room.game.version+1;room.game=null;
    for(const m of room.members)m.ready=false;
  }else throw new ApiError(400,'ไม่สามารถทำรายการนี้ได้');
}

// Each room is one atomic blob: membership, presence and game state commit
// together. ETag compare-and-set prevents concurrent invocations losing moves.
export function createRoomHandler(store,{clock=Date.now,retries=12}={}){
  return async request=>{
    if(request.method!=='POST')return json({error:'Method not allowed'},405);
    let input;
    try {
      const body=await request.text();
      if(Buffer.byteLength(body)>16000)return json({error:'ข้อมูลยาวเกินไป'},413);
      input=JSON.parse(body);
      if(!input||Array.isArray(input)||typeof input!=='object')throw Error();
    }catch{return json({error:'ข้อมูลคำขอไม่ถูกต้อง'},400);}
    try {
      if(input.op==='browse'){
        const {blobs}=await store.list({prefix:'rooms/'});
        const rooms=[];
        // Read in batches rather than opening unbounded concurrent requests.
        for(let i=0;i<blobs.length;i+=20){
          const batch=await Promise.all(blobs.slice(i,i+20).map(b=>store.getWithMetadata(b.key,{type:'json'})));
          for(const entry of batch){
            const r=entry?.data;
            if(r?.discoverable&&!r.game&&r.members.length<4&&r.members.some(m=>online(m,clock())))rooms.push({code:r.code,members:r.members.length});
          }
        }
        return json({rooms});
      }
      if(input.op==='create'){
        memberName(input);
        for(let i=0;i<retries;i++){
          const code=randomBytes(3).toString('hex').toUpperCase();
          const room={code,host:null,members:[],game:null,discoverable:input.discoverable===true};
          const member=join(room,input,clock());
          const result=await store.setJSON(key(code),room,{onlyIfNew:true});
          if(result.modified)return json({token:member.token,...state(room,member.id,clock())});
        }
        throw new ApiError(503,'สร้างห้องไม่ได้ กรุณาลองใหม่');
      }
      if(typeof input.code!=='string'||!/^[A-F0-9]{6}$/.test(input.code))throw new ApiError(404,'ไม่พบห้อง');
      for(let attempt=0;attempt<retries;attempt++){
        const entry=await store.getWithMetadata(key(input.code),{type:'json'});
        if(!entry)throw new ApiError(404,'ไม่พบห้อง');
        const room=entry.data,now=clock();
        let member,token,error;
        if(input.op==='join'){
          member=join(room,input,now);token=member.token;
        }else{
          member=room.members.find(m=>typeof input.token==='string'&&m.token===input.token);
          if(!member)throw new ApiError(403,'สมาชิกนี้ใช้ไม่ได้');
          member.lastSeen=now;
          sync(room,now);
          try{act(room,member,input,now);}catch(cause){error=new ApiError(400,cause.message);}
        }
        const result=await store.setJSON(key(room.code),room,{onlyIfMatch:entry.etag});
        if(result.modified){
          if(error)throw error;
          return json({...state(room,member.id,clock()),...(token?{token}:{})});
        }
        // Re-read and revalidate the original command against the winning state.
        await new Promise(resolve=>setTimeout(resolve,Math.min(150,10*2**attempt)));
      }
      throw new ApiError(503,'ห้องกำลังรับคำสั่งพร้อมกัน กรุณาลองใหม่');
    }catch(error){
      if(error instanceof ApiError)return json({error:error.message},error.status);
      console.error('Room storage request failed');
      return json({error:'บันทึกข้อมูลไม่สำเร็จ กรุณาลองใหม่'},503);
    }
  };
}
