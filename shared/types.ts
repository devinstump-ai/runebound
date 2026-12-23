export type Mode='duel'|'kingdom'
export type Team=0|1
export type HeroId='vanguard'|'berserker'|'ranger'|'arcanist'|'shade'|'warden'
export type Point={x:number,y:number}
export type Player={id:string,name:string,hero:HeroId,team:Team,bot:boolean,ready:boolean,online:boolean}
export type Lobby={code:string,mode:Mode,kind:'public'|'private'|'practice',players:Player[],host:string,phase:'lobby'|'playing'|'ended'}
export type Input={seq:number,x:number,y:number,angle:number,attack:boolean,cast?:'q'|'e'|'r'|'f'|'space'|'b',distance?:number}
export type Ability={name:string,desc:string,cd:number,cost:number,range:number}
export type HeroDef={name:string,role:string,passive:string,primary:string,hp:number,speed:number,abilities:Ability[]} // Q E R F
export type Item={id:string,name:string,cost:number,desc:string}
export type Kind='hero'|'minion'|'tower'|'core'|'monster'|'boss'|'relic'
export type Unit=Point & {
 id:string,kind:Kind,team:Team|2,hero?:HeroId,name?:string,angle:number,r:number,hp:number,maxHp:number,
 shield?:number,level?:number,dead?:number,attack?:number,moving?:boolean,stun?:number,slow?:number,dodge?:number,recall?:number,
 variant?:string,buff?:number
} // dead,attack,stun,slow,dodge,recall,buff = seconds remaining. Dead nonheroes removed.
export type Projectile=Point & {id:string,team:Team|2,angle:number,r:number,color:string}
export type Effect=Point & {id:string,kind:string,r:number,color:string,life:number,duration:number,text?:string,angle?:number,team?:Team|2}
export type Score={id:string,name:string,team:Team,hero:HeroId,kills:number,deaths:number,assists:number,cs:number,level:number,items:string[],damage:number,gold:number}
export type Self={seq:number,mana:number,maxMana:number,xp:number,nextXp:number,gold:number,speed:number,cd:number[],ranks:number[],points:number,items:string[],shop:boolean} // cd=Q E R F Space, ranks=Q E R F
export type Frame={time:number,units:Unit[],shots:Projectile[],effects:Effect[],scores:Score[],self:Self,winner:Team|null,feed:string[]}
export type Command={t:'input',input:Input}|{t:'buy'|'sell',item:string}|{t:'upgrade',slot:number}|{t:'ping',x:number,y:number}
// server/sim.ts exports class Sim with constructor(mode:Mode,players:Player[]), tick():void (1/30s),
// command(id:string,c:Command):void, setBot(id:string,bot:boolean):void, frame(id:string):Frame, winner:Team|null
// shared/heroes.ts exports HEROES:Record<HeroId,HeroDef>, shared/items.ts exports ITEMS:Item[].
// shared/maps.ts exports MAPS[mode]={width,height,lanes:Point[][],walls:{x,y,r}[],cores:[Point,Point],
// spawns:[Point,Point],towers:[Point[],Point[]],camps:Point[],relics:Point[],boss:Point|null}, move(mode,x,y,r=16):Point
// client/net.ts exports class Net with constructor(receive:(message:any)=>void), connect():void, send(message:any):void, close():void, latency:number, id:string.
// Client messages Command or {t:'enter', name, mode, kind:'public'|'private'|'practice'|'join', code?}, {t:'hero',hero}, {t:'team',team},
// {t:'ready',ready:boolean}, {t:'fill'}, {t:'leave'}, {t:'rematch'}
// Server {t:'session',id}, {t:'state',lobby:Lobby}, {t:'frame',frame:Frame}, {t:'error',message}, {t:'left'}, {t:'status',status:'connecting'|'reconnecting'|'online'}.

