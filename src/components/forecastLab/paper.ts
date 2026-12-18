export const logHeader='date,player,stat,minutes,value'
export function project(raw:string,normal:number,limited:number,now=Date.now()){
  const [head,...lines]=raw.trim().split(/\r?\n/)
  if(head!==logHeader||lines.length<5||lines.length>100)throw Error('Use 5–100 completed games with the exact header.')
  if(!(normal>0&&normal<=600&&limited>=0&&limited<=normal))throw Error('Check the two minutes scenarios.')
  const dates=new Set<string>()
  let identity=''
  const rows=lines.map((line,i)=>{
    const parts=line.split(',').map(x=>x.trim())
    const [day,name,stat,m,v]=parts
    const when=Date.parse(day+'T00:00:00Z')
    const key=name+' · '+stat
    if(parts.length!==5||!name||!stat||(identity&&key!==identity)||dates.has(day)||
      !Number.isFinite(when)||new Date(when).toISOString().slice(0,10)!==day||when>=Math.floor(now/86400000)*86400000||
      ![m,v].every(x=>/^\d+(\.\d+)?$/.test(x)&&Number(x)<=10000)||Number(m)<1||Number(m)>600)
      throw Error('Check date, player, stat and values on row '+(i+2))
    identity=key;dates.add(day)
    return {when,m:Number(m),v:Number(v)}
  }).sort((a,b)=>b.when-a.when)
  const rate=(n:number)=>{
    const sample=rows.slice(0,n)
    return sample.reduce((a,x)=>a+x.v,0)/sample.reduce((a,x)=>a+x.m,0)
  }
  const perMinute=rate(rows.length)
  return {identity,n:rows.length,base:normal*perMinute,limited:limited*perMinute,recent:normal*rate(5)}
}

export type Entry={day:string;event:string;key:string;p:number;fair:number;price:number;stake:number;logged:number;start:number;outcome:null|0|1|'void'}
export function validate(e:Entry){
  return !!e&&typeof e.key==='string'&&!!e.key&&typeof e.event==='string'&&!!e.event.trim()&&
    [e.p,e.fair].every(x=>Number.isFinite(x)&&x>=0&&x<=1)&&Number.isFinite(e.price)&&e.price>1&&e.price<=1000&&
    Number.isFinite(e.stake)&&e.stake>=0&&e.stake<=1&&Number.isFinite(e.logged)&&Number.isFinite(e.start)&&
    e.start>e.logged&&e.start<8640000000000000&&e.logged>0&&new Date(e.start).toISOString().slice(0,10)===e.day&&
    [null,0,1,'void'].includes(e.outcome)
}
export function addEntry(entries:Entry[],e:Entry){
  if(!validate(e)||e.outcome!==null||e.start<=Date.now())throw Error('Use a future kickoff matching the forecast UTC date and a game ID.')
  const day=entries.filter(x=>x.day===e.day)
  if(day.some(x=>x.key.toLowerCase()===e.key.toLowerCase()))throw Error('Already recorded this market for that day.')
  if(e.stake>0&&day.some(x=>x.stake>0&&x.event.trim().toLowerCase()===e.event.trim().toLowerCase()))throw Error('Shared game exposure. Save as observation only.')
  if(day.reduce((a,x)=>a+x.stake,0)+e.stake>3+1e-9)throw Error('Daily paper cap reached. Save as observation only.')
  return [...entries,e]
}
export function score(entries:Entry[]){
  const settled=entries.filter(e=>e.outcome===0||e.outcome===1)
  const loss=(k:'p'|'fair')=>settled.reduce((a,x)=>a+(x[k]-Number(x.outcome))**2,0)/Math.max(1,settled.length)
  return {n:settled.length,model:loss('p'),market:loss('fair'),net:settled.reduce((a,x)=>a+x.stake*(Number(x.outcome)*x.price-1),0)}
}
export function overlap(raw:string){
  const games=new Set<string>(),players=new Set<string>(),flags=new Set<string>()
  for(const line of raw.trim().split(/\r?\n/)){
    const [game,player,...extra]=line.toLowerCase().split(',').map(x=>x.trim())
    if(!game||extra.length)throw Error('Use one game ID and optional player ID per line.')
    if(games.has(game))flags.add('Shared game '+game)
    if(player&&players.has(player))flags.add('Repeated player '+player)
    games.add(game);if(player)players.add(player)
  }
  return [...flags]
}


export function mergeLog(current:Entry[],raw:string){
  const incoming=JSON.parse(raw)
  if(!Array.isArray(incoming)||incoming.length>5000)throw Error('Choose a PickLabs paper log export.')
  const merged=current.slice()
  for(const e of incoming){
    if(!validate(e)||e.logged>Date.now()||(e.outcome!==null&&e.start>Date.now()))throw Error('Invalid log entry.')
    const day=merged.filter(x=>x.day===e.day)
    const old=day.find(x=>x.key.toLowerCase()===e.key.toLowerCase())
    if(old){
      if(JSON.stringify({...old,outcome:null})!==JSON.stringify({...e,outcome:null})||
        (old.outcome!==null&&e.outcome!==null&&old.outcome!==e.outcome))throw Error('Conflicting records. Original log unchanged.')
      if(old.outcome===null)merged[merged.indexOf(old)]=e
      continue
    }
    if(e.stake>0&&day.some(x=>x.stake>0&&x.event.trim().toLowerCase()===e.event.trim().toLowerCase()))throw Error('Shared game exposure in import.')
    if(day.reduce((a,x)=>a+x.stake,0)+e.stake>3+1e-9)throw Error('Import exceeds daily limit.')
    merged.push(e)
  }
  return merged
}
