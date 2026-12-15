import '@fontsource/cinzel/latin-700.css';
import '@fontsource/cinzel-decorative/latin-700.css';
import '@fontsource/noto-serif-thai/thai-600.css';
import '@fontsource/noto-sans-thai/thai-400.css';
import '@fontsource/noto-sans-thai/thai-700.css';
import QRCode from 'qrcode';
import {ConnectionStatus,Flourish,GameLogo,IconButton,OrnatePanel,PlayerStatus} from './premium';
import {useEffect,useLayoutEffect,useRef,useState,type FormEvent,type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import {animate,motion,MotionConfig,useReducedMotion} from 'motion/react';
import {asset,cardAsset,gemNames,type GemType} from './assets';
import {BusinessCard,cardName,Deck,GemToken,Gems,Ornament,resourceNames} from './components';
import {quote,resources,legacyResources,sum,type Stock,type Action,type Card,type RequestData,type Resource,type Room,type Session,type Tier} from './game';

type View = 'main'|'create'|'join'|'browse'|'rules'|'settings';
type Notice = {text:string;connection?:boolean};
const tiers:Tier[]=[3,2,1];
const actionNames:Record<string,string>={collect:'เก็บอัญมณี',buy:'ซื้อการ์ด',reserve:'จองการ์ด',blind:'จองจากกอง',return:'คืนอัญมณี',skip:'ข้ามตา',pass:'ผ่านตา'};
function storedSession():Session|null {
  try {
    const value=JSON.parse(localStorage.getItem('gempire')||'null');
    return typeof value?.code==='string'&&typeof value?.token==='string'?value:null;
  } catch { return null; }
}
class RequestError extends Error {
  constructor(message:string,readonly status:number){super(message);}
}
async function request<T>(input:RequestData,session:Session|null=null):Promise<T> {
  let response:Response;
  try { response=await fetch('/api',{method:'POST',body:JSON.stringify({...session,...input})}); }
  catch { throw new RequestError('การเชื่อมต่อขาดหาย กำลังเชื่อมใหม่',0); }
  const data=await response.json();
  if(!response.ok)throw new RequestError(data.error,response.status);
  return data;
}
function Modal({children,onClose,label}:{children:ReactNode;onClose:()=>void;label:string}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{ref.current?.showModal();},[]);
  return <dialog ref={ref} aria-label={label} onCancel={e=>{e.preventDefault();onClose();}}
    onClick={e=>{if(e.target===e.currentTarget){const box=e.currentTarget.getBoundingClientRect();
      if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)onClose();}}}>
    {children}
  </dialog>;
}
function Avatar({name}:{name:string}){
  const color=['#702338','#185c45','#284569'][Array.from(name).reduce((n,c)=>n+c.charCodeAt(0),0)%3];
  return <span className="avatar portrait" aria-hidden="true"><svg viewBox="0 0 70 70">
    <circle cx="35" cy="35" r="35" fill="#423424"/>
    <path d="M9 70q3-22 20-26v-7h12v7q17 5 20 26" fill={color} stroke="#c59f58"/>
    <path d="M24 24q1-12 12-12 13 2 12 15l-3 11-8 8-9-6z" fill="#d4a47c"/>
    <path d="M15 23q7-16 22-16 13 1 18 12l-5 7-29 1z" fill={color} stroke="#e5bc6b"/>
    <path d="M23 18q9-13 20-14-2 8-13 15M28 48l8 13 8-13" fill="#ecd9ae" stroke="#9e793e"/>
  </svg><b>{Array.from(name)[0]}</b></span>;
}
function Rules() {
  return <>
    <h2>วิธีเล่น</h2>
    <p>Splendor พื้นฐาน: ในแต่ละเทิร์นทำหนึ่งอย่าง เก็บ 3 เม็ดต่างสี หรือ 2 เม็ดสีเดียวเมื่อคลังสีนั้นมีอย่างน้อย 4 เม็ด ซื้อการ์ด หรือจองการ์ด ห้ามเก็บทองโดยตรง หากคลังมีสีไม่ครบสามสีจึงเก็บต่างสีได้เท่าที่มี</p>
    <p>จองได้สูงสุด 3 ใบ เลือกจากตลาดหรือกองคว่ำและรับทองหนึ่งเม็ดถ้าคลังยังมี แม้ในมือมี 10 เม็ดก็จองและรับทองได้ จากนั้นเลือกคืนส่วนเกินให้เหลือไม่เกิน 10 เม็ดรวมทองภายในเทิร์นเดิม ทองใช้แทนสีใดก็ได้ และเลือกใช้แทนสีที่มีอยู่แล้วได้ด้วย</p>
    <p>การ์ดที่ซื้อให้ส่วนลดถาวรตามสี เมื่อจบเทิร์นจะตรวจโบนัสตามเงื่อนไขขุนนาง รับได้หนึ่งใบต่อเทิร์น ถ้าครบหลายใบให้เลือกหนึ่งใบ ขุนนางแต่ละใบให้ 3 คะแนนโดยไม่เสียการเล่น</p>
    <p>เมื่อมีผู้เล่นถึง 15 คะแนน ให้เล่นจนครบรอบเพื่อให้ทุกคนมีจำนวนเทิร์นเท่ากัน คะแนนสูงสุดชนะ หากเท่ากันผู้ที่ซื้อการ์ดน้อยกว่าชนะ หากยังเท่ากันให้ครองอันดับร่วม ไม่มีเพดาน 45 รอบ ผู้เล่นที่อายุน้อยที่สุดเริ่มก่อน โดยเจ้าของห้องเลือกผู้เริ่มในห้องรอ</p>
    <p>กติกาเพิ่มเติมสำหรับออนไลน์: แต่ละเทิร์นมีเวลา 60 วินาที เมื่อหมดเวลาจะข้ามอัตโนมัติ หากกำลังคืนส่วนเกินหรือเลือกขุนนาง ระบบจะทำขั้นตอนที่เหลือให้ก่อนจบเทิร์น ผู้เล่นที่ขาดการเชื่อมต่อประมาณ 12 วินาทีถือว่าออฟไลน์และถูกข้าม หากทุกคนออฟไลน์ เกมจะรอจนมีคนกลับมา</p>
    <h3>ทรัพยากรในแมตช์</h3><div className="gem-list">{resources.map(type=><GemToken key={type} type={type} size="sm" label/>)}</div>
    <h3>ภาพอัญมณีในคอลเลกชัน</h3><div className="gem-list">{(Object.keys(gemNames) as GemType[]).map(type=><GemToken key={type} type={type} size="md" label/>)}</div>
  </>;
}
function soundTurn() {
  try {
    const audio=new AudioContext(),oscillator=audio.createOscillator(),gain=audio.createGain();
    oscillator.frequency.value=493.88;gain.gain.setValueAtTime(.045,audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.22);
    oscillator.connect(gain).connect(audio.destination);oscillator.start();oscillator.stop(audio.currentTime+.23);
    oscillator.onended=()=>{void audio.close();};
  } catch { /* Browser may block audio before interaction. */ }
}
function TurnCountdown({deadline,serverNow}:{deadline:number|null;serverNow:number}) {
  const [seconds,setSeconds]=useState(60);
  useEffect(()=>{
    const end=performance.now()+Math.max(0,(deadline??serverNow)-serverNow);
    const update=()=>setSeconds(Math.max(0,Math.ceil((end-performance.now())/1000)));
    update();
    const timer=setInterval(update,200);
    return ()=>clearInterval(timer);
  },[deadline,serverNow]);
  return <div className={'turn-countdown'+(seconds<=10?' urgent':'')} role="timer" aria-live="off" aria-label={'เวลาเทิร์นเหลือ '+seconds+' วินาที'}>
    <span>เวลาเทิร์น</span><strong>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</strong>
    <span className="countdown-track" aria-hidden="true"><span style={{width:(seconds/60*100)+'%'}}/></span>
    {seconds===0&&<small>กำลังเปลี่ยนเทิร์น</small>}
  </div>;
}
function useTableMotion(room:Room|null,sound:boolean) {
  const reduced=useReducedMotion();
  const previous=useRef<Room|null>(null);
  const cards=useRef(new Map<string,{rect:DOMRect;tier:Tier}>());
  useLayoutEffect(()=>{
    const old=previous.current, game=room?.game, before=old?.game;
    previous.current=room;
    const oldCards=cards.current;
    cards.current=new Map();
    if(!room||!game)return;
    for(const card of game.market.flat()){
      const el=document.querySelector('[data-card="'+card.id+'"]');
      if(el)cards.current.set(card.id,{rect:el.getBoundingClientRect(),tier:card.tier});
    }
    if(!before||before.version===game.version||old?.code!==room.code||!game.last)return;
    const player=game.players.find(p=>p.id===room.id);
    const prior=before.players.find(p=>p.id===room.id);
    if(game.players[game.turn].id===room.id&&before.players[before.turn].id!==room.id&&!game.rankings&&sound)soundTurn();
    if(reduced||!player||!prior||game.last.id!==room.id)return;
    function fly(visual:HTMLElement,from:DOMRect,target:Element,size:number){
      const to=target.getBoundingClientRect();
      if(to.bottom<0||to.top>innerHeight||from.bottom<0||from.top>innerHeight)return;
      const el=visual.cloneNode(true) as HTMLElement;
      el.classList.add('flight');el.setAttribute('aria-hidden','true');
      Object.assign(el.style,{left:from.x+'px',top:from.y+'px',width:size+'px'});
      document.body.append(el);
      const flight=animate(el,{x:to.x-from.x,y:to.y-from.y,scale:[1,1.12,.65],opacity:[1,1,0]},{duration:.54});
      void flight.then(()=>el.remove());
    }
    for(const type of resources){
      if((prior.gems[type]??0)===(player.gems[type]??0))continue;
      const bank=document.querySelector('[data-bank='+type+']'),hand=document.querySelector('[data-hand='+type+']');
      const receive=(player.gems[type]??0)>(prior.gems[type]??0);
      const source=(receive?bank:hand)?.querySelector<HTMLElement>('.gem-image');
      const destination=(receive?hand:bank)?.querySelector('.gem-image');
      if(source&&destination)fly(source,source.getBoundingClientRect(),destination,32);
    }
    const removed=[...oldCards].find(([id])=>!game.market.flat().some(c=>c.id===id));
    const target=document.querySelector('#player-tray');
    if(removed&&target&&['buy','reserve'].includes(game.last.type)){
      const [,card]=removed;
      const image=new Image();
      image.src=cardAsset(card.tier,removed[0]);
      fly(image,card.rect,target,card.rect.width);
    }
  },[room,reduced,sound]);
}
function App() {
  const session=useRef<Session|null>(storedSession());
  const [room,setRoom]=useState<Room|null>(null);
  const [recoverable,setRecoverable]=useState<Room|null>(null);
  const [view,setView]=useState<View>('main');
  const [modal,setModal]=useState<'rules'|'settings'|'invite'|'owned'|'opponent'|null>(null);
  const [opponentId,setOpponentId]=useState<string|null>(null);
  const [target,setTarget]=useState<string|null>(null);
  const [confirmKick,setConfirmKick]=useState(false);
  const [qr,setQr]=useState('');
  const [copied,setCopied]=useState(false);
  const [connected,setConnected]=useState(false);
  const [bankOpen,setBankOpen]=useState(true);
  const [notice,setNotice]=useState<Notice|null>(null);
  const [busy,setBusy]=useState(false);
  const [name,setName]=useState('');
  const [code,setCode]=useState('');
  const [publicRoom,setPublicRoom]=useState(false);
  const [listed,setListed]=useState<{code:string;members:number}[]>([]);
  const [sound,setSound]=useState(localStorage.getItem('gempire-sound')==='true');
  const [selection,setSelection]=useState<Resource[]>([]);
  const [collectMode,setCollectMode]=useState<'different'|'same'>('different');
  const [goldInstead,setGoldInstead]=useState<Stock>({});
  const [firstPlayer,setFirstPlayer]=useState('');
  const [inspected,setInspected]=useState<string|null>(null);
  const [opponents,setOpponents]=useState(false);
  const inFlight=useRef(false);
  const revision=useRef(0);
  const joined=useRef(location.hash==='#room');
  const activeSession=room?.code;
  const game=room?.game;
  const me=game?.players.find(p=>p.id===room?.id);
  const mine=game?.players[game.turn].id===room?.id;
  const baseRules=game?.rulesVersion==='splendor-base-v1';
  const tableResources=baseRules?resources:legacyResources;
  const firstPlayerId=room?.members.some(m=>m.id===firstPlayer)?firstPlayer:room?.members[0]?.id;
  useTableMotion(room,sound);
  useEffect(()=>{
    let active=true;
    const check=()=>void request({op:'browse'}).then(()=>{if(active)setConnected(true);},()=>{if(active)setConnected(false);});
    check();
    const timer=setInterval(check,8000);
    const invite=new URLSearchParams(location.search).get('room');
    if(invite&&/^[a-f0-9]{6}$/i.test(invite)){setCode(invite.toUpperCase());setView('join');}
    return ()=>{active=false;clearInterval(timer);};
  },[]);
  async function inviteLink(){
    if(!room)return;
    setModal('invite');setQr('');
    try{setQr(await QRCode.toDataURL(location.origin+'/?room='+room.code,{margin:2,width:240}));}
    catch{setNotice({text:'สร้างคิวอาร์โค้ดไม่ได้ กรุณาใช้รหัสห้อง'});}
  }
  async function copyRoom(){
    if(!room)return;
    try{await navigator.clipboard.writeText(room.code);}
    catch{
      const field=document.createElement('textarea');field.value=room.code;document.body.append(field);field.select();
      const didCopy=document.execCommand('copy');field.remove();
      if(!didCopy){setNotice({text:'คัดลอกไม่ได้ กรุณาจดรหัสห้อง'});return;}
    }
    setCopied(true);
  }
  function toggleSound(){setSound(!sound);localStorage.setItem('gempire-sound',String(!sound));}
  function fullscreen(){
    const pending=document.fullscreenElement?document.exitFullscreen?.():document.documentElement.requestFullscreen?.();
    if(!pending){setNotice({text:'เบราว์เซอร์นี้ไม่รองรับโหมดเต็มจอ'});return;}
    void pending.catch(()=>setNotice({text:'เปิดโหมดเต็มจอไม่ได้'}));
  }
  function returnToMenu(){
    joined.current=false;setRoom(null);setView('main');setModal(null);
    history.replaceState(null,'',location.pathname);
  }
  function accept(next:Room){
    setRoom(next);setRecoverable(next);
    joined.current=true;
    history.replaceState(null,'',location.pathname+'#room');
  }
  function bad(error:unknown){
    if(error instanceof RequestError&&[403,404].includes(error.status)){
      session.current=null;localStorage.removeItem('gempire');setRoom(null);setRecoverable(null);setView('main');
      joined.current=false;history.replaceState(null,'',location.pathname);
    }
    setNotice({text:error instanceof Error?error.message:'เกิดข้อผิดพลาด',connection:error instanceof RequestError&&error.status===0});
  }
  useEffect(()=>{
    let disposed=false,polling=false;
    const refresh=async()=>{
      if(!session.current||inFlight.current||polling)return;
      polling=true;
      const version=revision.current;
      try {
        const next=await request<Room>({op:'state'},session.current);
        if(!disposed&&version===revision.current&&!inFlight.current){
          setRecoverable(next);
          if(joined.current)setRoom(current=>JSON.stringify(current)===JSON.stringify(next)?current:next);
          setNotice(current=>current?.connection?null:current);
        }
      } catch(error){if(!disposed&&version===revision.current)bad(error);}
      finally{polling=false;}
    };
    void refresh();
    const timer=setInterval(refresh,750);
    return ()=>{disposed=true;clearInterval(timer);};
  },[activeSession]);
  useEffect(()=>{
    document.body.dataset.screen=game?'game':room?'lobby':'menu';
    if(room){
      for(const path of ['backgrounds/game-table','gems/emerald','gems/ruby','gems/sapphire','gems/gold'] as const){
        const image=new Image();image.src=asset(path);
      }
    }
  },[Boolean(game),Boolean(room)]);
  useEffect(()=>{setSelection([]);},[game?.version]);
  useEffect(()=>{setGoldInstead({});},[inspected,game?.version]);
  useEffect(()=>{if(game?.phase&&game.phase!=='action')setInspected(null);},[game?.phase]);
  async function send(input:RequestData) {
    if(inFlight.current)return;
    inFlight.current=true;revision.current++;setBusy(true);
    try{
      const next=await request<Room>(input,session.current);
      if(next.token){
        session.current={token:next.token,code:next.code};localStorage.setItem('gempire',JSON.stringify(session.current));
      }
      accept(next);setNotice(null);
      if(input.op==='action')setInspected(null);
    }catch(error){bad(error);}
    finally{inFlight.current=false;setBusy(false);}
  }
  async function browse() {
    setView('browse');setNotice(null);
    try {setListed((await request<{rooms:typeof listed}>({op:'browse'})).rooms);}
    catch(error){bad(error);}
  }
  const action=(option:Action)=>{if(game)void send({op:'action',action:option,version:game.version});};
  const playerName=(id:string)=>room?.members.find(m=>m.id===id)?.name??'';
  const selectedCard=game&&inspected?[...game.market.flat(),...(me?.reserved??[]),...(me?.owned??[])].find(c=>c?.id===inspected):null;
  const ownedCard=Boolean(me?.owned.some(card=>card.id===inspected));
  const opponent=game?.players.find(p=>p.id===opponentId);
  const preview=me&&selectedCard?quote(me,selectedCard,baseRules?goldInstead:{}):null;
  const buy=game?.legal.find(a=>a.type==='buy'&&a.id===inspected);
  const reserve=game?.legal.find(a=>a.type==='reserve'&&a.id===inspected);
  const reserved=Boolean(me?.reserved.some(card=>card?.id===inspected));
  const collection=game?.legal.filter(a=>a.type==='collect')??[];
  const collect=collection.find(a=>a.colors?.length===selection.length&&[...a.colors].sort().join() === [...selection].sort().join());
  const modeCollection=collection.filter(a=>!baseRules||(collectMode==='same'?new Set(a.colors).size===1&&a.colors?.length===2:new Set(a.colors).size===a.colors?.length));
  const amountToCollect=collection[0]?.colors?.length??0;
  const bankHint=!mine?'รอผู้เล่นคนอื่น':game?.phase==='return'?'คืนส่วนเกินให้เหลือ 10 เม็ด':game?.phase==='noble'?'เลือกขุนนางก่อนจบเทิร์น':baseRules?(collectMode==='same'?'เลือกสีที่คลังมีอย่างน้อย 4 เม็ด เพื่อหยิบ 2 เม็ด':modeCollection.length?'เลือกอัญมณีต่างสีกัน '+modeCollection[0].colors?.length+' เม็ด':'ตอนนี้เก็บต่างสีไม่ได้'):amountToCollect===2?'เลือกอัญมณีต่างสีกัน 2 เม็ด':amountToCollect===1?'เลือกอัญมณี 1 เม็ด':'ตอนนี้เก็บอัญมณีไม่ได้';
  const collectionControls=<>
    <button className="gold-button" disabled={!collect||busy} onClick={()=>collect&&action(collect)}>เก็บอัญมณี{selection.length?' · '+selection.length:''}</button>
    {selection.length>0&&<motion.span className="selection-preview gem-list" initial={{opacity:0,y:5}} animate={{opacity:1,y:0}} aria-label="อัญมณีที่เลือก">{[...new Set(selection)].map(type=><GemToken key={type} type={type} count={selection.filter(c=>c===type).length}/>)}</motion.span>}
    {selection.length>0&&<button className="clear-selection" onClick={()=>setSelection([])}>ยกเลิกเลือก</button>}
  </>;
  const member=room?.members.find(m=>m.id===room.id);
  const offline=!room?.members.find(m=>m.id===game?.players[game.turn].id)?.online;
  return <>
    {notice&&<p className="notice" role="alert">{notice.text}</p>}
    {!room&&<main className="menu">
      <div className="top-tools"><IconButton label={sound?'ปิดเสียง':'เปิดเสียง'} onClick={toggleSound}>♪</IconButton><IconButton label="ตั้งค่า" onClick={()=>setModal('settings')}>⚙</IconButton><IconButton label="เต็มจอ" onClick={fullscreen}>⛶</IconButton></div>
      <motion.div className="menu-title" initial={{opacity:0,y:12}} animate={{opacity:1,y:0}}><GameLogo/></motion.div>
      <footer className="menu-status"><ConnectionStatus online={connected}/><small>รุ่นเว็บไซต์</small></footer>
      {view==='main'?<nav className="menu-actions" aria-label="เมนูหลัก">
        <button className="gold-button" onClick={()=>{setView('create');setNotice(null);}}>สร้างห้อง</button>
        <button onClick={()=>{setView('join');setCode('');setNotice(null);}}>เข้าร่วมห้อง</button>
        <button onClick={()=>void browse()}>ค้นหาห้อง</button>
        {recoverable&&<button onClick={()=>accept(recoverable)}>กลับเข้าสู่เกม</button>}
        <button onClick={()=>setModal('rules')}>วิธีเล่น</button>
        <button onClick={()=>setModal('settings')}>ตั้งค่า</button>
      </nav>:view==='browse'?<section className="menu-panel" aria-label="ค้นหาห้อง">
        <h2>ค้นหาห้อง</h2>
        {listed.length?<ul className="room-list">{listed.map(r=><li key={r.code}><span>ห้อง {r.code} · {r.members}/4</span><button onClick={()=>{setCode(r.code);setView('join');}}>เข้าร่วม</button></li>)}</ul>:<p>ยังไม่มีห้องสาธารณะที่ว่าง</p>}
        <div className="controls"><button onClick={()=>void browse()}>รีเฟรช</button><button onClick={()=>setView('main')}>กลับ</button></div>
      </section>:<form id="entry" className="menu-panel" onSubmit={(e:FormEvent)=>{
        e.preventDefault();void send({op:view,name,code:code.trim().toUpperCase(),discoverable:publicRoom});}}>
        <h2>{view==='create'?'สร้างห้อง':'เข้าร่วมห้อง'}</h2>
        <label>ชื่อผู้เล่น<input id="name" autoComplete="nickname" value={name} onChange={e=>setName(e.target.value)} required maxLength={40}/></label>
        {view==='join'?<label>รหัสห้อง<input id="code" value={code} onChange={e=>setCode(e.target.value)} required maxLength={6}/></label>
          :<label className="check"><input type="checkbox" checked={publicRoom} onChange={e=>setPublicRoom(e.target.checked)}/> แสดงห้องในการค้นหา</label>}
        <div className="controls"><button className="gold-button" disabled={busy}>{view==='create'?'สร้างห้อง':'เข้าร่วมห้อง'}</button>
          <button type="button" onClick={()=>{setView('main');setNotice(null);}}>กลับ</button></div>
      </form>}
    </main>}
    {room&&!game&&<main className="lobby">
      <div className="lobby-logo"><GameLogo compact/></div>
      <div className="top-tools"><IconButton label="ตั้งค่า" onClick={()=>setModal('settings')}>⚙</IconButton><IconButton label="เต็มจอ" onClick={fullscreen}>⛶</IconButton></div>
      <OrnatePanel className="waiting">
        <div className="lobby-crest"><Flourish/><GemToken type="ruby" size="lg"/></div><h2>ห้องรอ</h2>
        <div className="room-plaque"><span>รหัสห้อง</span><b id="room">{room.code}</b><IconButton label={copied?'คัดลอกแล้ว':'คัดลอกรหัสห้อง'} onClick={()=>void copyRoom()}>{copied?'✓':'▣'}</IconButton><IconButton label="คิวอาร์โค้ด" onClick={()=>void inviteLink()}>▦</IconButton></div>
        <div className="lobby-roster">{room.members.map(m=><motion.article layout key={m.id} initial={{opacity:0,x:8}} animate={{opacity:1,x:0}}>
          <Avatar name={m.name}/><div className="seat-name"><h3>{m.name}{m.id===room.id?' (คุณ)':''}</h3>{room.host===m.id&&<small>เจ้าของห้อง</small>}</div>
          <PlayerStatus online={m.online} ready={m.ready}/>
          {room.host===room.id&&m.id!==room.id&&<button onClick={()=>{setTarget(m.id);setConfirmKick(false);}}>จัดการ</button>}</motion.article>)}
          {Array.from({length:4-room.members.length},(_,i)=><article className="empty-seat" key={'empty'+i}><span className="avatar">·</span><span>รอผู้เล่น</span></article>)}</div>
        {room.host===room.id&&<label className="first-player">ผู้เริ่มเกม (เลือกผู้ที่อายุน้อยที่สุด)<select aria-label="ผู้เริ่มเกม" value={firstPlayerId} onChange={e=>setFirstPlayer(e.target.value)}>{room.members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
        <div className="controls lobby-actions"><button disabled={busy} onClick={()=>void send({op:'ready',ready:!member?.ready})}>{member?.ready?'ยกเลิกพร้อม':'พร้อม'}</button>
          {room.host===room.id&&room.members.length>=2&&room.members.every(m=>m.ready&&m.online)&&<button className="gold-button" disabled={busy} onClick={()=>void send({op:'start',firstPlayer:firstPlayerId})}>เริ่มเกม</button>}</div>
      </OrnatePanel>
      <IconButton label="กลับเมนูหลัก" onClick={returnToMenu}>←</IconButton>
    </main>}
    {room&&game&&me&&<main className="table">
      <header className="table-heading"><p>ห้อง <b id="room">{room.code}</b></p><GameLogo compact/>
        <div className="board-tools"><IconButton label="เต็มจอ" onClick={fullscreen}>⛶</IconButton><IconButton label="ตั้งค่า" onClick={()=>setModal('settings')}>⚙</IconButton></div></header>
      {game.rankings?<motion.section className="victory glass" initial={{opacity:0,scale:.97}} animate={{opacity:1,scale:1}}>
        <h2>ผลการแข่งขัน</h2>
        <ol id="rankings">{game.rankings.map(r=><li key={r.id} value={r.rank}><Avatar name={playerName(r.id)}/><strong>{playerName(r.id)}</strong>
          <span>{r.score} คะแนน · {r.cards} ใบ</span><Gems stock={game.players.find(p=>p.id===r.id)?.bonuses??{}} hideZero/></li>)}</ol>
        {room.host===room.id&&<button className="gold-button" onClick={()=>void send({op:'rematch'})}>เล่นอีกครั้ง</button>}
      </motion.section>:<div id="turn" className={'turn glass'+(mine?' active':'')}>
        <div className="turn-message" role="status" aria-live="polite" aria-atomic="true">
          <span className="turn-symbol" aria-hidden="true">{mine?'✦':'◷'}</span>
          <div><strong>{mine?'ถึงตาคุณ':'ตาของ '+playerName(game.players[game.turn].id)}</strong>
            <p>{mine?(game.phase==='return'?'คืนอัญมณีส่วนเกินภายในเทิร์นนี้':game.phase==='noble'?'เลือกขุนนาง 1 ใบก่อนจบเทิร์น':'เลือกเก็บอัญมณี ซื้อ หรือจองการ์ดได้เลย'):'รอ '+playerName(game.players[game.turn].id)+' เล่นให้เสร็จ'}{offline?' · ผู้เล่นออฟไลน์':''}</p></div>
        </div>
        <TurnCountdown deadline={game.turnDeadline} serverNow={room.serverNow}/>
        <span className="round-label">รอบ {Math.floor(game.moves/game.players.length)+1}{game.finalRound?' · รอบสุดท้าย':''}</span>
        <div className="your-identity"><Avatar name={member?.name??''}/><div><small>คุณคือ</small><strong>{member?.name}</strong></div><b>{me.score} คะแนน</b></div>
      </div>}
      {!game.rankings&&<ol className="turn-order" aria-label="ลำดับเทิร์น">{game.players.map((p,index)=><li key={p.id}
        className={(p.id===room.id?'is-you ':'')+(index===game.turn?'is-current':'')} aria-current={index===game.turn?'step':undefined}>
        <span className="seat-number">{index+1}</span><span className="turn-player-name">{playerName(p.id)}{p.id===room.id&&<small> (คุณ)</small>}</span>
        {index===game.turn&&<b>กำลังเล่น</b>}
      </li>)}</ol>}
      {!baseRules&&!game.rankings&&<p className="legacy-note">ห้องนี้กำลังเล่นกติกาเดิม เกมใหม่และรีแมตช์จะใช้ Splendor พื้นฐาน</p>}
      {!game.rankings&&<><motion.section key={game.contracts.length} initial={{opacity:.55}} animate={{opacity:1}} className="contracts" aria-label={baseRules?'ขุนนาง':'สัญญา'}><h2>{baseRules?'ขุนนาง':'สัญญา'}</h2>{game.contracts.length?game.contracts.map(c=><article key={c.id} className="contract" title="จำนวนส่วนลดถาวรที่ต้องมี รับได้หนึ่งใบต่อเทิร์น">
        <Gems stock={c.cost??Object.fromEntries((c.colors??[]).map(color=>[color,2]))} hideZero/><b>+{c.points}</b></article>):<small>รับครบแล้ว</small>}</motion.section>
      <div className="board">
        <aside className={'opponents'+(opponents?' expanded':'')} aria-label="ผู้เล่นอื่น">
          <h2>ผู้เล่นอื่น</h2><button className="opponent-toggle" aria-expanded={opponents} onClick={()=>setOpponents(!opponents)}>ผู้เล่นอื่น · {game.players.length-1}</button>
          <div className="opponent-list">{game.players.filter(p=>p.id!==room.id).map(p=><article className={'glass opponent'+(game.players[game.turn].id===p.id&&!game.rankings?' active':'')} key={p.id}>
            <button className="opponent-name" aria-label={'รายละเอียด '+playerName(p.id)} onClick={()=>{setOpponentId(p.id);setModal('opponent');}}><Avatar name={playerName(p.id)}/><strong>{playerName(p.id)}</strong><b>{p.score}</b></button>
            <small>{room.members.find(m=>m.id===p.id)?.online?'ออนไลน์':'ออฟไลน์'} · จอง {p.reserved.length} ใบ</small>
            <div className="opponent-stock"><Gems stock={p.gems} hideZero/></div><div className="permanent"><Gems stock={p.bonuses} hideZero/></div>
          </article>)}</div>
        </aside>
        <section id="market" aria-label="ตลาดการ์ด" className="market"><div className="section-heading"><h2>ตลาดการ์ด</h2><small>แตะการ์ดเพื่อดูราคา ซื้อ หรือจอง</small></div>
          {tiers.map(tier=><div className="market-row" key={tier} aria-label={'ระดับ '+tier}>
            <Deck tier={tier} count={game.decks[tier-1]} onReserve={game.legal.some(a=>a.type==='blind'&&a.tier===tier)?()=>action({type:'blind',tier}):undefined}/>
            {game.market[tier-1].map(card=><BusinessCard key={card.id} card={card} affordable={game.legal.some(a=>a.type==='buy'&&a.id===card.id)} onInspect={()=>setInspected(card.id)}/>)}
          </div>)}
        </section>
        <aside className="bank" aria-label="คลังกลาง"><h2>ธนาคารอัญมณี</h2>
          {baseRules&&<div className="collect-modes" aria-label="วิธีเก็บอัญมณี"><button aria-pressed={collectMode==='different'} onClick={()=>{setCollectMode('different');setSelection([]);}}>3 ต่างสี</button><button aria-pressed={collectMode==='same'} onClick={()=>{setCollectMode('same');setSelection([]);}}>2 สีเดียว</button></div>}
          <p className="bank-hint">{bankHint}</p><button className="bank-toggle" aria-expanded={bankOpen} onClick={()=>setBankOpen(!bankOpen)}>{bankOpen?'ซ่อนธนาคารอัญมณี':'เปิดธนาคารอัญมณี'}</button>
          <div className={'bank-tokens'+(!bankOpen?' collapsed':'')}>{tableResources.map(type=><div data-bank={type} key={type}><GemToken type={type} count={game.bank[type]??0}
            size="lg" label selected={selection.includes(type)} interactive disabled={busy||!modeCollection.some(a=>a.colors?.includes(type))}
            onClick={()=>setSelection(old=>baseRules&&collectMode==='same'?[type,type]:old.includes(type)?old.filter(c=>c!==type):
              modeCollection.some(a=>[...old,type].every(c=>a.colors?.includes(c)))?[...old,type]:[type])}/></div>)}</div><div className="bank-actions">{collectionControls}</div>
        </aside>
      </div>
      <section id="player-tray" className={'tray glass'+(mine?' your-turn':'')} aria-label="พื้นที่ของคุณ">
        <div className="tray-name"><Avatar name={member?.name??''}/><div><small>พื้นที่ของคุณ</small><strong>{member?.name}</strong></div><motion.b key={me.score}
          initial={{scale:1.14}} animate={{scale:1}}>{me.score} คะแนน</motion.b></div>
        <div><h3>อัญมณีของคุณ · {sum(me.gems)}/{baseRules?10:9}</h3><div className="gem-list">{tableResources.map(type=><span key={type} data-hand={type}><GemToken type={type} count={me.gems[type]??0}/></span>)}</div></div>
        <div className="permanent"><h3>ส่วนลดถาวร{baseRules?' · ขุนนาง '+(me.nobles?.length??0)+' ใบ':''}</h3><motion.div key={sum(me.bonuses)} initial={{opacity:.55}} animate={{opacity:1}}>
          {sum(me.bonuses)?<Gems stock={me.bonuses} hideZero/>:<small>ยังไม่มี</small>}</motion.div></div>
        <div className="reserved"><h3>การ์ดที่คุณจอง · {me.reserved.length}/{baseRules?3:2}</h3>
          <div>{me.reserved.map(card=>card&&<button key={card.id} data-reserved={card.id} onClick={()=>setInspected(card.id)}><GemToken type={card.color}/>{cardName(card)}</button>)}
            {!me.reserved.length&&<span className="empty-reserved">ยังไม่มีการ์ดจอง</span>}</div></div>
      </section>
      <div className="turn-controls"><div className="mobile-collection">{collectionControls}</div>
        {game.legal.some(a=>a.type==='return')&&<select aria-label="คืนอัญมณี" value="" onChange={e=>{
          const option=game.legal.find(a=>a.type==='return'&&a.color===e.target.value);if(option)action(option);
        }}><option value="">คืนอัญมณี</option>{game.legal.filter(a=>a.type==='return').map(a=><option key={a.color} value={a.color}>{resourceNames[a.color!]}</option>)}</select>}
        {game.legal.some(a=>a.type==='pass')&&<button onClick={()=>action({type:'pass'})}>ผ่าน</button>}
        <button onClick={()=>setModal('owned')}>การ์ดที่ซื้อ · {me.owned.length}</button>
        {game.last&&<span className="history">{playerName(game.last.id)} · {actionNames[game.last.type]}{game.last.reason==='timeout'?' · หมดเวลา':game.last.reason==='offline'?' · ออฟไลน์':''}{game.last.paid&&<Gems stock={game.last.paid} hideZero/>}</span>}
        <button onClick={()=>setModal('rules')}>วิธีเล่น</button>
      </div></>}
    </main>}
    {room&&game&&me&&mine&&!game.rankings&&(game.phase==='return'||game.phase==='noble')&&<Modal label={game.phase==='return'?'คืนอัญมณีส่วนเกิน':'เลือกขุนนาง'} onClose={()=>{}}>
      <div className="phase-heading"><h2>{game.phase==='return'?'คืนอัญมณีส่วนเกิน':'เลือกขุนนาง 1 ใบ'}</h2><TurnCountdown deadline={game.turnDeadline} serverNow={room.serverNow}/></div>
      {game.phase==='return'?<><p>คืนอีก {sum(me.gems)-10} เม็ด ให้เหลือไม่เกิน 10 เม็ดรวมทอง การคืนเป็นขั้นตอนในเทิร์นเดิม</p><div className="return-options">{game.legal.filter(a=>a.type==='return').map(a=><button key={a.color} disabled={busy} onClick={()=>action(a)}><GemToken type={a.color!} count={me.gems[a.color!]??0} label/><span>คืน 1 เม็ด</span></button>)}</div></>:<><p>คุณมีโบนัสครบหลายใบ เลือกรับได้เพียงหนึ่งใบในเทิร์นนี้ โดยไม่เสียการเล่นเพิ่ม</p><div className="noble-options">{game.legal.filter(a=>a.type==='noble').map(a=>{
        const noble=game.contracts.find(n=>n.id===a.id)!;
        return <button key={a.id} disabled={busy} onClick={()=>action(a)}><strong>ขุนนาง · +3 คะแนน</strong><Gems stock={noble.cost??{}} hideZero label/><span>รับขุนนางใบนี้</span></button>;
      })}</div></>}
      <p className="phase-note">เวลาเทิร์นยังเดินต่อ หากหมดเวลาหรือออฟไลน์ ระบบจะเลือกให้ก่อนจบเทิร์น</p>
    </Modal>}
    {selectedCard&&preview&&<Modal label={cardName(selectedCard)} onClose={()=>setInspected(null)}>
      <div className="inspection">
        <div className={'inspection-art tier-'+selectedCard.tier}><img src={cardAsset(selectedCard.tier,selectedCard.id)} width="1536" height="1024" alt=""/><Ornament className="card-ornament"/>
          {reserved&&<span className="ribbon">จองแล้ว</span>}</div>
        <div className="inspection-info"><h2>{cardName(selectedCard)}</h2><p>ระดับ {selectedCard.tier} · {selectedCard.points} คะแนนเกียรติยศ</p>
          <dl className="quote">
            <div><dt>ส่วนลดถาวร</dt><dd><GemToken type={selectedCard.color} label/></dd></div>
            <div><dt>ราคาเดิม</dt><dd><Gems stock={selectedCard.cost} hideZero label/></dd></div>
            <div><dt>ส่วนลด</dt><dd>{sum(preview.discounts)?<Gems stock={preview.discounts} hideZero label/>:'—'}</dd></div>
            <div><dt>จ่ายจากมือ</dt><dd>{sum(preview.payment)?<Gems stock={preview.payment} hideZero label/>:'—'}</dd></div>
            <div><dt>ทองที่ใช้แทนได้</dt><dd><GemToken type="gold" count={preview.goldAvailable} label/></dd></div>
            <div><dt>ยังขาด</dt><dd>{sum(preview.missing)?<Gems stock={preview.missing} hideZero label/>:'—'}</dd></div>
          </dl>
          <p className="action-reason">{ownedCard?'คุณซื้อการ์ดใบนี้แล้ว':game?.rankings?'การแข่งขันจบแล้ว':!mine?'ยังไม่ถึงตาคุณ':!buy?'อัญมณีไม่พอสำหรับซื้อ':''}
            {!ownedCard&&mine&&!game?.rankings&&!reserve&&<span>{reserved?' การ์ดอยู่ในมือจองแล้ว':baseRules?' จองได้สูงสุดสามใบ':' จองได้สูงสุดสองใบ'}</span>}</p>
          {baseRules&&buy&&!ownedCard&&<fieldset className="gold-payment"><legend>เลือกใช้ทองแทนสีที่มี (ไม่บังคับ)</legend>{resources.filter(c=>c!=='gold'&&Math.min(Math.max(0,(selectedCard.cost[c]??0)-(me?.bonuses[c]??0)),me?.gems[c]??0)>0).map(c=>{
            const maximum=Math.min(Math.max(0,(selectedCard.cost[c]??0)-(me?.bonuses[c]??0)),me?.gems[c]??0);
            return <label key={c}>ทองแทน{resourceNames[c]}<input type="number" min={0} max={maximum} value={goldInstead[c]??0} onChange={e=>setGoldInstead(old=>({...old,[c]:Math.max(0,Math.min(maximum,Number(e.target.value)||0))}))}/></label>;
          })}<small>หากมีทองไม่พอ ให้ลดจำนวนทองที่เลือก</small></fieldset>}
          <div className="controls">{!ownedCard&&<><button className={buy?'gold-button':undefined} disabled={!buy||busy||sum(preview.missing)>0} onClick={()=>buy&&action(baseRules?{...buy,payment:preview.payment}:buy)}>ซื้อการ์ด</button>
            <button className={!buy&&reserve?'gold-button':undefined} disabled={!reserve||busy} onClick={()=>reserve&&action(reserve)}>จองการ์ด</button></>}
            <button onClick={()=>setInspected(null)}>ยกเลิก</button></div>
        </div>
      </div>
    </Modal>}
    {target&&room&&!game&&<Modal label={confirmKick?'ยืนยันนำผู้เล่นออก':'จัดการผู้เล่น'} onClose={()=>setTarget(null)}>
      <h2>{confirmKick?'นำผู้เล่นออกจากห้อง':'จัดการผู้เล่น'}</h2><p>{playerName(target)}</p>
      <div className="controls modal-close">{confirmKick?<button className="gold-button" onClick={()=>{void send({op:'kick',id:target});setTarget(null);}}>ยืนยันนำออก</button>:
        <><button disabled={!room.members.find(m=>m.id===target)?.online} onClick={()=>{void send({op:'transfer',id:target});setTarget(null);}}>โอนสิทธิ์เจ้าของห้อง</button><button onClick={()=>setConfirmKick(true)}>นำออก</button></>}
        <button onClick={()=>setTarget(null)}>ยกเลิก</button></div>
    </Modal>}
    {modal&&<Modal label={modal==='rules'?'วิธีเล่น':modal==='invite'?'เชิญเข้าห้อง':modal==='owned'?'การ์ดที่ซื้อแล้ว':modal==='opponent'?'รายละเอียดผู้เล่น':'ตั้งค่า'} onClose={()=>setModal(null)}>
      {modal==='rules'?<Rules/>:modal==='invite'?<div className="invite"><h2>เชิญเข้าห้อง</h2>
        {qr&&<img src={qr} alt={'คิวอาร์โค้ดห้อง '+room?.code} width="200" height="200"/>}<p>รหัสห้อง {room?.code}</p></div>
      :modal==='owned'?<><h2>การ์ดที่ซื้อแล้ว</h2>{me?.owned.length?tableResources.map(type=>{
        const owned=me.owned.filter(c=>c.color===type);
        return owned.length>0&&<section key={type}><h3>โบนัส {resourceNames[type]}</h3><ul>{owned.map(c=><li key={c.id}><button onClick={()=>{setModal(null);setInspected(c.id);}}>{cardName(c)} · ระดับ {c.tier} · {c.points} คะแนน</button></li>)}</ul></section>;
      }):<p>ยังไม่มีการ์ดที่ซื้อ</p>}{baseRules&&<><h3>ขุนนางที่ได้รับ · {me?.nobles?.length??0} ใบ</h3>{me?.nobles?.map(n=><p key={n.id}><Gems stock={n.cost??{}} hideZero/> · +3 คะแนน</p>)}</>}</>
      :modal==='opponent'&&opponent?<><h2>{playerName(opponent.id)} · {opponent.score} คะแนน</h2><p>จอง {opponent.reserved.length} ใบ</p>
        <h3>อัญมณีในมือ</h3><Gems stock={opponent.gems} label/><h3>ส่วนลดถาวร</h3><Gems stock={opponent.bonuses} hideZero label/>{baseRules&&<p>ขุนนางที่ได้รับ {opponent.nobles?.length??0} ใบ</p>}</>
      :<><h2>ตั้งค่า</h2><label className="check"><input type="checkbox" checked={sound} onChange={e=>{setSound(e.target.checked);localStorage.setItem('gempire-sound',String(e.target.checked));}}/> เสียงแจ้งเตือนเมื่อถึงตาคุณ</label>
        {room&&<button onClick={()=>{joined.current=false;setRoom(null);setView('main');setModal(null);history.replaceState(null,'',location.pathname);}}>กลับเมนูหลัก</button>}</>}
      <div className="controls modal-close"><button onClick={()=>setModal(null)}>ปิด</button></div>
    </Modal>}
  </>;
}
createRoot(document.getElementById('root')!).render(<MotionConfig reducedMotion="user"><App/></MotionConfig>);








