import type { Frame, Mode, Point, Unit } from '../shared/types.ts'
import { Land, PAD_X, PAD_Y } from './art/land.ts'
import { blit, light, sheet, tile } from './art/pixel.ts'
import { drawCreature, drawHero } from './art/actors.ts'
import { brazier, relic, structure } from './art/stone.ts'
import { label, projectile, ring, spell, status, tell } from './art/magic.ts'

type Ctx=CanvasRenderingContext2D
type View={left:number,top:number,right:number,bottom:number}
const vision={hero:560,minion:395,tower:515,core:565,boss:0,monster:0,relic:0}
const TAU=Math.PI*2
const inside=(p:Point,v:View,r=140)=>
  p.x>v.left-r && p.y>v.top-r && p.x<v.right+r && p.y<v.bottom+r

function groundShadow(c:Ctx,u:Unit,myId:string,angle:number) {
  const shadow=tile('shadow',64,25,32,12,b=>{
    b.ellipse(0,0,31,11,'#080e213f')
    b.ellipse(0,0,27,9,'#050b1e66')
    b.ellipse(0,0,20,7,'#070c1b71')
  })
  blit(c,shadow,u.x,u.y+1,u.r*.055)
  if(u.id===myId) {
    light(c,u.x,u.y,53,'#ffd8803c',.48)
    ring(c,u.x,u.y,26,'#ffdb84',1.5,.46)
    c.save()
    c.translate(Math.round(u.x),Math.round(u.y))
    c.rotate(angle)
    const pointer=tile('heading',16,19,0,9,b=>b.stamp(1,-6,[
      'Y.........','YgY.......','YwgY......','.YwgY.....','..YwgYY...','...YwwgYY.','...YwwwggY',
      '...YwwgYY.','..YwgYY...','.YwgY.....','YwgY......','YgY.......','Y.........'
    ],{Y:'#402f2b',g:'#edb54b',w:'#fff8bd'}))
    blit(c,pointer,30,0,1.2)
    c.restore()
  }
}

function bar(c:Ctx,u:Unit,myId:string,scale:number,cx=u.x,cy=u.y) {
  if(u.kind==='relic'||u.dead)return
  const self=u.id===myId,hero=u.kind==='hero',building=u.kind==='core'||u.kind==='tower',boss=u.kind==='boss'
  const fill=self?'#78ed99':u.team===0?'#55c9ff':u.team===1?'#ff6765':'#ffad58'
  const w=Math.round((hero?75:building?112:boss?104:u.kind==='monster'?42:28)*scale)
  const h=Math.round((hero||building||boss?6:3)*scale)
  const height=hero?75:building?132:boss?108:u.kind==='monster'?51:49
  const x=Math.round(cx-w*.5),y=Math.round(cy-height)
  if(hero&&(cx!==u.x||cy!==u.y)){
    c.strokeStyle=fill+'90'
    c.lineWidth=1
    c.beginPath()
    c.moveTo(cx,y+h+1)
    c.lineTo(u.x,u.y-54)
    c.stroke()
  }
  const health=Math.max(0,Math.min(1,u.hp/u.maxHp))
  c.fillStyle=self?'#c89d56':'#11101fe0'
  c.fillRect(x-2,y-2,w+4,h+4)
  c.fillStyle='#24192a'
  c.fillRect(x-1,y-1,w+2,h+2)
  c.fillStyle=fill
  c.fillRect(x,y,Math.ceil(w*health),h)
  c.fillStyle='#ffffff72'
  c.fillRect(x,y,Math.ceil(w*health),1)
  if(hero||building) {
    c.fillStyle='#080c195e'
    const n=building?10:Math.min(12,Math.floor(u.maxHp/250))
    for(let i=1;i<n;i++)c.fillRect(Math.round(x+i*w/n),y,1,h)
  }
  if(u.shield) {
    c.fillStyle='#bceeff'
    c.fillRect(x,y+h-2,Math.ceil(Math.min(1,u.shield/u.maxHp)*w),3)
  }
  if(hero){
    const size=Math.round(16*scale)
    c.fillStyle=self?'#f4c26a':fill
    c.fillRect(x-size-2,y-5,size+1,size+1)
    c.fillStyle='#171827'
    c.fillRect(x-size-1,y-4,size-1,size-1)
    label(c,x-size*.5-1,y-4+size*.5,String(u.level),self?'#ffe7a5':'#f4f5fb',11*scale)
    label(c,cx,y-11*scale,u.name??'',self?'#ffdf94':'#f7f8ff',12*scale)
    if(u.recall){
      c.fillStyle='#74ebf6'
      c.fillRect(x,y+h+3,w*(1-u.recall/4),3)
    }
  }
  if(boss)label(c,u.x,y-11,'Fen Wyrm','#ffcd83',13*scale)
}

// Keep hero labels out of one another's way in a melee. Most frames take
// the first position. The remaining candidates are offset by one label width
// or height. Keep the original anchor on the controlled hero when possible.
const slots=[[0,0],[0,-1],[1,0],[-1,0],[1,-1],[-1,-1],[0,-2],[1,-2],[-1,-2],[0,-3]]
class Names {
  private used:Point[]=[]
  private count=0
  reset(){ this.count=0 }
  draw(c:Ctx,u:Unit,id:string,ordered:Unit[],scale:number) {
    let cx=u.x,cy=u.y,best=Infinity
    const w=110*scale,h=34*scale
    for(const [dx,dy] of slots) {
      const x=u.x+w*dx,y=u.y+h*dy
      let cost=Math.abs(dx)*4+Math.abs(dy)*3
      for(let i=0;i<this.count;i++) {
        const prev=this.used[i]
        if(Math.abs(prev.x-x)<w-3 && Math.abs(prev.y-y)<h-3)cost+=100
      }
      for(const other of ordered) {
        if((other.kind==='core'||other.kind==='tower')&&Math.abs(x-other.x)<92&&Math.abs(y-80-other.y+65)<82)cost+=6
        if(other===u||other.kind!=='hero')continue
        if(Math.abs(x-other.x)<74*scale&&Math.abs(y-80-other.y+29)<39)cost+=15
      }
      if(cost<best) {cx=x;cy=y;best=cost}
      if(cost===0)break
    }
    const pos=this.used[this.count]??={x:cx,y:cy}
    pos.x=cx
    pos.y=cy
    this.count++
    bar(c,u,id,scale,cx,cy)
  }
}

// Draw the translucent overlay in device space. Its edges always match the
// backbuffer, so it needs no resampling for a moving or fractional camera.
function composite(c:Ctx,layer:HTMLCanvasElement) {
  c.save()
  c.resetTransform()
  c.imageSmoothingEnabled=true
  c.drawImage(layer,0,0,c.canvas.width,c.canvas.height)
  c.restore()
}

function atmosphere(c:Ctx,v:View,t:number,frozen:boolean) {
  const minX=Math.floor(v.left/125)-1,maxX=Math.ceil(v.right/125)
  const minY=Math.floor(v.top/110)-1,maxY=Math.ceil(v.bottom/110)
  const drift=t*(frozen ? .00023 : .00009)
  for(let j=minY;j<maxY;j++)for(let i=minX;i<maxX;i++) {
    // Stable world-space cells avoid screen-space swimming while the camera moves.
    const seed=Math.imul(i,44617)^Math.imul(j,83291)
    const phase=((seed&255)/256 + drift)%1
    const n=Math.cos(seed+phase*TAU)
    const x=Math.round(i*125+((seed>>>11)&127)+14*n+phase*34)
    const y=Math.round(j*110+(frozen?phase:1-phase)*110)
    const size=1+(seed&1)
    c.globalAlpha=Math.sin(Math.PI*phase)*(frozen ? .7 : .6)
    if(!frozen)light(c,x,y,10,'#ffb3398d')
    c.fillStyle=frozen?'#e9f4ff':'#ffdc7b'
    c.fillRect(x,y,size+1,size)
    if(frozen)c.fillRect(x-10+Math.round(n*8),y+65,2,2)
  }
  c.globalAlpha=1
}

/** A single cached environment per match, pooled CPU-side draw lists and
 * low-resolution visibility. Authoritative snapshots omit hidden enemies. */
export class World {
  land: Land
  private fog=sheet(1,1)
  private vignette=sheet(192,128)
  private order:Unit[]=[]
  private names=new Names()
  private impacts=new Map<string,{hp:number,at:number,seen:number}>()
  private lastTime=-1
  private changedAt=0

  constructor(mode:Mode) {
    this.land=new Land(mode)
    const c=this.vignette
    c.scale(1,128/192)
    const f=c.createRadialGradient(96,96,40,96,96,135)
    f.addColorStop(0,'#080c2000')
    f.addColorStop(.63,'#07081a24')
    f.addColorStop(1,'#030415b6')
    c.fillStyle=f
    c.fillRect(0,0,192,192)
  }

  private veil(c:Ctx,v:View,units:Unit[],team:number) {
    const fog=this.fog
    const width=v.right-v.left,height=v.bottom-v.top
    const w=Math.ceil(width/5-1e-8),h=Math.ceil(height/5-1e-8)
    if(fog.canvas.width!==w||fog.canvas.height!==h) {
      fog.canvas.width=w
      fog.canvas.height=h
    }
    fog.globalCompositeOperation='source-over'
    fog.fillStyle='#070c20b2'
    fog.clearRect(0,0,w,h)
    fog.fillRect(0,0,w,h)
    fog.globalCompositeOperation='destination-out'
    const mask=tile('vision',160,160,80,80,b=>{
      const grad=b.c.createRadialGradient(0,0,0,0,0,80)
      grad.addColorStop(0,'#fff')
      grad.addColorStop(.76,'#fff')
      grad.addColorStop(.9,'#ffffffd4')
      grad.addColorStop(1,'#ffffff00')
      b.c.fillStyle=grad
      b.c.fillRect(-80,-80,160,160)
    })
    for(const u of units){
      if(u.team!==team||u.dead||!inside(u,v,615))continue
      const r=vision[u.kind]
      if(r>0) blit(fog,mask,(u.x-v.left)/5,(u.y-v.top)/5,r/375)
    }
    // Merge both gradients at low resolution to avoid a second full viewport
    // alpha blend. Hero labels are then drawn on top for consistent contrast.
    fog.globalCompositeOperation='source-over'
    fog.drawImage(this.vignette.canvas,0,0,w,h)
    composite(c,fog.canvas)
  }

  draw(c:Ctx,frame:Frame,myId:string,now:number,aim:number,ambient=true) {
    const matrix=c.getTransform()
    const sx=matrix.a,sy=matrix.d
    if(!(sx>0&&sy>0))return
    const left=-matrix.e/sx,top=-matrix.f/sy
    const width=c.canvas.width/sx,height=c.canvas.height/sy
    const view={left,top,right:left+width,bottom:top+height}
    const me=frame.units.find(u=>u.id===myId),team=me?.team??0
    const scale=Math.min(1.32,Math.max(1,1/sx))
    const frozen=this.land.mode==='duel'
    if(this.lastTime!==frame.time){
      this.lastTime=frame.time
      this.changedAt=now
      for(const u of frame.units) {
        if(!inside(u,view,166))continue
        let key=this.impacts.get(u.id)
        if(!key){
          key={hp:u.hp,at:-1000,seen:now}
          this.impacts.set(u.id,key)
        }
        if(key.hp>u.hp)key.at=now
        key.hp=u.hp
        key.seen=now
      }
      for(const [id,key] of this.impacts)if(now-key.seen>1000)this.impacts.delete(id)
    }
    const interp=Math.max(0,Math.min(.085,(now-this.changedAt)/1000))
    c.save()
    c.imageSmoothingEnabled=false
    const bg=this.land.ground
    const x0=Math.floor(left/2)+PAD_X,y0=Math.floor(top/2)+PAD_Y
    const w0=Math.ceil(width/2)+2,h0=Math.ceil(height/2)+2
    if(x0<0||y0<0||x0+w0>bg.width||y0+h0>bg.height){
      c.fillStyle=frozen?'#0c172f':'#0c1823'
      c.fillRect(left-2,top-2,width+4,height+4)
    }
    // Upload only the camera rectangle from the prerendered art.
    c.drawImage(bg,x0,y0,w0,h0,(x0-PAD_X)*2,(y0-PAD_Y)*2,w0*2,h0*2)
    for(const p of this.land.water)if(inside(p,view,26)) {
      const a=p.k+now*.0019,shine=Math.cos(a)
      if(shine<-.5)continue
      c.fillStyle=shine>.5?'#7ad5d685':'#69c8d247'
      c.fillRect(p.x+Math.round(5*shine),p.y+Math.round(4*Math.sin(a)),10+shine*8,2)
    }
    for(const p of this.land.lamps) if(inside(p,view,150))brazier(c,p.x,p.y,now,p.blue)
    this.order.length=0
    for(const u of frame.units){
      if(u.kind==='tower' && me && u.team!==team && !me.dead) {
        const far=Math.hypot(u.x-me.x,u.y-me.y)
        if(far<545){
          c.setLineDash([12,7])
          ring(c,u.x,u.y,400,far<400?'#ff856887':'#ff99745b',2)
          c.setLineDash([])
        }
      }
      if(!inside(u,view,166)||u.dead)continue
      this.order.push(u)
    }
    this.order.sort((a,b)=>a.y-b.y)
    for(const u of this.order)groundShadow(c,u,myId,aim)
    for(const f of frame.effects) {
      if(f.kind==='telegraph'&&inside(f,view,f.r))tell(c,f,Math.min(1,1-(f.life-interp)/f.duration),f.team===team)
    }
    for(const u of this.order) {
      const age=now-(this.impacts.get(u.id)?.at??-1000)
      const kick=age<120?Math.sin(age*.11)*(1-age/120)*5:0
      const x=Math.round(u.x+kick),y=Math.round(u.y),atk=Math.max(0,(u.attack??0)-interp)
      if(u.kind==='hero'&&u.hero){
        const angle=u.id===myId?aim:u.angle
        const attack=atk?1-atk/.24:0
        if(u.dodge&&u.moving&&u.dodge<.35){
          c.globalAlpha=.27
          drawHero(c,u.hero,x-Math.cos(angle)*19,y-Math.sin(angle)*19,2,angle,now,true,attack)
          c.globalAlpha=.88
        }
        drawHero(c,u.hero,x,y,2,angle,now,u.moving,attack)
        c.globalAlpha=1
      }else if(u.kind==='tower'||u.kind==='core'){
        // A tall bastion can cover a hero on its far side.
        const hides=this.order.some(a=>a.kind==='hero'&&Math.abs(x-a.x)<u.r+28&&a.y<y&&a.y>y-125)
        if(hides)c.globalAlpha=.48
        structure(c,x,y,u.team,u.kind==='core',now,atk)
        c.globalAlpha=1
      }else if(u.kind==='relic'){
        relic(c,x,y,now)
      }else{
        drawCreature(c,u.variant??'melee',u.team,x,y,u.angle,now,!!u.moving,atk)
      }
      status(c,u,now)
    }
    for(const shot of frame.shots)if(inside(shot,view))projectile(c,shot,now)
    for(const f of frame.effects){
      if(f.kind==='telegraph'||f.kind==='ping'||f.kind==='text'||!inside(f,view,f.r+120))continue
      spell(c,f,Math.min(1,1-(f.life-interp)/f.duration),scale)
    }
    if(ambient)atmosphere(c,view,now,frozen)
    if(!frozen&&frame.winner===null)this.veil(c,view,frame.units,team)
    else composite(c,this.vignette.canvas)
    this.names.reset()
    for(const u of this.order)if(u.kind!=='hero')bar(c,u,myId,scale)
    if(me&&!me.dead&&inside(me,view))this.names.draw(c,me,myId,this.order,scale)
    for(const u of this.order)if(u.kind==='hero'&&u.id!==myId)this.names.draw(c,u,myId,this.order,scale)
    for(const f of frame.effects){
      if((f.kind==='ping'||f.kind==='text')&&inside(f,view,160))spell(c,f,Math.min(1,1-(f.life-interp)/f.duration),scale)
    }
    c.restore()
  }
}

