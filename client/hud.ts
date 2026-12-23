import type {Net} from './net.ts'
import type {Lobby,Frame,Point,Unit,Team} from '../shared/types.ts'
import {HEROES} from '../shared/heroes.ts'
import {MAPS} from '../shared/maps.ts'
import {ITEMS,ITEM_BY_ID} from '../shared/items.ts'
import {itemArt} from './art/items.ts'
import {$,icon,portrait,glyphs,abilityKeys,clock,teamName,toast} from './icons.ts'

const coins=icon('coin',17)
function itemIcon(id:string){
 const item=ITEM_BY_ID.get(id)!
 return `<img class="itemicon" src="${itemArt(id)}" alt="${item.name}" title="${item.name} · ${item.desc}">`
}
function pack(items:string[]){
 return Array.from({length:6},(_,i)=>`<i>${items[i]?itemIcon(items[i]):''}</i>`).join('')
}
const kills=(f:Frame,n:number)=>f.scores.reduce((sum,p)=>sum+(p.team===n?p.kills:0),0)
export function scores(f:Frame,id:string){
 return [0,1].map(n=>`<div class="score t${n}"><h4>${teamName[n]} · ${kills(f,n)} kills</h4>
 <table><thead><tr><th>Hero</th><th>Lv</th><th>K / D / A</th><th title="Minion kills">CS</th><th>Gold</th><th>Damage</th><th>Equipment</th></tr></thead>
 <tbody>${f.scores.filter(v=>v.team===n).map(p=>`<tr class="${p.id===id?'you':''}"><td>${portrait(p.hero)}<span>${p.name}</span></td><td>${p.level}</td><td>${p.kills} / ${p.deaths} / ${p.assists}</td><td>${p.cs}</td><td>${Math.floor(p.gold)}</td><td>${Math.round(p.damage)}</td><td><div class="slots">${pack(p.items)}</div></td></tr>`).join('')}</tbody></table></div>`).join('')
}
const update=(s:string,value:string)=>{
 const el=$(s)
 if(el.textContent!==value)el.textContent=value
}
const progress=(s:string,cur:number,max:number)=>{$(s).style.width=(max?Math.min(100,100*cur/max):100)+'%'}
const gauges=['hp','mp','xp']
const filters=['All','Attack','Magic','Defense','Utility']
export class HUD{
 shopping=false
 private lobby:Lobby
 private net:Net
 private team:Team
 private ctx:CanvasRenderingContext2D
 private last?:Frame
 private stamp=0
 private statStamp=0
 private abort=new AbortController()
 constructor(lobby:Lobby,net:Net){
   this.lobby=lobby;this.net=net
   const p=lobby.players.find(p=>p.id===net.id)!
   this.team=p.team
   const hero=HEROES[p.hero]
   const skills=[...hero.abilities,{name:'Dodge',desc:'Evade damage and move in your travel direction or toward the cursor.',cost:0,cd:4.1}]
   $('#hud').innerHTML=`<div class="tally">
     <strong id="blue"></strong><time id="timer"></time><strong id="red"></strong>
   </div>
   <div id="allies">${lobby.players.filter(o=>o.team===p.team).map(o=>`<div title="${o.name} · ${HEROES[o.hero].name}" id="ally-${o.id}">${portrait(o.hero)}<i></i><b></b></div>`).join('')}</div>
   <div class="panel ingame-tools">${icon('bars',16)}<span id="latency"></span><button data-h="board" title="Scoreboard (Tab)">${icon('book',17)}</button><button data-a="settings" title="Settings (Esc)">${icon('settings',19)}</button></div>
   <div id="feed"></div><div id="activity"></div>
   <div class="legend"><span>Tab</span> Scores · <span>Esc</span> Menu${lobby.mode==='kingdom'?' · <span>B</span> Recall':''}</div>
   <div class="dock panel">
    <div class="face" title="${hero.name} · ${hero.passive}">${portrait(p.hero)}<b id="lv"></b></div>
    <div class="gauges">${gauges.map(k=>`<div class="${k}"><i></i><span></span></div>`).join('')}</div>
    <div class="powers">${skills.map((a,i)=>`<div class="ability"><span class="glyph g${i}">${icon(i===4?'dash':glyphs[p.hero][i],27)}<b></b><kbd>${abilityKeys[i]}</kbd></span>
     <span class="rank"></span><div class="tip"><strong>${a.name}</strong><p>${a.desc}</p><small>${a.cost} MP · ${a.cd}s${i===3?' · Level 5':''}</small></div>
     <button hidden data-h="upgrade" data-idx="${i}" title="Upgrade ${a.name} (${i+1})">+</button></div>`).join('')}</div>
    <div class="wallet"><button data-h="shop" id="goldbutton">${coins}<b id="gold"></b> <kbd>P</kbd></button><div id="pack" class="slots"></div></div>
   </div>
   <div class="mapbox panel"><canvas id="mini" width="390" height="${lobby.mode==='duel'?152:260}" title="Hold left click to scout · Right click to ping"></canvas></div>
   <div id="buynow" hidden>Press <kbd>P</kbd> to buy equipment</div>
   <div id="lost">Connection lost · Rejoining…</div>
   <section id="stats" class="panel" hidden></section>
   <section id="store" class="panel" hidden>
    <div class="row"><h3>Equipment shop</h3><div>${coins} <strong id="balance"></strong></div><button data-h="shop" aria-label="Close shop">${icon('close')}</button></div>
    <p id="rule"></p>
    <div id="filters">${filters.map((s,i)=>`<button data-h="filter" data-idx="${i}" class="${i?'':'current'}">${s}</button>`).join('')}</div>
    <div id="goods">${ITEMS.map((o,i)=>`<button data-h="buy" data-idx="${i}" title="Buy ${o.name}">${itemIcon(o.id)}
     <span><strong>${o.name}</strong><br>${o.desc}</span><b>${o.cost}</b></button>`).join('')}</div>
    <div class="owned"><small>Inventory</small><span>Select an item below to sell it for 70%.</span></div><div id="owned"></div>
   </section>`
   this.ctx=$<HTMLCanvasElement>('#mini').getContext('2d')!
   const signal=this.abort.signal
   $('#hud').addEventListener('click',e=>{
     const btn=(e.target as HTMLElement).closest<HTMLButtonElement>('button[data-h]')
     if(!btn)return
     const idx=Number(btn.dataset.idx)
     switch(btn.dataset.h){
       case 'filter':
         this.filter(idx)
         break
       case 'board':this.board($('#stats').hidden);break
       case 'shop':this.shop(!this.shopping);break
       case 'upgrade':net.send({t:'upgrade',slot:idx});break
       case 'buy':case 'sell':{
         const s=this.last!.self, item=ITEMS[idx]
         if(!s.shop){toast('The shop is locked outside spawn.');return}
         if(btn.dataset.h==='buy'){
           if(s.items.length>=6){toast('Inventory full. Sell an item first.');return}
           if(s.items.includes(item.id)){toast('You already own this item.');return}
           if(item.cost>s.gold){toast('Not enough gold.');return}
         }
         net.send({t:btn.dataset.h,item:item.id})
       }
     }
   },{signal})
 }
 private filter(idx:number){
   document.querySelectorAll('#filters button').forEach((b,i)=>b.classList.toggle('current',i===idx))
   const keys=[[],['damage','haste','crit','leech'],['magic','mana'],['armor','hp','regen'],['cdr','speed','regen']]
   document.querySelectorAll<HTMLElement>('#goods button').forEach((b,i)=>{
     b.hidden=idx>0&&!keys[idx].some(k=>k in ITEMS[i].stats)
   })
 }
 board(open:boolean){
   if(open)this.shop(false)
   $('#stats').hidden=!open
   if(open&&this.last)$('#stats').innerHTML=scores(this.last,this.net.id)
 }
 shop(open:boolean){
   if(open)this.board(false)
   this.shopping=open
   $('#store').hidden=!open
   if(open&&this.last)this.updateStore(this.last)
 }
 private updateStore(f:Frame){
   const s=f.self
   update('#balance',String(s.gold))
   update('#rule',s.shop?'Spend gold on up to six different items.':this.lobby.mode==='duel'?'Shop closed. Buy after respawning, before leaving the bridge entrance.':'Return to base with B or buy while waiting to respawn.')
   document.querySelectorAll<HTMLButtonElement>('#goods button').forEach((b,i)=>{
     const item=ITEMS[i]
     b.classList.toggle('locked',!s.shop||s.gold<item.cost||s.items.length>=6)
     b.classList.toggle('have',s.items.includes(item.id))
     b.querySelector('b')!.textContent=s.items.includes(item.id)?'Owned':String(item.cost)
   })
   const owned=$('#owned')
   if(owned.dataset.ids!==s.items.join('/')+s.shop){
    owned.dataset.ids=s.items.join('/')+s.shop
    owned.innerHTML=Array.from({length:6},(_,i)=>{
     const o=ITEM_BY_ID.get(s.items[i])
     return o?`<button data-h="sell" data-idx="${ITEMS.indexOf(o)}" title="Sell ${o.name}">${itemIcon(o.id)}+${Math.floor(o.cost*7/10)}</button>`:'<i></i>'
    }).join('')
   }
 }
 update(f:Frame,u:Unit){
   const s=f.self,old=this.last
   this.last=f
   update('#blue',String(kills(f,0)));update('#red',String(kills(f,1)))
   update('#timer',clock(f.time))
   update('#latency',this.net.latency+' ms')
   update('#lv',String(u.level));update('#gold',String(Math.floor(s.gold)))
   progress('.hp i',u.hp,u.maxHp);progress('.mp i',s.mana,s.maxMana);progress('.xp i',s.xp,s.nextXp)
   update('.hp span',u.hp+' / '+u.maxHp);update('.mp span',s.mana+' / '+s.maxMana)
   $('.xp').title=s.nextXp?s.xp+' / '+s.nextXp+' XP':'Max level'
   if(!old||old.self.items.join()!==s.items.join())$('#pack').innerHTML=pack(s.items)
   if(!old||old.feed.join()!==f.feed.join())$('#feed').innerHTML=f.feed.map(text=>`<div>${text}</div>`).join('')
   for(const p of f.units){
     if(p.kind!=='hero'||p.team!==this.team)continue
     const id='#ally-'+p.id
     progress(id+' i',p.hp,p.maxHp)
     update(id+' b',p.dead?String(Math.ceil(p.dead)):'')
   }
   document.querySelectorAll<HTMLElement>('.ability').forEach((el,i)=>{
     const lock=i===3&&!s.ranks[3]
     const muted=i<4&&s.mana<HEROES[u.hero!].abilities[i].cost
     const cover=el.querySelector('b')!,cd=s.cd[i]
     cover.textContent=lock?'LV 5':cd>0?(cd>1?String(Math.ceil(cd)):cd.toFixed(1)):muted?'MP':''
     const rank=el.querySelector<HTMLElement>('.rank')!
     rank.textContent='◆'.repeat(s.ranks[i]||0)
     el.querySelector('button')!.hidden=i>2||!s.points||s.ranks[i]>=5
   })
   update('#activity',u.dead?'Respawning in '+Math.ceil(u.dead)+'s':u.recall?'Recalling · '+Math.ceil(u.recall)+'s':u.stun?'Stunned':u.slow?'Slowed':u.buff?'Wyrm blessing · '+Math.ceil(u.buff)+'s':'')
   $('#buynow').hidden=!s.shop||this.shopping||!!s.items.length||!!u.dead
   if(this.shopping&&(!old||s.gold!==old.self.gold||s.shop!==old.self.shop))this.updateStore(f)
   if(!$('#stats').hidden&&performance.now()-this.statStamp>300){
     $('#stats').innerHTML=scores(f,this.net.id);this.statStamp=performance.now()
   }
 }
 map(f:Frame,o:Point,w:number,h:number,now:number){
   if(now-this.stamp<66)return
   this.stamp=now
   const c=this.ctx,m=MAPS[this.lobby.mode],W=c.canvas.width,H=c.canvas.height
   const x=W/m.width,y=H/m.height,ice=this.lobby.mode==='duel'
   c.fillStyle=ice?'#0f1e32':'#0e2326'
   c.fillRect(0,0,W,H)
   c.strokeStyle=ice?'#415577':'#414138'
   c.lineWidth=ice?55:15
   c.lineJoin=c.lineCap='round'
   for(const lane of m.lanes){
     c.beginPath()
     for(const p of lane)c.lineTo(p.x*x,p.y*y)
     c.stroke()
   }
   if(!ice){
     c.fillStyle='#081919'
     for(const t of m.walls){c.beginPath();c.arc(t.x*x,t.y*y,t.r*x,0,Math.PI*2);c.fill()}
     c.fillStyle='#8c6343'
     for(const p of [...m.camps,m.boss!])c.fillRect(p.x*x-4,p.y*y-4,8,8)
   }
   for(const u of f.units){
     if(u.dead||u.id===this.net.id)continue
     const a=u.x*x,b=u.y*y
     c.fillStyle=u.team===0?'#58befb':u.team===1?'#ff6864':u.kind==='relic'?'#8affbf':'#efb65c'
     c.strokeStyle='#080b16';c.lineWidth=2.5
     const size=u.kind==='hero'?8:u.kind==='minion'?3:u.kind==='core'||u.kind==='boss'?11:6
     c.beginPath()
     if(u.kind==='tower'||u.kind==='core')c.rect(a-size,b-size,size*2,size*2)
     else c.arc(a,b,size,0,Math.PI*2)
     if(size>4)c.stroke()
     c.fill()
   }
   c.strokeStyle='#fff9';c.lineWidth=2
   c.strokeRect(o.x*x,o.y*y,w*x,h*y)
   const me=f.units.find(v=>v.id===this.net.id)!
   if(!me.dead){
     c.fillStyle='#fff4ac'
     c.beginPath();c.arc(me.x*x,me.y*y,8,0,Math.PI*2);c.fill();c.stroke()
   }
   for(const p of f.effects)if(p.kind==='ping'){
     c.strokeStyle='#fff5a2';c.lineWidth=4;c.beginPath()
     c.arc(p.x*x,p.y*y,8+((now/28)%19),0,2*Math.PI);c.stroke()
   }
 }
 destroy(){this.abort.abort();$('#hud').replaceChildren()}
}
