import { blit, Brush, random, sheet, tile } from './pixel.ts'
import type { Ctx } from './pixel.ts'
import { crests } from './actors.ts'
import { brick, granite, ice, ruin } from './stone.ts'
import { MAPS } from '../../shared/maps.ts'
import type { Mode } from '../../shared/types.ts'

const foliage=[
  ['#0b1d29','#112d32','#18433e','#246055','#36785b','#59935d'],
  ['#101b2c','#14293a','#1b4145','#255457','#316b66','#4a9080'],
  ['#13202d','#1c3430','#284a38','#395d43','#4b7448','#758f56'],
  ['#142240','#1d3454','#35557a','#527c9d','#87b6d1','#c6e5f7']
]
const snow=['#466380','#5d7e9e','#89aac1','#a1c6de','#cde7fc','#e6f5ff']
const moss=['#182b31','#22383a','#29423d','#2f4a41','#385745','#49694b']
const pick=(r:()=>number,n:number)=>Math.floor(r()*n)
const tau=Math.PI*2
const trimFrozen=['#243555','#3c5472','#617c98','#9bb6cb']
const trimFort=['#272b3a','#544640','#997348','#d5ac68']

// Five silhouettes and grouped value ramps keep tree lines varied.
function spruce(b:Brush,version:number,frozen:boolean) {
  const r=random(version*298139+6537)
  const p=foliage[frozen?3:version%3]
  const h=48+pick(r,18)
  b.ellipse(4,1,21,7,'#06121e85')
  b.line(-3,-22,-3,-2,'#141520',7)
  b.rect(-2,-19,3,22,'#473031')
  b.rect(-2,-16,1,16,'#755241')
  b.line(-2,-3,-6,1,'#422833',2)
  b.line(1,-5,5,1,'#301e27',2)
  for(let row=0;row<5;row++) {
    const y=-13-(h-28)*row/4
    const radius=20-row*3+pick(r,4)
    const sway=pick(r,5)-2
    for(let x=-radius;x<=radius;x++) {
      const step=Math.abs(x)/radius,bristle=Math.floor((Math.sin(x*1.3)+1)*1.8)
      const height=Math.floor((1-step)*18)
      const base=Math.round(y+bristle-step*3+r()*2)
      const xx=sway+x
      const l=x<2?1:0
      b.rect(xx,base-height-5,1,height+9,p[0])
      b.rect(xx,base-height-4,1,height+6,p[1])
      b.rect(xx,base-height-4,1,height+3,p[2+l])
      const end=pick(r,5)+1
      b.rect(xx,base-height-4,1,end+height*.45,p[3+l])
      if(x<=3||r()>.75)b.rect(xx,base-height-4,1,2+pick(r,4),p[4+l])
      if(frozen && x%3===0) b.rect(xx,base-height,1,end+3,p[4])
    }
  }
  b.line(-1,-h,0,-h+7,p[4],2)
  b.line(-1,-h,0,-h+3,p[5])
}

function boulder(b:Brush,version:number,frozen:boolean) {
  const p=frozen?ice:granite
  const r=random(12478+version*41579)
  const w=18+pick(r,11),h=10+pick(r,7)
  b.ellipse(1,0,w*.6,4,'#0e1627aa')
  b.bevel(-w/2,-h,w,h+2,p[0],4)
  b.bevel(-w/2+1,-h,w-3,h,p[1],3)
  b.bevel(-w/2+1,-h,w-6,h-3,p[2],3)
  b.bevel(-w/2+1,-h-1,w-4,h/2,p[3],3)
  b.rect(-w/2+3,-h-1,w-9,1,p[4])
  b.line(-w/2+1,-h+5,-w/2+4,-h+2,p[4])
  b.line(1,-h+3,-2,-h+6,p[1])
  b.line(-2,-h+7,-1,-3,p[1])
  for(let i=0;i<14;i++) {
    const x=-w/2+3+pick(r,w-11)
    b.bevel(x,-h-1+r()*3,4+pick(r,3),4, frozen?snow[4+pick(r,2)] : moss[3+pick(r,3)])
  }
}

function crystal(b:Brush,v:number,frozen:boolean) {
  const p=frozen?['#244473','#3880b9','#65bcde','#adf1ff','#efffff']:['#312746','#56437a','#855ba0','#b788d5','#f5c1ff']
  const rng=random(4391*v+103)
  b.ellipse(1,0,13,4,'#09172a8e')
  for(const i of [0,-1,1]) {
    const h=(i?13:22)+pick(rng,11),w=i?4:6
    for(let j=0;j<h;j++) {
      const x=i*7+Math.floor(j*.34*i),a=Math.min(1,(h-j)/10)
      const s=Math.round(w*a)
      b.rect(x-s,-j,2*s+1,1,p[0])
      b.rect(x-s,-j,s*1.4,1,p[j>h/2 ? 2:1])
      b.rect(x-s,-j,s*.6,1,p[j>h/2 ? 3:2])
      if(j>h/3)b.dot(x-s,-j,p[4])
    }
  }
}

function ornament(c:Ctx,x:number,y:number,id:string,v:number,frozen=false,scale=1) {
  const t=tile(id+v+frozen,64,82,32,72,b=>{
    if(id==='spruce')spruce(b,v,frozen)
    if(id==='stone')boulder(b,v,frozen)
    if(id==='gem')crystal(b,v,frozen)
    if(id==='column')ruin(b,0,0,frozen,v)
  })
  blit(c,t,x,y,scale)
}

function weeds(b:Brush,r:()=>number,x:number,y:number) {
  const grassy=r()<.8
  const p=foliage[pick(r,3)]
  const flower=['#dc9c65','#b28bb1','#669ea0'][pick(r,3)]
  b.ellipse(x,y,6,2,'#0a192e60')
  for(let i=-4;i<=4;i+=2) {
    const h=2+pick(r,6),u=Math.round(x+i*1.65)
    b.line(x+i,y,u,y-h,p[2])
    b.line(x+i,y-2,u,y-h-1,p[4])
    b.dot(u,y-h-1,(!grassy&&i%4===0)?flower:p[5])
  }
}

function forestFloor() {
  const b=new Brush(sheet(192,192))
  const r=random(6859)
  b.rect(0,0,192,192,moss[2])
  for(let j=0;j<135;j++) {
    const x=pick(r,192),y=pick(r,192),p=moss[1+pick(r,3)]
    for(const a of [x,x>96?x-192:x+192])for(const c of[y,y>96?y-192:y+192]) {
      b.bevel(a-8,c-2,14,6,p,2)
      b.bevel(a-1,c-4,15,8,p,3)
    }
  }
  for(let j=0;j<690;j++) {
    const x=pick(r,192),y=pick(r,192)
    if(j<100){
      b.line(x,y,x-1,y-2,moss[1])
      b.line(x+2,y,x+3,y-3,moss[4])
    }
    b.rect(x,y,1+pick(r,4),1,moss[1+pick(r,4)])
  }
  return b.c.canvas
}

function flagstone(b:Brush,x:number,y:number,v:number,frozen:boolean) {
  const id=v%9
  const tex=tile('pave'+id+frozen,26,18,12,9,o=>{
    const r=random(id*95431+94031)
    const p=frozen?['#223853','#2b4260','#364e6a','#3a5471','#435c78','#506b86','#5d7890']:
      ['#252e37','#353b41','#414649','#484e4e','#4e5654','#59655e','#657065']
    const w=21+pick(r,4),h=13+pick(r,4),u=-w/2,v=-h/2
    o.bevel(u,v,w,h+1,p[0],2)
    o.bevel(u,v,w,h-1,p[1],2)
    o.bevel(u,v,w-1,h-2,p[2+id%3],2)
    o.rect(u+2,v,Math.floor(w*.72),1,p[5])
    o.rect(u+2,v,Math.floor(w*.25),1,p[6])
    o.rect(u,v+2,1,h/2,p[4])
    if(id===2||id===6) {
      o.line(4,v,0,-3,p[1])
      o.line(0,-3,3,-2,p[1])
      o.line(3,-2,-2,1,p[1])
      o.line(3,v,0,-4,p[5])
    }
    for(let j=0;j<10;j++) o.rect(-8+pick(r,16),-4+pick(r,8),1+pick(r,4),1,p[2+pick(r,4)])
    if(id%2) o.bevel(u+4,v+3,6,3,p[3])
  })
  blit(b.c,tex,x,y)
}

function drift(b:Brush,r:()=>number,x:number,y:number,size:number,bright=true) {
  const n=bright?1:0
  for(let j=0;j<7;j++) {
    const u=x+pick(r,size*2)-size,v=y+pick(r,size)-size/2,w=4+pick(r,size),h=3+pick(r,size*.6)
    b.bevel(u,v+1,w,h,snow[1+n],2)
    b.bevel(u,v,w,h-1,snow[2+n],2)
    b.bevel(u,v,w-1,h*.56,snow[3+n])
    b.rect(u+2,v,w-4,1,snow[4+n])
    b.dot(u+3,v-2,snow[3+n],2)
  }
}

function medallion(b:Brush,x:number,y:number,r:number,p:string[],sigil=false) {
  b.ellipse(x,y,r+1,r*.77+1,p[0])
  b.ellipse(x,y-1,r,r*.77,p[2])
  b.ellipse(x,y-1,r-1,r*.77-1,p[1])
  b.ellipse(x,y-1,r-4,r*.77-4,p[0])
  b.ellipse(x,y-1,r-6,r*.77-6,p[1])
  for(let i=0;i<16;i++) {
    const a=tau*i/16,u=x+Math.sin(a)*(r-3),v=y+Math.cos(a)*(r*.77-3)
    b.dot(u,v,p[i%4===0?3:2],2)
    if(i%4===0) {
      b.line(u,v,u+Math.sin(a)*9,v+Math.cos(a)*8,p[0],3)
      b.line(u+1,v,u+Math.sin(a)*8+1,v+Math.cos(a)*7,p[3])
    }
  }
  if (r>=22) {
    // Cracked paving and a narrow ring of carved runes.
    const rng=random(70311+Math.floor(x*17+y*43))
    for(let i=0;i<r*1.7;i++){
      const a=rng()*tau,dist=Math.sqrt(rng())*(r-10)
      const u=x+dist*Math.sin(a),v=y+dist*.74*Math.cos(a)
      b.rect(u,v,1+pick(rng,3),1,i%2?'#a3ccf11c':'#040b171c')
    }
    for(let i=0;i<8;i++){
      const a=tau*(i+.5)/8
      const u=x+Math.cos(a)*(r-5),v=y+Math.sin(a)*(r*.77-5)
      b.line(u,v,x+Math.cos(a)*(r-11),y+Math.sin(a)*(r*.77-11),'#060d2066')
    }
  }
  if (r>=36) {
    const n=r>=52?32:24
    for(let i=0;i<n;i++){
      const a=tau*i/n
      const u=Math.round(x+Math.cos(a)*(r-11)),v=Math.round(y+Math.sin(a)*(r*.77-10))
      const p0=i%2?'#b8d1fc48':'#aac6e43c'
      b.rect(u-1,v-2,1,5,p0)
      b.line(u-1,v-2,u+1,v-1,p0)
      if(i%3===0)b.line(u-1,v+2,u+1,v,p0)
      else if(i%3===1)b.rect(u+1,v-1,1,3,p0)
      else b.rect(u,v,2,1,p0)
    }
  }
  if(!sigil)return
  for(const k of [1,-1]) {
    b.line(x,y-r*.55,x+k*r*.38,y,p[2],2)
    b.line(x,y+r*.55,x+k*r*.38,y,p[2],2)
    b.line(x,y-r*.26,x+k*r*.19,y,p[2])
    b.line(x,y+r*.26,x+k*r*.19,y,p[2])
    b.line(x+k*r*.25,y-r*.14,x+k*r*.49,y-r*.14,p[2],2)
    b.line(x+k*r*.25,y+r*.14,x+k*r*.49,y+r*.14,p[2],2)
  }
  b.line(x+1,y-r*.51,x+1,y+r*.52,p[3])
  if (r>=40) for(const i of [-1,1])for(const j of [-1,1]) {
    b.line(x+i*r*.12,y+j*r*.35,x+i*r*.32,y+j*r*.24,p[2])
    b.line(x+i*r*.32,y+j*r*.24,x+i*r*.44,y+j*r*.32,p[2])
    b.dot(x+i*r*.45,y+j*r*.32,p[3],2)
    b.line(x+i*r*.4,y+j*r*.14,x+i*r*.58,y,p[2])
  }
}

function banner(b:Brush,x:number,y:number,team:number) {
  const [d,c,f,l]=crests[team]
  b.ellipse(x+3,y+1,9,3,'#0813249e')
  brick(b,x-5,y-5,10,6)
  b.rect(x-1,y-42,3,38,granite[0])
  b.rect(x,y-42,1,38,'#a37a41')
  b.rect(x-10,y-40,21,3,granite[0])
  b.rect(x-9,y-40,19,1,'#cb9e53')
  for(let i=-7;i<=7;i++){
    b.rect(x+i,y-39,1,27-Math.abs(i),d)
    b.rect(x+i,y-38,1,25-Math.abs(i), i<-3||i===4?f:c)
    b.rect(x+i,y-15-Math.abs(i),1,1,'#cb9e53')
  }
  b.rect(x-6,y-38,1,17,'#d7b36f')
  b.rect(x+6,y-38,1,17,'#c48d51')
  b.line(x,y-34,x-4,y-29,l)
  b.line(x,y-34,x+4,y-29,l)
  b.line(x+4,y-29,x,y-24,l)
  b.line(x-4,y-29,x,y-24,l)
  b.rect(x,y-33,1,13,l)
  b.rect(x-1,y-44,3,3,'#d49e4f')
  b.dot(x,y-45,'#ffe694')
}

export const PAD_X=384,PAD_Y=248
export type Lamp={x:number,y:number,blue:boolean}
export type Shimmer={x:number,y:number,k:number}

export class Land {
  ground:HTMLCanvasElement
  lamps:Lamp[]=[]
  water:Shimmer[]=[]
  mode:Mode
  constructor(mode:Mode) {
    this.mode=mode
    const map=MAPS[mode]
    const c=sheet(map.width/2+PAD_X*2,map.height/2+PAD_Y*2)
    this.ground=c.canvas
    c.translate(PAD_X,PAD_Y)
    const b=new Brush(c)
    if(mode==='duel') this.bridge(b)
    else this.kingdom(b)
    for(let i=0;i<2;i++) {
      const pt=map.cores[i],spawn=map.spawns[i],x=pt.x/2,y=pt.y/2
      const p=crests[i]
      medallion(b,x,y,49,[p[0],'#37394e',p[1],p[3]])
      medallion(b,spawn.x/2,spawn.y/2,22,[p[0],'#383f57',p[2],p[3]],true)
      b.glow(x,y,89,76,p[2]+'30')
      for(const t of map.towers[i])medallion(b,t.x/2,t.y/2,26,[p[0],'#30334a',p[1],p[2]])
    }
    for(const pt of map.relics)medallion(b,pt.x/2,pt.y/2,19,['#162d38','#274d50','#418e77','#6acf8b'],true)
  }
  lamp(x:number,y:number,blue=false) {this.lamps.push({x:x*2,y:y*2,blue})}
  bridge(b:Brush) {
    const r=random(611463)
    const c=b.c
    const begin=-PAD_X,end=1600+PAD_X
    // Atmospheric ravine. Vertical stone faces are built from stacked
    // uneven facets, slipping under the low cloud band.
    const sky=c.createLinearGradient(0,-200,0,540)
    sky.addColorStop(0,'#0a1635')
    sky.addColorStop(.38,'#2d5b83')
    sky.addColorStop(.67,'#10294c')
    sky.addColorStop(1,'#091329')
    c.fillStyle=sky
    c.fillRect(begin,-PAD_Y,end-begin,500+PAD_Y*2)
    for(let j=0;j<3;j++) {
      const y0=-120+88*j
      for(let x=begin-36;x<end+24;x+=11+pick(r,14)) {
        const y=Math.round(y0+Math.sin(x*.019)*23+Math.sin(x*.07)*8+r()*15)
        const w=12+pick(r,19)
        b.rect(x,y,w,210,ice[1])
        b.rect(x+1,y,w*.56,210,ice[2])
        b.rect(x+2,y,w*.28,156,ice[3])
        for(let i=0;i<6;i++) b.rect(x+pick(r,w),y,1,10+pick(r,128),ice[1+pick(r,4)])
        if(r()>.45)ornament(c,x+5,y,'spruce',pick(r,7),true,.8+pick(r,2)*.25)
        drift(b,r,x+5,y,11)
        for(let i=0;i<7;i++){
          const u=x+pick(r,w),h=6+pick(r,26)
          b.rect(u,y+4,2,h,'#5e9abf')
          b.rect(u,y+3,1,h*.78,'#b6d7e9')
        }
      }
      b.rect(begin,-PAD_Y,end-begin,y0+PAD_Y+190,j===2?'#1c34548c':'#244f7299')
    }
    for(let i=0;i<18;i++)b.glow(i*156-350,114+r()*17,210,68,'#59afd449')
    // Bridge footings and stone arches over the abyss.
    for(let x=begin-16;x<end;x+=160) {
      for(let j=-84;j<=84;j++) {
        const t=Math.min(1,Math.abs(j)/66)
        const height=t===1 ? 290 : Math.round(30+78*(1-Math.sqrt(1-t*t)))
        b.rect(x+j,351,1,height,ice[0])
        b.rect(x+j,351,1,height-8,ice[1])
        b.rect(x+j,351+height-15,1,4,ice[2])
      }
      for(let j=0;j<20;j++) {
        const u=x+59+pick(r,6)
        brick(b,u,355+j*11,37,12,ice,j)
        b.rect(u+23,355+j*11,14,11,'#16244292')
      }
      b.rect(x+50,384,50,236,'#1120418f')
      for(const side of [-1,1])for(let j=0;j<7;j++){
        const a=j*.18
        const u=x+Math.sin(a)*66*side,v=380+(1-Math.cos(a))*69
        b.line(u,v,u+Math.sin(a)*8*side,v-Math.cos(a)*9,ice[0])
      }
    }
    const voidFade=c.createLinearGradient(0,350,0,590)
    voidFade.addColorStop(0,'#0a163513')
    voidFade.addColorStop(1,'#0a172e')
    c.fillStyle=voidFade
    c.fillRect(begin,350,end-begin,370)
    b.rect(begin,137,end-begin,225,'#2a3d5a')
    for(let row=0;row<14;row++)
      for(let x=begin-16+(row%2)*12;x<end+16;x+=24)
        flagstone(b,x,146+16*row,pick(r,9),true)
    for(let j=0;j<94;j++) {
      const x=pick(r,1600),y=154+pick(r,182)
      if(j%4===0) b.glow(x,y,92,61,'#7cbbd824')
      for(let i=0;i<6;i++)b.rect(x+pick(r,16),y+pick(r,9),1+pick(r,4),1,'#a8d6ea50')
    }
    for(const y of [178,321]) {
      b.rect(0,y-2,1600,7,trimFrozen[0])
      b.rect(0,y-1,1600,5,trimFrozen[2])
      b.rect(0,y,1600,3,trimFrozen[1])
      for(let x=0;x<1600;x+=32) {
        b.bevel(x-5,y-3,11,9,trimFrozen[0],3)
        b.bevel(x-3,y-2,7,7,trimFrozen[2],2)
        b.bevel(x-2,y-1,5,5,trimFrozen[1])
      }
    }
    for(const y of [143,350]) {
      const top=y<200
      for(let x=begin;x<end;x+=18) {
        if(top) b.rect(x,y+3,18,16+pick(r,4),'#0e21372a')
        const n=1+Math.sin(x*.022+y)*.55
        drift(b,r,x,y+(top?12:-8),10+r()*10*n,false)
        if(r()>.55)drift(b,r,x,y+(top?22:-20)*n,5+r()*8,false)
        // Wind streaks thin out on the paved lane.
        for(let j=0;j<14;j++) {
          const u=x+pick(r,20),v=y+(top?1:-1)*(16+pick(r,22*n))
          b.rect(u,v,1+pick(r,6),1,'#9fcae44d')
        }
        if(x%4===0) b.glow(x,y+(top?7:-5),76,46,'#8ed7ff20')
      }
      for(let i=0;i<2;i++)for(let x=begin-16+i*9;x<end;x+=18)brick(b,x,y+i*7-4,18,8,ice,pick(r,9))
      for(let x=begin;x<end;x+=24) {
        brick(b,x,y-11,14,9,ice)
        drift(b,r,x+4,y-11,5)
        if(!top) {
          for(let j=0;j<7;j++) {
            const u=x+pick(r,19),h=4+pick(r,19)
            b.rect(u,y+8,2,h,'#5387af')
            b.rect(u,y+8,1,h*.55,'#96d4f2')
          }
        }
      }
      for(let x=0;x<=1600;x+=80) {
        if(x%160===0) {
          brick(b,x-11,y-14,23,15,granite)
          brick(b,x-12,y-18,25,6,ice)
          drift(b,r,x,y-18,6)
          this.lamp(x,y-16,x===800)
          if(x%320===0&&top&&x>0&&x<1600)banner(b,x-26,y+5,x<800?0:1)
        }else if(top)ornament(c,x,y+5,'gem',pick(r,5),true)
        else if(x%320===80)ornament(c,x,y+9,'column',pick(r,6),true)
      }
    }
    for(const x of [800,430,1170])medallion(b,x,250,x===800?62:33,trimFrozen,true)
    // Frost fractures only at the bridge margins. Keep the center clear for combat.
    for(let i=0;i<28;i++){
      const above=i%2===0
      let x=pick(r,1600),y=above?171:327
      for(let j=0;j<6;j++) {
        const u=x+pick(r,12)-7,v=y+(above?1:-1)*(2+pick(r,4))
        b.line(x,y,u,v,'#1c2a438c')
        b.line(x+1,y,u+1,v,'#6795b880')
        if(j===2)b.line(x,y,x+7,y+(above?10:-10),'#21385481')
        x=u;y=v
      }
    }
    for(const k of [1,-1]) {
      const base=k>0?0:1600
      const x0=base+k*24
      b.rect(x0-6,145,13,204,ice[0])
      for(let y=144;y<350;y+=11)brick(b,x0-7,y,14,11,ice)
      for(let x=0;x<PAD_X+32;x+=16)for(let y=100;y<=430;y+=24)
        ornament(c,base-x*k+k*6,y+pick(r,12),'spruce',pick(r,7),true)
      for(let y=160;y<342;y+=23) {
        drift(b,r,x0-k*9,y,11)
        if(r()>.45)ornament(c,x0-k*7,y,'gem',pick(r,6),true)
      }
      for(const y of [195,314]){
        banner(b,base+k*52,y,k===1?0:1)
        this.lamp(base+k*35,y,true)
      }
    }
  }


  kingdom(b:Brush) {
    const r=random(4151237)
    const c=b.c,map=MAPS.kingdom
    const grass=forestFloor()
    const extent=1800+PAD_X
    for(let y=-PAD_Y;y<1200+PAD_Y;y+=grass.height) {
      for(let x=-PAD_X;x<extent;x+=grass.width)c.drawImage(grass,x,y)
    }
    for(let i=0;i<320;i++){
      const x=pick(r,1800),y=pick(r,1200)
      b.glow(x,y,35+r()*95,32+r()*53,i%3?'#14333f57':'#567a3d43')
      if(i%3===0)for(let j=0;j<7;j++) {
        const u=x+pick(r,47),v=y+pick(r,23)
        b.bevel(u,v,9+pick(r,25),4+pick(r,10),'#34353249',2)
      }
    }
    for(let i=0;i<2660;i++) {
      const x=pick(r,1800),y=pick(r,1200)
      if(i<1270)weeds(b,r,x,y)
      else {
        b.bevel(x,y,3+pick(r,5),4,'#253334')
        b.rect(x+1,y,2,1,'#4d6456')
      }
    }
    // A shallow river winding through the two central objectives.
    for(let y=0;y<1200;y++) {
      const x=Math.round(900+Math.sin(y*.021)*17+Math.sin(y*.064)*6)
      const w=Math.round(49+9*Math.sin(y*.068)+3*Math.cos(y*.111))
      b.rect(x-w-5,y,2*w+10,1,'#182834')
      b.rect(x-w+1,y,w*2-2,1,'#2b5360')
      b.rect(x-w+5,y,w*2-9,1,'#285561')
      b.rect(x-w+12,y,w*2-23,1,'#184456')
      b.rect(x-w+23,y,w*2-40,1,'#17394b')
      if(y%3===0)b.rect(x-w+pick(r,w*2-14),y,2+pick(r,13),1,'#377988')
      if(y%5===0) {
        for(const i of [-1,1]) {
          const u=x+w*i+pick(r,10)-4
          b.bevel(u-4,y,10,6,moss[2])
          b.rect(u-1,y,5,1,moss[4])
          if(r()>.6) weeds(b,r,u,y)
        }
        if(Math.abs(y-375)>65&&Math.abs(y-825)>83&&[180,600,1020].every(v=>Math.abs(y-v)>66)) {
          this.water.push({x:(x-w+pick(r,w*2-18))*2,y:y*2,k:pick(r,100)})
        }
      }
    }
    for(let i=0;i<95;i++){
      const y=pick(r,1170),side=i%2?1:-1
      ornament(c,900+Math.sin(y*.021)*17+side*(51+pick(r,12)),y,'stone',pick(r,4),false,.8)
    }
    // Arcades, stairs and grey flagstones. Build a distance mask aligned
    // to the authoritative lane waypoints.
    const segments=map.lanes.flatMap(lane=>lane.slice(1).map((pt,i)=>{
      const x=lane[i].x/2,y=lane[i].y/2
      const dx=pt.x/2-x,dy=pt.y/2-y
      return {x,y,dx,dy,len:dx*dx+dy*dy}
    }))
    function road(x:number,y:number) {
      let d=Infinity
      for(const seg of segments) {
        const t=Math.max(0,Math.min(1,((x-seg.x)*seg.dx+(y-seg.y)*seg.dy)/seg.len))
        d=Math.min(d,(x-seg.x-t*seg.dx)**2+(y-seg.y-t*seg.dy)**2)
      }
      for(const u of [108,1692]) d=Math.min(d,Math.max(0,Math.hypot(x-u,y-600)-54)**2)
      return Math.sqrt(d)
    }
    for(let row=0;row<=75;row++) for(let x=12+12*(row%2);x<=1800;x+=24) {
      const y=row*16+4,d=road(x,y)
      if(d<58+r()*12)b.bevel(x-18,y-13,36,26,'#242d33',3)
    }
    for(let row=0;row<=75;row++) for(let x=12+12*(row%2);x<=1800;x+=24) {
      const y=row*16+4,d=road(x,y)
      if(d>45+r()*23)continue
      flagstone(b,x,y,pick(r,9),false)
      if(d>40||r()<.04) {
        for(let n=0;n<3;n++) {
          const u=x+pick(r,17)-8,v=y+pick(r,10)-4
          b.bevel(u,v,4+pick(r,7),5,moss[2+pick(r,2)])
          if(r()>.68)weeds(b,r,u,v)
        }
      }
    }
    for(const y of [180,600,1020]){
      medallion(b,900,y,45,trimFort,true)
      for(const side of [-1,1]) {
        for(let u=0;u<8;u++) brick(b,821+20*u,y+side*52,20,7,granite,u)
        for(const x of [820,980]) {
          brick(b,x-8,y+side*52-4,16,11)
          this.lamp(x,y+side*52)
        }
      }
      for(const x of [578,1222]) {
        medallion(b,x,y,22,['#2e3439','#414c4b','#6f7164','#958467'],true)
        for(const k of [-1,1]) {
          const v=y+k*78
          ornament(c,x,v,'column',pick(r,4))
          banner(b,x+(x<900?-18:18),v+4,x<900?0:1)
        }
      }
    }
    for(const pt of [...map.camps,map.boss!]) {
      const boss=pt===map.boss,x=pt.x/2,y=pt.y/2,s=boss?83:58
      b.ellipse(x,y,s+2,s*.78,'#142230')
      b.ellipse(x,y,s,s*.78-3,'#3f3937')
      b.ellipse(x,y,s-4,s*.78-7,'#292b35')
      b.ellipse(x,y,s-8,s*.78-10,boss?'#432d3d':'#3f393c')
      for(let j=0;j<45;j++) {
        const a=r()*tau,l=r()*(s-12)
        b.bevel(x+Math.sin(a)*l-6,y+Math.cos(a)*l*.68,6+pick(r,12),4+pick(r,7),'#1e203438',2)
      }
      medallion(b,x,y,s*.58,boss?['#281e32','#473041','#823e55','#e36956']:trimFort,true)
      for(let j=0;j<12;j++) {
        const a=tau*j/12,u=x+Math.cos(a)*s,v=y+Math.sin(a)*s*.74
        if(j===3||j===6||j===0)continue
        if(j===9||j===10||j===8)ornament(c,u,v,boss?'gem':'column',pick(r,6))
        else ornament(c,u,v,'stone',pick(r,6),false,.78)
      }
      this.lamp(x-s*.75,y+5,boss)
      this.lamp(x+s*.75,y+5,boss)
    }
    // Collision islands are filled with close-packed firs and lichen-covered rocks.
    for(const wall of map.walls) {
      const x=wall.x/2,y=wall.y/2,w=wall.r/2
      b.ellipse(x+6,y+5,w+5,w,'#09182360')
      b.ellipse(x,y,w,w,'#102529')
      b.ellipse(x,y,w-3,w-2,'#142e34')
      for(let j=0;j<23;j++){
        const a=tau*j/23,u=x+Math.sin(a)*w,v=y+Math.cos(a)*w
        weeds(b,r,u,v)
      }
      for(let v=-w+10;v<w;v+=11) {
        for(let u=-w+9+pick(r,16);u<w;u+=14+pick(r,9)){
          if(u*u+v*v>(w-3)**2)continue
          const n=pick(r,10)
          const id=v>w*.72?n<3?'column':'stone':n<8?'spruce':n===8?'column':'stone'
          ornament(c,x+u,y+v+pick(r,8),id,pick(r,7),false,.8+pick(r,3)*.15)
        }
      }
      for(let j=0;j<22;j++) {
        const a=tau*j/22,u=x+Math.sin(a)*w,v=y+Math.cos(a)*w
        if(j%3===0)ornament(c,u,v,'stone',pick(r,5),false,.75)
        weeds(b,r,u-3,v+3)
      }
    }
    for(let i=0;i<2;i++) {
      const team=i,side=i? -1:1,start=i?1800:0
      for(const k of [-1,1]) {
        for(let j=0;j<7;j++) {
          const x=start+(37+j*18)*side,y=600+k*121
          brick(b,x-9,y,18,10,granite,j)
          brick(b,x-9,y-8,18,9,granite,j+1)
          if(j%2===0)brick(b,x-6,y-15,12,9,granite,j)
        }
        const x=start+143*side,y=600+k*121
        this.lamp(x,y-10)
        banner(b,start+82*side,y-5,team)
        for(let j=0;j<3;j++) {
          const u=start+(88+j*87)*side,v=600+k*(225+j*56)
          ornament(c,u,v,'column',j+1)
          if(j!==2) this.lamp(u+side*14,v)
        }
      }
      for(const pt of map.towers[team]) {
        for(const k of [-1,1]){
          banner(b,pt.x/2-40*side,pt.y/2+k*53,team)
        }
      }
    }
    // Outer tree line and the broken parapet delineate playable bounds.
    for(let y=-PAD_Y;y<1200+PAD_Y;y+=23) {
      for(let x=-PAD_X;x<extent;x+=24) {
        if(x>16&&x<1784&&y>20&&y<1240) continue
        ornament(c,x+pick(r,9),y+pick(r,12),'spruce',pick(r,7),false,1+pick(r,4)*.1)
      }
    }
    for(let i=0;i<2;i++){
      const u=i?1770:15,v=i?1172:18
      for(let x=15;x<=1770;x+=15) {
        brick(b,x,v,15,10,granite,pick(r,8))
        if(x%3===0)weeds(b,r,x+4,v+pick(r,8))
        if(x%90===0)ornament(c,x,v+2,'column',pick(r,6))
        if(x%180===0)this.lamp(x+18,v)
      }
      for(let y=18;y<1180;y+=12) {
        brick(b,u,y,15,12,granite,pick(r,7))
        if(y%5===0)weeds(b,r,u,y+4)
        if(y%120===18)ornament(c,u+7,y+2,'column',pick(r,6))
      }
    }
    // Diagonal pools of late afternoon light follow breaks in the canopy.
    // The soft light is part of the cached image, below all units and effects.
    for(const [x,y] of [[389,155],[1518,1094],[645,730],[230,920],[1190,477],[961,765],[1650,300]]){
      c.save()
      c.translate(x,y)
      c.rotate(.45)
      b.glow(0,0,50,215,'#ffa8581a')
      b.glow(-8,0,8,206,'#ffd49112')
      b.glow(13,3,11,117,'#ffc56510')
      c.restore()
    }
  }
}

