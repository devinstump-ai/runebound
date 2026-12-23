/** A cast is composed of movement, an attack shape and optional ally/enemy effects.
 * Values use world pixels and seconds. Power is a multiplier on the owner's
 * attack or arcane stat. Ranks additionally improve output and reduce cooldown. */
export type Spell = {
  shape: 'arc' | 'shot' | 'self' | 'ground' | 'dash'
  range: number
  radius: number
  power: number
  magic?: boolean
  delay?: number
  slow?: number
  stun?: number
  root?: number
  heal?: number
  shield?: number
  shots?: number
  pierce?: boolean
  dash?: number
  haste?: number
  drain?: number
  execute?: boolean
  untargetable?: number
}

/** Q, E, R, F in hotbar order. */
export const SPELLS: Record<string, Spell[]> = {
  vanguard: [
    { shape:'dash', range:185, radius:52, power:1.25, stun:0.65 },
    { shape:'self', range:0, radius:180, power:0, shield:2.6 },
    { shape:'arc', range:165, radius:0, power:1.75, slow:2.3 },
    { shape:'ground', range:270, radius:165, power:3.5, stun:1.55, delay:0.62 }
  ],
  berserker: [
    { shape:'arc', range:140, radius:0, power:1.85, slow:1.15 },
    { shape:'self', range:0, radius:162, power:1.5, drain:0.3 },
    { shape:'self', range:0, radius:65, power:0, haste:3.7, shield:1.3 },
    { shape:'ground', range:250, radius:148, power:3.7, delay:0.38, dash:250, root:1 }
  ],
  ranger: [
    { shape:'shot', range:465, radius:10, power:0.78, shots:5, slow:0.55 },
    { shape:'shot', range:555, radius:12, power:1.4, dash:-135 },
    { shape:'ground', range:380, radius:103, power:1.45, root:1.6, delay:0.44 },
    { shape:'shot', range:910, radius:31, power:4.15, pierce:true, slow:1.4 }
  ],
  arcanist: [
    { shape:'ground', range:385, radius:112, power:1.95, magic:true, delay:0.36 },
    { shape:'dash', range:160, radius:48, power:1, magic:true, untargetable:0.21 },
    { shape:'shot', range:425, radius:20, power:1.45, magic:true, pierce:true, stun:0.9 },
    { shape:'ground', range:440, radius:200, power:4.8, magic:true, slow:2.3, delay:0.92 }
  ],
  shade: [
    { shape:'dash', range:215, radius:44, power:1.55, untargetable:0.14 },
    { shape:'shot', range:415, radius:10, power:0.91, shots:3, slow:1.65 },
    { shape:'self', range:0, radius:125, power:0.95, haste:1.75, untargetable:0.65 },
    { shape:'dash', range:255, radius:67, power:2.8, execute:true, untargetable:0.27 }
  ],
  warden: [
    { shape:'ground', range:335, radius:118, power:1.4, magic:true, heal:1.5, delay:0.24 },
    { shape:'self', range:0, radius:225, power:0, magic:true, shield:2.25 },
    { shape:'shot', range:435, radius:19, power:1.5, magic:true, pierce:true, root:1.3 },
    { shape:'self', range:0, radius:300, power:2.5, magic:true, slow:2, heal:3.9 }
  ]
}
