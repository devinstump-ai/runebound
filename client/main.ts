import {Net} from './net.ts'
import {HEROES} from '../shared/heroes.ts'
import type {HeroId,Lobby,Mode,Frame,Team} from '../shared/types.ts'
import { $, icon, glyphs, ids, portrait, labels, teamName, abilityKeys, toast,clock } from './icons.ts'
import {settings,save,sound,unlock} from './audio.ts'
import type {Battle} from './battle.ts'

const main=$('main'), dialog=$<HTMLDialogElement>('#dialog')
const net=new Net(receive)
const params=new URLSearchParams(location.search)
let invite=(params.get('room')||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6)
let name='', mode:Mode='kingdom', selected:HeroId='vanguard'
try {name=localStorage.getItem('rb-name')||''}catch{}
if(!/^[\p{L}\p{N} _-]{1,18}$/u.test(name))name=''
let screen=invite?'join':'home',status='connecting', lobby:Lobby|undefined
let battle:Battle|undefined, latest:Frame|undefined, loading=false
let pending='', filter='public'
const field=$('#field')
const tools=()=>`<button aria-label="${settings.volume?'Mute':'Unmute'}" title="Toggle sound" data-a="sound">${icon(settings.volume?'sound':'mute',21)}</button>
 <button data-a="full" title="Fullscreen" aria-label="Fullscreen">${icon('full')}</button>
 <button data-a="settings" title="Settings" aria-label="Settings">${icon('settings',21)}</button>`
function chrome(){
 $('header').innerHTML=`<button data-a="home" class="brand" aria-label="Runebound home"><img alt="" src="/sigil.svg"></button>
 <nav>${[['home','Home'],['heroes','Heroes'],['guide','How to play']].map(([id,text])=>`<button data-a="${id}" class="${screen===id?'active':''}">${text}</button>`).join('')}</nav>
 <div class="utilities"><button data-a="name" class="profile" title="Edit guest name">${icon('player',18)} <span>${name||'Guest'}</span>${icon('edit',13)}</button>${tools()}</div>`
 $('footer').innerHTML=`<span id="server"></span><span class="version">v0.1.0 <b>◆</b> Alpha</span>`
 connection()
}
function connection(){
 $('#server').innerHTML=`<i class="${status}"></i>${status==='online'?'Server online':status==='connecting'?'Connecting…':'Reconnecting…'} ${status==='online'?`<em></em>${icon('bars',15)} ${net.latency} ms`:''}`
 document.body.classList.toggle('disconnected',status!=='online')
}
const back=(id='home')=>`<button class="back" data-a="${id}">${icon('back',18)}Back</button>`
const heading=(title:string,tag='',b='home')=>`<div class="heading">${back(b)}<div><small>${tag}</small><h2>${title}</h2></div></div>`
const action=(id:string,label:string,ic='',className='cta')=>`<button class="${className}" data-a="${id}">${ic?icon(ic,21):''}${label}</button>`
function home(){
 return `<div class="landing">
 <div class="title"><div class="crest"><b></b><img alt="" src="/sigil.svg"><b></b></div>
 <h1><img src="/title.svg" alt="RUNEBOUND"></h1>
 <div class="tagline"><i></i>Dark Fantasy Action MOBA<i></i></div></div>
 <div class="launch">${action('play','Play Now','swords','cta primary')}
 <div class="quick">${action('practice','Practice','target','flat')}<b>◆</b>${action('join','Join Room','key','flat')}</div></div></div>`
}
const arenas=()=> (['kingdom','duel'] as Mode[]).map((key,i)=>`<button class="arena ${mode===key?'chosen':''}" data-a="mode" data-key="${key}">
 <span class="art ${key}"></span><span class="modebody"><strong>${i?'1v1':'3v3'}</strong><span class="spec">${icon('clock',14)}${i?'5–12':'15–25'} min</span>
 <h3>${labels[key]}</h3><span>${i?'Single lane · Health relics · Level 3 start':'Three lanes · Jungle camps · Neutral boss'}</span></span>
 ${mode===key?`<i>${icon('check')}</i>`:''}</button>`).join('')
function play(){
 const solo=filter==='practice'
 return `<section class="wrap play">${heading(solo?'Practice':'Choose a battleground',solo?'Train against AI':'Play')}
 <div class="arenas">${arenas()}</div>
 <div class="actions">${solo?action('practice-start','Practice vs AI','target'):action('public','Find Match','swords')+action('private','Create Room','lock','secondary')}</div>
 <div class="actions minor">${solo?action('play','Play online','swords','flat'):action('practice','Practice vs AI','target','flat')+action('join','Join with code','key','flat')}</div></section>`
}
function nameField(){return `<label>Guest name<input id="username" maxlength="18" autocomplete="nickname" placeholder="Enter your name" required value="${name}"></label>`}
function join(){
 return `<section class="panel small">${heading('Join a room','Private invitation')}<form id="join">${nameField()}
 <label>Room code<input required id="code" maxlength="6" minlength="6" placeholder="ABC123" autocomplete="off" value="${invite}"></label>
 <button class="cta">${icon('key')} Join room</button></form></section>`
}
function roster(id:HeroId){
 return `<div class="roster">${ids.map(h=>`<button data-a="hero" data-key="${h}" class="${h===id?'chosen':''}">${portrait(h)}<span>${HEROES[h].name}</span></button>`).join('')}</div>`
}
function details(id:HeroId){
 const h=HEROES[id]
 return `<div class="kit"><div class="heroName"><h3>${h.name}</h3><small>${h.role}</small></div>
 <p>${icon('sword',16)} ${h.primary} <b>·</b> ${h.hp} HP <b>·</b> ${h.armor} Armor <b>·</b> ${h.speed} Speed</p>
 <p class="passive">${h.passive}</p>
 <div class="abilities">${h.abilities.map((a,i)=>`<div><span class="glyph g${i}">${icon(glyphs[id][i],22)}<kbd>${abilityKeys[i]}</kbd></span><span><strong>${a.name} <em>${a.cost} MP · ${a.cd}s</em></strong>${a.desc}</span></div>`).join('')}</div></div>`
}
function gallery(){
 return `<section class="wrap gallery">${heading('Heroes','The roster')}${roster(selected)}
 <div class="panel bio">${portrait(selected)}${details(selected)}</div>
 <div class="actions">${action('play','Play as '+HEROES[selected].name,'swords')}</div></section>`
}
const bindings=[['W A S D','Move'],['Mouse','Aim'],['Left click','Primary attack · hold to repeat'],['Q E R','Cast abilities'],['F','Ultimate · unlocks at level 5'],['Space','Dodge'],['B','Recall to base · 3v3'],['P','Equipment shop'],['Tab','Hold scoreboard'],['1 2 3','Upgrade Q, E or R'],['Right click','Ping field or minimap'],['Esc','Settings']]
function guide(){
 return `<section class="wrap guide">${heading('How to play','Field guide')}<div class="panel guidebox">
 <article><h3>Break the enemy core</h3>
 <p>Escort your minions into tower range. Take down the defenses, then attack the core to win. Hold left click to keep striking where you aim.</p>
 <h4>${labels.kingdom} · 3v3</h4><p>Split across three lanes, watch the fog and rotate through the jungle. Hunt the boss for a team advantage. Recall to spend gold at base.</p>
 <h4>${labels.duel} · 1v1</h4><p>Fight over the health relics on one frozen lane. Destroy both towers to open the core. Buy before leaving spawn and after each respawn.</p>
 <h4>Build your hero</h4><p>Last-hit enemies for bonus gold. Buy up to six different items and spend skill points on your abilities. All progression resets each match.</p></article>
 <article><h3>Controls</h3>${bindings.map(([k,v])=>`<div class="binding"><kbd>${k}</kbd>${v}</div>`).join('')}</article></div></section>`
}
function room(l:Lobby){
 const p=l.players.find(p=>p.id===net.id)!
 const host=net.id===l.host, bots=l.players.some(p=>p.bot), cap=l.mode==='duel'?2:6
 selected=p.hero
 const team=(n:Team)=>{
   const members=l.players.filter(o=>o.team===n)
   return `<article class="team t${n}"><h4>${teamName[n]} ${n===p.team?'<em>Your team</em>':action('swap','Switch','','flat')}</h4>
    ${Array.from({length:cap/2},(_,i)=>{
     const o=members[i]
     return o?`<div>${portrait(o.hero)}<div><strong>${o.name}${o.id===p.id?' · You':o.bot?' · AI':''}</strong>${HEROES[o.hero].name}</div><small>${!o.online?'Offline':o.ready?icon('check'):'…'}</small></div>`:'<div class="vacant">Waiting for player…</div>'
    }).join('')}</article>`
 }
 return `<section class="wrap lobby">
 <div class="heading">${action('leave','Leave','exit','back')}<div><small>${l.kind==='practice'?'Practice':l.kind==='public'?'Public match':'Private room'} · ${cap/2}v${cap/2}</small><h2>${labels[l.mode]}</h2></div>
 ${l.kind!=='practice'?`<button title="Copy invite link" class="invite" data-a="copy"><small>Room code</small><strong>${l.code} ${icon('link',16)}</strong></button>`:''}</div>
 <div class="lobbygrid"><div class="panel pick"><div class="row"><h3>Choose your hero</h3>${action('random','Random','dice','flat')}</div>${roster(p.hero)}${details(p.hero)}</div>
 <div class="panel seats">${team(0)}${team(1)}
 <div class="ready">${host&&l.kind!=='practice'&&(bots||l.players.length<cap)?action('fill',bots?'Remove AI':'Fill with AI',bots?'close':'add','flat'):''}
 ${action('ready',p.ready?'Cancel Ready':l.kind==='practice'?'Start practice':'Ready',p.ready?'close':'check',p.ready?'secondary':'cta')}
 <p>${l.players.filter(o=>o.ready).length} / ${cap} ready</p></div></div></div></section>`
}
function show(next:string){
 screen=next
 document.body.dataset.screen=screen
 chrome()
 main.innerHTML=screen==='home'?home():screen==='play'?play():screen==='heroes'?gallery():screen==='guide'?guide():screen==='join'?join():screen==='lobby'&&lobby?room(lobby):''
 main.scrollTop=0
}
function modal(title:string,content:string){
 dialog.innerHTML=`<button class="x" data-a="close" aria-label="Close">${icon('close')}</button><h2>${title}</h2>${content}`
 if(!dialog.open)dialog.showModal()
}
function options(){
 modal('Settings',`<div class="preferences">
 <label>Master volume<input type="range" min="0" max="1" step=".01" id="volume" value="${settings.volume}"></label>
 <label>Music<input type="checkbox" id="music" ${settings.music?'checked':''}></label>
 <label>Ambient effects<input type="checkbox" id="effects" ${settings.effects?'checked':''}></label>
 <label>Game zoom<input id="zoom" type="range" min=".85" max="1.35" step=".05" value="${settings.zoom}"></label>
 ${action('full','Toggle fullscreen','full','secondary')}
 ${battle?action('confirm-leave','Leave match','exit','flat'):''}
 ${action('close',battle?'Resume':'Done')}</div>`)
}
dialog.addEventListener('input',e=>{
 const el=e.target as HTMLInputElement
 if(el.id==='music'||el.id==='effects')settings[el.id]=el.checked
 if(el.id==='volume'||el.id==='zoom')settings[el.id]=Number(el.value)
 save()
 document.body.classList.toggle('still',!settings.effects)
 chrome()
})
function askName(kind:string){
 pending=kind
 modal('Guest name',`<form id="nameForm">${nameField()}<p>Use up to 18 letters, numbers, spaces, hyphens or underscores.</p><button class="cta">${kind?'Continue':'Save name'}</button></form>`)
 dialog.querySelector('input')?.focus()
}
function enter(kind:string){
 if(!name){askName(kind);return}
 net.send({t:'enter',kind,name,mode,hero:selected,code:invite})
}
document.addEventListener('submit',e=>{
 e.preventDefault()
 const form=e.target as HTMLFormElement
 const input=form.querySelector<HTMLInputElement>('#username')!
 if(!/^[\p{L}\p{N} _-]{1,18}$/u.test(input.value.trim())){
   input.setCustomValidity('Enter 1–18 letters, digits, spaces, underscores or hyphens.')
   input.reportValidity()
   input.oninput=()=>input.setCustomValidity('')
   return
 }
 name=input.value.trim()
 try{localStorage.setItem('rb-name',name)}catch{}
 dialog.close()
 chrome()
 if(form.id==='join'){invite=$<HTMLInputElement>('#code').value.trim().toUpperCase();enter('join')}
 else if(pending) enter(pending)
})
document.addEventListener('pointerdown',unlock,{once:true})
document.addEventListener('click',async e=>{
 const btn=(e.target as HTMLElement).closest<HTMLButtonElement>('button[data-a]')
 if(!btn)return
 const a=btn.dataset.a!, key=btn.dataset.key!
 sound('click')
 switch(a){
  case 'name':askName('');break
  case 'sound':settings.volume=settings.volume?0:.42;save();chrome();break
  case 'settings':options();break
  case 'full':try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('Fullscreen is unavailable in this browser.')};break
  case 'close':dialog.close();break
  case 'confirm-leave':modal('Leave this match?',`<p>An AI will take your place for the rest of this match.</p><div class="actions">${action('leave','Leave')+action('close','Stay','','secondary')}</div>`);break
  case 'home':case 'heroes':case 'guide':case 'join':show(a);break
  case 'play':case 'practice':filter=a;show('play');break
  case 'mode':mode=key as Mode;show('play');break
  case 'public':case 'private':case 'practice-start':enter(a==='practice-start'?'practice':a);break
  case 'hero':case 'random':
   if(lobby)net.send({t:'hero',hero:a==='random'?'random':key})
   else {selected=key as HeroId;show('heroes')}
   break
  case 'swap':net.send({t:'team',team:1-lobby!.players.find(p=>p.id===net.id)!.team});break
  case 'ready':net.send({t:'ready',ready:!lobby!.players.find(p=>p.id===net.id)!.ready});break
  case 'fill':case 'rematch':case 'leave':dialog.close();net.send({t:a});break
  case 'copy':{
    const url=location.origin+'/?room='+lobby!.code
    try{await navigator.clipboard.writeText(url);toast('Invite link copied')}
    catch{modal('Invite link',`<input value="${url}" readonly>`);dialog.querySelector('input')!.select()}
  }
 }
})
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||dialog.open)return
 e.preventDefault()
 if(battle&&screen==='battle'){if(!battle.closeShop())options()}
 else if(!lobby&&screen!=='home')show('home')
})
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()})
dialog.addEventListener('close',()=>{if(!dialog.open)dialog.replaceChildren()})
async function loadMatch(l:Lobby){
 if(loading||battle)return
 loading=true
 dialog.close()
 show('loading')
 main.innerHTML=`<section class="loading"><img src="/sigil.svg"><small>Entering the arena</small><h2>${labels[l.mode]}</h2><div class="loader"></div></section>`
 try{
   const [{Battle}]=await Promise.all([import('./battle.ts'),new Promise(resolve=>setTimeout(resolve,600))])
   if(lobby?.phase!=='playing'||lobby.code!==l.code)return
   field.hidden=false
   screen='battle'
   document.body.dataset.screen=screen
   battle=new Battle(l,net)
   if(latest)battle.frame(latest)
   sound('start')
 }catch(err){
   console.error(err)
   main.innerHTML=`<section class="panel small">Unable to load the arena. ${action('leave','Return home')}</section>`
 }finally{loading=false}
}
function stop(){
 battle?.destroy()
 battle=undefined
 field.hidden=true
 dialog.close()
}
async function results(l:Lobby,f:Frame){
 stop()
 show('ended')
 const win=f.winner===l.players.find(p=>p.id===net.id)?.team
 sound(win?'win':'lose')
 const {scores}=await import('./hud.ts')
 if(screen!=='ended')return
 main.innerHTML=`<section class="wrap results"><small>${labels[l.mode]} · ${clock(f.time)}</small><h2>${win?'Victory':'Defeat'}</h2>
 <div class="panel">${scores(f,net.id)}</div>
 <div class="actions">${action('rematch','Rematch','swords')}${action('leave','Leave','exit','secondary')}</div></section>`
}
function receive(msg:any){
 switch(msg.t){
  case 'status':status=msg.status;connection();break
  case 'error':toast(msg.message);break
  case 'left':stop();lobby=latest=undefined;invite='';history.replaceState({},'','/');show('home');break
  case 'state':{
    const l:Lobby=msg.lobby
    lobby=l
    if(l.phase==='lobby'){
      if(battle||screen!=='lobby')stop()
      latest=undefined
      show('lobby')
    }else if(l.phase==='playing')void loadMatch(l)
    else if(latest)void results(l,latest)
    break
  }
  case 'frame':latest=msg.frame;battle?.frame(msg.frame);break
 }
}
$('#embers').innerHTML=Array.from({length:36},()=>`<i style="left:${Math.random()*100}%;animation-delay:-${Math.random()*15}s;animation-duration:${7+Math.random()*8}s"></i>`).join('')
document.body.classList.toggle('still',!settings.effects)
show(screen)
net.connect()
setInterval(connection,2500)
