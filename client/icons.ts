// Small engraved interface glyphs. All artwork uses a common 24 unit grid.
const icons:Record<string,string>={
 swords:'M3 3l5 1 12 13-3 3L4 8zM14 20l6-6m-2 4 4 4M14 8l4-4 4-1-1 5-4 4M9 14l-5 6-1-1 4-6M4 14l6 6M6 18l-4 4',
 helm:'M4 19V9q0-5 8-7 8 2 8 7v10l-5 3v-8l5-4-8 2-8-2 5 4v8l-5-3M12 2v7',
 book:'M12 6Q7 3 2 4v15q6-1 10 2 4-3 10-2V4q-5-1-10 2v15M6 8l3 1M6 12l3 1M16 9l3-1M16 13l3-1',
 home:'M3 21V7h3v3h3V4l3-2 3 2v6h3V7h3v14H3zM10 21v-5l2-2 2 2v5',
 settings:'M9 5 10 2h4l1 3 2 1 3-1 2 4-2 2v2l2 2-2 4-3-1-2 1-1 3h-4l-1-3-2-1-3 1-2-4 2-2v-2L2 9l2-4 3 1zM15.5 12a3.5 3.5 0 1 0-7 0 3.5 3.5 0 0 0 7 0',
 full:'M3 9V3h6M15 3h6v6M3 15v6h6M15 21h6v-6',
 sound:'M3 9h4l6-5v16l-6-5H3zM16 9q3 3 0 6M19 5q6 7 0 14',
 mute:'M3 9h4l6-5v16l-6-5H3zM17 9l5 6M22 9l-5 6',
 exit:'M14 5H4v14h10M10 12h12M17 7l5 5-5 5',
 player:'M16 7a4 4 0 1 0-8 0 4 4 0 0 0 8 0M4 21v-2q0-6 8-6t8 6v2z',
 add:'M12 5v14M5 12h14',
 edit:'m4 16 13-13 4 4-13 13-5 1zM14 6l4 4',
 key:'M12 8a5 5 0 1 1 4 4l-9 9H3v-4l2-2h3v-3zM17 7h.5',
 target:'M20 12a8 8 0 1 1-8-8M15 12a3 3 0 1 1-3-3M12 12l9-9M16 8V4l4-3v4h3l-3 3z',
 back:'M20 12H4m7-7-7 7 7 7',
 dice:'m3 6 15-4 4 16-16 4zM8 9h.3M16 15h.3M10 16h.3M15 7h.3M12 12h.3',
 link:'M10 7l3-3a5 5 0 0 1 7 7l-3 3M14 17l-3 3a5 5 0 0 1-7-7l3-3m1 6 8-8',
 close:'M5 5l14 14M19 5 5 19',
 check:'M3 12l6 6L21 5',
 clock:'M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0M12 6v6l4 3',
 bars:'M4 19v-3m5 3v-7m5 7V8m5 11V4',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3',
 shop:'M5 11l-2-6h18l-2 6M4 11v10h16V11m-10 10v-7h4v7M2 11h20M6 2h12',
 coin:'M20 9a8 6 0 1 1-16 0 8 6 0 0 1 16 0M4 9v6a8 6 0 0 0 16 0V9M12 6l3 3-3 3-3-3z',
 shield:'M12 2l9 4-2 10-7 6-7-6L3 6zM12 3v18M5 8l7 4 7-4',
 bolt:'m14 2-11 12h8l-2 8 12-13h-9z',
 sword:'M7 14 18 3l4-1-1 5-11 10zM4 11l9 9M2 22l6-6',
 star:'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3zM5 3v4M3 5h4M19 17v4m-2-2h4',
 bow:'M3 5q17-1 16 16L3 5zM6 18 21 3m-5 0h5v5M2 18l4-4v4h4l-4 4',
 leaf:'M3 21 15 9M6 18C-1 7 13 6 21 3c-2 9-3 22-15 15M12 12v-2M10 14l4 1',
 flame:'M12 2q10 9 8 15c-3 7-14 7-16-1q-1-4 3-8l1 5q5-5 4-11zM12 13q-7 8 0 9 6-1 0-9',
 skull:'M5 16q-7-12 7-14 14 2 7 14l-3 1v4H8v-4zM7 10l3 1-1 2-2-1zM17 10l-3 1 1 2 2-1zM12 19v2',
 heart:'M12 21 3 12C-2 3 9 1 12 7c3-6 14-4 9 5zM6 12h3l2-3 2 6 2-3h3',
 crown:'m3 6 5 5 4-8 4 8 5-5-2 12H5zM5 21h14',
 dash:'M6 4l8 8-8 8M14 4l8 8-8 8M1 12h6',
 cross:'M9 2h6v7h7v6h-7v7H9v-7H2V9h7z'
}
export function icon(name:string,size=20){
 return '<svg width="'+size+'" height="'+size+'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+(icons[name]||icons.star)+'"/></svg>'
}
export const glyphs = { vanguard:['dash','shield','sword','crown'],berserker:['sword','heart','flame','bolt'],ranger:['bow','dash','leaf','target'],arcanist:['flame','star','bolt','skull'],shade:['dash','swords','helm','skull'],warden:['leaf','shield','bow','cross'] }
export const ids=Object.keys(glyphs) as (keyof typeof glyphs)[]
export function portrait(id:keyof typeof glyphs){
 const i=ids.indexOf(id)
 return '<span role="img" aria-label="'+id+'" class="portrait" style="background-position:'+i%3*50+'% '+Math.floor(i/3)*100+'%"></span>'
}
export const pad=(v:number)=>String(Math.floor(v)).padStart(2,'0')
export const clock=(time:number)=>pad(time/60)+':'+pad(time%60)
export const labels={duel:'Frostfall Bridge',kingdom:'The Fractured Kingdom'}
export const teamName=['Azure','Crimson']
export const abilityKeys=['Q','E','R','F','Space']
export const $=<T extends HTMLElement=HTMLElement>(s:string)=>document.querySelector<T>(s)!
export function toast(text:string){
 const el=$('#notice')
 el.textContent=text
 el.getAnimations().forEach(a=>a.cancel())
 el.animate([{opacity:1},{opacity:1,offset:.82},{opacity:0}],{duration:3000})
}
