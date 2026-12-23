import type { Mode, Player, Input, Frame, Team, Point, Command, Effect, Projectile } from '../shared/types.ts'
import { MAPS, move, type Battleground } from '../shared/maps.ts'
import { SPELLS, type Spell } from '../shared/abilities.ts'
import { ITEM_BY_ID } from '../shared/items.ts'
import { Actor, Hero, keys, idle, palette, accents, round, STEP, tickDown } from './actors.ts'
import { Grid, sq, dist2, offset, towards, lineDist2 } from './space.ts'
import { think, equip, waypoint } from './ai.ts'

type Shot = Projectile & {
  owner:Actor, speed:number, remaining:number, damage:number, primary:boolean,
  spell?:Spell, hit?:Set<Actor>, lock?:Actor
}
type Cast = { owner:Hero, spell:Spell, at:Point, amount:number, remaining:number }
type Respawn = { kind:'monster'|'boss'|'relic', pos:Point, at:number }
const vision = { hero:560, minion:395, tower:515, core:565, boss:0, monster:0, relic:0 }
const playableKeys=new Set(['q','e','r','f','b','space'])
const colors=['Azure','Crimson']
const tickRate=30

export class Sim {
  mode:Mode
  map:Battleground
  winner:Team|null=null
  time=0
  actors:Actor[]=[]
  heroes=new Map<string,Hero>()
  private grid=new Grid<Actor>()
  private shots:Shot[]=[]
  private effects:Effect[]=[]
  private casts:Cast[]=[]
  private respawns:Respawn[]=[]
  private messages: {text:string,until:number}[]=[]
  private tickNumber=0
  private serial=0
  private wave=0
  private rng:number
  private nextId() { return '_'+(++this.serial).toString(36) }
  /** Reproducible seeds are useful for tests and balance runs. */
  constructor(mode:Mode, players:Player[], seed=Math.floor(Math.random()*0xffffffff)) {
    this.mode=mode; this.map=MAPS[mode]; this.rng=seed
    for(const side of [0,1] as const){
      const duel=mode==='duel'
      const core=new Actor(this.nextId(),'core',side,this.map.cores[side],54,duel?5300:12800)
      this.actors.push(core)
      this.map.towers[side].forEach((pos,index)=>{
        const tower=new Actor(this.nextId(),'tower',side,pos,34,duel?4150:8750)
        tower.range=400; tower.damage=duel?159:178
        tower.period=0.92; tower.lane=duel?0:index
        this.actors.push(tower)
      })
      players.filter(p=>p.team===side).forEach((p,lane)=>{
        const h=new Hero(mode,p,duel?0:lane%3)
        this.heroes.set(h.id,h); this.actors.push(h)
      })
    }
    for(const pos of this.map.camps) this.neutral('monster',pos)
    for(const pos of this.map.relics) this.neutral('relic',pos)
    if(this.map.boss) this.neutral('boss',this.map.boss)
    this.index()
  }

  private random(){
    this.rng=(Math.imul(this.rng,1664525)+1013904223)>>>0
    return this.rng/4294967296
  }
  private index(){
    this.grid.clear()
    for(const a of this.actors) if(a.alive) this.grid.add(a)
  }
  private fx(kind:string,pos:Point,r:number,color:string,life:number,text?:string,angle?:number,team?:Team|2) {
    this.effects.push({id:this.nextId(),kind,x:Math.round(pos.x),y:Math.round(pos.y),r,color,life,duration:life,
      ...(text?{text}:{}),...(angle===undefined?{}:{angle:round(angle)}),...(team===undefined?{}:{team})})
  }
  private announce(text:string){this.messages.push({text,until:this.time+6})}

  setBot(id:string, bot:boolean) {
    const h=this.heroes.get(id)
    if(!h) return
    h.input=idle(h.angle); h.pending.length=0; h.bot=bot; h.rethink=0
    // Re-enter a lane using the hero's current position.
    h.goal=1; h.retreat=false
  }
  command(id:string,c:Command) {
    const p=this.heroes.get(id)
    if(!p||p.bot||this.winner!==null||!c) return
    if (c.t==='input'){
      const i=c.input
      if(!i||![i.x,i.y,i.angle].every(Number.isFinite)||!Number.isSafeInteger(i.seq)||i.seq<0) return
      const x=Math.max(-1,Math.min(1,i.x)), y=Math.max(-1,Math.min(1,i.y)), len=Math.max(1,Math.hypot(x,y))
      p.lastInput=this.time
      p.input={seq:i.seq,x:x/len,y:y/len,angle:i.angle%(Math.PI*2),attack:i.attack===true}
      if(p.alive&&i.cast&&playableKeys.has(i.cast)) {
        const distance=typeof i.distance==='number' && Number.isFinite(i.distance)?Math.max(0,Math.min(1024,i.distance)):undefined
        const action={...p.input,cast:i.cast,distance}
        if(i.cast==='space') p.pending=[action]
        else if(!p.pending.some(a=>a.cast===i.cast)&&p.pending.length<2) p.pending.push(action)
      }
    } else if(c.t==='upgrade') {
      if(Number.isInteger(c.slot)&&c.slot>=0&&c.slot<3&&p.points>0&&p.ranks[c.slot]<5){
        p.ranks[c.slot]++; p.points--
      }
    } else if(c.t==='ping') {
      if(this.time-p.lastPing<1.5||!Number.isFinite(c.x)||!Number.isFinite(c.y)) return
      p.lastPing=this.time
      this.fx('ping',move(this.mode,c.x,c.y),90,'#ffd870',2.25,p.name,0,p.team)
    } else if(c.t==='buy'||c.t==='sell'){
      const item=ITEM_BY_ID.get(c.item)
      if(!item||!p.canShop(this.mode)) return
      const items=p.score.items, index=items.indexOf(item.id)
      if(c.t==='sell') {
        if(index<0) return
        items.splice(index,1); p.gold+=Math.floor(item.cost*7/10)
      } else {
        if(index>=0||items.length>=6||p.gold<item.cost) return
        items.push(item.id); p.gold-=item.cost
      }
      p.rebuild()
    }
  }

  frame(id:string):Frame {
    const self=this.heroes.get(id)
    if(!self) throw new Error('No player seat for this session')
    const friendly=this.actors.filter(a=>a.team===self.team&&a.alive)
    const visible=(v:Point)=>this.mode==='duel'||this.winner!==null||friendly.some(a=>dist2(a,v)<=sq(vision[a.kind]))
    const units=this.actors.filter(a=>a.team===self.team||a.building||visible(a)).map(a=>a.view())
    const shots=this.shots.filter(a=>a.team===self.team||visible(a)).map(a=>({
      id:a.id,x:Math.round(a.x),y:Math.round(a.y),team:a.team,r:a.r,color:a.color,angle:round(a.angle)
    }))
    const effects=this.effects.filter(e=>e.kind==='ping'?e.team===self.team:visible(e)).map(e=>({...e,life:round(e.life)}))
    return {time:round(this.time),winner:this.winner,units,shots,effects,
      scores:Array.from(this.heroes.values(),p=>({...p.score,items:[...p.score.items]})),
      feed:this.messages.slice(-4).map(m=>m.text),
      self:{seq:self.input.seq,mana:Math.floor(self.mana),maxMana:self.maxMana,xp:self.xp,nextXp:self.nextXp,
        gold:self.gold,speed:round(self.pace),cd:self.cooldowns.map(round),ranks:[...self.ranks],points:self.points,
        items:[...self.score.items],shop:self.canShop(this.mode)}
    }
  }

  /** All mutation of time-dependent match outcomes runs in fixed 1/30 s steps. */
  tick(){
    if(this.winner!==null) return
    this.time=++this.tickNumber/tickRate
    const duel=this.mode==='duel'
    const wavePeriod=duel?18:25
    if((this.tickNumber-1)%(wavePeriod*tickRate)===0) this.spawnWave()
    if(this.tickNumber%tickRate===0){
      for(const p of this.heroes.values()) this.reward(p,duel?5:3,duel?4:2)
      for(const r of this.respawns) if(r.at<=this.time) this.neutral(r.kind,r.pos)
      this.respawns=this.respawns.filter(r=>r.at>this.time)
    }
    this.effects=this.effects.filter(e=>(e.life-=STEP)>0)
    this.messages=this.messages.filter(e=>e.until>this.time)
    this.index()
    for(const a of this.actors) a.advance()
    for(const p of this.heroes.values()) this.stepHero(p)
    this.spreadHeroes()
    this.index()
    this.casts=this.casts.filter(c=>{
      if((c.remaining-=STEP)>1e-6) return true
      this.area(c.owner,c.spell,c.at,c.amount)
      return false
    })
    for(const a of this.actors) {
      if(!a.alive||a instanceof Hero||a.stun||a.kind==='core') continue
      if(a.kind==='tower') this.tower(a)
      else if(a.kind==='minion') this.soldier(a)
      else if(a.kind==='relic') this.relic(a)
      else this.monster(a)
    }
    this.shots=this.shots.filter(s=>this.advanceShot(s))
    this.actors=this.actors.filter(a=>a.alive||a instanceof Hero)
  }

  private stepHero(p:Hero) {
    p.cooldowns=p.cooldowns.map(tickDown)
    p.recovery=tickDown(p.recovery)
    if(p.bot && (p.rethink-=STEP)<=0){
      p.rethink=0.145
      p.input=think(p,this.mode,this.grid.nearby(p,650),this.time)
      if(p.input.cast) p.pending.push(p.input)
    }
    if(!p.alive) {
      p.dead=tickDown(p.dead)
      if(!p.dead) {p.respawn(this.mode); if(p.bot) equip(p,this.mode)}
      return
    }
    if(!p.bot && this.time-p.lastInput>0.35){
      p.input=idle(p.angle,p.input.seq); p.pending.length=0
    }
    const i=p.input
    // Hold a single keypress through primary recovery so a held mouse button
    // doesn't swallow a player's next ability. Dodging still interrupts instantly.
    const action=p.recovery>0&&p.pending[0]?.cast!=='space'?undefined:p.pending.shift()
    const moving=Math.hypot(i.x,i.y)>0.001
    const inBase=dist2(p,p.home)<sq(210)
    const sustain=this.mode==='kingdom'&&inBase
    p.hp=Math.min(p.maxHp,p.hp+STEP*(p.regen+(sustain?p.maxHp*0.24:this.time-p.hitAt>=5?3+p.level*0.22:0)))
    p.mana=Math.min(p.maxMana,p.mana+STEP*(sustain?65:5.5+p.level*0.2))
    if(p.stun) { p.recall=0; p.pending.length=0; return }
    p.angle=i.angle
    if(p.recall){
      if(moving||i.attack||action) p.recall=0
      else {
        p.recall=tickDown(p.recall)
        if(!p.recall) { p.x=p.home.x; p.y=p.home.y; p.goal=1 }
        return
      }
    }
    if(p.roll>0) {
      this.walk(p,p.dashDir,STEP*645)
      p.roll=tickDown(p.roll)
    } else {
      if(action) this.cast(p,action)
      if(moving&&!p.roll&&!p.recall&&p.pace) this.walk(p,Math.atan2(i.y,i.x),STEP*p.pace*Math.hypot(i.x,i.y))
      if(i.attack&&!p.cd&&!p.recovery&&!p.roll&&!p.recall) this.primary(p)
    }
    if(this.mode==='duel'&&dist2(p,p.home)>sq(230)) p.shopping=false
  }
  private walk(a:Actor,dir:number,distance:number){
    if(!distance) return
    const dest=offset(a,dir,distance)
    const q=move(this.mode,dest.x,dest.y,a.r)
    a.x=q.x; a.y=q.y; a.moving=true
  }

  /** Resolve close overlaps gently. A moving hero can still slip through a
   * crowd, and neither team gets to pin another player against the map edge. */
  private spreadHeroes(){
    for(const h of this.heroes.values()){
      if(!h.alive||h.roll) continue
      for(const other of this.heroes.values()){
        if(h.id>=other.id||!other.alive||other.roll) continue
        const d=Math.sqrt(dist2(h,other)), gap=h.r+other.r+7-d
        if(gap<=0) continue
        const step=Math.min(1.9,gap*0.5)
        const angle=towards(h,other)
        if(h.pace) this.walk(h,angle,-step)
        if(other.pace) this.walk(other,angle,step)
      }
    }
  }

  private cast(p:Hero, i:Input){
    const key=i.cast!
    if(key==='space') {
      if(!p.cooldowns[4]&&!p.root) {
        p.roll=0.2; p.dodge=Math.max(p.dodge,0.25)
        p.dashDir=i.x||i.y ? Math.atan2(i.y,i.x) : i.angle
        p.cooldowns[4]=4.1
        this.fx('burst',p,40,palette[p.team],0.18)
      }
      return
    }
    if(key==='b'){
      if(this.mode==='kingdom'&&!i.attack&&!i.x&&!i.y) p.recall=4
      return
    }
    const n=keys.indexOf(key)
    if(n<0||!p.ranks[n]||p.cooldowns[n]||p.recovery>0) return
    const ab=p.loadout.abilities[n], s=SPELLS[p.hero][n]
    if(p.mana<ab.cost||((s.dash||s.shape==='dash')&&p.root)) return
    p.mana-=ab.cost
    if(p.hero==='arcanist'&&++p.stacks%3===0) p.mana=Math.min(p.maxMana,p.mana+40)
    p.cooldowns[n]=ab.cd*(1-p.cdr)*(1-0.055*(p.ranks[n]-1))
    p.recovery=0.18; p.attack=0.24; p.angle=i.angle
    const amount=(s.magic?p.magic:p.damage)*(1+0.19*(p.ranks[n]-1))
    const color=accents[p.hero]
    const distance=Math.min(s.range,i.distance??s.range)
    const point=offset(p,i.angle,distance)
    const at=move(this.mode,point.x,point.y)
    if(s.untargetable) p.dodge=Math.max(p.dodge,s.untargetable)
    if(s.haste) p.haste=s.haste
    if(s.shape==='dash') {
      const a={x:p.x,y:p.y}
      this.walk(p,i.angle,Math.max(30,distance))
      this.fx('slash',a,Math.max(30,distance),color,0.24,undefined,i.angle)
      for(const v of this.actors) {
        if(!this.enemy(p,v)||v.building||lineDist2(v,a,p)>sq(s.radius+v.r)) continue
        this.hit(p,v,s.power*amount,false,s)
      }
    } else if(s.shape==='shot'){
      const count=s.shots??1
      for(let j=0;j<count;j++) this.shoot(p,i.angle+(j-(count-1)/2)*0.2,amount*s.power,s.range,s.radius,color,s)
      if(s.dash) this.walk(p,i.angle,s.dash)
    } else if(s.shape==='arc') {
      this.cleave(p,s.range,amount*s.power,s)
    } else if(s.shape==='self') {
      this.area(p,s,p,amount)
    } else {
      if(s.dash) this.walk(p,i.angle,distance)
      const delay=s.delay??0.25
      this.fx('telegraph',at,s.radius,color,delay,undefined,undefined,p.team)
      this.casts.push({owner:p,at,spell:s,remaining:delay,amount})
    }
  }
  private enemy(a:Actor,b:Actor) {
    return a.team!==b.team&&b.alive&&!b.dodge&&b.kind!=='relic'
  }
  private area(p:Hero, s:Spell, at:Point, amount:number) {
    this.fx(s.shield?'shield':s.heal?'heal':'burst',at,s.radius,accents[p.hero],0.36)
    for(const a of this.actors){
      if(!a.alive||a.building||dist2(a,at)>sq(s.radius+a.r)) continue
      if(a.team===p.team){
        if(s.heal) this.heal(a,s.heal*amount)
        if(s.shield) this.shield(a,s.shield*amount)
      } else if(s.power&&this.enemy(p,a)) this.hit(p,a,s.power*amount,false,s)
    }
  }
  private primary(p:Hero) {
    p.cd=p.period/(p.haste?1.44:1)
    p.recovery=Math.min(p.cd*0.42,0.16)
    p.attack=0.24
    const dmg=p.damage*(p.hero==='ranger'&&++p.stacks%4===0?1.7:1)
    if(p.range>200) this.shoot(p,p.angle,dmg,p.range,8,accents[p.hero])
    else this.cleave(p,p.range,dmg)
  }
  private cleave(p:Hero,range:number,dmg:number,s?:Spell) {
    this.fx('slash',p,range,accents[p.hero],0.24,undefined,p.angle)
    for(const a of this.actors) {
      if(!this.enemy(p,a)||(s&&a.building)||dist2(p,a)>sq(range+a.r)) continue
      if(Math.cos(towards(p,a)-p.angle)>(s?0.26:0.48)||dist2(p,a)<sq(a.r+p.r))
        this.hit(p,a,dmg,!s,s)
    }
  }
  private shoot(owner:Actor, angle:number, damage:number, range:number, r:number, color:string, spell?:Spell, lock?:Actor){
    const speed=owner.kind==='tower'?660:owner.kind==='minion'?480:spell?755:685
    this.shots.push({owner,id:this.nextId(),x:owner.x,y:owner.y,angle,team:owner.team,damage,speed,
      r,color,remaining:range,spell,primary:!spell,lock,hit:spell?.pierce?new Set():undefined})
  }
  private advanceShot(s:Shot) {
    if(s.lock){
      if(!this.enemy(s.owner,s.lock)) return false
      s.angle=towards(s,s.lock)
    }
    const step=Math.min(s.remaining,s.speed*STEP)
    const to=offset(s,s.angle,step)
    for(const wall of this.map.walls) if(lineDist2(wall,s,to)<sq(wall.r+s.r)) return false
    const candidates=s.lock?[s.lock]:this.grid.nearby(s,step+s.r+60)
    let nearest:Actor|undefined
    for(const v of candidates) {
      if(!this.enemy(s.owner,v)||s.hit?.has(v)||(v.building&&s.spell)||lineDist2(v,s,to)>sq(v.r+s.r)) continue
      if(s.hit) {
        this.hit(s.owner,v,s.damage,s.primary,s.spell)
        s.hit.add(v)
      } else if(!nearest||dist2(s,v)<dist2(s,nearest)) nearest=v
    }
    if(nearest){ this.hit(s.owner,nearest,s.damage,s.primary,s.spell); return false }
    s.x=to.x; s.y=to.y; s.remaining-=step
    return s.remaining>0
  }

  private heal(a:Actor,amount:number) {
    if(!a.alive||a.building) return
    const delta=Math.max(0,Math.min(a.maxHp-a.hp,Math.round(amount)))
    a.hp+=delta
    if(delta>=8&&a instanceof Hero) this.fx('text',a,14,'#7affa9',0.76,'+'+Math.round(delta))
  }
  private shield(a:Actor,amount:number){
    a.shield=Math.min(Math.round(a.maxHp*0.5),a.shield+Math.round(amount)); a.guardTime=4
  }
  private protected(v:Actor){
    const defenders=this.actors.filter(a=>a.kind==='tower'&&a.team===v.team&&a.alive)
    if(v.kind==='core') return this.mode==='duel'?defenders.length>0:defenders.length===this.map.towers[0].length
    if(this.mode!=='duel') return false
    const core=this.map.cores[v.team as Team]
    return defenders.some(a=>dist2(a,core)>dist2(v,core))
  }
  private hit(a:Actor,v:Actor,base:number,primary:boolean,s?:Spell) {
    if(this.winner!==null||!this.enemy(a,v)) return
    let amount=base*(a.buff?1.35:1)
    let crit=false
    if(v.building){
      if(this.protected(v)) {
        if(a instanceof Hero) this.fx('text',v,13,'#b5d8ff',0.55,'Guarded')
        return
      }
      // A hero cannot bypass a push by sniping undefended structures.
      const escort=this.grid.nearby(v,470).some(m=>m.kind==='minion'&&m.team===a.team&&m.alive)
      if(!escort) amount*=0.12
      amount*=this.mode==='duel'?0.72:0.42
      if(this.siege) amount*=1.8
    } else if(a instanceof Hero){
      if(a.hero==='berserker') amount*=1+0.42*(1-a.hp/a.maxHp)
      if(a.hero==='shade'&&Math.cos(towards(v,a)-v.angle)<-0.25) amount*=1.35
      if(s?.execute&&v.hp/v.maxHp<0.4) amount*=2
      crit=primary&&this.random()<a.crit
      if(crit) amount*=1.75
      if(primary&&a.hero==='warden'&&++a.stacks%3===0) {
        for(const ally of this.heroes.values()) if(ally.team===a.team&&dist2(ally,a)<=sq(230)) this.heal(ally,a.magic*0.54)
      }
      v.attackers.set(a,this.time)
      if(v instanceof Hero) a.hitHeroAt=this.time
    }
    amount*=100/(100+v.armor*(s?.magic?0.48:1))
    const damage=Math.min(Math.max(1,Math.round(amount)),Math.ceil(v.hp+v.shield))
    const absorbed=Math.min(damage,v.shield)
    v.shield-=absorbed
    v.hp=Math.max(0,v.hp-(damage-absorbed))
    v.hitAt=this.time
    if(a instanceof Hero){
      a.score.damage+=damage
      if(!v.building){
        if(s?.drain) this.heal(a,s.drain*damage)
        if(primary&&a.leech) this.heal(a,a.leech*damage)
        if(s&&v.kind!=='boss'){
          v.stun=Math.max(v.stun,s.stun??0)
          v.root=Math.max(v.root,s.root??0)
          v.slow=Math.max(v.slow,s.slow??0)
        }
      }
    }
    if(v instanceof Hero) {
      v.recall=0
      if(v.hero==='vanguard'&&v.alive&&this.time>=v.passiveAt&&++v.stacks%4===0) {
        this.shield(v,v.maxHp*0.052)
        v.passiveAt=this.time+4
        this.fx('shield',v,48,accents.vanguard,0.26)
      }
    }
    if(v.team===2&&a instanceof Hero) v.focus=a
    this.fx('hit',v,v.r+4,s?.magic?'#d1a1ff':'#fff1d1',0.14)
    if(a instanceof Hero||v instanceof Hero) {
      this.fx('text',v,crit?19:13,crit?'#ffd152':s?.magic?'#dda2ff':'#ffe9df',0.66,''+damage+(crit?'!':''))
    }
    if(!v.alive) this.kill(a,v)
  }

  private reward(h:Hero,gold:number,xp:number){
    h.gold+=gold; h.score.gold+=gold
    if(h.level===15) return
    h.xp+=xp
    while(h.level<15&&h.xp>=h.nextXp) {
      h.xp-=h.nextXp; h.score.level++
      if(h.level%5===0) h.ranks[3]++
      else h.points++
      h.rebuild()
      if(h.level===15) h.xp=0
      this.fx('text',h,17,'#ffdb70',1.2,'Level '+h.level)
    }
  }
  private kill(a:Actor,v:Actor) {
    this.fx('burst',v,v.r*2.2,palette[v.team],0.38)
    const duel=this.mode==='duel'
    const hero=a instanceof Hero?a:undefined
    if(v.kind==='core'){
      this.winner=v.team===0?1:0
      this.announce(colors[this.winner]+' destroyed the enemy core')
      return
    }
    if(v instanceof Hero){
      v.score.deaths++
      v.dead=duel?6+v.level*0.65:8+v.level*1.15
      v.shield=v.roll=v.dodge=v.recall=0
      v.moving=false; v.pending.length=0
      const contributors=[...v.attackers].filter(([,t])=>this.time-t<=8).sort((a,b)=>b[1]-a[1])
      const slayer=hero??contributors[0]?.[0]
      if(slayer) {
        slayer.score.kills++
        this.reward(slayer,235+v.level*9,132+11*v.level)
      }
      for(const [assistant] of contributors){
        if(assistant===slayer) continue
        assistant.score.assists++
        this.reward(assistant,112,85+6*v.level)
      }
      this.announce((slayer?.name??(a.kind==='tower'?'Tower':a.kind==='minion'?'Minion':'Wilds'))+' defeated '+v.name)
      v.attackers.clear()
      return
    }
    if(v.kind==='tower'){
      for(const h of this.heroes.values()) if(h.team===a.team) this.reward(h,h===hero?280:185,150)
      this.announce(colors[a.team]+' broke a tower')
      return
    }
    if(v.kind==='monster'||v.kind==='boss'){
      const boss=v.kind==='boss'
      this.respawns.push({kind:v.kind,pos:v.home,at:this.time+(boss?170:68)})
      if(hero) {
        hero.score.cs++
        if(boss){
          this.announce(hero.name+' slew the wyrm')
          for(const h of this.heroes.values()) if(h.team===hero.team){
            h.buff=95; this.reward(h,430,420)
          }
        } else {
          this.reward(hero,145,155); this.heal(hero,hero.maxHp*0.14)
          this.fx('text',hero,15,'#ffda6a',0.85,'+145g')
        }
      }
      return
    }
    if(v.kind==='minion'){
      const bounty=v.variant==='siege'?78:v.variant==='caster'?29:35
      if(hero){
        hero.score.cs++
        this.fx('text',v,15,'#ffda6a',0.88,'+'+bounty+'g')
      }
      for(const h of this.heroes.values()) if(h.team===a.team&&(h===hero||(h.alive&&dist2(v,h)<sq(625)))) {
        this.reward(h,h===hero?bounty:7,(duel?48:36)+(h===hero?10:0))
      }
    }
  }

  private get siege() { return this.time>=(this.mode==='duel'?540:1200) }
  private spawnWave() {
    const duel=this.mode==='duel', wave=++this.wave
    const phase=Math.min(1.4,this.time/(duel?540:1200))
    const end=Math.max(0,phase-0.72)
    const count=wave%3===0||phase>0.7?5:4
    // Overtime siege minions rush structures. Both teams can still defend.
    const siege=this.siege
    if(siege&&phase-(duel?18/540:25/1200)<1) this.announce('Siege waves now rush structures')
    for(let lane=0;lane<this.map.lanes.length;lane++) for(const team of [0,1] as const){
      const core=this.map.cores[team]
      const path=this.map.lanes[lane]
      const heading=towards(core,path[team===0?1:path.length-2])
      for(let i=0;i<count;i++){
        const caster=i===2||i===3, heavy=i===4
        const pos=offset(offset(core,heading,83-33*Math.floor(i/2)),heading+Math.PI/2,i===4?0:(i%2?1:-1)*23)
        const bonus=siege&&heavy ? 1.2+(phase-1)*3:1
        const scale=1+phase*1.2+end*3
        const hp=Math.round((heavy?500:caster?190:285)*scale*bonus*(0.95+this.random()*0.1))
        const m=new Actor(this.nextId(),'minion',team,pos,heavy?16:12,hp)
        m.lane=lane; m.goal=1
        m.variant=heavy?'siege':caster?'caster':'melee'
        m.range=heavy?232:caster?194:41
        m.period=heavy?1.3:caster?1.12:0.94
        m.speed=(duel?119:135)+(siege?20:0)
        m.damage=(heavy?42:caster?22:16)*(1+phase*0.95+end*2.5)*bonus
        m.cd=this.random()*0.23
        this.actors.push(m)
      }
    }
  }

  private soldier(m:Actor) {
    const near=this.grid.nearby(m,305)
    const siege=this.siege
    let target=m.focus
    if(!target||!this.enemy(m,target)||dist2(m,target)>sq(298+target.r)||(siege&&!target.building)){
      target=undefined
      let best=Infinity
      for(const other of near){
        if(other.team===2||!this.enemy(m,other)||(siege&&!other.building)) continue
        const d=Math.sqrt(dist2(m,other))-other.r
        const rating=d+(other.building?35:0)
        if(rating<best) {best=rating; target=other}
      }
      m.focus=target
    }
    const dest=target??waypoint(m,this.mode)
    m.angle=towards(m,dest)
    let pushX=0,pushY=0
    for(const n of near) {
      if(n===m||!n.alive||(n.kind!=='minion'&&n.kind!=='hero')) continue
      const d=Math.sqrt(dist2(m,n)), radius=m.r+n.r+9
      if(d>=radius) continue
      const force=(radius-d)/radius
      pushX+=d?(m.x-n.x)*force/d:m.id<n.id?-force:force
      pushY+=d?(m.y-n.y)*force/d:0
    }
    if(target&&dist2(m,target)<=sq(m.range+target.r)){
      const push=Math.hypot(pushX,pushY)
      if(push>0.04&&m.pace) this.walk(m,Math.atan2(pushY,pushX),Math.min(1.5,push*3))
      if(!m.cd) {
        m.cd=m.period; m.attack=0.24
        if(m.variant==='melee'){
          this.fx('slash',m,42,palette[m.team],0.16,undefined,m.angle)
          this.hit(m,target,m.damage,true)
        } else this.shoot(m,m.angle,m.damage,m.range+125,6,palette[m.team],undefined,target)
      }
    } else {
      // Keep the formation loose, including when changing lanes around corners.
      const x=Math.cos(m.angle)+pushX, y=Math.sin(m.angle)+pushY
      this.walk(m,Math.atan2(y,x),m.pace*STEP)
    }
  }

  private tower(a:Actor){
    if(a.cd) return
    const valid=(v:Actor|undefined)=>v&&v.team!==2&&this.enemy(a,v)&&!v.building&&dist2(a,v)<=sq(a.range)
    let target=valid(a.focus)?a.focus:undefined
    let priority=target?-1:Infinity
    for(const other of this.grid.nearby(a,a.range)){
      if(!valid(other)) continue
      const aggressor=other instanceof Hero && this.time-other.hitHeroAt<2.5
      const rank=Math.sqrt(dist2(a,other))+(aggressor?-800:other instanceof Hero?500:0)
      if(rank<priority){ target=other; priority=rank }
    }
    if(!target) return
    a.focus=target; a.cd=a.period; a.attack=0.24; a.angle=towards(a,target)
    const ramp=this.time/(this.mode==='duel'?540:1200)
    this.shoot(a,a.angle,a.damage*(1+Math.min(1,ramp)*0.8),a.range+350,11,palette[a.team],undefined,target)
  }

  private neutral(kind:Respawn['kind'],pos:Point){
    const boss=kind==='boss', relic=kind==='relic'
    const a=new Actor(this.nextId(),kind,2,pos,relic?18:boss?48:23,relic?1:boss?4500:750)
    a.variant=boss?'wyrm':relic?'health':'wolf'
    a.range=boss?149:68; a.speed=boss?106:162
    a.damage=boss?155:48; a.period=boss?1.35:1
    a.armor=boss?32:10
    this.actors.push(a)
  }
  private monster(a:Actor){
    const boss=a.kind==='boss'
    let target=a.focus
    if(!target||!target.alive||dist2(a.home,target)>sq(boss?540:435)){
      target=this.grid.nearby(a,boss?185:150).find(v=>v instanceof Hero&&v.alive&&dist2(a.home,v)<sq(330))
      a.focus=target
    }
    if(!target){
      if(dist2(a,a.home)>sq(8)) {
        a.angle=towards(a,a.home)
        this.walk(a,a.angle,a.pace*STEP)
      }
      if(this.time-a.hitAt>=2) this.heal(a,a.maxHp*STEP*0.18)
      return
    }
    a.angle=towards(a,target)
    if(dist2(a,target)>sq(a.range+target.r)) this.walk(a,a.angle,a.pace*STEP)
    else if(!a.cd) {
      a.cd=a.period; a.attack=0.24
      this.fx('slash',a,a.range,'#ffae4d',0.4,undefined,a.angle)
      for(const other of this.heroes.values()) {
        if((boss||other===target)&&other.alive&&dist2(a,other)<=sq(a.range+other.r)) this.hit(a,other,a.damage,true)
      }
    }
  }
  private relic(a:Actor) {
    for(const p of this.heroes.values()) if(p.alive&&p.hp<p.maxHp&&dist2(a,p)<sq(45)){
      this.heal(p,p.maxHp*0.27)
      p.mana=Math.min(p.maxMana,p.mana+p.maxMana*0.25)
      a.hp=0
      this.fx('heal',a,75,'#80ffc6',0.44)
      this.respawns.push({kind:'relic',pos:a.home,at:this.time+45})
      break
    }
  }
}
