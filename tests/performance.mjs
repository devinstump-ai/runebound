import {createRequire} from 'node:module'
import {start} from '../server/index.ts'
import {strict as assert} from 'node:assert'
const {chromium}=createRequire(import.meta.url)('playwright')
const host=await start({host:'127.0.0.1', port:0})
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH||undefined,headless:true})
try{
 const p=await browser.newPage({viewport:{width:1280,height:720}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto('http://127.0.0.1:'+host.port)
 await p.waitForSelector('#server .online')
 for(const id of ['heroes','guide','home']){
   await p.click('nav [data-a='+id+']')
   assert.equal(await p.locator('body').getAttribute('data-screen'),id)
 }
 await p.click('button[data-a=settings]')
 await p.uncheck('#music')
 await p.click('#dialog [data-a=full]')
 await p.waitForTimeout(200)
 if(await p.evaluate(()=>!!document.fullscreenElement))await p.evaluate(()=>document.exitFullscreen())
 await p.click('button[data-a=close]')
 for(const mode of ['kingdom','duel']){
   await p.click('[data-a=practice]')
   await p.click('[data-key='+mode+']')
   await p.click('[data-a=practice-start]')
   if(mode==='kingdom'){await p.fill('#username','Kara');await p.click('#nameForm .cta')}
   await p.waitForSelector('.lobby')
   await p.click('[data-a=random]')
   await p.click('[data-a=ready]')
   await p.waitForSelector('#world canvas')
   await p.waitForTimeout(800)
   await p.mouse.move(950,337)
   await p.keyboard.down('d')
   await p.mouse.down()
   await p.keyboard.press('q')
   const result=await p.evaluate(async ()=>{
     const deltas=[]
     let start=performance.now(),last=start
     await new Promise(resolve=>{
       function frame(){
         const now=performance.now()
         deltas.push(now-last)
         last=now
         if(now-start>=6000)resolve()
         else requestAnimationFrame(frame)
       }
       requestAnimationFrame(frame)
     })
     deltas.sort((a,b)=>a-b)
     return {fps:(1000*deltas.length/(last-start)).toFixed(1),p95ms:deltas[Math.floor(.95*deltas.length)].toFixed(1)}
   })
   console.log(mode,result)
   await p.keyboard.up('d');await p.mouse.up()
   await p.setViewportSize({width:1920,height:1080})
   await p.waitForTimeout(180)
   const rect=await p.locator('#world canvas').boundingBox()
   assert.equal(rect.width,1920)
   assert.equal(rect.height,1080)
   await p.setViewportSize({width:1280,height:720})
   await p.keyboard.press('Escape')
   await p.click('[data-a=confirm-leave]')
   await p.click('[data-a=leave]')
   await p.waitForSelector('.landing')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close();await host.stop()}

