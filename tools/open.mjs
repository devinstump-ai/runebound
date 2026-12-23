import {start} from '../server/index.ts'
import {spawn} from 'node:child_process'
const game=await start({host:'127.0.0.1',port:2567})
const url='http://127.0.0.1:'+game.port+'/'
if(!(await fetch(url)).ok)throw Error('Could not serve the game.')
console.log('RUNEBOUND is ready at '+url)
const browser=spawn('explorer.exe',[url],{stdio:'ignore',windowsHide:true})
browser.on('error',()=>console.log('Open '+url+' in your browser.'))
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>game.stop())
