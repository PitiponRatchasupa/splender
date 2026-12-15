import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';

const base=process.env.GEMPIRE_NETLIFY_URL??'http://localhost:8888';
const browser=await chromium.launch({channel:process.env.GEMPIRE_BROWSER??(process.platform==='win32'?'msedge':undefined)});
const errors=[];
const waitFor=async(fn,timeout=18000)=>{
  const end=Date.now()+timeout;
  while(Date.now()<end){if(await fn())return;await new Promise(resolve=>setTimeout(resolve,200));}
  throw Error('Netlify browser condition timed out');
};
const call=(page,input)=>page.evaluate(async input=>{
  const session=JSON.parse(localStorage.getItem('gempire')??'null');
  const response=await fetch('/api',{method:'POST',body:JSON.stringify({...session,...input})});
  return {status:response.status,data:await response.json()};
},input);
try {
  const contexts=await Promise.all([browser.newContext(),browser.newContext()]);
  const pages=await Promise.all(contexts.map(c=>c.newPage()));
  for(const page of pages){page.on('pageerror',e=>errors.push(e.message));await page.goto(base);}
  const [host,guest]=pages;
  await host.getByRole('button',{name:'สร้างห้อง',exact:true}).click();
  await host.locator('#name').fill('Netlify Host');
  await host.locator('#entry .gold-button').click();
  await host.locator('#room').waitFor();
  const code=await host.locator('#room').textContent();
  await guest.getByRole('button',{name:'เข้าร่วมห้อง',exact:true}).click();
  await guest.locator('#name').fill('Netlify Guest');await guest.locator('#code').fill(code);
  await guest.locator('#entry .gold-button').click();
  await guest.locator('#room').waitFor();
  for(const page of pages){
    await page.getByRole('button',{name:'พร้อม',exact:true}).click();
    await page.getByRole('button',{name:'ยกเลิกพร้อม'}).waitFor();
  }
  await host.getByRole('button',{name:'เริ่มเกม'}).click();
  await host.getByRole('timer').waitFor();await guest.getByRole('timer').waitFor();
  assert.equal(await host.locator('.your-identity strong').textContent(),'Netlify Host');
  assert.equal(await guest.locator('.your-identity strong').textContent(),'Netlify Guest');
  const first=(await call(host,{op:'state'})).data;
  assert.equal(first.game.players.length,2);assert.equal(await host.locator('[data-card]').count(),12);
  const action=first.game.legal.find(a=>a.type==='collect');
  const duplicate=await Promise.all([0,1].map(()=>call(host,{op:'action',action,version:first.game.version})));
  assert.deepEqual(duplicate.map(r=>r.status).sort(),[200,400]);
  const active=(await call(guest,{op:'state'})).data;
  assert.equal(active.game.moves,1);
  assert.equal((await call(guest,{op:'action',action:{type:'blind',tier:1},version:active.game.version})).status,200);
  assert.deepEqual((await call(host,{op:'state'})).data.game.players[1].reserved,[null]);
  const reserved=(await call(guest,{op:'state'})).data;
  assert.ok(reserved.game.players[1].reserved[0].id);
  await guest.reload();await guest.getByRole('timer').waitFor();
  assert.equal((await call(guest,{op:'state'})).data.game.turnDeadline,reserved.game.turnDeadline);
  await mkdir('.netlify/qa',{recursive:true});
  for(const [width,height] of [[1366,768],[390,844]]){
    await guest.setViewportSize({width,height});
    await guest.evaluate(async()=>{await document.fonts.ready;});
    await guest.screenshot({path:'.netlify/qa/board-'+width+'.png',animations:'disabled'});
    const layout=await guest.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,
      broken:[...document.images].filter(img=>img.complete&&!img.naturalWidth).length}));
    assert.equal(layout.overflow,false);assert.equal(layout.broken,0);
  }
  await host.close();
  await waitFor(async()=>{
    const {data}=await call(guest,{op:'state'});
    return data.game.last?.reason==='offline'&&data.game.players[data.game.turn].id===data.id;
  });
  assert.deepEqual(errors,[]);
  console.log('PASS actual Netlify Functions + Blobs: create/join/start, concurrent move, private reserve, refresh, offline skip, desktop/mobile and zero page errors');
} finally {await browser.close();}
