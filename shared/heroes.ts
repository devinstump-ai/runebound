import type { HeroId, HeroDef, Ability } from './types.ts'
import { SPELLS } from './abilities.ts'

type Stats = { damage:number, magic:number, armor:number, period:number, range:number, growth:number, mana:number }
const kit = (id:HeroId, entries:[string,string,number,number][]):Ability[] =>
  entries.map(([name,desc,cd,cost], n) => ({name,desc,cd,cost,range:SPELLS[id][n].range}))

export const HEROES: Record<HeroId,HeroDef & Stats> = {
  vanguard:{
    name:'Vanguard', role:'Tank', passive:'Iron Oath • Four hits grant a shield. Recharges in 4s.',
    primary:'Broadsword', hp:1080, speed:192, damage:74, magic:51, armor:47, period:0.76, range:102, growth:97, mana:160,
    abilities:kit('vanguard',[
      ['Shield rush','Charge forward and stun enemies on the path.',7,28],
      ['Bastion','Shield yourself and nearby allies for 4s.',12,38],
      ['Stone cleave','Sweep a wide arc, slowing foes for 2.3s.',6,25],
      ['Crownfall','Shatter the ground after a delay. Stun for 1.55s.',42,62]
    ])
  },
  berserker:{
    name:'Berserker', role:'Fighter', passive:'Blood Heat • Deal up to 42% more damage at low health.',
    primary:'Double axe', hp:925, speed:206, damage:83, magic:42, armor:30, period:0.65, range:99, growth:85, mana:142,
    abilities:kit('berserker',[
      ['Hook axe','Carve an arc that slows for 1.15s.',4.6,19],
      ['Red harvest','Spin and recover 30% of damage dealt.',7.5,30],
      ['War cry','Gain a shield and a burst of movement and attack speed.',13,32],
      ['Worldsplitter','Leap to a target area and root foes caught in the impact.',38,52]
    ])
  },
  ranger:{
    name:'Ranger', role:'Marksman', passive:'Quiver • Every fourth arrow deals 70% bonus damage.',
    primary:'Longbow', hp:655, speed:212, damage:59, magic:38, armor:17, period:0.57, range:336, growth:65, mana:162,
    abilities:kit('ranger',[
      ['Briar fan','Loose five slowing arrows. Multiple arrows can strike the same target.',5.5,27],
      ['Recoil','Leap back while firing a long-range shot.',9,29],
      ['Bramble trap','Root enemies in a target area for 1.6s.',11,38],
      ['Skypiercer','Fire a massive arrow that passes through every foe.',36,56]
    ])
  },
  arcanist:{
    name:'Arcanist', role:'Mage', passive:'Leyline • Every third spell restores 40 mana.',
    primary:'Starfire', hp:625, speed:197, damage:47, magic:87, armor:15, period:0.83, range:302, growth:62, mana:218,
    abilities:kit('arcanist',[
      ['Cinder well','Burst a circle of fire after a short delay.',5.3,36],
      ['Phase cut','Blink through foes, damaging them and evading hits.',10,39],
      ['Winter spear','Lance through enemies, stunning them for 0.9s.',9,42],
      ['Dead star','Call down a devastating meteor that slows survivors.',46,87]
    ])
  },
  shade:{
    name:'Shade', role:'Assassin', passive:'Backstab • Attacks from behind deal 35% bonus damage.',
    primary:'Twin knives', hp:705, speed:234, damage:68, magic:53, armor:22, period:0.5, range:87, growth:70, mana:154,
    abilities:kit('shade',[
      ['Nightstep','Slice through enemies and briefly evade attacks.',5.6,25],
      ['Venom blades','Throw three slowing knives in a fan.',7,28],
      ['Veil','Strike nearby foes, evade for 0.65s and gain haste.',13,33],
      ['Sever','Dash through foes. Damage doubles against low-health targets.',35,60]
    ])
  },
  warden:{
    name:'Warden', role:'Support', passive:'Springtide • Every third primary hit heals nearby allies.',
    primary:'Thorn bolt', hp:787, speed:201, damage:54, magic:71, armor:28, period:0.78, range:290, growth:78, mana:196,
    abilities:kit('warden',[
      ['Wild bloom','Heal allies and damage enemies in a target area.',6.5,32],
      ['Oak ward','Shield nearby allies and yourself for 4s.',11,38],
      ['Binding root','Fire a piercing vine that roots for 1.3s.',8,30],
      ['Sanctuary','Heal nearby allies in a wide area. Harm and slow enemies.',45,72]
    ])
  }
}
