import { blit, light, tile } from './pixel.ts'
import type { Ctx } from './pixel.ts'
import type { Effect, Projectile, Unit } from '../../shared/types.ts'

const TAU = Math.PI*2

export function ring(c:Ctx,x:number,y:number,r:number,col:string,w=2,ys=1) {
  c.beginPath()
  c.ellipse(x,y,r,r*ys,0,0,TAU)
  c.lineWidth=w
  c.strokeStyle=col
  c.stroke()
}

function spark(c:Ctx,x:number,y:number,size:number,ink:string) {
  const n=Math.round(size)
  const u=Math.round(x),v=Math.round(y)
  c.fillStyle=ink
  c.fillRect(u-1,v-n,2,n*2+1)
  c.fillRect(u-n,v-1,n*2+1,2)
}

export function label(c:Ctx,x:number,y:number,txt:string,color:string,px=13) {
  c.fillStyle=color
  c.font='bold '+Math.round(px)+'px "Segoe UI", sans-serif'
  c.lineWidth=3
  c.lineJoin='round'
  c.strokeStyle='#0a0b1e'
  c.textAlign='center'
  c.textBaseline='middle'
  c.strokeText(txt,Math.round(x),Math.round(y))
  c.fillText(txt,Math.round(x),Math.round(y))
}

export function projectile(c:Ctx,q:Projectile,t:number) {
  const {color,angle,r,x}=q,y=q.y-13
  const pulse=Math.sin(t*.039)
  light(c,x,y,4.8*r,color+'80')
  // Keep streaks oriented along the actual server trajectory.
  const bolt=tile('bolt'+color,44,20,31,10,b=>{
    b.stamp(-29,-7,[
      '.........................cc..........',
      '......................c...c.cc.......',
      '...............cc....ccccccccccc.....',
      '............cc..ccccccceeeeeeeccc....',
      '........cccccccccccceeeeewwwweeecc...',
      '...ccccccccccccceeeeeewwwwwwwwweeec..',
      'ccccccccceeeeeeeeeewwwwwwwwwwwweeec..',
      '....ccccccccccceeeeeewwwwwwwwwweec...',
      '...........ccccccccceeeewwwwweeecc...',
      '.........cc....cccccccceeeeeeeccc....',
      '....................cccccccccccc.....',
      '...................c....cc.cc........',
      '.......................cc............'
    ],{c:color+'75',e:color,w:'#fffee8'})
  })
  c.save()
  c.translate(Math.round(x),Math.round(y))
  c.rotate(angle)
  blit(c,bolt,0,0,Math.max(.86,r/7))
  c.restore()
  if(r>9)spark(c,x,y,pulse*2+4,'#fffada')
}

export function tell(c:Ctx,f:Effect,fraction:number,friend:boolean) {
  const {x,y,r}=f
  const color=friend?'#74d9fb':'#ff5947'
  c.beginPath()
  c.arc(x,y,r,0,TAU)
  c.fillStyle=color+(friend?'18':'32')
  c.fill()
  ring(c,x,y,r,color,2)
  ring(c,x,y,r*fraction,color+'a0',3)
  for(let i=0;i<8;i++) {
    const a=i*TAU/8+fraction*.6,dx=Math.cos(a),dy=Math.sin(a)
    c.beginPath()
    c.moveTo(x+dx*(r-9),y+dy*(r-9))
    c.lineTo(x+dx*(r+6),y+dy*(r+6))
    c.strokeStyle=friend?'#ace8fd':'#ffc784'
    c.stroke()
  }
  spark(c,x,y,7,color)
}

function slash(c:Ctx,col:string,r:number,angle:number,life:number) {
  const start=angle-1+life*1.5
  const end=start+1.48
  c.lineCap='round'
  for(let layer=0;layer<3;layer++){
    const rad=r*(.75+layer*.065)
    c.beginPath()
    c.arc(0,0,rad,start,end)
    c.lineWidth=[12,7,2][layer]
    c.strokeStyle=[col+'40',col,'#fffbd8'][layer]
    c.stroke()
  }
  for(let j=0;j<7;j++) {
    const d=r*(.65+j%3*.18)
    spark(c,Math.cos(start+.26*j)*d,Math.sin(start+.26*j)*d,1+j%2,col)
  }
  c.lineCap='butt'
}

export function spell(c:Ctx,f:Effect,fraction:number,scale:number) {
  const {x,y,r,color,kind}=f
  if(kind==='text'){
    c.globalAlpha=Math.min(1,4*(1-fraction))
    const id=f.id.charCodeAt(f.id.length-1)
    const rise=9+fraction*65
    const side=id%2?1:-1
    label(c,x+side*(27+fraction*(38+id%4*8)),y-42-rise,f.text??'',color,Math.min(r*1.4,Math.max(r,r*scale)))
    c.globalAlpha=1
    return
  }
  if(kind==='ping'){
    const blink=fraction*3%1
    ring(c,x,y,blink*r,color+'b0',3,.73)
    const vy=y-44-Math.cos(blink*TAU)*5
    const amulet=tile('ping',26,34,13,34,b=>b.stamp(-7,-21,[
      '......YYY......','.....YwwgY.....','....YwwgggY....','...YwggggggY...','..YwggXXXgggY..',
      '.YwgggXXXggggY.','YwggggXXXgggggY','.YggggXXXggggY.','..YggggXggggY..','...YgggXgggY...',
      '....YgggggY....','.....YgXgY.....','......YgY......','.......Y.......','.....Y...Y.....',
      '......Y.Y......','.......Y.......'
    ],{Y:'#ad6a2a',w:'#fffbdc',g:color,X:'#3a2028'}))
    blit(c,amulet,x,vy+40,2)
    light(c,x,vy+10,50,'#ffdc5530')
    label(c,x,vy-14,f.text??'',color)
    return
  }
  c.globalAlpha=Math.min(1,1.7*(1-fraction))
  if(kind==='slash') {
    c.save()
    c.translate(x,y-17)
    slash(c,color,r,f.angle??0,fraction)
    c.restore()
  }else {
    const hit=kind==='hit',heal=kind==='heal',guard=kind==='shield'
    const y0=hit?y-22:y-6
    const radius=r*Math.min(1,.24+fraction*1.08)
    light(c,x,y0,r*1.32,color+(hit?'a0':'74'))
    if(!hit) {
      ring(c,x,y0,radius,color,2,heal||guard ? .72 : 1)
      ring(c,x,y0,radius*.89,color+'96',1.5,heal||guard ? .72 : 1)
    }
    const count=hit?6:17
    for(let i=0;i<count;i++) {
      const a=TAU*i/count+fraction*.27
      const d=radius*(.72+Math.sin(i*12)*.37)
      const u=x+Math.cos(a)*d,v=y0+Math.sin(a)*d-(heal?fraction*52:0)
      spark(c,u,v,hit?3:heal?6:2+i%3,i%4===0?'#fff9df':color)
      if(!heal&&!guard) {
        c.fillStyle=color
        c.fillRect(Math.round(u-Math.cos(a)*5),Math.round(v-Math.sin(a)*5),3,3)
      }
    }
  }
  c.globalAlpha=1
}

export function status(c:Ctx,u:Unit,t:number) {
  const {x,y}=u
  if(u.stun) {
    for(let i=0;i<3;i++) {
      const a=t*.008+i*TAU/3
      spark(c,x+Math.cos(a)*17,y-61+Math.sin(a)*5,4,'#ffcf4e')
    }
  }
  if(u.slow){
    ring(c,x,y,21,'#9bc9f4a8',1.5,.43)
    for(let i=-1;i<2;i++)spark(c,x+14*i,y-6+i%2*4,3,'#adebff')
  }
  if(u.recall||u.buff) {
    const tint=u.recall?'#6cdcff':'#e68aff'
    ring(c,x,y,34,tint+'b0',2,.47)
    light(c,x,y-19,54,tint+'48',1.5)
    for(let i=0;i<10;i++) {
      const a=i*TAU/10+t*.002
      const h=(i*15+t*.05)%75
      c.fillStyle=tint+'bb'
      c.fillRect(Math.round(x+Math.cos(a)*30),Math.round(y+Math.sin(a)*13-h),2,3)
    }
  }
  if(u.shield||u.dodge) {
    const tint=u.shield?'#8dedff':'#fff3b1'
    light(c,x,y-26,44,tint+'38')
    ring(c,x,y-26,35,tint+'ad',1.5,1.12)
    const a=t*.006
    spark(c,x+Math.cos(a)*35,y-26+Math.sin(a)*38,4,tint)
    spark(c,x-Math.cos(a)*35,y-26-Math.sin(a)*38,3,tint)
  }
}

