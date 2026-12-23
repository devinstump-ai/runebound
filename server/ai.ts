import type { Mode, Point, Input, HeroId } from '../shared/types.ts'
import { MAPS } from '../shared/maps.ts'
import { ITEM_BY_ID } from '../shared/items.ts'
import { SPELLS } from '../shared/abilities.ts'
import { Actor, Hero, keys, idle } from './actors.ts'
import { dist2, sq, towards, offset } from './space.ts'

const builds: Record<HeroId,string[]> = {
  vanguard:['mail','wall','sun','bark','heart','blade'],
  berserker:['dirk','sickle','sun','claw','blade','heart'],
  ranger:['glove','quiver','lance','claw','hunter','blade'],
  arcanist:['rod','grimoire','orb','crown','mantle','heart'],
  shade:['edge','hook','lance','claw','blade','hunter'],
  warden:['rod','chalice','mantle','orb','heart','crown']
}

export function equip(p:Hero, mode:Mode) {
  while(p.points) {
    const i=p.ranks.slice(0,3).indexOf(Math.min(...p.ranks.slice(0,3)))
    if(p.ranks[i]>=5) break
    p.ranks[i]++; p.points--
  }
  if (!p.canShop(mode)) return
  for(const id of builds[p.hero]) {
    if(p.score.items.includes(id)) continue
    const item=ITEM_BY_ID.get(id)!
    if(item.cost>p.gold||p.score.items.length>=6) break
    p.gold-=item.cost; p.score.items.push(id); p.rebuild()
  }
}

export function waypoint(p:Actor,mode:Mode):Point {
  const lane=MAPS[mode].lanes[p.lane]
  const next=(n:number)=>lane[p.team===0?n:lane.length-1-n]
  let q=next(p.goal)
  const sign=p.team===0?1:-1
  while (p.goal<lane.length-1 && (dist2(p,q)<sq(48)||(p.x-q.x)*sign>18)) {
    q=next(++p.goal)
  }
  return q
}

/** Only sees local, visible enemies. The resulting input runs through identical
 * cooldowns, mana, dodge, recalls, projectile travel and tower rules as players. */
export function think(p:Hero, mode:Mode, near:Actor[], time:number): Input {
  equip(p,mode)
  const input=idle(p.angle,p.input.seq)
  const march=(to:Point, direction=1) => {
    const angle=towards(p,to)
    input.x=Math.cos(angle)*direction; input.y=Math.sin(angle)*direction
    return input
  }
  if(!p.alive || p.recall) return input
  let tower:Actor|undefined, victim:Actor|undefined, best=Infinity
  for (const a of near) {
    if(a.team===p.team||a.team===2||!a.alive||a.dodge||dist2(p,a)>sq(530)) continue
    if(a.building && (!tower || dist2(p,a)<dist2(p,tower))) tower=a
    const priority=Math.sqrt(dist2(p,a))-(a.kind==='hero'?58:0)+(a.building?35:0)
    if(priority<best) { victim=a; best=priority }
  }
  const lanePoint=waypoint(p,mode)
  const ownSpawn=dist2(p,p.home)<sq(235)
  if(mode==='kingdom'){
    if(p.hp<p.maxHp*0.21 || (p.gold>1700&&(!victim||best>350))) p.retreat=true
    if(p.retreat){
      if(ownSpawn) {
        if(p.hp>p.maxHp*0.93){ p.retreat=false; p.goal=1 }
        else return input
      } else if(!victim||best>390){
        input.cast='b'
        return input
      } else return march(victim,-1)
    }
  }
  if(!victim) {
    input.angle=towards(p,lanePoint)
    if (Math.abs(p.y-lanePoint.y)>250 && p.goal===2) {
      // Return to an outer road after chasing a hero off the lane.
      return march({x:p.x,y:lanePoint.y})
    }
    return march(lanePoint)
  }
  const a=towards(p,victim), d=Math.sqrt(dist2(p,victim))
  input.angle=a; input.distance=d
  const reach=p.range+victim.r
  input.attack=d<=reach
  const unsafe=tower && near.every(other=>other.team!==p.team||other.kind!=='minion'||!other.alive||dist2(other,tower!)>sq(tower!.range))
  if (unsafe && tower && dist2(p,tower)<sq(tower.range+35) && tower.hp>p.damage*1.3) {
    return march(tower,-1)
  }
  if(!victim.building && time>=p.nextSpell) {
    for(const i of [3,0,2,1]){
      const s=SPELLS[p.hero][i]
      if(!p.ranks[i]||p.cooldowns[i]||p.loadout.abilities[i].cost>p.mana) continue
      if (i===3 && victim.kind!=='hero') continue
      if(s.shape==='self' && d>s.radius+victim.r+40) continue
      if(s.shape!=='self' && d>s.range+victim.r+12) continue
      if(s.shape==='dash' && tower && unsafe && dist2(tower,victim)<sq(tower.range+75)) continue
      if(s.dash && s.dash<0 && d>190) continue
      if(s.shield && p.hp>p.maxHp*0.86) continue
      input.cast=keys[i]; p.nextSpell=time+0.48; break
    }
  }
  if(d>reach*0.86) return march(victim)
  if(!victim.building&&p.range>200&&d<p.range*0.52&&dist2(p,p.home)>sq(190)) return march(victim,-1)
  if(victim.kind==='hero'&&p.range>200) {
    const side = Math.sin(time*2.1+p.lane)>0?1:-1
    return march(offset(p,a+Math.PI*side/2,20))
  }
  return input
}
