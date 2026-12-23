import {World} from './world.ts'
import {HUD} from './hud.ts'
import type {Net} from './net.ts'
import type {Frame,Lobby,Input,Point,Unit,Projectile} from '../shared/types.ts'
import {MAPS,move} from '../shared/maps.ts'
import {settings,sound} from './audio.ts'
import {$,toast} from './icons.ts'

type Paint=(c:CanvasRenderingContext2D,t:number)=>void
const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(x,hi))

// Vite compiles and splits the Phaser scene. The self-contained development
// runner can render the very same world directly on an HTML canvas.
async function renderer(node:HTMLElement,paint:Paint){
 if(import.meta.env?.PROD){
   const {default:Phaser}=await import('phaser')
   class Arena extends Phaser.Scene {
     create(){
       const draw=()=>{
         const c=this.game.canvas.getContext('2d')!
         c.save()
         c.setTransform(1,0,0,1,0,0)
         paint(c,performance.now())
         c.restore()
       }
       this.game.events.on(Phaser.Core.Events.POST_RENDER,draw)
       this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>this.game.events.off(Phaser.Core.Events.POST_RENDER,draw))
     }
   }
   const game=new Phaser.Game({
     type:Phaser.CANVAS,parent:node,scene:[Arena],backgroundColor:'#09121c',
     pixelArt:true,roundPixels:true,disableContextMenu:true,banner:false,
     audio:{noAudio:true},input:{keyboard:false,mouse:false,touch:false},
     scale:{mode:Phaser.Scale.RESIZE,width:node.clientWidth,height:node.clientHeight},
     fps:{target:60,smoothStep:true}
   })
   return ()=>game.destroy(true)
 }
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false})!
 node.append(canvas)
 let raf=0, next=0
 function loop(t:number){
   if(canvas.width!==innerWidth||canvas.height!==innerHeight){
     canvas.width=innerWidth;canvas.height=innerHeight
   }
   if(t>=next-0.6){
     paint(ctx,t)
     next=t-next>1000/60?t+1000/60:next+1000/60
   }
   raf=requestAnimationFrame(loop)
 }
 raf=requestAnimationFrame(loop)
 return ()=>{cancelAnimationFrame(raf);canvas.remove()}
}

function interpolate<T extends Unit|Projectile>(next:T[],prev:T[]|undefined){
 const map=new Map(prev?.map(u=>[u.id,u]))
 const rendered=next.map(u=>({...u}))
 const start=next.map(u=>map.get(u.id))
 return {rendered,apply(factor:number){
   for(let i=0;i<rendered.length;i++){
     const a=start[i],b=next[i],u=rendered[i]
     if(!a||Math.abs(b.x-a.x)+Math.abs(b.y-a.y)>160) continue
     u.x=a.x+(b.x-a.x)*factor;u.y=a.y+(b.y-a.y)*factor
   }
 }}
}

export class Battle {
 private lobby:Lobby
 private net:Net
 private world:World
 private hud:HUD
 private stop:Promise<()=>void>
 private seq=0
 private pressed=new Set<string>()
 private list:Input[]=[]
 private aim=0
 private distance=220
 private held=false
 private mouse?:Point
 private clicks=false
 private fresh?:Frame
 private render?:Frame
 private origin={x:0,y:0}
 private pos?:Point
 private scale=1
 private abort=new AbortController()
 private sendTimer:ReturnType<typeof setInterval>
 private tween=(t:number)=>{}
 private last=0
 private me?:Unit
 private viewed?:Point
 constructor(lobby:Lobby,net:Net){
   this.lobby=lobby;this.net=net
   this.aim=lobby.players.find(p=>p.id===net.id)?.team?Math.PI:0
   this.world=new World(lobby.mode)
   this.hud=new HUD(lobby,net)
   const signal=this.abort.signal
   this.stop=renderer($('#world'),this.draw.bind(this))
   const updateMouse=(e:PointerEvent)=>{this.mouse={x:e.clientX,y:e.clientY}}
   addEventListener('pointermove',updateMouse,{signal})
   $('#world').addEventListener('pointerdown',e=>{
     if(this.blocked())return
     updateMouse(e)
     if(e.button===0){this.held=true;this.clicks=true;this.send()}
     if(e.button===2)this.ping(this.cursor())
   },{signal})
   $('#field').addEventListener('contextmenu',e=>e.preventDefault(),{signal})
   const pan=(e:PointerEvent)=>{
     const r=$('#mini').getBoundingClientRect(),m=MAPS[lobby.mode]
     const p={x:clamp((e.clientX-r.x)/r.width,0,1)*m.width,y:clamp((e.clientY-r.y)/r.height,0,1)*m.height}
     if(e.button===2)this.ping(p)
     else this.viewed=p
   }
   $('#mini').addEventListener('pointerdown',pan,{signal})
   $('#mini').addEventListener('pointermove',e=>{if(this.viewed&&e.buttons===1)pan(e)},{signal})
   addEventListener('pointerup',()=>{this.held=false;this.viewed=undefined},{signal})
   addEventListener('blur',()=>{this.reset();this.hud.board(false)},{signal})
   addEventListener('keydown',e=>this.key(e),{signal})
   addEventListener('keyup',e=>{this.pressed.delete(e.code);if(e.code==='Tab')this.hud.board(false)},{signal})
   this.sendTimer=setInterval(()=>this.send(),1000/30)
 }
 private blocked(){return this.hud.shopping||$('dialog').hasAttribute('open')||!!this.viewed}
 private reset(){this.held=this.clicks=false;this.pressed.clear();this.viewed=undefined}
 private ping(p:Point){this.net.send({t:'ping',...p})}
 private cursor(){const p=this.mouse||{x:innerWidth/2,y:innerHeight/2};return {x:this.origin.x+p.x/this.scale,y:this.origin.y+p.y/this.scale}}
 private key(e:KeyboardEvent){
   if(e.ctrlKey||e.metaKey||e.altKey||$('dialog').hasAttribute('open'))return
   const k=e.code
   if(k==='Tab'||k==='Space')e.preventDefault()
   if(e.repeat)return
   if(k==='Tab'){this.hud.board(true);return}
   if(k==='KeyP'){this.reset();this.hud.shop(!this.hud.shopping);return}
   if(this.blocked())return
   if(['Digit1','Digit2','Digit3'].includes(k)){
     this.net.send({t:'upgrade',slot:Number(k.slice(-1))-1});return
   }
   const casts:Record<string,Input['cast']>={KeyQ:'q',KeyE:'e',KeyR:'r',KeyF:'f',Space:'space',KeyB:'b'}
   if(casts[k]){
     if(k==='KeyB'&&this.lobby.mode==='duel'){toast('Recall is disabled on Frostfall Bridge');return}
     if(k==='KeyF'&&!this.fresh?.self.ranks[3]){toast('Ultimate unlocks at level 5');return}
     this.send(casts[k]);return
   }
   this.pressed.add(k)
 }
 closeShop(){if(!this.hud.shopping)return false;this.hud.shop(false);return true}
 private direction(){
   const key=(k:string)=>Number(this.pressed.has('Key'+k))
   const x=key('D')-key('A'),y=key('S')-key('W'),d=Math.max(Math.hypot(x,y),1)
   return this.blocked()?{x:0,y:0}:{x:x/d,y:y/d}
 }
 private updateAim(){
   if(!this.mouse||!this.pos||this.blocked())return
   const p=this.cursor(),dx=p.x-this.pos.x,dy=p.y-this.pos.y
   this.aim=Math.atan2(dy,dx)
   this.distance=Math.hypot(dx,dy)
 }
 private send(cast?:Input['cast']){
   if(!this.fresh)return
   this.updateAim()
   const v=this.direction()
   const input:Input={seq:++this.seq,...v,attack:(this.held||this.clicks)&&!this.blocked(),angle:this.aim,distance:this.distance,cast}
   this.clicks=false
   this.net.send({t:'input',input})
   if(!cast)this.list.push(input)
   if(this.list.length>12)this.list.shift()
 }
 frame(f:Frame){
   const now=performance.now(),before=this.fresh,player=f.units.find(u=>u.id===this.net.id)!
   if(!player)return
   if(before){
     if(player.hp<(this.me?.hp||0)-2)sound('hit')
     if(f.self.items.length!==before.self.items.length)sound('buy')
     if(f.self.cd.some((v,i)=>v>before.self.cd[i]+.2))sound('cast')
     else if((player.attack||0)>(this.me?.attack||0))sound('attack')
     if(f.effects.some(e=>e.kind==='ping'&&!before.effects.some(o=>o.id===e.id)))sound('ping')
   }
   this.me=player
   this.fresh=f
   this.hud.update(f,player)
   const units=interpolate(f.units,before?.units),shots=interpolate(f.shots,before?.shots)
   this.render={...f,units:units.rendered,shots:shots.rendered}
   this.tween=(time)=>{const a=clamp((time-now)/66.67,0,1);units.apply(a);shots.apply(a)}
   // Reconcile against server position, replay only unacknowledged movement.
   this.list=this.list.filter(i=>i.seq>f.self.seq)
   let predicted:Point=player
   if(!player.dead)for(const v of this.list){
     predicted=move(this.lobby.mode,predicted.x+v.x*f.self.speed/30,predicted.y+v.y*f.self.speed/30)
   }
   const pos=this.pos
   const diff=pos?Math.hypot(predicted.x-pos.x,predicted.y-pos.y):Infinity
   const blend=diff>37||player.dead||player.stun?1:.4
   this.pos=pos?{x:pos.x+(predicted.x-pos.x)*blend,y:pos.y+(predicted.y-pos.y)*blend}:{x:predicted.x,y:predicted.y}
 }
 private draw(c:CanvasRenderingContext2D,now:number){
   const f=this.render, pos=this.pos
   if(!f||!pos)return
   const dt=clamp((now-this.last)/1000,0,0.05)
   this.last=now
   this.tween(now)
   const u=f.units.find(v=>v.id===this.net.id)!
   if(!u.dead){
     const d=this.direction()
     const predicted=move(this.lobby.mode,pos.x+d.x*f.self.speed*dt,pos.y+d.y*f.self.speed*dt)
     if(this.me&&Math.hypot(predicted.x-this.me.x,predicted.y-this.me.y)<85)Object.assign(pos,predicted)
     u.moving=!!(d.x||d.y)&&!u.stun
   }
   u.x=pos.x;u.y=pos.y
   const map=MAPS[this.lobby.mode],at=this.viewed??pos
   const zoom=this.scale=Math.max(.8,Math.min(c.canvas.width/1180,c.canvas.height/680)*settings.zoom,c.canvas.height/1600,c.canvas.width/2300)
   const w=c.canvas.width/zoom,h=c.canvas.height/zoom
   this.origin.x=clamp(at.x-w/2,-225,map.width-w+225)
   this.origin.y=this.lobby.mode==='duel'?500-h*.46:clamp(at.y-h*.46,-130,map.height-h+130)
   this.updateAim()
   c.setTransform(zoom,0,0,zoom,-Math.round(this.origin.x*zoom),-Math.round(this.origin.y*zoom))
   this.world.draw(c,f,this.net.id,now,this.aim,settings.effects)
   c.resetTransform()
   this.hud.map(f,this.origin,w,h,now)
 }
 destroy(){
   this.abort.abort();clearInterval(this.sendTimer)
   void this.stop.then(stop=>stop())
   this.hud.destroy()
 }
}
