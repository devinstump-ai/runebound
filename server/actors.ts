import type { Unit, Player, Score, Input, Kind, Team, HeroId, Point, Mode } from '../shared/types.ts'
import { ITEM_BY_ID, type Bonuses } from '../shared/items.ts'
import { HEROES } from '../shared/heroes.ts'
import { MAPS } from '../shared/maps.ts'
import { dist2, sq } from './space.ts'

export const STEP = 1/30
export const round = (n:number) => Math.round(n*100)/100
export const idle = (angle=0,seq=0): Input => ({seq,x:0,y:0,angle,attack:false})
export const palette = ['#6adffe','#ff8175','#fec67b']
export const accents = {
  vanguard:'#7cc9ff', berserker:'#ff8348', ranger:'#a4f069',
  arcanist:'#bb87ff', shade:'#fa80cc', warden:'#66ffd7'
}
export const keys = ['q','e','r','f'] as const
export const tickDown = (n:number) => n<=STEP+1e-9 ? 0 : n-STEP

/** Simulation-only state. Serialize via view() instead of exposing combat internals. */
export class Actor implements Unit {
  id:string
  kind:Kind
  team:Team|2
  x:number; y:number; r:number
  hp:number; maxHp:number
  angle:number
  name?:string; hero?:HeroId; variant?:string
  speed=0; damage=0; magic=0; armor=0; range=0; period=1
  attack=0; moving=false; cd=0
  shield=0; guardTime=0; stun=0; slow=0; root=0; dodge=0; buff=0; haste=0
  hitAt=-100; hitHeroAt=-100; attackers=new Map<Hero,number>()
  lane=0; goal=0; home:Point
  /** Only structures and non-player units use this persistent target. */
  focus?:Actor
  constructor(id:string,kind:Kind,team:Team|2,pos:Point,r:number,hp:number) {
    this.id=id; this.kind=kind; this.team=team
    this.x=pos.x; this.y=pos.y; this.r=r; this.hp=this.maxHp=hp
    this.home={x:pos.x,y:pos.y}
    this.angle=team===1?Math.PI:0
  }
  get building(){ return this.kind==='tower'||this.kind==='core' }
  get alive(){ return this.hp>0 }
  get pace(){ return this.stun||this.root?0:this.speed*(this.slow?0.55:1)*(this.haste?1.34:1)*(this.buff?1.12:1) }
  advance(){
    this.moving=false
    this.cd=tickDown(this.cd); this.attack=tickDown(this.attack)
    this.stun=tickDown(this.stun); this.slow=tickDown(this.slow)
    this.root=tickDown(this.root); this.dodge=tickDown(this.dodge)
    this.haste=tickDown(this.haste); this.buff=tickDown(this.buff)
    this.guardTime=tickDown(this.guardTime)
    if (!this.guardTime) this.shield=0
  }
  view():Unit {
    const u:Unit={id:this.id,kind:this.kind,team:this.team,x:Math.round(this.x),y:Math.round(this.y),
      angle:round(this.angle),r:this.r,hp:Math.ceil(this.hp),maxHp:this.maxHp}
    if(this.variant) u.variant=this.variant
    if(this.attack) u.attack=round(this.attack)
    if(this.moving) u.moving=true
    if(this.shield) u.shield=Math.round(this.shield)
    if(this.stun) u.stun=round(this.stun)
    if(this.slow||this.root) u.slow=round(this.slow||this.root)
    if(this.dodge) u.dodge=round(this.dodge)
    if(this.buff) u.buff=round(this.buff)
    return u
  }
}

export class Hero extends Actor {
  declare hero:HeroId
  declare name:string
  declare team:Team
  score:Score
  bot:boolean
  input:Input; lastInput=-1
  mana=0; maxMana=0; xp=0; gold=0
  cooldowns=[0,0,0,0,0]; ranks=[1,1,1,0]; points=0
  pending: Input[]=[]
  dead=0; recall=0; recovery=0; dashDir=0; roll=0
  crit=0; cdr=0; leech=0; regen=0; stacks=0; passiveAt=0
  shopping=true; lastPing=-5
  // Bot decisions have a separate cadence from the simulation.
  rethink=0; nextSpell=0; retreat=false
  constructor(mode:Mode,player:Player,lane:number) {
    super(player.id,'hero',player.team,MAPS[mode].spawns[player.team],16,1)
    this.hero=player.hero; this.name=player.name; this.bot=player.bot; this.lane=lane
    this.input=idle(this.angle)
    const duel=mode==='duel'
    this.gold=duel?1100:550; this.points=duel?2:0
    this.score={ id:this.id,name:this.name,team:this.team,hero:this.hero,kills:0,deaths:0,assists:0,
      level:duel?3:1,items:[],damage:0,cs:0,gold:this.gold }
    this.rebuild()
    this.respawn(mode)
  }
  get level(){ return this.score.level }
  get nextXp(){ return this.level>=15?0:120+54*this.level }
  get loadout(){ return HEROES[this.hero] }
  canShop(mode:Mode) {
    return mode==='duel' ? this.shopping && this.alive : !this.alive || dist2(this,this.home)<=sq(245)
  }
  rebuild(){
    const b:Bonuses={damage:0,magic:0,hp:0,armor:0,speed:0,crit:0,cdr:0,leech:0,haste:0,mana:0,regen:0}
    for(const id of this.score.items){
      const stats=ITEM_BY_ID.get(id)!.stats
      for(const key of Object.keys(stats) as (keyof Bonuses)[]) b[key]+=stats[key]!
    }
    const h=this.loadout, n=this.level-1, oldHp=this.maxHp, oldMana=this.maxMana
    this.maxHp=h.hp+n*h.growth+b.hp
    this.maxMana=h.mana+5*n+b.mana
    this.hp=this.alive?Math.max(1,this.hp+this.maxHp-oldHp):0
    this.mana=Math.max(0,this.mana+this.maxMana-oldMana)
    this.armor=h.armor+n*2.4+b.armor
    this.damage=Math.round(h.damage*(1+0.047*n))+b.damage
    this.magic=Math.round(h.magic*(1+0.057*n))+b.magic
    this.speed=h.speed+Math.min(90,b.speed)
    this.range=h.range; this.period=h.period/(1+0.019*n+b.haste/100)
    this.cdr=Math.min(0.45,b.cdr/100); this.crit=Math.min(0.85,0.04+b.crit/100)
    this.leech=Math.min(0.32,b.leech/100); this.regen=b.regen
  }
  respawn(mode:Mode){
    this.x=this.home.x; this.y=this.home.y + (mode==='duel'?0:(this.lane-1)*66)
    this.hp=this.maxHp; this.mana=this.maxMana
    this.dead=this.stun=this.slow=this.root=this.haste=this.recall=this.cd=this.attack=this.roll=this.recovery=0
    this.guardTime=this.shield=this.stacks=this.buff=this.passiveAt=0
    this.dodge=1.5; this.shopping=true; this.retreat=false; this.goal=1
    this.attackers.clear(); this.pending.length=0
    this.input=idle(this.angle,this.input.seq)
  }
  override view(){
    const u=super.view()
    u.name=this.name; u.hero=this.hero; u.level=this.level
    if(this.dead) u.dead=round(this.dead)
    if(this.recall) u.recall=round(this.recall)
    return u
  }
}
