import {createServer} from 'node:http';
import {readFileSync,writeFileSync,renameSync,mkdirSync} from 'node:fs';
import {randomBytes, randomUUID} from 'node:crypto';
import {join} from 'node:path';
import {artwork} from './src/assets.ts';
import {legal,newGame,play,playerOrder} from './engine.mjs';
import {OFFLINE_MS,reconcileTurns,startTurn} from './turn-clock.mjs';

const data = process.env.GEMPIRE_DATA || 'data';
mkdirSync(data,{recursive:true});
const file = join(data,'rooms.json');
let rooms = {};
try { rooms = JSON.parse(readFileSync(file,'utf8')); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
const presence = new Map();
const online = id => Date.now() - (presence.get(id) || 0) < OFFLINE_MS;
const started = Date.now();
function commit(next) {
  writeFileSync(file+'.tmp',JSON.stringify(next));
  renameSync(file+'.tmp',file);
  rooms = next;
}
function migrate(room) {
  if (online(room.host) || Date.now()-started < OFFLINE_MS) return;
  const next = room.members.find(m => online(m.id));
  if (next) room.host = next.id;
}
function state(room,id) {
  const g = room.game;
  return {
    code:room.code, host:room.host, id, serverNow:Date.now(),
    members:room.members.map(({id,name,ready}) => ({id,name,ready,online:online(id)})),
    game:g && {...g, decks:g.decks.map(d => d.length), players:g.players.map(p => ({
      ...p, reserved:p.id===id ? p.reserved : p.reserved.map(() => null)
    })), legal:g.players[g.turn].id === id ? legal(g) : []}
  };
}
// A server-owned clock advances turns even when no browser asks for state.
setInterval(() => {
  try {
    const next = structuredClone(rooms), now = Date.now();
    let changed = false;
    for (const room of Object.values(next)) {
      const host = room.host;
      migrate(room);
      const moved = reconcileTurns(room, now, online, now-started >= OFFLINE_MS);
      changed = moved || host !== room.host || changed;
    }
    if (changed) commit(next);
  } catch (error) { console.error('Turn clock failed:',error); }
},250).unref();
const files = {'/':['index.html','text/html'],'/style.css':['style.css','text/css'],'/app.js':['build/app.js','text/javascript'],'/fonts.css':['build/app.css','text/css']};
const server = createServer(async (req,res) => {
  const send = (status,body) => {
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
    res.end(JSON.stringify(body));
  };
  try {
    const path = new URL(req.url,'http://localhost').pathname;
    if(req.method==='GET' && /^\/fonts\/[\w-]+\.woff2?$/.test(path)){
      const font=readFileSync(new URL('./public/build'+path,import.meta.url));
      res.writeHead(200,{'Content-Type':path.endsWith('.woff2')?'font/woff2':'font/woff','Cache-Control':'public, max-age=31536000, immutable'});
      return res.end(font);
    }
    const art = /^\/assets\/(.+)\.webp$/.exec(path)?.[1];
    if (req.method==='GET' && art && Object.hasOwn(artwork,art)) {
      const content = readFileSync(new URL('./public/assets/'+art+'.webp',import.meta.url));
      res.writeHead(200,{'Content-Type':'image/webp','Cache-Control':'public, max-age=300'});
      return res.end(content);
    }
    if (req.method==='GET' && Object.hasOwn(files,path)) {
      const [name,type] = files[path];
      res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});
      return res.end(readFileSync(new URL('./public/'+name,import.meta.url)));
    }
    if (req.method !== 'POST' || path !== '/api') return send(404,{error:'ไม่พบหน้า'});
    req.setEncoding('utf8');
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 16000) return send(413,{error:'ข้อมูลยาวเกินไป'});
    }
    const input = JSON.parse(body);
    if (input.op==='browse') {
      return send(200,{rooms:Object.values(rooms)
        .filter(room => room.discoverable && !room.game && room.members.length<4 && room.members.some(m=>online(m.id)))
        .map(room => ({code:room.code, members:room.members.length}))});
    }
    const next = structuredClone(rooms);
    let room = Object.hasOwn(next,input.code) ? next[input.code] : null;
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const {op,token} = input;
    if (op === 'create') {
      let code;
      do { code = randomBytes(3).toString('hex').toUpperCase(); } while (Object.hasOwn(next,code));
      room = next[code] = {code,host:null,members:[],game:null,discoverable:input.discoverable===true};
    }
    if (!room) return send(404,{error:'ไม่พบห้อง'});
    if (op === 'create' || op === 'join') {
      if (!name || name.length>40) throw Error('กรอกชื่อ 1–40 ตัวอักษร');
      if (room.members.length >= 4) throw Error('ห้องเต็ม');
      if (room.game) throw Error('เกมเริ่มแล้ว');
      const m = {name,id:randomUUID(),token:randomUUID(),ready:false};
      room.members.push(m);
      room.host ||= m.id;
      commit(next);
      presence.set(m.id,Date.now());
      return send(200,{token:m.token,...state(room,m.id)});
    }
    const me = room.members.find(m => m.token===token);
    if (!me) return send(403,{error:'สมาชิกนี้ใช้ไม่ได้'});
    presence.set(me.id,Date.now());
    migrate(room);
    if (reconcileTurns(room,Date.now(),online,Date.now()-started >= OFFLINE_MS)) {
      // Preserve automatic skips even if the incoming action is now stale.
      commit(structuredClone(next));
    }
    if (op==='state') {
      if (room.host !== rooms[room.code].host) commit(next);
      return send(200,state(room,me.id));
    }
    if (op==='ready' && !room.game) me.ready = typeof input.ready === 'boolean' ? input.ready : !me.ready;
    else if (op==='kick' && !room.game && room.host===me.id && input.id!==me.id) {
      room.members = room.members.filter(m => m.id!==input.id);
    } else if (op==='transfer' && !room.game && room.host===me.id && input.id!==me.id && room.members.some(m=>m.id===input.id && online(m.id))) {
      room.host=input.id;
    } else if (op==='start' && !room.game && room.host===me.id && room.members.length>=2 &&
               room.members.every(m => m.ready && online(m.id))) {
      room.game = newGame(playerOrder(room.members.map(m => m.id),input.firstPlayer));
      room.game.version = room.version ?? 0;
      startTurn(room.game,Date.now());
    } else if (op==='action' && room.game) {
      const moves=room.game.moves;
      play(room.game,me.id,input.action,input.version);
      if(room.game.moves!==moves)startTurn(room.game,Date.now());
    } else if (op==='rematch' && room.game?.rankings && room.host===me.id) {
      room.version = room.game.version + 1;
      room.game = null;
      for (const member of room.members) member.ready = false;
    } else throw Error('ไม่สามารถทำรายการนี้ได้');
    commit(next);
    send(200,state(room,me.id));
  } catch (error) {
    if (error.code) { console.error(error); return send(500,{error:'บันทึกข้อมูลไม่สำเร็จ'}); }
    send(400,{error:error.message});
  }
});
server.listen(Number(process.env.PORT || 3000),process.env.GEMPIRE_HOST || '127.0.0.1', () => console.log('GEMPIRE port '+server.address().port));






