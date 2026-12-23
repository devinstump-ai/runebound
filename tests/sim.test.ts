import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../server/sim.ts'
import { keys, type Hero } from '../server/actors.ts'
import { MAPS, move } from '../shared/maps.ts'
import { HEROES } from '../shared/heroes.ts'
import { ITEMS } from '../shared/items.ts'
import { dist2 } from '../server/space.ts'
import type { Player, HeroId, Input, Mode, Team } from '../shared/types.ts'

const classes=Object.keys(HEROES) as HeroId[]
function player(id:string,team:Team,hero:HeroId,bot=false):Player {
  return {id,name:'Player '+id,team,hero,bot,online:true,ready:true}
}
function ticks(s:Sim,n:number){for(let i=0;i<n;i++) s.tick()}
function action(s:Sim,p:Hero,changes:Partial<Input>) {
  s.command(p.id,{t:'input',input:{x:0,y:0,angle:0,attack:false,seq:p.input.seq+1,...changes}})
}
function pair(hero:HeroId='vanguard',mode:Mode='duel') {
  const sim=new Sim(mode,[player('a',0,hero),player('b',1,'berserker')],1)
  const a=sim.heroes.get('a')!, b=sim.heroes.get('b')!
  return {sim,a,b}
}
/** Test fixture placing heroes in an empty lane after the opening wave. */
function spar(hero:HeroId='vanguard',distance=80) {
  const {sim,a,b}=pair(hero)
  ticks(sim,45)
  sim.actors=[a,b]
  a.x=1450; b.x=a.x+distance
  return {sim,a,b}
}

test('map layouts, spawn levels, equipment opportunities and bounded movement',()=>{
  for(const mode of ['duel','kingdom'] as const) {
    const {sim,a}=pair('ranger',mode)
    const frame=sim.frame('a')
    const duel=mode==='duel'
    assert.equal(a.level,duel?3:1)
    assert.equal(frame.self.points,duel?2:0)
    assert.equal(frame.self.shop,true)
    assert.equal(frame.units.filter(u=>u.kind==='tower').length,duel?4:6)
    assert.equal(frame.units.filter(u=>u.kind==='core').length,2)
    assert.equal(sim.actors.filter(u=>u.kind==='relic').length,duel?2:0)
    assert.equal(sim.actors.filter(u=>u.kind==='boss').length,duel?0:1)
    assert.equal(sim.actors.filter(u=>u.kind==='monster').length,duel?0:5)
    assert.equal(MAPS[mode].lanes.length,duel?1:3)
    const start={x:a.x,y:a.y}
    action(sim,a,{x:20000,y:10000})
    sim.tick()
    assert.ok(Math.abs(Math.sqrt(dist2(a,start))-a.speed/30)<0.001)
    assert.equal(sim.frame('a').self.seq,1)
    action(sim,a,{x:NaN})
    assert.equal(a.input.seq,1)
    ticks(sim,25)
    assert.equal(a.moving,false,'old input is released')
    for(let i=0;i<40;i++){action(sim,a,{x:1});sim.tick()}
    assert.equal(sim.frame('a').self.shop,false)
    assert.equal(a.score.items.length,0)
    sim.command('a',{t:'buy',item:'dirk'})
    assert.equal(a.score.items.length,0)
    for(let i=0;i<40;i++){action(sim,a,{x:-1});sim.tick()}
    assert.equal(sim.frame('a').self.shop,!duel,'the duel shop stays closed until respawn')
    assert.equal(move(mode,-1000,-1).y,duel?316:76)
  }
  const wall=MAPS.kingdom.walls[0]
  assert.ok(dist2(move('kingdom',wall.x,wall.y),wall)>=(wall.r+16)**2)
})

test('state redaction, ping team routing and server-owned immunity to client edits',()=>{
  const {sim,a,b}=pair('ranger','kingdom')
  const visible=()=>sim.frame('a').units.some(u=>u.id==='b')
  assert.equal(visible(),false)
  b.x=a.x+200; b.y=a.y
  assert.equal(visible(),true)
  b.x=b.home.x
  assert.equal(visible(),false)
  for(let i=0;i<5;i++) sim.command('a',{t:'ping',x:900,y:600})
  const view=sim.frame('a')
  assert.equal(view.effects.filter(e=>e.kind==='ping').length,1)
  assert.equal(sim.frame('b').effects.length,0)
  view.self.gold=1e8; view.self.ranks[3]=7; view.scores[0].kills=11
  view.units.find(u=>u.id==='a')!.hp=0
  assert.equal(a.gold,550); assert.equal(a.ranks[3],0)
  assert.equal(a.score.kills,0); assert.equal(a.hp,a.maxHp)
  sim.command('a',{t:'upgrade',slot:3})
  action(sim,a,{cast:'f'}); sim.tick()
  assert.equal(a.cooldowns[3],0)
})

test('forest seams and world edges remain solid after forced movement',()=>{
  for(const wall of MAPS.kingdom.walls) {
    for(const r of [12,16,23,48]) for(let i=0;i<24;i++){
      const x=wall.x+wall.r*Math.cos(i*Math.PI/12)*0.82
      const y=wall.y+wall.r*Math.sin(i*Math.PI/12)*0.82
      const q=move('kingdom',x,y,r)
      assert.ok(q.x>=60+r && q.x<=MAPS.kingdom.width-60-r)
      assert.ok(q.y>=60+r && q.y<=MAPS.kingdom.height-60-r)
      for(const tree of MAPS.kingdom.walls) assert.ok(Math.sqrt(dist2(q,tree))>=tree.r+r-1e-6)
    }
  }
})

test('all hero kits spend resources and trigger a distinct cooldown for each spell',()=>{
  assert.equal(classes.length,6)
  for(const hero of classes) for(const [slot,cast] of keys.entries()){
    const {sim,a}=spar(hero)
    const ability=HEROES[hero].abilities[slot]
    a.ranks[3]=1
    const starting=a.mana
    action(sim,a,{cast,distance:80})
    sim.tick()
    assert.equal(a.mana,starting-ability.cost,hero+' '+cast)
    assert.equal(a.cooldowns[slot],ability.cd)
    assert.equal(a.attack,0.24)
    const mana=a.mana
    action(sim,a,{cast})
    ticks(sim,6)
    assert.ok(a.mana>=mana,'repeated cast blocked')
    assert.ok(a.cooldowns[slot]<ability.cd)
    a.mana=0; a.cooldowns[slot]=0
    action(sim,a,{cast});sim.tick()
    assert.equal(a.cooldowns[slot],0,'insufficient mana')
  }
})

test('melee arcs are directional and a buffered spell interrupts the next basic attack',()=>{
  const {sim,a,b}=spar()
  action(sim,a,{angle:Math.PI,attack:true});sim.tick()
  assert.equal(b.hp,b.maxHp)
  ticks(sim,26)
  action(sim,a,{attack:true});sim.tick()
  assert.ok(b.hp<b.maxHp)
  action(sim,a,{attack:true,cast:'q',distance:80})
  ticks(sim,6)
  assert.ok(b.stun>0 && a.cooldowns[0]>0)
  const x=b.x
  action(sim,b,{x:1,attack:true})
  ticks(sim,4)
  assert.equal(b.x,x,'stun prevents input')
  assert.equal(a.hp,a.maxHp)
})

test('projectiles have travel time, collide, and cannot damage a dodging enemy',()=>{
  for(const dodge of [false,true]){
    const {sim,a,b}=spar('ranger',148)
    action(sim,a,{attack:true})
    sim.tick()
    assert.equal(sim.frame('a').shots.length,1)
    assert.equal(b.hp,b.maxHp)
    action(sim,a,{})
    if(dodge) action(sim,b,{cast:'space',x:-1})
    ticks(sim,12)
    assert.equal(b.hp===b.maxHp,dodge)
    if(dodge) assert.ok(b.cooldowns[4]>0)
  }
})

test('healing, shielding and delayed damage appear at the correct position',()=>{
  const {sim,a,b}=spar('warden')
  a.hp-=200
  action(sim,a,{cast:'q',distance:40});sim.tick()
  assert.ok(sim.frame('a').effects.some(e=>e.kind==='telegraph'))
  assert.equal(b.hp,b.maxHp)
  ticks(sim,8)
  assert.ok(a.hp>a.maxHp-190&&b.hp<b.maxHp)
  action(sim,a,{cast:'e'});sim.tick()
  assert.ok(a.shield>0)
  a.hitAt=sim.time // suppress out-of-combat regeneration while measuring absorption
  const hp=a.hp, shield=a.shield
  action(sim,b,{attack:true,angle:Math.PI});sim.tick()
  assert.ok(a.shield<shield)
  assert.equal(a.hp,hp)
  ticks(sim,121)
  assert.equal(a.shield,0)
})

test('critical arrows, spell mana restoration, and crowd control have real effects',()=>{
  const {sim,a,b}=spar('ranger',170)
  a.crit=1
  action(sim,a,{attack:true});ticks(sim,10)
  assert.ok(b.maxHp-b.hp>a.damage)
  assert.ok(sim.frame('a').effects.some(e=>e.text?.endsWith('!')))
  action(sim,a,{cast:'r',distance:170});ticks(sim,14)
  assert.ok(b.root>0)
  const x=b.x
  action(sim,b,{x:1,cast:'space'});ticks(sim,4)
  assert.equal(b.x,x)
  assert.equal(b.cooldowns[4],0)
  const other=spar('arcanist')
  for(const cast of ['q','e'] as const){
    action(other.sim,other.a,{cast,distance:155});ticks(other.sim,8)
  }
  const before=other.a.mana
  action(other.sim,other.a,{cast:'r'});other.sim.tick()
  assert.ok(Math.abs(before-other.a.mana-2)<0.5,'third spell recovers 40 of its 42 mana')
})

test('F unlocks at 5 and ranks up automatically, levels and regular ranks stay capped',()=>{
  const {sim,a}=pair()
  for(let level=4; level<=15; level++) {
    a.xp=a.nextXp-4
    ticks(sim,30)
    assert.equal(a.level,level)
    assert.equal(a.ranks[3],Math.floor(level/5))
  }
  ticks(sim,60)
  assert.equal(a.level,15)
  assert.equal(a.xp,0)
  assert.equal(a.points,11)
  for(let i=0;i<9;i++) sim.command(a.id,{t:'upgrade',slot:1})
  assert.equal(a.ranks[1],5);assert.equal(a.points,7)
})

test('recall is interruptible and only usable in kingdom',()=>{
  const {sim,a}=pair('arcanist','kingdom')
  a.x=700; a.y=1200
  action(sim,a,{cast:'b'}); sim.tick()
  assert.equal(a.recall,4)
  action(sim,a,{x:1});sim.tick()
  assert.equal(a.recall,0)
  action(sim,a,{cast:'b'});ticks(sim,121)
  assert.equal(dist2(a,a.home),0)
  const duel=pair()
  action(duel.sim,duel.a,{cast:'b'});duel.sim.tick()
  assert.equal(duel.a.recall,0)
})

test('equipment applies stats, costs gold, refunds 70%, caps slots and rejects duplicates',()=>{
  const {sim,a}=pair()
  const stats=()=>[a.damage,a.magic,a.maxHp,a.maxMana,a.speed,a.period,a.armor,a.leech,a.cdr,a.regen,a.crit]
  assert.ok(ITEMS.length>=24)
  for(const item of ITEMS){
    a.gold=item.cost-1
    sim.command('a',{t:'buy',item:item.id})
    assert.equal(a.score.items.length,0)
    a.gold=2*item.cost
    const initial=stats()
    for(let i=0;i<2;i++) sim.command('a',{t:'buy',item:item.id})
    assert.equal(a.gold,item.cost); assert.deepEqual(a.score.items,[item.id])
    assert.notDeepEqual(stats(),initial)
    for(let i=0;i<2;i++) sim.command('a',{t:'sell',item:item.id})
    assert.equal(a.gold,item.cost+Math.floor(item.cost*7/10))
    assert.deepEqual(stats(),initial)
  }
  a.gold=1e5
  for(const item of ITEMS) sim.command('a',{t:'buy',item:item.id})
  assert.equal(a.score.items.length,6)
  for(let i=0;i<10;i++) sim.command('a',{t:'upgrade',slot:0})
  assert.equal(a.ranks[0],3); assert.equal(a.points,0)
})

test('assist, kill, death, XP and respawn shop are server owned',()=>{
  const {sim,a,b}=spar()
  const allySim=new Sim('duel',[player('ally',0,'shade')])
  const ally=allySim.heroes.get('ally')!
  ally.x=a.x; ally.dodge=0
  sim.heroes.set(ally.id,ally); sim.actors.push(ally)
  action(sim,ally,{attack:true})
  sim.tick()
  b.hp=1
  action(sim,a,{attack:true});sim.tick()
  assert.equal(a.score.kills,1)
  assert.equal(ally.score.assists,1)
  assert.ok(a.gold>ally.gold && ally.gold>1100)
  assert.ok(a.xp>ally.xp && ally.xp>0)
  assert.equal(b.score.deaths,1)
  assert.equal(b.hp,0)
  assert.equal(sim.frame('b').self.shop,false)
  ticks(sim,Math.ceil(b.dead*30)+2)
  assert.equal(b.hp,b.maxHp)
  assert.equal(dist2(b,b.home),0)
  assert.equal(sim.frame('b').self.shop,true)
})

test('relic restores health, disappears and returns after 45 seconds',()=>{
  const {sim,a}=pair()
  const count=()=>sim.actors.filter(u=>u.kind==='relic').length
  Object.assign(a,MAPS.duel.relics[0])
  a.hp-=350
  const hp=a.hp
  sim.tick()
  assert.ok(a.hp>hp+200);assert.equal(count(),1)
  Object.assign(a,a.home)
  ticks(sim,46*30)
  assert.equal(count(),2)
})

test('neutral objectives award last hits and a boss grants a team-wide timed buff',()=>{
  const sim=new Sim('kingdom',[player('a',0,'shade'),player('c',0,'ranger'),player('b',1,'warden')],5)
  const a=sim.heroes.get('a')!, c=sim.heroes.get('c')!, b=sim.heroes.get('b')!
  for(const kind of ['monster','boss']){
    const target=sim.actors.find(v=>v.kind===kind)!
    a.x=target.x-62; a.y=target.y
    target.hp=1
    action(sim,a,{attack:true})
    sim.tick()
    assert.equal(target.hp,0)
    ticks(sim,20)
  }
  assert.equal(a.score.cs,2)
  assert.ok(a.gold>c.gold&&c.gold>b.gold)
  assert.ok(a.buff>90&&c.buff>90&&b.buff===0)
  ticks(sim,70*30)
  assert.equal(sim.actors.filter(u=>u.kind==='monster').length,5)
})

test('every lane marches, minions fight, last hits grant XP and towers retaliate',()=>{
  const {sim,a}=pair('vanguard','kingdom')
  sim.tick()
  const minions=sim.actors.filter(v=>v.kind==='minion')
  assert.equal(minions.length,24)
  assert.equal(new Set(minions.map(v=>v.lane)).size,3)
  const m=minions.find(v=>v.team===1&&v.lane===1)!
  m.x=a.x+80; m.y=a.y; m.hp=1
  action(sim,a,{attack:true});sim.tick()
  assert.equal(a.score.cs,1)
  assert.ok(a.xp>0&&a.gold>550)
  ticks(sim,20*30)
  assert.ok(minions.filter(m=>!m.alive).length>1,'other minions fight unaided')
  const tower=sim.actors.find(v=>v.kind==='tower'&&v.team===1&&v.lane===1)!
  a.x=tower.x-260; a.y=tower.y
  const initial=a.hp
  ticks(sim,45)
  assert.ok(a.hp<initial)
  assert.equal(a.hitAt>20,true)
})

test('duel defense order prevents skipping from spawn directly to the enemy core',()=>{
  const {sim,a}=pair()
  sim.tick()
  const towers=sim.actors.filter(u=>u.team===1&&u.kind==='tower').sort((a,b)=>a.x-b.x)
  const core=sim.actors.find(u=>u.kind==='core'&&u.team===1)!
  const strike=(v:typeof core)=>{
    a.x=v.x-90; a.y=v.y
    a.cd=a.recovery=0
    action(sim,a,{attack:true});sim.tick()
    action(sim,a,{})
  }
  strike(core); assert.equal(core.hp,core.maxHp)
  strike(towers[1]); assert.equal(towers[1].hp,towers[1].maxHp)
  towers[0].hp=1; strike(towers[0]); assert.equal(towers[0].hp,0)
  strike(core); assert.equal(core.hp,core.maxHp)
  towers[1].hp=1; strike(towers[1]); assert.equal(towers[1].hp,0)
  strike(core); assert.ok(core.hp<core.maxHp)
  assert.ok(core.maxHp-core.hp<a.damage*0.2,'no minion escort')
  const escort=sim.actors.find(u=>u.kind==='minion'&&u.team===0)!
  escort.x=a.x-90; escort.y=a.y
  const hp=core.hp
  strike(core);assert.ok(hp-core.hp>a.damage*0.5,'allied soldier in range')
})

test('bot takeover preserves the player, then accepts a fresh input stream',()=>{
  const {sim,a}=pair()
  sim.setBot('a',true)
  ticks(sim,45)
  assert.ok(a.x>300)
  sim.setBot('a',false)
  const x=a.x
  action(sim,a,{x:-1});sim.tick()
  assert.ok(a.x<x)
  assert.equal(sim.heroes.get('a'),a)
})

for(const mode of ['duel','kingdom'] as const) {
  test('complete '+mode+' match decides victory by core destruction and resets on replay',()=>{
    const per=mode==='duel'?1:3
    const players=Array.from({length:per*2},(_,i)=>player('p'+i,i<per?0:1,classes[i],true))
    const s=new Sim(mode,players,1)
    const cores=s.actors.filter(a=>a.kind==='core')
    for(let i=0;i<30*(mode==='duel'?900:1800)&&s.winner===null;i++) s.tick()
    assert.notEqual(s.winner,null)
    assert.equal(cores.filter(c=>!c.alive).length,1)
    assert.notEqual(cores.find(c=>!c.alive)?.team,s.winner)
    assert.ok(s.frame('p0').scores.some(h=>h.cs>0&&h.damage>0&&h.level>4&&h.items.length))
    const elapsed=s.time
    ticks(s,90)
    assert.equal(s.time,elapsed)
    const next=new Sim(mode,players,1)
    assert.equal(next.time,0);assert.equal(next.winner,null)
    for(const h of next.heroes.values()) {
      assert.equal(h.score.items.length,0);assert.equal(h.score.cs,0)
      assert.equal(h.level,mode==='duel'?3:1)
    }
  })
}
