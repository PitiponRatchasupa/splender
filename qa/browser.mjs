import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {colors,tokens} from '../engine.mjs';
import {choose} from './strategy.mjs';

const root=await mkdtemp(join(tmpdir(),'gempire-'));
let server,browser,url;
const start=async()=>{
  server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:url ? new URL(url).port : '0',GEMPIRE_DATA:root},stdio:['ignore','pipe','inherit']});
  const [address]=await once(server.stdout,'data');
  const port=/GEMPIRE port (\d+)/.exec(address.toString())?.[1];
  assert.ok(port,'Server startup failed');
  url='http://127.0.0.1:'+port;
};
const stop=async()=>{
  if(server.exitCode===null){const ended=once(server,'exit');server.kill();await ended;}
  server=null;
};
const log=s=>console.log('PASS '+s);
const viewports=[[1920,1080],[1366,768],[390,844],[844,390]];
const shots='qa/screenshots/artwork';
const canonical={
  menu:'01-main-menu', 'waiting-room':'04-lobby', 'two-player':'05-game-board-2players',
  'four-player':'06-game-board-4players', 'resource-selection':'07-gem-selection',
  'card-inspection':'08-card-inspection', 'payment-confirmation':'09-purchase-confirmation',
  'reserved-card':'10-reserved-cards', victory:'13-victory'
};
const docsShots='docs/screenshots';
async function capture(page,scene){
  await mkdir(shots,{recursive:true});
  await mkdir(docsShots,{recursive:true});
  const lastSize=page.viewportSize();
  for(const [width,height] of viewports){
    await page.setViewportSize({width,height});
    await page.screenshot({path:shots+'/'+scene+'-'+width+'x'+height+'.png',animations:'disabled'});
    const named=width===1366?canonical[scene]:
      scene==='four-player'&&width===390?'11-mobile-portrait':
      scene==='four-player'&&width===844?'12-mobile-landscape':undefined;
    if(named)await page.screenshot({path:docsShots+'/'+named+'.png',animations:'disabled'});
    const layout=await page.evaluate(()=>({
      overflow:document.documentElement.scrollWidth>innerWidth,
      broken:[...document.images].filter(img=>img.complete&&!img.naturalWidth).length,
      height:document.documentElement.scrollHeight
    }));
    assert.equal(layout.overflow,false,scene+' horizontal overflow at '+width);
    assert.equal(layout.broken,0,scene+' broken images at '+width);
    if(width>=1366&&(scene.endsWith('-player')||scene==='resource-selection'))assert.equal(layout.height,height,'Desktop board fits the viewport');
    log(scene+' '+width+'x'+height+' '+JSON.stringify(layout));
  }
  if(lastSize)await page.setViewportSize(lastSize);
}
const call=(page,input)=>page.evaluate(async input=>{
  const session=JSON.parse(localStorage.getItem('gempire')||'null');
  const response=await fetch('/api',{method:'POST',body:JSON.stringify({...session,...input})});
  return {status:response.status,data:await response.json()};
},input);
const read=async page=>{
  const result=await call(page,{op:'state'});
  assert.equal(result.status,200);
  return result.data;
};
const waitFor=async(fn,timeout=16000)=>{
  const end=Date.now()+timeout;
  do{if(await fn())return;await new Promise(r=>setTimeout(r,100));}while(Date.now()<end);
  throw Error('Condition timed out');
};
try{
  await start();
  const channel=process.env.GEMPIRE_BROWSER || (process.platform==='win32'?'msedge':undefined);
  browser=await chromium.launch({channel});
  const contexts=await Promise.all(Array.from({length:4},()=>browser.newContext()));
  let pages=await Promise.all(contexts.map(c=>c.newPage()));
  const errors=[];
  const open=async page=>{page.on('pageerror',e=>errors.push(e.message));await page.goto(url);};
  await Promise.all(pages.map(open));
  await pages[0].getByRole('heading',{name:'GEMPIRE'}).waitFor();
  assert.equal(await pages[0].locator('body').getAttribute('data-screen'),'menu');
  assert.equal(await pages[0].getByRole('button',{name:'กลับเข้าสู่เกม'}).count(),0);
  const menu=await pages[0].locator('body').evaluate(e=>getComputedStyle(e).backgroundImage);
  assert.match(menu,/\/assets\/backgrounds\/main-menu\.webp/);
  await capture(pages[0],'menu');
  const enter=async(page,name,code)=>{
    const label=code?'เข้าร่วมห้อง':'สร้างห้อง';
    await page.getByRole('button',{name:label,exact:true}).click();
    if(name==='เจ้าตลาด'||name==='นักค้าหยก'){
      await page.setViewportSize({width:1366,height:768});
      await page.screenshot({path:docsShots+(code?'/03-join-room.png':'/02-create-room.png'),animations:'disabled'});
    }
    await page.locator('#name').fill(name);
    if(code)await page.locator('#code').fill(code);
    else await page.getByRole('checkbox',{name:'แสดงห้องในการค้นหา'}).check();
    await page.locator('#entry').getByRole('button',{name:label,exact:true}).click();
    await page.locator('#room').waitFor();
  };
  await enter(pages[0],'เจ้าตลาด');
  const code=await pages[0].locator('#room').textContent();
  log('1 create room in browser UI');
  await pages[1].getByRole('button',{name:'ค้นหาห้อง'}).click();
  await pages[1].getByText('ห้อง '+code+' · 1/4').waitFor();
  await capture(pages[1],'room-browser');
  await pages[1].getByRole('button',{name:'กลับ',exact:true}).click();
  const artwork=['backgrounds/main-menu','backgrounds/game-table','cards/tier-1','cards/tier-2','cards/tier-3',
    'gems/emerald','gems/ruby','gems/sapphire','gems/gold','gems/amethyst','gems/crystal','gems/diamond','gems/amber',
    ...[1,2,3].flatMap(tier=>[1,2,3,4,5].map(index=>'cards/business-'+tier+'-'+index))];
  assert.deepEqual(await pages[0].evaluate(async paths=>Promise.all(paths.map(async path=>{
    const img=new Image();
    img.src='/assets/'+path+'.webp';
    await img.decode();
    return img.naturalWidth>0;
  })),artwork),artwork.map(()=>true));
  log('all 28 optimized images load and decode');
  for(let i=1;i<4;i++)await enter(pages[i],['','นักค้าหยก','นักค้าทับทิม','นักค้าไพลิน'][i],code);
  log('2 four isolated browser contexts');
  await pages[0].getByRole('heading',{name:'นักค้าไพลิน',exact:true}).waitFor();
  await capture(pages[0],'waiting-room');
  const guest=await contexts[3].newPage();
  await guest.goto(url);
  const full=await call(guest,{op:'join',code,name:'ผู้เล่นที่ห้า'});
  assert.equal(full.status,400);assert.equal(full.data.error,'ห้องเต็ม');
  await guest.close();
  log('3 full room rejected');
  const old=await read(pages[3]);
  const oldSession=await pages[3].evaluate(()=>JSON.parse(localStorage.getItem('gempire')));
  await pages[0].locator('article').filter({hasText:'นักค้าไพลิน'}).getByRole('button',{name:'จัดการ'}).click();
  await pages[0].getByRole('button',{name:'นำออก',exact:true}).click();
  await pages[0].getByRole('button',{name:'ยืนยันนำออก'}).click();
  await pages[3].getByRole('button',{name:'สร้างห้อง',exact:true}).waitFor();
  assert.equal((await call(pages[3],{op:'state',...oldSession})).status,403);
  log('4 kick revokes membership');
  await enter(pages[3],'นักค้าไพลิน',code);
  assert.notEqual((await read(pages[3])).id,old.id);
  log('5 rejoin grants new ID');
  await pages[0].getByRole('button',{name:'คิวอาร์โค้ด'}).click();
  await pages[0].getByRole('img',{name:'คิวอาร์โค้ดห้อง '+code}).waitFor();
  await pages[0].getByRole('button',{name:'ปิด',exact:true}).click();
  const invite=await contexts[3].newPage();
  await invite.goto(url+'/?room='+code);
  assert.equal(await invite.locator('#code').inputValue(),code);
  await invite.close();
  await pages[0].locator('article').filter({hasText:'นักค้าหยก'}).getByRole('button',{name:'จัดการ'}).click();
  await pages[0].getByRole('button',{name:'โอนสิทธิ์เจ้าของห้อง'}).click();
  const newHost=(await read(pages[1])).id;
  await waitFor(async()=> (await read(pages[1])).host===newHost);
  await pages[1].locator('article').filter({hasText:'เจ้าตลาด'}).getByRole('button',{name:'จัดการ'}).click();
  await pages[1].getByRole('button',{name:'โอนสิทธิ์เจ้าของห้อง'}).click();
  const originalHost=(await read(pages[0])).id;
  await waitFor(async()=> (await read(pages[0])).host===originalHost);
  log('QR invitation pre-fills room code; host transfer works through lobby UI');
  const ready=async()=>{
    for(const page of pages){
      await page.getByRole('button',{name:'พร้อม',exact:true}).click();
      await page.getByRole('button',{name:'ยกเลิกพร้อม'}).waitFor();
    }
  };
  const readyRetry=await Promise.all([call(pages[0],{op:'ready',ready:true}),call(pages[0],{op:'ready',ready:true})]);
  assert.deepEqual(readyRetry.map(r=>r.status),[200,200]);
  assert.equal((await read(pages[0])).members[0].ready,true);
  await call(pages[0],{op:'ready',ready:false});
  await ready();log('6 all ready; retried ready request kept the same state');
  await pages[0].getByRole('button',{name:'เริ่มเกม'}).click();
  await pages[0].getByText('ถึงตาคุณ').waitFor();
  log('7 match started');
  for(const page of pages){
    await page.locator('.your-identity').waitFor();
    const state=await read(page);
    const ownName=state.members.find(m=>m.id===state.id).name;
    const currentName=state.members.find(m=>m.id===state.game.players[state.game.turn].id).name;
    assert.equal(await page.locator('.your-identity strong').textContent(),ownName);
    assert.ok((await page.locator('.turn-order [aria-current="step"]').textContent()).includes(currentName));
    assert.equal(await page.locator('.turn-order [aria-current="step"]').count(),1);
    assert.equal(await page.locator('html').evaluate(el=>getComputedStyle(el).colorScheme),'light');
  }
  log('own identity, active seat and light theme agree in all four clients');
  const clockStart=await read(pages[0]);
  assert.ok(clockStart.game.turnDeadline>clockStart.serverNow);
  assert.ok(clockStart.game.turnDeadline-clockStart.serverNow<=60000);
  const countdown=pages[0].getByRole('timer');
  const seconds=()=>countdown.getAttribute('aria-label').then(label=>Number(label.match(/\d+/)[0]));
  const firstSeconds=await seconds();
  await waitFor(async()=> (await seconds())<firstSeconds);
  assert.equal((await read(pages[0])).game.turnDeadline,clockStart.game.turnDeadline,'Polling does not reset the clock');
  log('countdown ticks down from server deadline');
  assert.equal(await pages[0].locator('.buy-badge').count(),0);
  assert.equal(await pages[0].locator('.deck-action').count(),3);
  const shownCards=await pages[0].locator('[data-card]').evaluateAll(cards=>cards.map(card=>({
    id:card.dataset.card,src:card.querySelector('.card-art').getAttribute('src')
  })));
  assert.equal(shownCards.length,12);
  assert.ok(shownCards.every(({id,src})=>{
    const [tier,,number]=id.split('-');
    return src==='/assets/cards/business-'+tier+'-'+(Number(number)%5+1)+'.webp';
  }));
  assert.equal(await pages[0].locator('[data-bank=diamond] img').getAttribute('src'),'/assets/gems/diamond.webp');
  assert.ok(await pages[0].locator('[data-bank=onyx] .gem-fallback.onyx').isVisible());
  assert.ok(await pages[0].locator('.bank').getByText('เลือกอัญมณีต่างสีกัน 3 เม็ด').isVisible());
  assert.ok(await pages[0].locator('.bank').getByRole('button',{name:'เก็บอัญมณี',exact:true}).isVisible());
  const contractCounts=await pages[0].locator('.contract .gem-count').evaluateAll(elements=>{
    const luminance=color=>{
      const [r,g,b]=color.match(/[\d.]+/g).slice(0,3).map(Number).map(n=>{
        const c=n/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
      });
      return .2126*r+.7152*g+.0722*b;
    };
    return elements.map(el=>{
      const style=getComputedStyle(el),fg=luminance(style.color),bg=luminance(style.backgroundColor);
      return {number:el.textContent,contrast:(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05)};
    });
  });
  assert.equal(contractCounts.length,clockStart.game.contracts.reduce((n,c)=>n+Object.keys(c.cost).length,0));
  assert.ok(contractCounts.every(count=>['3','4'].includes(count.number)&&count.contrast>=4.5),'Noble requirements remain readable');
  await capture(pages[0],'four-player');
  assert.ok(await pages[0].evaluate(async()=>{
    await document.fonts.ready;
    return [...document.fonts].some(font=>font.family.includes('Noto Sans Thai')&&font.status==='loaded');
  }));
  for(const [width,height] of [[1536,864],[2560,1440],[360,800],[412,915],[800,360],[915,412]]){
    await pages[0].setViewportSize({width,height});
    const layout=await pages[0].evaluate(()=>({width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight}));
    assert.equal(layout.width,width);
    if(width>=1366)assert.equal(layout.height,height);
    log('additional board viewport '+width+'x'+height+' content height '+layout.height);
  }
  await pages[0].setViewportSize({width:1366,height:768});
  await pages[0].reload();await pages[0].getByText('ถึงตาคุณ').waitFor();
  log('15 refresh preserves current turn');
  const initial=await read(pages[0]);
  const chosen=initial.game.legal.find(a=>a.type==='collect');
  for(const color of chosen.colors)await pages[0].locator('[data-bank='+color+'] button').click();
  await capture(pages[0],'resource-selection');
  await pages[0].getByRole('button',{name:'เก็บอัญมณี · 3'}).click();
  await waitFor(async()=> (await read(pages[0])).game.moves===1);
  await waitFor(async()=> (await pages[0].locator('.turn-order [aria-current="step"]').textContent()).includes('นักค้าหยก'));
  assert.equal(await pages[0].locator('.your-identity strong').textContent(),'เจ้าตลาด');
  assert.ok((await pages[0].locator('#turn [role="status"]').textContent()).includes('ตาของ นักค้าหยก'));
  for(const c of chosen.colors)assert.equal((await read(pages[0])).game.players[0].gems[c],1);
  log('8 select and collect in browser UI');
  const active=await read(pages[1]);
  const payload={op:'action',action:{type:'blind',tier:1},version:active.game.version};
  const dup=await Promise.all([call(pages[1],payload),call(pages[1],payload)]);
  assert.deepEqual(dup.map(r=>r.status).sort(),[200,400]);
  assert.equal((await read(pages[1])).game.moves,2);
  log('21 simultaneous duplicate accepted once');
  const own=(await read(pages[1])).game.players[1].reserved;
  assert.equal(own.length,1);assert.equal(own[0].tier,1);
  for(const page of [pages[0],pages[2],pages[3]])assert.deepEqual((await read(page)).game.players[1].reserved,[null]);
  log('10 reserve and 20 reserved card privacy in all opponent responses');
  await pages[3].close();
  await pages[0].close();
  await waitFor(async()=>{
    const s=await read(pages[1]);
    return s.host===s.id&&!s.members[0].online&&!s.members[3].online;
  });
  log('16 and 17 disconnected seats detected; 18 host migrated');
  pages[3]=await contexts[3].newPage();await open(pages[3]);
  pages[0]=await contexts[0].newPage();await open(pages[0]);
  await pages[3].getByRole('button',{name:'กลับเข้าสู่เกม'}).click();
  await pages[0].getByRole('button',{name:'กลับเข้าสู่เกม'}).click();
  await pages[2].getByText('ถึงตาคุณ').waitFor();
  assert.equal((await read(pages[2])).game.moves,2);
  log('16 original seat and turn restored on reconnect');
  const before=await read(pages[1]);
  await stop();
  await pages[2].getByRole('alert').waitFor();
  await start();
  await pages[2].getByRole('alert').waitFor({state:'hidden'});
  await pages[1].reload();await pages[1].locator('#room').waitFor();
  const restored=await read(pages[1]);
  assert.deepEqual(restored.game,before.game);assert.equal(restored.host,before.host);
  log('19 persisted midgame state restored across server process restart');

  const seats=await Promise.all(pages.map(read));
  const random=(()=>{let i=9187;return ()=>((i=(Math.imul(i,1664525)+1013904223)>>>0)/4294967296);})();
  await pages[2].locator('.market .business-card').first().click();
  await pages[2].getByRole('dialog').waitFor();
  assert.ok(await pages[2].getByRole('button',{name:'ซื้อการ์ด'}).isDisabled());
  assert.equal(await pages[2].getByRole('button',{name:'ซื้อการ์ด'}).getAttribute('class'),null);
  assert.equal(await pages[2].getByRole('button',{name:'จองการ์ด'}).getAttribute('class'),'gold-button');
  await capture(pages[2],'card-inspection');
  await pages[2].getByRole('button',{name:'จองการ์ด'}).click();
  await waitFor(async()=> (await read(pages[2])).game.moves===3);
  assert.equal((await read(pages[2])).game.players[2].reserved.length,1);
  assert.deepEqual((await read(pages[1])).game.players[2].reserved,[null]);
  await pages[2].locator('.reserved button').click();
  await pages[2].getByRole('dialog').getByText('จองแล้ว',{exact:true}).waitFor();
  await capture(pages[2],'reserved-card');
  await pages[2].getByRole('button',{name:'ยกเลิก',exact:true}).click();
  let state=await read(pages[2]), gold=0, discount=0, purchases=0, reservations=1;
  let uiBought=false;
  while(!state.game.rankings){
    const g=state.game, i=g.turn, page=pages[i];
    const s=await read(page), p=s.game.players[i];
    const cards=[...g.market.flat(),...p.reserved];
    const a=choose(s.game,random,i%3,s.game.legal);
    let result;
    if(!uiBought&&a.type==='buy'){
      const affordable=new Set(s.game.legal.filter(option=>option.type==='buy').map(option=>option.id));
      const expected=s.game.market.flat().filter(card=>affordable.has(card.id)).map(card=>card.id).sort();
      await page.getByText('ถึงตาคุณ',{exact:true}).waitFor();
      const badged=await page.locator('.business-card:has(.buy-badge)').evaluateAll(cards=>cards.map(card=>card.dataset.card).sort());
      assert.deepEqual(badged,expected);
      const opponent=pages[(i+1)%pages.length];
      await waitFor(async()=>await opponent.locator('.buy-badge').count()===0);
      await capture(page,'market-buyable');
      log('market badges match server-approved market purchases');
      const cardButton=page.locator('[data-card="'+a.id+'"], .reserved [data-reserved="'+a.id+'"]');
      await cardButton.click();
      await page.getByRole('button',{name:'ซื้อการ์ด'}).waitFor();
      assert.ok(await page.getByText('จ่ายจากมือ',{exact:true}).isVisible());
      await capture(page,'payment-confirmation');
      await page.getByRole('button',{name:'ซื้อการ์ด'}).click();
      await waitFor(async()=> (await read(page)).game.moves===g.moves+1);
      result={status:200,data:await read(page)};
      uiBought=true;
    }else result=await call(page,{op:'action',action:a,version:g.version});
    assert.equal(result.status,200,JSON.stringify(result.data));
    state=result.data;
    const updated=state.game, after=updated.players[i];
    for(const c of tokens)assert.equal(updated.bank[c]+updated.players.reduce((sum,p)=>sum+p.gems[c],0),c==='gold'?5:7);
    if(a.type==='reserve')reservations++;
    if(a.type==='buy'){
      purchases++;
      const card=after.owned.at(-1);
      const claimed=s.game.contracts.filter(c=>!updated.contracts.some(next=>next.id===c.id));
      assert.equal(after.score-p.score,card.points+claimed.reduce((sum,c)=>sum+c.points,0));
      for(const c of claimed)assert.ok(Object.entries(c.cost).every(([color,n])=>after.bonuses[color]>=n));
      const expectedGold=colors.reduce((n,c)=>n+Math.max(0,(card.cost[c]||0)-p.bonuses[c]-p.gems[c]),0);
      assert.equal((updated.pending?.paid??updated.last.paid).gold,expectedGold);
      assert.equal(after.gems.gold,p.gems.gold-expectedGold);
      assert.equal(after.bonuses[card.color],p.bonuses[card.color]+1);
      if(expectedGold)gold++;
      if(colors.some(c=>card.cost[c]&&p.bonuses[c])){
        for(const c of colors)assert.equal((updated.pending?.paid??updated.last.paid)[c],Math.min(p.gems[c],Math.max(0,(card.cost[c]||0)-p.bonuses[c])));
        discount++;
      }
    }
    assert.ok(updated.moves<500);
  }
  assert.ok(uiBought&&purchases&&gold&&discount);
  assert.ok(state.game.contracts.length<5);
  log('9–14 purchases='+purchases+' visible reserves='+reservations+' contracts='+(5-state.game.contracts.length)+' discount='+discount+' gold='+gold+' conservation verified');
  const final=state.game;
  const sorted=[...final.players].sort((a,b)=>b.score-a.score||a.owned.length-b.owned.length);
  assert.deepEqual(final.rankings.map(r=>r.id),sorted.map(r=>r.id));
  for(const [i,r] of final.rankings.entries()){
    const p=final.rankings[i-1];
    assert.equal(r.rank,p&&r.score===p.score&&r.cards===p.cards?p.rank:i+1);
  }
  await pages[1].locator('#rankings li').last().waitFor();
  assert.equal(await pages[1].locator('#rankings li').count(),4);
  await capture(pages[1],'victory');
  log('22–23 complete match in '+final.moves+' moves, scores '+final.rankings.map(r=>r.score).join(', '));
  await pages[1].getByRole('button',{name:'เล่นอีกครั้ง'}).click();
  await waitFor(async()=>!(await read(pages[1])).game);
  assert.ok((await read(pages[1])).members.every(m=>!m.ready));
  await ready();
  await pages[1].getByRole('button',{name:'เริ่มเกม'}).click();
  await waitFor(async()=>Boolean((await read(pages[1])).game));
  const rematch=await read(pages[1]);
  assert.equal(rematch.game.moves,0);
  assert.deepEqual(rematch.members.map(m=>m.id),seats.map(s=>s.id));
  assert.equal((await call(pages[0],{op:'action',action:chosen,version:initial.game.version})).status,400);
  await pages[0].close();
  assert.equal((await call(pages[1],{op:'skip',version:rematch.game.version})).status,400);
  await waitFor(async()=> (await read(pages[1])).game.moves===1);
  assert.equal((await read(pages[1])).game.last.type,'skip');
  assert.equal((await read(pages[1])).game.last.reason,'offline');
  log('offline active seat skipped automatically without a host button');
  assert.deepEqual(errors,[]);
  log('24 rematch started, memberships preserved, stale action rejected, zero page errors');
  for(const page of pages.slice(1,3)){
    await page.evaluate(()=>localStorage.removeItem('gempire'));
    await page.goto(url);
  }
  await enter(pages[1],'พ่อค้าริมน้ำ');
  const duelCode=await pages[1].locator('#room').textContent();
  await enter(pages[2],'ช่างเจียระไน',duelCode);
  for(const page of pages.slice(1,3)){
    await page.getByRole('button',{name:'พร้อม',exact:true}).click();
    await page.getByRole('button',{name:'ยกเลิกพร้อม'}).waitFor();
  }
  await pages[1].getByRole('button',{name:'เริ่มเกม'}).click();
  await pages[1].getByText('ถึงตาคุณ').waitFor();
  assert.equal((await read(pages[1])).game.players.length,2);
  await capture(pages[1],'two-player');
  assert.deepEqual(errors,[]);
}finally{
  await browser?.close();
  if(server)await stop();
  await rm(root,{recursive:true,force:true});
}















