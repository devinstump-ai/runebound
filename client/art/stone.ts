import { blit, light, midnight, random, tile } from './pixel.ts'
import type { Brush, Ctx } from './pixel.ts'
import { crests } from './actors.ts'

export const granite=['#131a2b','#21283d','#374059','#505c73','#738294','#a1b6c0']
const gold=['#50302b','#925824','#be813c','#f0b547','#ffe494']
export const ice=['#18253e','#203656','#335073','#48749a','#719abe','#aed7f4']

// Dressed stones with a lit top face, bevels, fissures and lichen.
export function brick(b:Brush,x:number,y:number,w:number,h:number,p=granite,n=1) {
  b.rect(x,y,w,h,p[0])
  b.bevel(x+1,y,w-2,h-1,p[2],1)
  b.rect(x+1,y+1,w-3,h-4,p[3])
  b.rect(x+2,y,w-4,1,p[4])
  b.rect(x+2,y,Math.max(1,w/3),1,p[5])
  b.rect(x+1,y+1,1,h-4,p[4])
  b.rect(x+w-2,y+2,1,h-3,p[1])
  if(n%3===0 && w>8) {
    b.rect(x+2,y+h-3,3,1,p[2])
    b.dot(x+4,y+h-4,p[2])
    b.rect(x+w-5,y+3,2,1,p[4])
  }
  if(n%4===0 && w>9) {
    b.dot(x+w-6,y,p[1])
    b.line(x+w-5,y+1,x+w-6,y+h/2,p[2])
    b.dot(x+w-6,y+h/2+1,p[4])
  }
}

function ledge(b:Brush,half:number,y:number,h:number,metal=false,p=granite) {
  const colors=metal?gold:p
  b.bevel(-half,y,half*2+1,h+1,midnight,2)
  b.bevel(-half+1,y,half*2-1,h,colors[1],1)
  b.rect(-half+2,y+1,half*2-4,h-2,colors[2])
  b.rect(-half+2,y+1,half*2-5,2,colors[3])
  b.rect(-half+4,y,half*2-8,1,colors[4])
  b.rect(-half+4,y+1,Math.floor(half*.78),1,colors[4])
  b.rect(half-6,y+2,4,h-2,colors[1])
}

function heart(b:Brush,team:number) {
  const [d,c,f,l,e]=crests[team]
  const p={X:midnight,d,c,f,l,e,n:gold[1],y:gold[2],g:gold[3],h:gold[4]}
  b.stamp(-12,-16,[
    '............l............',
    '...........lel...........',
    '..........leelf..........',
    '.........leeelff.........',
    '........leelelffc........',
    '.......lelleelfffc.......',
    '......lellleellffcc......',
    '.....lelllleellffccc.....',
    '....lellffleellffcccc....',
    '...lelllffleellffccccc...',
    '..lellffffleellffcccccd..',
    '.lelllffffleellfffcccccd.',
    'leellffffllleellfffffcccc',
    '.leeeellllleeeelllfffccd.',
    '..lleeeeelleeeeellffccd..',
    '...fllleeeeelleeelffcd...',
    '...cllffleeeeeellffccd...',
    '....cfffllellellffccd....',
    '.....cffflleellffccd.....',
    '.....ccfclleellffccd.....',
    '......cccfleelfcccd......',
    '.......ccfleelfccd.......',
    '.......dccleelfcdd.......',
    '........dcflelfcd........',
    '.........dcflfcd.........',
    '.........dccfcdd.........',
    '..........dcfcd..........',
    '...........dfd...........',
    '............c............'
  ],p)
  // Angular sigil cut into the heart.
  b.line(-5,-1,0,-8,d)
  b.line(0,-8,5,-1,d)
  b.line(5,-1,0,6,d)
  b.line(0,6,-5,-1,d)
  b.rect(0,-8,1,15,d)
  b.line(0,-1,3,-4,d)
}

function keep(b:Brush,team:number,isCore:boolean) {
  const [d,c,f,l,e]=crests[team]
  const p={X:midnight,x:granite[1],b:granite[2],s:granite[3],a:granite[4],w:granite[5],n:gold[1],y:gold[2],g:gold[3],h:gold[4],d,c,f,l,e}
  if(isCore) {
    b.ellipse(0,-4,34,11,midnight)
    b.ellipse(0,-7,34,11,p.b)
    b.ellipse(0,-8,33,10,p.a)
    b.ellipse(0,-9,31,9,p.s)
    b.ellipse(0,-10,29,8,d)
    b.ellipse(0,-10,25,7,f)
    b.ellipse(0,-10,24,6,c)
    ledge(b,25,-8,6)
    ledge(b,21,-12,5,true)
    ledge(b,20,-18,6)
    ledge(b,16,-20,4,true)
    b.ellipse(0,-21,16,4,p.x)
    b.ellipse(0,-21,13,3,f)
    b.ellipse(0,-21,10,2,l)
    function side() {
      b.stamp(-30,-51,[
        '......X......','.....XhX.....','.....XgX.....','....XhgX.....','....XgyX.....','...XgyngX....',
        '...XwsybX....','...XwasbX....','..XhwssbxX...','..XawssbxX...','..XawssbxX...','..XawsbxxX...',
        '..XawssbxX...','..XawsbxxX...','..XagfcbxX...','..XagfcbxX...','.XghglfygX...','.XwyglfygX...',
        '.XasglcybxX..','.XasglfcbxX..','.XasglfcbxX..','.XasglfcbxX..','.XasglfcbxX..','.XasglfcbxX..',
        '.XasglfcbxX..','.XasglfcbxX..','.XayggyybxX..','XgyyaaasnyyX.','XhgssssbbnyX.','XyygyyyyggnX.'
      ],p)
      for(let i=0;i<3;i++) brick(b,-29,-22+i*6,12,7,granite,i)
      b.stamp(-28,-21,[
        'XhgghhggnX','XyffffccnX','XgffffccnX','XgfflfccnX','XgflelfcnX','XgfflfccnX','XgffffccnX',
        'XgffcfccnX','XgffcfccnX','XgffcfccnX','XgffcfccnX','XyccdcccnX','.XyydccnX.','..XgyynX..','....XX....'
      ],p)
    }
    side();b.mirror(0,side)
    b.stamp(-7,-18,[
      'XgygggggggggygX','.XynfflllfcnyX.','..XgfflelccgX..','..XgfleeelcgX..','..XgfflelccgX..',
      '..XgfccccccgX..','..XgfcddcccgX..','..XgfcdfdccgX..','..XgfdfffdcgX..','..XgfcdfdccgX..',
      '..XgfcddcccgX..','..XgfcddcccgX..','...XggcccyyX...','.....XyyyX.....','.......X.......'
    ],p)
    return
  }
  ledge(b,22,-5,8)
  ledge(b,20,-10,6)
  for(let i=0;i<5;i++) {
    const y=-15-i*6, margin=16-(i>>1)
    const offset=i%2?5:10
    brick(b,-margin,y,offset,7,granite,i)
    brick(b,-margin+offset,y,11,7,granite,i+1)
    brick(b,-margin+offset+11,y,margin*2-11-offset,7,granite,i+2)
    b.rect(margin-6,y,6,6,'#11142e6e')
    b.rect(-margin,y,2,6,p.b)
  }
  ledge(b,16,-15,5,true)
  ledge(b,17,-34,5,true)
  ledge(b,19,-39,6)
  b.ellipse(0,-39,18,4,p.a)
  b.ellipse(0,-40,16,3,p.x)
  b.ellipse(0,-40,13,2,f)
  b.stamp(-7,-32,[
    'XhgggggggggggyX','XgggyyyyyynnygX','.XgfllllffccyX.','.XgfllffffccyX.',
    '.XgflffffcccyX.','.XgfllffffccyX.','.XgflffeffccyX.','.XgffflelcccyX.','.XgffleeelccyX.',
    '.XgffflelcccyX.','.XgfcffefcccyX.','.XgfccffccccyX.','.XgfcffcccccyX.','.XgfccfcccccyX.',
    '.XgfccfcccdcyX.','.XgfccfcccdcyX.','.XgfccfcccdcyX.','.XgfccfcccdcyX.',
    '..XgfccfcccyX..','...XgfccccyX...','....XgycyyX....','.....XgyyX.....','.......X.......'
  ],p)
  function turret() {
    brick(b,-19,-46,9,8)
    b.stamp(-19,-57,['....X....','...XhX...','...XgX...','..XggX...','..XgyyX..','..XgynX..','.XgyynyX.',
      '.XgynnnyX','.XghggyyX','XwassaabX','XassbssbX','XagyyyynX','XhghggyyX'],p)
    b.bevel(-17,-45,5,7,midnight)
    b.rect(-16,-44,3,4,f)
    b.rect(-16,-44,1,4,l)
  }
  turret();b.mirror(0,turret)
}

export function structure(ctx:Ctx,x:number,y:number,team:number,isCore:boolean,t:number,attack=0) {
  const [, ,f,l,e]=crests[team]
  const base=tile('base'+team+isCore,80,80,40,66,b=>keep(b,team,isCore))
  const crystal=tile('gem'+team,30,36,15,18,b=>heart(b,team))
  const cy=y-(isCore?83:99)+Math.round(Math.sin(t*.002+x)*4)
  const s=isCore?2:1.14
  const flash=attack>0?1.36:1
  blit(ctx,base,x,y,2)
  light(ctx,x,cy,s*51*flash,f+'60')
  blit(ctx,crystal,x,cy,s)
  light(ctx,x,cy,s*22*flash,l+'61')
  ctx.fillStyle=e
  for(let i=0;i<7;i++) {
    const phase=((i*9+t*.015)%48)/48
    const px=x+Math.cos(i*17+phase*1.5)*s*14,py=cy+(13-phase*36)*s
    ctx.fillRect(Math.round(px),Math.round(py),2,2)
  }
}

export function relic(ctx:Ctx,x:number,y:number,t:number) {
  const tex=tile('relic',26,32,13,28,b=>{
    b.stamp(-8,-21,[
      '........a........','.......aea.......','......aefea......','.....afefeaa.....',
      '....afcfefcfa....','...afcceeeccfa...','..afcfceeecfcfa..','.afcfceeeeecfcfa.',
      'afccceeeeeeecccfa','.afcfceeeeecfcfa.','..afcfceeecfcfa..','...afcceeeccfa...',
      '....afcfefcfa....','.....afefeaa.....','......aefea......','.......aea.......','........a........'
    ],{a:'#a6ffb3',e:'#fffde1',f:'#51fb98',c:'#08a883'})
  })
  const cy=y+Math.sin(t*.003)*4
  light(ctx,x,cy-23,55,'#70ff9f80')
  blit(ctx,tex,x,cy,2)
}

export function brazier(ctx:Ctx,x:number,y:number,now:number,blue=false) {
  const frame=Math.floor((now+x*7+y*4)/95)%6
  const tex=tile('fire'+blue+frame,20,32,10,30,b=>{
    const rng=random(frame*74797)
    const colors=blue?['#0b50d6','#1f9cff','#4ff9ff','#e0fff8']:['#a92f26','#ff6215','#ffbb2e','#fff3a2']
    b.bevel(-3,-13,7,14,midnight)
    b.rect(-2,-10,5,9,granite[2])
    b.rect(-2,-10,1,8,granite[4])
    ledge(b,5,-3,4)
    ledge(b,6,-14,5,true)
    b.bevel(-6,-11,13,3,midnight)
    for(let n=0;n<4;n++) {
      const color=colors[n]
      for(let i=-4+n;i<=4-n;i++) {
        const h=2+Math.floor((4-n)*(rng()*2+1.3))-Math.abs(i)
        b.rect(i,-13-h,1,h,color)
        if(n<2&&rng()>.65)b.dot(i,-14-h-rng()*3,color)
      }
    }
  })
  blit(ctx,tex,x,y,2)
  light(ctx,x,y-35,105+8*Math.sin(now*.008+x),blue?'#39c5fe64':'#ff8a226c')
  light(ctx,x,y-35,32+Math.sin(now*.005+x)*5,blue?'#aaffff97':'#ffdf686c')
}

export function ruin(b:Brush,x:number,y:number,snow=false,seed=1) {
  const p=snow?ice:granite
  const rng=random(seed*674)
  const count=2+Math.floor(rng()*3)
  b.ellipse(x+8,y+1,17,5,'#0711228c')
  for(let i=0;i<count;i++) {
    const u=x-10+i%2,y0=y-6*(i+1)
    brick(b,u,y0,19,7,p,i)
    b.rect(u+13,y0,5,6,'#15172860')
    if(i%2===0)b.rect(u+6,y0,1,6,p[1])
  }
  brick(b,x-12,y-count*6-5,24,6,p,4)
  for(let i=0;i<24;i++) {
    const u=x-10+rng()*18,v=y-count*6-6+rng()*3
    b.bevel(u,v,4+rng()*4,3,snow?'#dfedff':rng()>.5?'#4d7555':'#39533d')
    if(i%4===0)b.line(u+1,v,u+1,v+rng()*12,snow?'#89cce2':'#3e5f40')
  }
}

