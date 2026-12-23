/**
 * A real browser match. No client hooks, fixture gold, admin actions or scripted
 * winners. Test speed only scales the number of unmodified 1/30 steps per second.
 * Run after 'npx playwright install chromium' or set BROWSER_PATH.
 */
import {createRequire} from 'node:module'
import {mkdirSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {strict as assert} from 'node:assert'
import {testHost} from './host.ts'
import {serve} from '../server/static.ts'
const {chromium}=createRequire(import.meta.url)('playwright')
const speed=Number(process.env.TEST_SPEED||10)
const host=await testHost(1,0,serve)
const errors=[],browsers=[]
const folder=process.env.QA_DIR||'.qa'
mkdirSync(folder,{recursive:true})
console.log('Testing '+host.origin)
async function player(name,width,height){
 const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH||undefined,headless:true})
 browsers.push(browser)
 const p=await browser.newPage({viewport:{width,height}})
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
 p.on('console',msg=>{if(msg.type()==='error'){console.error(msg.text());errors.push(msg.text())}})
 let latest
 p.on('websocket',ws=>ws.on('framereceived',({payload})=>{
   if(Buffer.isBuffer(payload)&&payload[0]===31&&payload[1]===139)latest=JSON.parse(gunzipSync(payload))
 }))
 const action=async a=>p.click('button[data-a="'+a+'"]')
 const shot=async label=>p.screenshot({path:folder+'/'+label+'.jpg',quality:90})
 const frame=()=>latest
 const me=()=>latest?.units.find(o=>o.name===name)
 return {p,action,shot,frame,me,name,width,height}
}
async function waitFor(ok,ms=5000){
 const until=Date.now()+ms
 while(!(await ok())){
   if(Date.now()>until)throw Error('Timed out waiting for '+ok.toString())
   await new Promise(r=>setTimeout(r,80))
 }
}
async function create(a,mode,practice=false){
 const {p,action}=a
 await p.goto(host.origin)
 await p.waitForSelector('#server .online')
 await action(practice?'practice':'play')
 await p.click('[data-key="'+mode+'"]')
 await action(practice?'practice-start':'private')
 if(await p.locator('#username').isVisible()){
  await p.fill('#username',a.name)
  await p.click('#nameForm .cta')
 }
 await p.waitForSelector('.lobby')
}
try{
 const [a,b]=await Promise.all([player('Rook',1440,900),player('Vesper',1220,720)])
 await create(a,'duel')
 const code=(await a.p.innerText('.invite strong')).trim()
 assert.match(code,/^[A-Z0-9]{6}$/)
 await b.p.goto(host.origin+'/?room='+code)
 await b.p.fill('#username',b.name)
 await b.p.click('#join .cta')
 await b.p.waitForSelector('.lobby')
 await a.p.click('[data-key="ranger"]')
 await b.p.click('[data-key="vanguard"]')
 await a.action('ready');await b.action('ready')
 await Promise.all([a,b].map(async x=>{
   await x.p.waitForSelector('#world canvas')
   await x.p.waitForFunction(()=>document.getElementById('lv')?.textContent==='3')
 }))
 console.log('Connected on separate browser processes',code)
 await a.shot('duel')
 await a.p.keyboard.press('p')
 await a.p.click('[data-h=buy][data-idx="0"]')
 await a.p.waitForSelector('#owned button')
 await a.shot('shop')
 await a.p.keyboard.press('p')
 await a.p.keyboard.press('1')
 await b.p.keyboard.press('e')
 await a.p.keyboard.down('d')
 await b.p.keyboard.down('a')
 await a.p.waitForTimeout(750)
 await a.p.keyboard.up('d')
 await b.p.keyboard.up('a')
 if(a.frame()){
   assert.ok(a.frame().self.items.includes('dirk'))
   assert.equal(a.frame().self.ranks[0],2)
   for(const x of [a,b]){
     const rook=x.frame().units.find(o=>o.name===a.name),vesper=x.frame().units.find(o=>o.name===b.name)
     assert.ok(rook.x>140&&vesper.x<3060)
     assert.ok(vesper.shield>0)
   }
 }
 console.log('Bought, upgraded, moved both players, cast E')
 const seat=b.me()?.id
 await b.p.reload()
 await b.p.waitForSelector('#world canvas')
 await b.p.waitForTimeout(400)
 if(seat)assert.equal(b.me()?.id,seat)
 await a.p.keyboard.down('Tab')
 await a.p.waitForSelector('#stats table')
 await a.shot('board')
 await a.p.keyboard.up('Tab')
 console.log('Reconnected and read scoreboard')
 // Attack toward the center from both lanes. Move as each wave advances.
 for(const x of [a,b]){
   await x.p.mouse.move(x===a?x.width*.88:x.width*.12,x.height*.46)
   await x.p.mouse.down()
 }
 host.setSpeed(speed)
 let photo=false,report=0
 const start=Date.now()
 while(!(await a.p.locator('.results').count())){
   if(Date.now()-start>Math.max(160000,1600000/speed))throw Error('Duel did not resolve before timeout')
   if(errors.length)throw Error(errors[0])
   for(const x of [a,b]){
     const u=x.me()
     const forward=x===a?'d':'a',target=x===a?1440:1680
     if(!u||(x===a?u.x<target:u.x>target))await x.p.keyboard.down(forward)
     else await x.p.keyboard.up(forward)
     if(Math.random()<.35)await x.p.keyboard.press(x===a?'q':'r')
     if(Math.random()<.09)await x.p.keyboard.press('f')
   }
   if(a.frame()?.time>report){
    const f=a.frame()
    console.log('Duel seconds',f.time,'structures',f.units.filter(x=>['core','tower'].includes(x.kind)).map(x=>x.hp))
    report=f.time+110
   }
   if(!photo&&a.frame()?.time>32&&a.me()?.x>950){await a.shot('fight');photo=true}
   await a.p.waitForTimeout(280)
 }
 host.setSpeed(1)
 for(const x of [a,b]){await x.p.mouse.up();await x.p.waitForSelector('.results table')}
 const results=await Promise.all([a,b].map(x=>x.p.innerText('.results h2')))
 assert.deepEqual(results.sort(),['Defeat','Victory'])
 const standings=await Promise.all([a,b].map(x=>x.p.innerText('.results .panel')))
 assert.equal(standings[0],standings[1])
 await a.shot('results')
 console.log('Duel completed',results,standings[0])
 await a.action('rematch')
 for(const x of [a,b])await x.p.waitForSelector('.lobby')
 await a.action('leave');await b.action('leave')
 await a.p.waitForSelector('.landing')
 await create(a,'kingdom',true)
 await a.action('ready')
 await a.p.waitForSelector('#world canvas')
 await a.p.waitForFunction(()=>document.getElementById('lv')?.textContent==='1')
 await a.p.waitForTimeout(350)
 await a.shot('kingdom')
 await a.p.keyboard.down('d')
 await a.p.waitForTimeout(4300)
 await a.p.keyboard.up('d')
 await a.shot('lane')
 await a.p.keyboard.press('Escape')
 await a.action('confirm-leave')
 await a.action('leave')
 await a.p.waitForSelector('.landing')
 assert.deepEqual(errors,[])
 console.log('Rematch, practice with 5 bots, and leave passed')
}finally{
 await Promise.all(browsers.map(b=>b.close()))
 await host.stop()
}
