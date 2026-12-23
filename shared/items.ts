import type { Item } from './types.ts'

export type Bonuses = {
  damage:number, magic:number, armor:number, hp:number, speed:number, crit:number,
  haste:number, cdr:number, leech:number, mana:number, regen:number
}
const labels: Record<keyof Bonuses,string> = {
  damage:'attack', magic:'magic', armor:'armor', hp:'health', speed:'speed', crit:'% crit',
  haste:'% attack speed', cdr:'% cooldown reduction', leech:'% life steal', mana:'mana', regen:'health/s'
}
function item(id:string, name:string, cost:number, stats:Partial<Bonuses>) {
  const desc = (Object.keys(stats) as (keyof Bonuses)[])
    .map(k=>'+'+stats[k]+(labels[k].startsWith('%')?'':' ')+labels[k]).join(' · ')
  return {id,name,cost,stats,desc}
}

export const ITEMS: (Item & { stats:Partial<Bonuses> })[] = [
  item('dirk','Ashen Dirk',350,{damage:14}),
  item('rod','Ember Rod',350,{magic:18}),
  item('mail','Scale Mail',350,{armor:19}),
  item('band','Stone Band',350,{hp:160}),
  item('boots','Dusk Boots',375,{speed:25}),
  item('glove','Hunt Gloves',425,{haste:20}),
  item('pendant','Moon Pendant',475,{cdr:9,mana:55}),
  item('edge','Fang Edge',550,{damage:12,crit:13}),
  item('chalice','Rose Chalice',625,{magic:20,hp:130}),
  item('cloak','Ghost Cloak',725,{speed:21,cdr:8,armor:10}),
  item('wall','Old Rampart',800,{hp:260,armor:21}),
  item('sickle','Blood Sickle',900,{damage:22,leech:10}),
  item('quiver','Gale Quiver',950,{haste:27,speed:15,crit:8}),
  item('talisman','Dawn Charm',975,{regen:8,hp:255,mana:40}),
  item('grimoire','Night Tome',1000,{magic:42,cdr:12}),
  item('hook','Raven Hook',1100,{damage:36,speed:16,haste:11}),
  item('sun','Sun Hammer',1250,{damage:39,hp:250}),
  item('mantle','Mender’s Mantle',1325,{magic:38,hp:180,cdr:10}),
  item('lance','Hollow Lance',1400,{damage:41,crit:24}),
  item('bark','Ironbark Aegis',1450,{armor:42,regen:7,hp:270}),
  item('orb','Eclipse Orb',1550,{magic:70,mana:75,cdr:10}),
  item('claw','Reaper Claw',1650,{damage:40,haste:25,leech:12}),
  item('heart','Bastion Heart',1750,{hp:520,armor:30,cdr:10}),
  item('crown','Void Crown',2000,{magic:84,speed:20,hp:140}),
  item('blade','Wyrmblade',2100,{damage:65,crit:16,leech:8}),
  item('hunter','Windrunner',2150,{damage:22,haste:45,speed:30,crit:20})
]
export const ITEM_BY_ID = new Map(ITEMS.map(it=>[it.id,it]))
