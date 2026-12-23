import { Net } from '../client/net.ts'
import { setTimeout as sleep } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { randomBytes } from 'node:crypto'

// Two fresh independent seats. Only a private match is created. Both guests
// leave explicitly, releasing the room even when a later assertion fails.
export async function verify(origin){
 const url=new URL(origin)
 const check=await fetch(url.origin+'/healthz',{signal:AbortSignal.timeout(8000)})
 if(!check.ok)throw Error('HTTP '+check.status+' at /healthz')
 const health=await check.json()
 if(health.status!=='ok')throw Error('No game server found')
 const guests=[]
 const open=()=>{
   const player={}
   player.net=new Net(m=>{
     if(m.t==='error')player.error=m.message
     if(m.t==='state')player.room=m.lobby
     if(m.t==='frame')player.frame=m.frame
   },url.origin)
   guests.push(player)
   player.net.connect()
   return player
 }
 const wait=async(test,description)=>{
   const until=Date.now()+12000
   while(!test()){
     if(guests.some(p=>p.error))throw Error(guests.find(p=>p.error).error)
     if(Date.now()>until)throw Error('Timed out on '+description)
     await sleep(30)
   }
 }
 try{
   const suffix=randomBytes(3).toString('hex')
   const a=open(), b=open()
   await wait(()=>a.net.id&&b.net.id,'guest login')
   assert.notEqual(a.net.id,b.net.id)
   a.net.send({t:'enter',kind:'private',mode:'duel',name:'QA'+suffix,hero:'vanguard'})
   await wait(()=>a.room,'private room')
   b.net.send({t:'enter',kind:'join',code:a.room.code,name:'QB'+suffix})
   await wait(()=>a.room.players.length===2&&b.room?.players.length===2,'invite join')
   for(const p of guests)p.net.send({t:'ready',ready:true})
   await wait(()=>guests.every(p=>p.frame?.units.length),'match start')
   const hero=f=>f.units.find(u=>u.id===a.net.id)
   const before=hero(b.frame).x
   a.net.send({t:'input',input:{seq:1,x:1,y:0,attack:false,angle:0,cast:'e'}})
   await wait(()=>guests.every(p=>hero(p.frame).x>before&&hero(p.frame).shield>0),'synchronized shield and movement')
   console.log('PASS '+url.origin+' · '+health.transport+' · two guest connections, invitation and replicated gameplay')
 } finally{
   for(const p of guests)p.net.send({t:'leave'})
   await sleep(120)
   for(const p of guests)p.net.close()
 }
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
 if(!process.argv[2])throw Error('Pass the origin to check, for example https://game.example.org')
 await verify(process.argv[2])
}
