import { blit, light, midnight, tile } from './pixel.ts'
import type { Brush, Ctx, Ink } from './pixel.ts'
import type { HeroId } from '../../shared/types.ts'

// Three cloth values, a highlight, an accent and a spell aura per order.
export const regalia:Record<HeroId,string[]> = {
  vanguard: ['#25264f','#3354a1','#4c91df','#afedff','#ffcf61','#68ddff'],
  berserker:['#531629','#a52b2a','#e85826','#ffad46','#ffe195','#ff633b'],
  ranger:   ['#10363e','#126052','#3d9764','#a8eb81','#fcce71','#65ff9e'],
  arcanist: ['#382060','#6437b0','#9a62ec','#ed95ff','#ffe891','#df70ff'],
  shade:    ['#261836','#55244d','#a0336d','#fa62a5','#d0d1f7','#ff5c99'],
  warden:   ['#234657','#197a86','#51cfc5','#d5fff1','#ffd56b','#68ffda']
}
export const crests = [
  ['#12264e','#175e99','#20b4ec','#92faff','#e3ffff'],
  ['#411432','#a02443','#f64447','#ff9a78','#fff6b6']
]
function inkFor(id:HeroId):Ink {
  const [d,c,f,l,g,e] = regalia[id]
  return {d,c,f,l,g,e,'X':midnight,'x':'#232239',b:'#40435f',s:'#627097',a:'#99b1cc',
    h:'#e4f4ff',w:'#fffce4',n:'#724327',y:'#cf892b',r:'#ad5843',t:'#fc9b69',p:'#ffd899'}
}

// Original indexed art, with one pixel representing two world units.
const helms:Record<HeroId,string[]> = {
  vanguard:[
    '...XXX...XXXX....',
    '..XgXX..XglX.....',
    '..XyggXXygX......',
    '...XyagegX...XX..',
    '..XXahagaaXXygX..',
    '.XhhasaganaagyX..',
    '.XasbssgsassnX...',
    'XssXhhhhgggsX....',
    'XbxXXXXXXXXXX....',
    'XbbXXleXXleXX....',
    '.XssbXXgXXbX.....',
    '.XbssngggybX.....',
    '..XXbXnyXbX......',
    '....XXXXXX.......'
  ],
  berserker:[
    '......XX..XX.....',
    '....XXlfXXfX.....',
    'X..XclflfffcX..X.',
    'XhXXffffffffXXhX.',
    'XpgXfflffcfcXggX.',
    '.XtycfcfcftnygX..',
    '..XcccpcttpncX...',
    '..XccrXtttXXcX...',
    '..XdttXglrglX....',
    '...XccttpptrX....',
    '...XdfcXrnXcX....',
    '....XcfclfcX.....',
    '.....XdccXcX.....',
    '......XX..X......'
  ],
  ranger:[
    '.......XXXXX.....',
    '....XXXflflfX....',
    '....XflffffcfX...',
    '...XlfffcffcfX...',
    '.XXfcffcfllfffX..',
    '.XflfcfflynnlffX.',
    '..XfccfgnXXXXyfX.',
    'XhhXcfyXbtttXXyX.',
    '.XagXcXxleeXleXX.',
    '..XggfXxrtptXcX..',
    '..XdcdXccflfgX...',
    '...XXdyfcfccX....',
    '.....XgcccdX.....',
    '......XXXXX......'
  ],
  arcanist:[
    '...XXXX..........',
    '..XclflXXXX......',
    '.XccXXlfffX......',
    '.XdX..XfcfcX.....',
    '..X..XfcfcfcX....',
    '....XffffccfcX...',
    '...XcygggeggyX...',
    '..XgycccgfcfcfX..',
    'XXcfflfffflfffXXX',
    'XffccddXXXXxcccfX',
    '.XXdhXdleXXweXddX',
    '...XaaXxxxxxXhsX.',
    '...XhsaggggyXahX.',
    '....XaXccccXhX...'
  ],
  shade:[
    '........XXX......',
    '..XXX.XXlfcX.....',
    '...XfXlfcccXX....',
    '...XXcdccdccfX...',
    '..XbbxdcdddcflX..',
    '..XsbxxddddcccfX.',
    '..XbbxxdcccggfcX.',
    '..XbxxccgyXxxgcX.',
    '.XbddcgXXXXXXfcX.',
    '.XcdcfXXelXXleX..',
    '..XdcXXccfflfX...',
    '...XddyfccfcX....',
    '....XddcfdcX.....',
    '......XXXXX......'
  ],
  warden:[
    'X...X...X......X.',
    'XgX.XgXXgX...XgX.',
    '.XygXggygX.XXyX..',
    'X..XyyhhagygyX.X.',
    'XgXXhhaahhhhhXgX.',
    '.XgaasahghaaagX..',
    '..XhassgygaahX...',
    '..XhasgXxxgaahX..',
    '..XhaXleXXelXhX..',
    '..XaaXtpptprXaX..',
    '..XssXrrptrXaaX..',
    '...XaggccfggsX...',
    '...XhsXcegXahX...',
    '....XX.XXX.XX....'
  ]
}

const bodies = [
  '...XXggggyggXX...',
  '..XasffllffsshX..',
  '.XhhascffcsaashX.',
  'XhsaassyggssaaasX',
  'XsbbsbsyeghasasbX',
  'XgyyXbbgyssbXyygX',
  '.XXXbssggasbbXXX.',
  '...XcbsagbsdcX...',
  '...XxynnngyyxX...',
  '..XcffcdgccffcX..',
  '..XlfcdXydccfcX..',
  '.XgcdXX.XddccygX.',
  '.XddX....XXXddX..',
  '..XX........XX...'
]
const robes = [
  '...XXggggyggXX...',
  '..XcfllfflfcffX..',
  '.XlfccffffcgffcX.',
  'XffccdyggygccfcfX',
  'XgyycccyegcccyygX',
  'XddXccdygydccXddX',
  '.XXXdcccgdccdXXX.',
  '...XdccdgcdddX...',
  '...XxyyyggyyxX...',
  '..XccffygcfcccX..',
  '.XffcfcyyccfcccX.',
  '.XfcccydgdcfcffX.',
  'XgcccyddyddcccggX',
  'XcyyydXXdXdygyccX',
  '.XXddXX..XXddXXX.',
  '...XX......XX....'
]
const weapons:Record<HeroId,string[]> = {
  vanguard:['....X....','...XhX...','...XhaX..','..XhhaX..','..XhasaX.','..XhassX.','..XhasbX.','..XhasbX.','..XhasbX.','..XhasbX.','..XhasbX.','..XhasbX.','X.XhasbXX','XgXgylXgX','XygglggyX','.XXygyXX.','...XnX...','...XnX...','...XyX...','...XnX...','...XgX...','....X....'],
  berserker:['.........X....','........XhX...','....XX.XhahX..','...XagXhhsahX.','..XasgXhhsshX.','.XhsggygncshhX','XhsaagyynccshX','XhassgnnnysshX','XhssXgyXXashhX','XhaX.XnX.XhhX.','.XX..XyX..XhX.','.....XnX...X..','.....XnX......','.....XyX......','.....XnX......','.....XyX......','.....XnX......','.....XyX......','.....XnX......','.....XgX......','......X.......'],
  ranger:['...X........','..XgX.......','..XnyX......','..XaXyX.....','..XaXngX....','..XaXXyX....','..XaXXgyX...','..XaX.XyX...','..XaX.XngXX.','..XaX.XggXhX','..Xynnnygyha','..XaX.XggXhX','..XaX.XngXX.','..XaX.XyX...','..XaXXgyX...','..XaXXyX....','..XaXngX....','..XaXyX.....','..XnyX......','..XgX.......','...X........'],
  arcanist:['....l....','...ewl...','X..lwe..X','Xg.llc.gX','Xgy.c.ygX','.XgggggX.','..XyyyX..','...XgX...','...XnX...','...XnX...','...XyX...','...XnX...','...XnX...','...XgX...','...XnX...','...XnX...','...XyX...','...XnX...','...XnX...','...XyX...','...XnX...','...XgX...','....X....'],
  shade:['.....X.','....XhX','....XhX','...XhaX','..XhasX','..XhalX','.XhalX.','.XhlX..','XXllX.X','XgggygX','.XXyXX.','..XnX..','..XyX..','..XnX..','..XgX..','...X...'],
  warden:['...X....','..XgX...','..XgX...','XXgegXX.','XgewggX.','XXgegXX.','..XgX...','..XyX...','..XnX...','..XnX...','..XyX...','..XnX...','..XnX...','..XgX...','..XnX...','..XnX...','..XyX...','..XnX...','..XnX...','..XyX...','..XnX...','..XgX...','...X....']
}

function body(b:Brush,id:HeroId,step:number,up:boolean,side:boolean) {
  const p=inkFor(id)
  const robe=id==='warden'||id==='arcanist'
  if(id==='berserker') Object.assign(p,{h:'#ffe89e',a:'#fba35d',s:'#bd633c',b:'#6b3834'})
  if(id==='ranger'||id==='shade') Object.assign(p,{h:p.l,a:p.f,s:p.c,b:p.d})
  const bob=step===1||step===3 ? 1 : 0
  // Boots and swinging tabard. Left and right feet follow opposite phases.
  for (const i of [-1,1]) {
    const off=i*(step===1 ? 1 : step===3 ? -1 : 0)
    const x=3*i-2+(side?off*2:0), y=-7-Math.max(0,off*2)
    b.bevel(x,y,6,7,midnight)
    b.rect(x+1,y+1,4,4,p.b)
    b.rect(x+1,y+1,3,1,p.s)
    b.rect(x+2,y+5,3,1,p.a)
    if(robe) b.rect(x,y,5,3,p.d)
  }
  b.c.translate(0,-bob)
  if(id==='shade'||id==='ranger') {
    b.line(-4,-17,-14,-11+step,midnight,3)
    b.line(-4,-17,-14,-11+step,p.f,2)
    b.line(-14,-11+step,-17,-12+step,p.l)
  }
  b.stamp(-8,-19,robe?robes:bodies,p)
  if(up)b.stamp(-6,-16,[
    '.XgggggggggX.','XflffcfcffcfX','XffcfcgcfcffX','XfcccgfgccfcX','XfcfgclcgfccX',
    'XfcfcgfgcfccX','XfcfccgccfccX','XfccfcccfcccX','XgfcfcccfccgX','XdygcccfcgydX',
    '.XddygcgydcX.','...XXdydXX...'
  ],p)
  const head=helms[id]
  b.stamp(side? -7:-8,-17-head.length+2,head,p)
  if(up) {
    if(id==='vanguard') b.stamp(-6,-26,[
      '..ahhahhas...','.ahasaaaaas..','ahasasssassa.','hhasasbbsssa.',
      'aaasassbsssa.','yyyyyggyyyyy.','bssbbbbbbbsb.','abbsssssssbb.',
      '.aaassssssa..','..bbbbsbbb...','....xxxxx....'
    ],p)
    else if(id==='warden'||id==='berserker'){
      const hair=id==='warden'?{...p,f:p.a,l:p.h,c:p.s,d:p.b}:p
      b.stamp(-6,-25,[
        '..flflfflf...','.lflflffflf..','flflflffcffcf','flffcffcffcfc',
        'cfccfcfccffcc','fcffccfcccfcf','ffccfcccfcfcf','fcfcfcfcccfcc',
        '.ccfcccfcfcc.','.XcdccccdcX..','..XddccdXX...','.....XX......'
      ],hair)
    }else if(id==='arcanist') {
      b.stamp(-5,-19,['ddcccccdcd','dcdcdccddd','XacdcdfcsX','XaccdcdcXs','saaccdcXah','XhaXccXhhX','.XsXXXXsX.'],p)
    }else{
      b.stamp(-6,-26,[
        '...ffcfcf....','..flffffcf...','.flfffffccfc.','flffffccfcfcc',
        'lffccffccfcfc','ffcffcccccffc','fcffccccccfcc','fcfcccdcccfcc',
        'cfcccdcddcccc','.ccdccccdccd.','..dcdccdcdd..','....XdcdX....','.....XXX.....'
      ],p)
    }
    if(id==='ranger'){
      b.stamp(-6,-18,['..........gg','.........hhf','........ggf.','.......ynf..','......ngf...','.....nyf....','....nyf.....','...nyf......','..nyf.......','.nyf........','..X.........'],p)
    }
  }
  if(!up) {
    if(id==='vanguard') b.stamp(-11,-15,[
      '....ggg....','..ggghggg..','.ghssffyyg.','XghscfccygX','XgaccfcccgX','XyacgggccyX','XgaccfcccgX',
      '.XgscfccyX.','.XyscfccyX.','..XycccyX..','...XygyX...','....XgX....','.....X.....'],p)
    if(id==='shade') b.stamp(-13,-14,weapons.shade,p,true)
  }
}

export function drawHero(c:Ctx,id:HeroId,x:number,y:number,scale=3,angle=0.3,now=0,moving=false,attack=0) {
  const up=Math.sin(angle)<-.55, flip=Math.cos(angle)<0, side=Math.abs(Math.cos(angle))>.65
  // Mirror into [-pi/2, pi/2] without a discontinuity as aim crosses west.
  const a=Math.atan2(Math.sin(angle),Math.abs(Math.cos(angle)))
  const step=moving?(now/95|0)%4 :0
  const hit= Math.sin(attack*Math.PI)
  const bob=!moving && (now/610|0)%2 ? scale:0
  const tex=tile(`${id}.${step}.${+up}.${+side}`,40,36,19,34,b=>body(b,id,step,up,side))
  const bow=id==='ranger', rod=id==='arcanist'||id==='warden'
  function weapon() {
    const grip=bow?10:rod?14:id==='shade'?12:17
    const u=tile(id+'.weapon',24,30,11,20,b=>{
      b.stamp(-Math.floor(weapons[id][0].length/2),-grip,weapons[id],inkFor(id))
    })
    c.save()
    c.translate(Math.round(x),Math.round(y-scale*12+bob))
    c.scale(flip?-scale:scale,scale)
    const reach=9+(bow?-3:6)*hit
    const handX=Math.round(Math.max(up?8:5,Math.cos(a)*reach)),handY=Math.round(Math.sin(a)*reach*.7)
    c.translate(handX,handY)
    const tilt=bow?a : rod ? .17+hit*.92+a*.32 : a*.78+.48+hit*1.75
    c.rotate(Math.round(tilt*12/Math.PI)*Math.PI/12)
    blit(c,u,0,0)
    c.restore()
    const fist=tile('glove',8,8,4,4,b=>b.stamp(-2,-2,['.XXX.','XhaaX','XassX','XbbxX','.XXX.'],inkFor('vanguard')))
    blit(c,fist,x+(flip?-1:1)*handX*scale,y+(handY-12)*scale+bob,scale)
  }
  if(up) weapon()
  blit(c,tex,x,y+bob,scale,flip)
  if(!up) weapon()
}


function militia(b:Brush,team:number,variant:string,step:number,up:boolean,attack:boolean) {
  const [d,c,f,l,e]=crests[team]
  const p:Ink={...inkFor('vanguard'),d,c,f,l,e}
  const caster=variant==='caster', engine=variant==='siege'
  const walk=step===1?1:step===3?-1:0
  if(engine) {
    // Ironclad ram with separate crank wheels.
    b.stamp(-11,-17,[
      '....XXX............',
      '....XhlXXX.........',
      '..XXglccggXXX......',
      '.XhaXfdddddccXXX...',
      '.XasXfXXyXXyXyyX...',
      '.XaggycngcngnndX.XX',
      '.XabbbffllffbbbXXhX',
      '.XssbXccccccXbsahhX',
      '.XabXXfgllggfXbsshX',
      'XassssssssssssaasbX',
      'XxbbXnnnynyynnnbXX.',
      '.XyynyynyngnynnX...',
      '..XXXXXXXXXXXXX....'],p)
    for (const x of [-7,4]) {
      b.ellipse(x,-4,4,4,midnight)
      b.ellipse(x,-4,3,3,'#82532c')
      b.line(x-2,-4+walk,x+2,-4-walk,'#e5b952')
      b.line(x+walk,-2,x-walk,-6,'#be873f')
      b.dot(x,-4,'#eae3bd')
    }
    return
  }
  for (const side of [-1,1]) {
    b.rect(side*2-2,-5-walk*side,4,5,p.X)
    b.rect(side*2-1,-4-walk*side,2,3,p.b)
  }
  b.c.translate(0,-Math.abs(walk))
  b.stamp(-6,-12,[
    '...XcececX...',
    '..XgcflfcgX..',
    '.XsscgggcssX.',
    'XbsXccgccXbbX',
    '.XXdccyccdXX.',
    '..XyyygyyyX..',
    '..XfffcfffX..',
    '.XgcfcdcfcgX.',
    '.XXXXXXXXXXX.'
  ],p)
  b.stamp(-6,-20,caster?[
    '.....XXX.....','....XfllX....','...XcffcfX...','..XcfccccfX..',
    '..XccgyyggX..','.XccgXxxXgyX.','XfdcXXeeXeeX.','XddcXxxxxxX..','.XXdXgbbbgX..','...XgclccX...'
  ]:[
    '......XX.....','...XXffXXX...','..XXfaccfaX..','.XhhaafcaahX.','XhassafcssaX.',
    'XsbssbccccsX.','XbaaaaaaahaX.','XssXXllXllX..','.XbbXbXbXXXX.','..XXXXXXXX...'
  ],p)
  if(up) {
    b.bevel(-5,-16,10,7,caster?c:p.b,2)
    b.rect(-4,-13,8,1,caster?f:p.s)
    b.rect(-3,-11,5,1,d)
  }
  b.c.translate(attack?3:0,0)
  if(caster) {
    b.rect(6,-16,3,14,midnight)
    b.rect(7,-15,1,12,p.y)
    b.stamp(4,-20,['...e...','..ehf..','.XclcX.','.XgggX.','..XyX..'],p)
  } else {
    b.stamp(4,attack?-10:-14,attack?
      ['XgX.......','yggaaaahX.','XgXbsssaaX','XgX.XXXXX.']:
      ['.....XX.','....XhX.','...XhaX.','..XhaX..','X.XasX..','XgyyX...','.XgggX..','XnyXX...'],p)
    b.stamp(-8,-10,['.XggggX.','XglffcgX','XgfgfcgX','XgffccgX','.XgccgX.','..XggX..'],p)
  }
}

function wolf(b:Brush,step:number,attack:boolean) {
  const p=inkFor('berserker')
  for (let i=0;i<4;i++) {
    const x=i%2?5:-6
    const j=(step+i)%4
    const l=j===1?-2:j===3?2:0
    b.line(x,-6,x+l,-3,midnight,3)
    b.rect(x+l,-3,4,3,midnight)
    b.rect(x+l+1,-3,2,2,p.s)
  }
  b.c.translate(0,step%2)
  b.stamp(-17,-17,[
    '................XX......',
    '..............XXaaXXXX..',
    'XX..........XXahssbbssX.',
    'XbX........XasassbsbsbX.',
    'XsbXX..XXXXsssssbbxxxX..',
    '.XasbXXasssbbbbbbxbbX...',
    '..XsbaasssbbbbxbbxxX....',
    '...XbbssbbbxbbxxxxX.....',
    '....XXbbbsbxxbbxxxX.....',
    '......XbssbxxbxbbX......',
    '......XssbbXXbbXbX......',
    '......XbbXX..XX.X.......'
  ],p)
  b.stamp(attack?3:1,attack?-16:-20,[
    '...XX...X......','...XhX..XX.....','...XsaX.XaX....','..XasssXsaX....','XXashhhasbX....',
    'XasabssasbbX...','.XsbbbcXbXbXX..','..XbbxfglXblX..','.XbsbxXXXbhaXX.',
    'XsbxbsahhsssXX.','.XxbbsahXXXXX..','..XbxxxhwXXX...','...XxxXXXX.....'
  ],p)
}

// The Fen Wyrm. The bat wings, jaw and glowing chest animate independently.
function wyrm(b:Brush,step:number,attack:boolean) {
  const p={...inkFor('arcanist'),a:'#b198d4',s:'#6c5390',b:'#3c345d',c:'#8a2864',f:'#ec3681',e:'#ffea8b'}
  function wing() {
    b.c.save()
    b.c.translate(0,8-(step<2?step:4-step)*4)
    b.stamp(-31,-41,[
      '.......XX.................','......XhX.................','.....XhaXXX...............','....XasssaaXX.............',
      '...XasbbcbsaaXX...........','..XasbcccbssbsaXX.........','..XsbccfcccbsbbsaXX.......','..XsbccfcccbabbbsaX.......',
      '.XascccfcccbabcccbsX......','.XsbcccfcccbabccccbsX.....','.XsbcccfcccbabccfccbsX....','.XsbcccccccbabcccfccbsX...',
      '.XsbcccccbdXsbcccfccbsaX..','XasbcccbddX.sbccccfccbsaX.','XsbcccbddX..XsbcccfccbbsaX',
      'XsbcbddXX...XsbcccfccbbbaX','XsbdddX.....XsbccccccbbbsX','XsbdXX......XsbccbccbbbbsX',
      'XsdX........XsbdbddcbbbbsX','XbX..........XbdXdbddbbbsX','XX...........XdX.XddbbbbXX',
      '.............XX...XXddbbX.','....................XXbbX.','......................XX..'
    ],p)
    b.c.restore()
  }
  wing(); b.mirror(0,wing)
  for (const i of [-1,1]) {
    const x=10*i-3
    b.bevel(x,-14,8,12,midnight,2)
    b.bevel(x+1,-13,6,10,p.b,2)
    b.rect(x+2,-10,5,1,p.s)
    b.rect(x,-6,10,6,midnight)
    for(let z=1;z<=7;z+=3) b.line(x+z,-4,x+z+1,-2,p.a,2)
  }
  b.ellipse(0,-17,13,13,midnight)
  b.ellipse(0,-18,12,12,p.b)
  for(let j=0;j<5;j++) {
    b.line(-6,-18+j*2,0,-15+j*2,p.s)
    b.line(6,-18+j*2,0,-15+j*2,p.s)
  }
  b.stamp(-3,-16,['..XfX..','.XfcfX.','XfcelfX','.XlelX.','..XfX..'],p)
  b.c.translate(attack?6:0,(step%2)-1)
  b.stamp(-14,-46,[
    'X..........................X','XhX......................XhX','XgaX....................XagX',
    '.XhaX........XX........XahX.','.XyhhX......XhaX......XhhyX.','..XyghXXX..XashsX..XXXhgyX..',
    '..XnngghaXXXbssbXXXahggnnX..','...XyynnnXXbsccsbXXnnnyyX...','....XnnnbasccffccsabnnnX....',
    '.....XbbsasddffddsasbbX.....','....XasbsssbbccbbsssbsaX....','..XXassbbsascffcsasbbssaXX..',
    '.XasbbbhhasbfllfbsahhbbbsaX.','..XbbxXssabbeffebbassXxbbX..','...XbXXXffaXbccbXaffXXXbX...',
    '..XasXXwfffXbssbXfffwXXsaX..','.XabsbXgeeXXasssaXXeegXbsbaX','..XbssbXXXbssasssbXXXbssbX..',
    '...XabbXbbasssassaabbXbbaX..','..XbbbXbXahhhhahhhaXbXbbbX..','...XbbXaXassssasssaXaXbbX...',
    '....XbXhXbbXbbbbXbbXhXbX....','.....XXgXssbbbbbbssXgXX.....','......XhXbXXXXXXXXbXhX......',
    '......XhXhXhXXXXhXhXhX......','.......XX...XXXX...XX.......'
  ],p)
  b.stamp(-6,attack?-15:-23,['.XhXhfefhXhX.','XassbbbbbbssX','.XabssssbbaX.','..XbbsbbbsX..','...XXXXXXX...'],p)
}

export function drawCreature(c:Ctx,id:string,team:number,x:number,y:number,angle:number,now:number,moving:boolean,attack:number) {
  const up=Math.sin(angle)<-.55
  const step=moving?(now/120|0)%4 :id==='wyrm'?(now/200|0)%4:0
  const hit=attack>.04&&attack<.22
  const sprite=tile([id,team,step,+up,+hit].join('.'),72,58,36,54,b=>{
    if(id==='wolf') wolf(b,step,hit)
    else if(id==='wyrm') wyrm(b,step,hit)
    else militia(b,team,id,step,up,hit)
  })
  const dx=hit?8*Math.cos(angle):0,dy=hit?8*Math.sin(angle):0
  blit(c,sprite,x+dx,y+dy,2,Math.cos(angle)<0)
  if(id==='wyrm') light(c,x+dx,y+dy-28,38,'#f639824d')
}

