// Opt-in temporary public playtest, separate from the default local launcher.
// Only the game HTTP server (bound to a fresh loopback port) is exposed.
import {spawn} from 'node:child_process'
import {setTimeout as sleep} from 'node:timers/promises'
import {start} from '../server/index.ts'
import {verify} from './check-online.mjs'

let origin='https://waiting.invalid',done=false
const game=await start({host:'127.0.0.1',port:0,type:'websocket',origin:()=>origin})
const tunnel=spawn('cloudflared',['tunnel','--url','http://127.0.0.1:'+game.port],{windowsHide:true,stdio:['ignore','pipe','pipe']})
const quit=async(code=0)=>{
 if(done)return
 done=true
 clearTimeout(deadline)
 tunnel.kill()
 await game.stop()
 process.exitCode=code
}
const deadline=setTimeout(()=>{console.error('No tunnel appeared within 60 seconds.');void quit(1)},60000)
tunnel.on('error',err=>{
 console.error(err.code==='ENOENT'?'Install cloudflared on the host first. See README.md.':err.message)
 void quit(1)
})
tunnel.on('exit',code=>void quit(code??1))
let buffer='',found=false
async function read(bytes){
 if(found||done)return
 buffer=(buffer+String(bytes)).slice(-4096)
 const url=buffer.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/i)?.[0]
 if(!url)return
 clearTimeout(deadline)
 found=true
 origin=new URL(url).origin
 console.log('Public test service started. Verifying two game connections…')
 for(let i=0;i<4&&!done;i++){
   try{
     await sleep(1500+1000*i)
     if(done)return
     await verify(origin)
     console.log('Play at '+origin+'\nAnyone with the link can join the site. Create a private room for friends. Press Ctrl+C here to stop.')
     return
   }catch(err){console.warn(err.message)}
 }
 if(!done){console.error('Verification failed. Stopping the playtest.');await quit(1)}
}
tunnel.stdout.on('data',read)
tunnel.stderr.on('data',read)
for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>void quit())
