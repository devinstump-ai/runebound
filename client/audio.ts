// Original synth score and cues, scheduled solely after user interaction.
let ctx: AudioContext|undefined
let master: GainNode
let step=0
export const settings = {volume:0.42,music:true,effects:true,zoom:1}
try{Object.assign(settings,JSON.parse(localStorage.getItem('rb-settings')||'{}'))}catch{}
export function save(){
 try{localStorage.setItem('rb-settings',JSON.stringify(settings))}catch{}
 if(master) master.gain.value = settings.volume
}
function note(hz:number,length:number,volume:number,wave:OscillatorType='sine',delay=0,slide=1){
 if(!ctx || !settings.volume || document.hidden)return
 const osc=ctx.createOscillator(), gain=ctx.createGain(), t=ctx.currentTime+delay
 osc.type=wave
 osc.frequency.value=hz
 osc.frequency.exponentialRampToValueAtTime(hz*slide,t+length)
 gain.gain.setValueAtTime(.0001,t)
 gain.gain.exponentialRampToValueAtTime(volume,t+Math.min(.22,length*.12))
 gain.gain.exponentialRampToValueAtTime(.0001,t+length)
 osc.connect(gain).connect(master)
 osc.start(t)
 osc.stop(t+length)
}
export function unlock(){
 if(ctx){ if(ctx.state==='suspended') void ctx.resume(); return }
 ctx=new AudioContext()
 master=ctx.createGain()
 master.connect(ctx.destination)
 save()
 const score=()=>{
   if(!settings.music || document.hidden)return
   const root=[146.83,110,130.81,98,146.83,174.61,130.81,110][Math.floor(step/8)%8]
   if(step%8===0){note(root/2,6,.19,'triangle'); note(root*1.5,4,.055)}
   const interval=[2,0,3,0,4,0,3,0,2,3,0,0,1.5,0,0,0][step++%16]
   if(interval){note(root*interval,2,.042,'triangle'); note(root*interval,3,.025,'sine',.32)}
 }
 score()
 setInterval(score,570)
}
export function sound(key:string){
 switch(key){
  case 'click': note(390,.1,.14,'triangle',0,.76);note(730,.12,.06,'sine',.04);break
  case 'start': case 'win': [220,330,440,554.37,660].forEach((v,i)=>note(v,1.5,.15,'triangle',i*.12)); break
  case 'lose': [220,164.81,110].forEach((v,i)=>note(v,2,.15,'triangle',i*.18)); break
  case 'attack': note(180,.14,.12,'triangle',0,.24);break
  case 'hit': note(105,.19,.16,'sawtooth',0,.3);break
  case 'cast':note(300,.35,.11,'triangle',0,2.8);note(450,.46,.06,'triangle',.04,1.7);break
  case 'ping':note(840,.4,.13);note(1120,.5,.08,'sine',.1);break
  case 'buy': note(820,.32,.13);note(1100,.34,.11,'triangle',.08);break
 }
}
