import {useState} from 'react'
import {mergeLog,logHeader,project,overlap,validate,addEntry,score,type Entry} from './paper'
import type {forecast} from './forecast'

const style='rounded-lg p-2 bg-black/30 border border-white/15 max-w-full'
const panel='rounded-xl p-4 border border-white/15 space-y-3 text-sm'
const storage='picklabs.paper.local.v1'
function read():Entry[]{
  const data=JSON.parse(localStorage.getItem(storage)??'[]')
  if(!Array.isArray(data)||!data.every(validate))throw Error('Cannot read paper log. Existing records preserved.')
  return data
}
export function Scenarios(){
  const [raw,setRaw]=useState(logHeader+'\n')
  const [normal,setNormal]=useState('')
  const [limited,setLimited]=useState('')
  const [legs,setLegs]=useState('')
  let message='',risk=''
  try{
    if(normal&&limited){
      const p=project(raw,Number(normal),Number(limited))
      message=p.identity+' · '+p.n+' games · Standard '+p.base.toFixed(2)+' · Restricted '+p.limited.toFixed(2)+' · Change '+(p.limited-p.base).toFixed(2)+' · Last five at standard minutes '+p.recent.toFixed(2)
    }
  }catch(e){message=String(e)}
  try{if(legs.trim())risk=overlap(legs).join(' · ')||'No repeated IDs detected. Other dependencies may exist.'}catch(e){risk=String(e)}
  return <details className={panel}>
    <summary className="cursor-pointer font-bold">Player minutes & parlay overlap</summary>
    <p>Paste one player’s previous games for one counting stat. Use YYYY-MM-DD, one row per day. Projections scale the observed total per minute. Enter a minutes restriction to explore an injury scenario.</p>
    <textarea aria-label="Player logs" className={style+' w-full font-mono'} rows={6} value={raw} onChange={e=>setRaw(e.target.value)}/>
    <div className="flex flex-wrap gap-3">
      <label>Standard minutes <input type="number" min="1" className={style+' w-24'} value={normal} onChange={e=>setNormal(e.target.value)}/></label>
      <label>Restricted minutes <input type="number" min="0" className={style+' w-24'} value={limited} onChange={e=>setLimited(e.target.value)}/></label>
    </div>
    <p role="status">{message}</p>
    <p>Check parlay legs for shared games or players. Enter game ID and optional player ID separated by a comma, one leg per line. This checks overlap only.</p>
    <textarea aria-label="Parlay legs" className={style+' w-full'} rows={3} value={legs} onChange={e=>setLegs(e.target.value)}/>
    <p role="status">{risk}</p>
  </details>
}
export function PaperDesk({result:r}:{result:ReturnType<typeof forecast>|null}){
  const [entries,setEntries]=useState<Entry[]|null>(()=>{try{return read()}catch{return null}})
  const [game,setGame]=useState('')
  const [time,setTime]=useState('')
  const [notice,setNotice]=useState('')
  if(!entries)return <p>Browser storage unavailable or invalid. Paper logging disabled.</p>
  const stats=score(entries)
  function save(change:(old:Entry[])=>Entry[]){
    try{
      const current=read()
      if(JSON.stringify(current)!==JSON.stringify(entries)){setEntries(current);setNotice('Log changed in another tab. Review before retrying.');return}
      const next=change(current)
      localStorage.setItem(storage,JSON.stringify(next))
      setEntries(next);setNotice('Saved on this browser.')
    }catch(e){setNotice(String(e))}
  }
  async function verify(e:Entry){
    try{
      const [league,team,market]=e.key.split(',')
      if(!['nba','wnba','nhl','mlb'].includes(league)||market!=='moneyline'||!/^\d+$/.test(e.event))throw Error('Requires a two-way team moneyline and numeric ESPN game ID.')
      for(const offset of [0,-86400000]){
        const day=new Date(e.start+offset).toISOString().slice(0,10).replace(/-/g,'')
        const data=await (await fetch('/api/feeds?league='+league+'&day='+day)).json()
        const game=data.events?.find((x:{id:string})=>x.id===e.event)
        if(!game)continue
        if(!game.winner||![game.home,game.away].includes(team)||![game.home,game.away].includes(game.winner)||e.logged>=Date.parse(game.date)||Date.parse(game.date)!==e.start)throw Error('No matching final score and kickoff. Check manually.')
        const outcome=game.winner===team?1:0
        if(window.confirm(game.scores+' · Record '+(outcome?'win':'loss')+' for '+team+'?'))save(old=>old.map(x=>x.key===e.key&&x.day===e.day&&x.outcome===null?{...x,outcome}:x))
        return
      }
      setNotice('Game unavailable. Check manually.')
    }catch(err){setNotice(String(err))}
  }
  function record(stake:number){
    if(!r)return
    save(old=>addEntry(old,{day:r.targetDate,event:game.trim(),key:r.key,p:r.probability,fair:r.fair,price:r.price,stake,
      start:Date.parse(r.targetDate+'T'+time+':00Z'),logged:Date.now(),outcome:null}))
  }
  return <details className={panel}>
    <summary className="cursor-pointer font-bold">Paper log · {entries.length} recorded · {stats.n} settled</summary>
    <p>Local to this browser profile. Use the ESPN game ID and exact UTC start for final-score checks. Simulated stakes use a fixed 100-unit base, capped at 1 per game and 3 per UTC event day. Voids count toward the cap. Observations have zero stake.</p>
    {r&&<div className="space-y-2">
      <p>{r.targetDate} · {r.key} · {entries.filter(e=>e.day===r.targetDate).reduce((a,e)=>a+e.stake,0).toFixed(2)} of 3 units used</p>
      <label>Event ID <input className={style} value={game} onChange={e=>setGame(e.target.value)}/></label>
      <label> Start UTC <input className={style} type="time" value={time} onChange={e=>setTime(e.target.value)}/></label>
      <div className="flex flex-wrap gap-4 text-emerald-400">
        <button onClick={()=>record(0)}>Log observation</button>
        {r.fraction>0&&<button onClick={()=>record(Math.min(1,100*r.fraction))}>Log {Number(100*r.fraction).toFixed(3)} paper units</button>}
      </div>
    </div>}
    <p role="status">{notice}</p>
    {stats.n>0&&<p>Settled Brier loss · Model {stats.model.toFixed(4)} · Market {stats.market.toFixed(4)} · Paper net {stats.net.toFixed(2)} units</p>}
    <label className="block">Transfer a paper log from another device
      <input type="file" accept=".json" className="block max-w-full" onChange={async e=>{
        const file=e.target.files?.[0]
        e.target.value=''
        if(!file)return
        if(file.size>2000000){setNotice('Maximum import size 2 MB');return}
        try{
          const raw=await file.text()
          const next=mergeLog(entries,raw)
          if(window.confirm('Merge into this browser? Resulting records: '+next.length+'. Matching pending results may be settled.'))save(()=>next)
        }catch(err){setNotice(String(err))}
      }}/>
    </label>
    {!!entries.length&&<a className="underline" download="picklabs-paper.json" href={'data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(entries))}>Export log</a>}
    <div className="max-h-80 overflow-y-auto">{entries.map((e,i)=><div key={i} className="border-t border-white/10 py-2 break-words">
      <p>{e.day} · {e.event} · {e.key} · {(100*e.p).toFixed(1)}% · {e.stake.toFixed(3)} units</p>
      <p>{e.outcome===null?'Pending':e.outcome===1?'Won':e.outcome===0?'Lost':'Void'}</p>
      {e.outcome===null&&e.key.endsWith(',moneyline')&&<button className="mr-4 text-emerald-400" onClick={()=>verify(e)}>Check ESPN final</button>}
      {e.outcome===null&&([1,0,'void'] as const).map(v=><button key={v} className="mr-4 py-2 text-emerald-400" onClick={()=>{if(!window.confirm(`Record ${v===1?"win":v===0?"loss":"void"} for ${e.key}? Verify the final result first.`))return;save(old=>{
        if(Date.now()<e.start)throw Error('Wait for the event and verify the final result.')
        return old.map((row,j)=>i===j?{...row,outcome:v}:row)
      })}}>{v===1?'Won':v===0?'Lost':'Void'}</button>)}
    </div>).reverse()}</div>
  </details>
}

