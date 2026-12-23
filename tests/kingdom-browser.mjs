/** Six independent browser contexts in the real public queue. */
import {createRequire} from 'node:module'
import {strict as assert} from 'node:assert'
import {testHost} from './host.ts'
import {serve} from '../server/static.ts'
import {mkdirSync} from 'node:fs'
const {chromium}=createRequire(import.meta.url)('playwright')
const folder=process.env.QA_DIR||'.qa'
mkdirSync(folder,{recursive:true})
const b=await chromium.launch({executablePath:process.env.BROWSER_PATH||undefined,headless:true})
const host=await testHost(1,0,serve)
const heroes=['ranger','berserker','warden','vanguard','arcanist','shade']
const failures=[]
const all=async (pages,fn)=>Promise.all(pages.map(fn))
try{
 const clients=[]
 // Sequentially enter so seat and lane order are repeatable.
 for(const hero of heroes){
   const page=await b.newPage({viewport:{width:1100,height:680}})
   page.on('pageerror',e=>failures.push(e.message))
   page.on('console',msg=>{if(msg.type()==='error')failures.push(msg.text())})
   await page.goto(host.origin)
   await page.click('[data-a="play"]')
   await page.click('[data-a="public"]')
   await page.fill('#username','Q_'+hero)
   await page.click('#nameForm .cta')
   await page.click('[data-key="'+hero+'"]')
   clients.push(page)
 }
 const codes=await all(clients,p=>p.innerText('.invite strong'))
 assert.equal(new Set(codes).size,1)
 await all(clients,p=>p.click('[data-a="ready"]'))
 await all(clients,p=>p.waitForSelector('#world canvas'))
 await all(clients,p=>p.waitForFunction(()=>document.querySelector('#lv')?.textContent==='1'))
 console.log('All six browsers loaded',codes[0])
 await all(clients,async(p,i)=>{
   await p.mouse.move(i%2?130:970,330)
   await p.mouse.down()
   await p.keyboard.down(i%2?'a':'d')
 })
 await clients[0].waitForTimeout(1000)
 await all(clients,async(p,i)=>{
   await p.keyboard.press('q')
   await p.keyboard.press('Space')
 })
 host.setSpeed(5)
 await clients[0].waitForTimeout(2300)
 await all(clients,async(p,i)=>{
   await p.keyboard.press('e')
   await p.keyboard.press('r')
   await p.keyboard.up(i%2?'a':'d')
 })
 await clients[0].waitForTimeout(1800)
 await all(clients,p=>p.mouse.up())
 await clients[0].click('#mini',{button:'right'})
 await clients[0].keyboard.down('Tab')
 await clients[0].waitForSelector('#stats table')
 assert.equal(await clients[0].locator('#stats tbody tr').count(),6)
 await clients[0].screenshot({path:folder+'/six.jpg',quality:92})
 await clients[0].keyboard.up('Tab')
 host.setSpeed(Number(process.env.TEST_SPEED||40))
 await all(clients,p=>p.waitForSelector('.results .panel',{timeout:160000}))
 const titles=await all(clients,p=>p.innerText('.results h2'))
 const summaries=await all(clients,p=>p.innerText('.results .panel'))
 assert.equal(titles.filter(t=>t==='Victory').length,3)
 assert.equal(titles.filter(t=>t==='Defeat').length,3)
 assert.equal(new Set(summaries).size,1)
 assert.ok((await clients[0].locator('.results tbody tr td:nth-child(6)').allTextContents()).some(s=>Number(s)>0))
 assert.deepEqual(failures,[])
 console.log('All six saw the same result.',await clients[0].innerText('.results small'),titles,summaries[0])
 await clients[0].screenshot({path:folder+'/six-result.jpg',quality:92})
}finally{await b.close();await host.stop()}
