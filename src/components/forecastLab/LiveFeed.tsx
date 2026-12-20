import {PlayerTrends,type Person} from './PlayerTrends'
import {draft,type Pair,type Game} from './odds'
import {useState,useEffect} from 'react'

const leagues='nba wnba nfl mlb nhl epl mls ucl laliga seriea bundesliga ligue1 nwsl wsl ligamx uel worldcup portugal eredivisie'.split(' ')
type Feed={at:number;events:(Game & {id:string;date:string;name:string;scores:string;status:string;weather:string;venue:string})[];report:null|{people:Person[];pairs:Pair[];injuries:string[];starters:string[];markets:string[];conditions:string}}
function snapshot(key:string,value?:Feed){
  return new Promise<Feed|undefined>((resolve,reject)=>{
    const request=indexedDB.open('picklabs-feeds',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('days')
    request.onerror=()=>reject()
    request.onsuccess=()=>{
      const db=request.result
      const tx=db.transaction('days',value?'readwrite':'readonly')
      const store=tx.objectStore('days')
      const read=store.get(key)
      if(value){
        store.put(value,key)
        const keys=store.getAllKeys()
        keys.onsuccess=()=>{
          const rest=keys.result.filter(k=>k!==key)
          while(rest.length>=100)store.delete(rest.shift()!)
        }
      }
      tx.oncomplete=()=>{db.close();resolve(read.result)}
      tx.onabort=()=>{db.close();reject()}
    }
  })
}
export function LiveFeed({csv,update}:{csv:string;update:(v:string)=>void}){
 const [message,setMessage]=useState('')
 const [query,setQuery]=useState('')
 const [pins,setPins]=useState<{league:string;day:string;id:string;name:string}[]>(()=>{
   try{return (JSON.parse(localStorage.getItem('pl.fixture.pins')||'[]') as {league:string;day:string;id:string;name:string}[]).filter(p=>leagues.includes(p.league)&&typeof p.name==='string'&&/^\d+$/.test(p.id)&&/^\d{4}-\d\d-\d\d$/.test(p.day)).slice(0,50)}catch{return []}
 })
 const [league,setLeague]=useState('nba')
 const [day,setDay]=useState(new Date().toISOString().slice(0,10))
 const [id,setId]=useState('')
 const [feed,setFeed]=useState<Feed>()
 const [note,setNote]=useState('')
 const [tick,setTick]=useState(0)
 useEffect(()=>{
   if(!day)return
   const key=new URLSearchParams({league,day:day.replace(/-/g,''),...(id?{event:id}:{})}).toString()
   let active=true,busy=false
   const controller=new AbortController()
   async function sync(){
     if(busy)return
     busy=true
     try{
       const r=await fetch('/api/feeds?'+key,{signal:controller.signal})
       if(!r.ok)throw Error()
       const data:Feed=await r.json()
       if(!active||!Array.isArray(data.events))throw Error()
       setFeed(data);setNote('Updated')
       try{await snapshot(key,data)}catch{if(active)setNote('Updated · device storage unavailable')}
     }catch{
       if(!active)return
       const saved=await snapshot(key).catch(()=>undefined)
       if(active){setFeed(saved);setNote(saved?'Offline copy · may be outdated':'Feed unavailable. Retry or use CSV below.')}
     }finally{busy=false}
   }
   void sync()
   const timer=setInterval(()=>{if(!document.hidden)void sync()},120000)
   return ()=>{active=false;controller.abort();clearInterval(timer)}
 },[league,day,id,tick])
 const game=feed?.events.find(e=>e.id===id)
 const report=feed?.report
 const style='rounded-lg bg-slate-900 p-2 border border-white/15 max-w-full'
 function clear(){setQuery('');setMessage('');setFeed(undefined);setNote('');setId('')}
 return <section className="p-4 space-y-3 rounded-xl border border-white/15 text-sm">
  <h2 className="font-bold">Game reports · ESPN</h2>
  {!!pins.length&&<details open><summary className="cursor-pointer">Pinned games · {pins.length}</summary><div className="flex flex-wrap gap-2">{pins.map(p=><button className={style} key={p.league+p.id} onClick={()=>{clear();setLeague(p.league);setDay(p.day);setId(p.id);setTick(n=>n+1)}}>{p.day} · {p.name}</button>)}</div></details>}
  <div className="flex gap-2 flex-wrap">
    <select className={style} value={league} aria-label="League" onChange={e=>{clear();setLeague(e.target.value)}}>{leagues.map(l=><option key={l} value={l}>{l.toUpperCase()}</option>)}</select>
    <input className={style} type="date" aria-label="Game date" value={day} onChange={e=>{clear();setDay(e.target.value)}}/>
    <button className="text-emerald-400" onClick={()=>setTick(t=>t+1)}>Refresh</button>
  </div>
  <p role="status">{day?note||'Loading…':'Select a date'} {feed&&new Date(feed.at).toLocaleString()}</p>
  {feed&&<details><summary className="cursor-pointer">Feed diagnostics & replay</summary>
    <p>{league.toUpperCase()} · {feed.events.length} games · {report?.people?.length??0} reported players · {report?.pairs?.length??0} paired prices</p>
    <p>Choose a past date to review results. Refresh runs every two minutes while visible. Cached copies are local to this browser.</p>
    <a className="underline" download={league+'-'+day+'.json'} href={'data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(feed))}>Export snapshot</a>
  </details>}
  {feed&&<input type="search" className={style+' w-full'} aria-label="Find a team or venue" placeholder="Search teams and venues on this date" value={query} onChange={e=>setQuery(e.target.value)}/>}
  {feed&&<select className={style+' w-full'} aria-label="Match" value={id} onChange={e=>{setMessage('');setId(e.target.value);setNote('Loading report…');setFeed({...feed,report:null})}}>
    <option value="">{feed.events.length?'Select a game':'No games returned'}</option>
    {feed.events.filter(e=>e.id===id||(e.name+" "+e.venue).toLowerCase().includes(query.toLowerCase().trim())).map(e=><option key={e.id} value={e.id}>{e.name} · {e.status}</option>)}
  </select>}
  {game&&<>
  <button className="text-emerald-400" onClick={()=>{
    const remaining=pins.filter(p=>p.league!==league||p.id!==id)
    const next=remaining.length===pins.length?[{league,day,id,name:game.name},...pins]:remaining
    if(next.length>50){setMessage('Unpin a game before adding another.');return}
    setPins(next)
    try{localStorage.setItem('pl.fixture.pins',JSON.stringify(next));setMessage('')}catch{setMessage('Pins available for this session only.')}
  }}>{pins.some(p=>p.league===league&&p.id===id)?'Unpin game':'Pin game'}</button>
  <p role="status">{message}</p>
  <p>ID {game.id} · {game.date} · {game.scores} · {game.status} · {game.venue||'Venue unavailable'}</p>
  <p>Conditions · {game.weather||report?.conditions||'Unavailable'}</p>
  {!!report?.people?.length&&<PlayerTrends start={game.date} key={game.id} people={report.people} league={league}/>}
  {!!report?.pairs?.length&&feed&&<div className="space-y-2">
    <p>Two-way moneylines · Decimal prices · Verify prices and settlement rules. Source quote time unknown.</p>
    {report.pairs.map(q=><div key={q.book} className="rounded-lg bg-white/5 p-3">
      <strong>{q.book}</strong>
      {(['home','away'] as const).map(side=><div key={side} className="flex gap-3 flex-wrap">
        <span>{game[side]} · {q[side]} · Fair {(100*q[side==='home'?'away':'home']/(q.home+q.away)).toFixed(1)}%</span>
        {game.pregame&&note==='Updated'&&<button className="text-emerald-400" onClick={()=>{
          try{update(draft(csv,league,game,q,side,feed.at));setMessage('Target added below. Complete blank fields and verify prices and roof before running.')}
          catch(e){setMessage(String(e))}
        }}>Add target</button>}
      </div>)}
    </div>)}

  </div>}
  {report?Object.entries({Injuries:report.injuries,Starters:report.starters,Lines:report.markets}).map(([name,items])=><details key={name}>
    <summary className="cursor-pointer">{name} · {items.length||'No records supplied'}</summary>
    {items.map((x,i)=><p key={i}>{x}</p>)}
  </details>):<p>Detailed report unavailable or loading.</p>}</>}
  <p className="text-xs">Refreshes every two minutes while visible. Snapshots stay on this device. Reports can be incomplete and line timestamps are unknown. Verify entries before using them in a forecast.</p>
 </section>
}
