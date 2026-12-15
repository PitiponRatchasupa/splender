import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {newGame,colors} from '../engine.mjs';
import {seeded} from './strategy.mjs';
const root=await mkdtemp(join(tmpdir(),'splendor-ui-'));
let server,browser,heartbeat,currentCode;
const fixtures={};
for(const code of ['A00001','A00002','A00003','A00004']){
  const game=newGame(['a','b'],seeded(14));game.turnDeadline=Date.now()+60000;
  fixtures[code]={code,host:'a',members:[{id:'a',token:'ta',name:'Alice',ready:true},{id:'b',token:'tb',name:'Bob',ready:true}],game};
}
const full=fixtures.A00001.game;
for(const [c,n] of Object.entries({diamond:4,azure:4,jade:2})){full.bank[c]-=n;full.players[0].gems[c]+=n;}
for(const c of colors)fixtures.A00003.game.players[0].bonuses[c]=4;
const purchase=fixtures.A00004.game,card=purchase.market[0][0];
for(const [c,n] of Object.entries({...card.cost,gold:2})){purchase.bank[c]-=n;purchase.players[0].gems[c]+=n;}
await writeFile(join(root,'rooms.json'),JSON.stringify(fixtures));
try{
  server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:'0',GEMPIRE_DATA:root},stdio:['ignore','pipe','inherit']});
  const [out]=await once(server.stdout,'data'),base='http://127.0.0.1:'+ /port (\d+)/.exec(out.toString())[1];
  const call=async(code,token='ta',input={op:'state'})=>{
    const response=await fetch(base+'/api',{method:'POST',body:JSON.stringify({code,token,...input})});
    assert.equal(response.status,200);return response.json();
  };
  heartbeat=setInterval(()=>{if(currentCode)void call(currentCode,'tb').catch(()=>{});},1000);
  browser=await chromium.launch({channel:process.env.GEMPIRE_BROWSER??(process.platform==='win32'?'msedge':undefined)});
  const page=await browser.newPage({viewport:{width:1366,height:768}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  async function enter(code){
    currentCode=code;await call(code,'tb');
    await page.goto(base+'/#room');
    await page.evaluate(code=>localStorage.setItem('gempire',JSON.stringify({code,token:'ta'})),code);
    await page.reload();await page.locator('#market').waitFor();
  }
  async function waitMoves(code,moves){
    const end=Date.now()+7000;
    while(Date.now()<end){const state=await call(code);if(state.game.moves===moves)return state;await new Promise(r=>setTimeout(r,100));}
    throw Error('Turn did not finish');
  }
  await enter('A00001');
  const deadline=(await call('A00001')).game.turnDeadline;
  await page.locator('.deck.tier-1').click();
  const returns=page.getByRole('dialog',{name:'คืนอัญมณีส่วนเกิน'});await returns.waitFor();
  const pending=await call('A00001');assert.equal(pending.game.moves,0);assert.equal(pending.game.turnDeadline,deadline);
  await mkdir('docs/screenshots',{recursive:true});
  await page.screenshot({path:'docs/screenshots/14-return-tokens.png',animations:'disabled'});
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await returns.getByRole('button',{name:/ทอง/}).click();
  const returned=await waitMoves('A00001',1);assert.ok(returned.game.turnDeadline>deadline);
  assert.equal(returned.game.players[0].gems.gold,0);
  await page.setViewportSize({width:1366,height:768});
  await enter('A00002');await page.getByRole('button',{name:'2 สีเดียว',exact:true}).click();
  await page.locator('[data-bank=diamond] button').click();
  await page.getByRole('button',{name:'เก็บอัญมณี · 2',exact:true}).click();
  assert.equal((await waitMoves('A00002',1)).game.players[0].gems.diamond,2);
  await enter('A00003');
  for(const c of ['diamond','azure','jade'])await page.locator('[data-bank='+c+'] button').click();
  await page.getByRole('button',{name:'เก็บอัญมณี · 3',exact:true}).click();
  const nobles=page.getByRole('dialog',{name:'เลือกขุนนาง'});await nobles.waitFor();
  assert.equal((await call('A00003')).game.moves,0);
  await page.screenshot({path:'docs/screenshots/15-choose-noble.png',animations:'disabled'});
  await nobles.locator('.noble-options button').first().click();
  const claimed=await waitMoves('A00003',1);assert.equal(claimed.game.players[0].nobles.length,1);assert.equal(claimed.game.players[0].score,3);
  await enter('A00004');await page.locator('[data-card="'+card.id+'"]').click();
  const payment=page.locator('.gold-payment');await payment.waitFor();
  await payment.locator('input').first().fill('1');
  await page.screenshot({path:'docs/screenshots/16-gold-payment.png',animations:'disabled'});
  await page.getByRole('dialog').getByRole('button',{name:'ซื้อการ์ด',exact:true}).click();
  const bought=await waitMoves('A00004',1);assert.equal(bought.game.last.paid.gold,1);assert.equal(bought.game.players[0].gems.gold,1);
  assert.deepEqual(errors,[]);
  console.log('PASS browser: same-color collection, mandatory returns with unchanged clock, exactly one noble, optional gold and mobile dialogs');
}finally{
  clearInterval(heartbeat);await browser?.close();
  if(server&&server.exitCode===null){const done=once(server,'exit');server.kill();await done;}
  await rm(root,{recursive:true,force:true});
}
