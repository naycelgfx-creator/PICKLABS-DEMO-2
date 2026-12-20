import {StatEstimate} from './StatEstimate'
import {useEffect,useState} from 'react'
export type Person={id:string;name:string;status:string}
type Row={date:string;MIN:number;[key:string]:string|number}
export function PlayerTrends({league,people,start}:{league:string;people:Person[];start:string}){
 const [search,setSearch]=useState('')
 const [id,select]=useState('')
 const [logs,setRows]=useState<Row[]>([])
 const kickoff=Date.parse(start)
 const cutoff=new Date(Number.isFinite(kickoff)?Math.min(Date.now(),kickoff):0).toISOString().slice(0,10)
 const rows=logs.filter(r=>r.date<cutoff)
 const [line,setLine]=useState('')
 const [metric,setMetric]=useState('PTS')
 const basketball=['nba','wnba'].includes(league)
 const stats=Array.from(new Set(rows.flatMap(r=>Object.keys(r)))).filter(x=>x!=='date'&&x!=='MIN')
 const [limit,setLimit]=useState('')
 const [msg,note]=useState('')
 const player=people.find(p=>p.id===id)
 useEffect(()=>{
   if(!id)return
   const ctrl=new AbortController()
   note('Loading game logs…')
   fetch('/api/player?league='+league+'&id='+id,{signal:ctrl.signal}).then(r=>r.json()).then(data=>{
     if(ctrl.signal.aborted)return
     if(!Array.isArray(data.rows)||!data.rows.length)throw Error()
     const names=Object.keys(data.rows[0]).filter(k=>k!=='date'&&k!=='MIN')
     setMetric(names.includes('PTS')?'PTS':names[0]||'')
     setRows(data.rows);note('')
   }).catch(()=>{if(!ctrl.signal.aborted)note('No game log available.')})
   return ()=>ctrl.abort()
 },[league,id])
 const style='p-2 bg-slate-900 rounded border border-white/15 max-w-full'
 const sample=rows.filter(x=>x[metric]!=null)
 const out=!!player?.status&&!/^(active|available|healthy)$/i.test(player.status)
 return <div className="space-y-3 border-t border-white/10 pt-3">
  <h3 className="font-semibold">Player trends · ESPN</h3>
  <input type="search" placeholder="Search players in this game" aria-label="Find player" className={style} value={search} onChange={e=>setSearch(e.target.value)}/>
  <select className={style} value={id} aria-label="Reported players" onChange={e=>{select(e.target.value);setRows([]);setLimit('');setLine('');note('')}}>
   <option value="">Choose a reported player</option>{people.filter(p=>p.id===id||p.name.toLowerCase().includes(search.trim().toLowerCase())).map(p=><option key={p.id} value={p.id}>{p.name} {p.status}</option>)}
  </select>
  <p role="status">{msg}</p>
  {player&&logs.length>0&&!rows.length&&<p>No appearances available before this game.</p>}
  {player&&rows.length>0&&<>
   <StatEstimate key={JSON.stringify([id,metric,line])} metric={metric} line={line} rows={sample} status={player.status} upcoming={kickoff>Date.now()}/>
   <p>{player.status||'Availability unconfirmed'} · Latest appearance {rows[0].date}</p>
   <div className="flex flex-wrap gap-2">
    <select aria-label="Stat" className={style} value={metric} onChange={e=>{setMetric(e.target.value as typeof metric);setLine('')}}>{stats.map(s=><option key={s}>{s}</option>)}</select>
    <label>Prop line <input className={style+' w-24'} step="0.5" type="number" value={line} onChange={e=>setLine(e.target.value)}/></label>
    {basketball&&<label>Minutes scenario <input className={style+' w-24'} type="number" min="0" max="60" value={limit} onChange={e=>setLimit(e.target.value)}/></label>}
   </div>
   {!sample.length&&<p>Stat unavailable</p>}
   {[5,10,20].filter((_n,i)=>sample.length>(i===0?0:i===1?5:10)).map(n=>{
     const games=sample.slice(0,n),values=games.map(x=>Number(x[metric])),total=values.reduce((a,b)=>a+b,0),mins=games.reduce((a,b)=>a+b.MIN,0)
     return <p key={n}>Last {games.length} · Average {(total/games.length).toFixed(2)}
       {line!==''&&Number.isFinite(+line)&&' · Over '+values.filter(v=>v>+line).length+' / Under '+values.filter(v=>v<+line).length+' / Push '+values.filter(v=>v===+line).length}
       {basketball&&!out&&limit!==''&&+limit>=0&&+limit<=60&&' · Scenario '+(total/ mins * +limit).toFixed(2)}</p>
   })}
   <p>Only appearances before {cutoff} UTC are included. Missing stats are excluded. Enter a line from your book.</p>
   {basketball&&<p>{out?'Unavailable status reported. Minutes projection withheld.':'Scenario uses observed production per minute. Confirm availability separately.'}</p>}
   <details><summary>Appearance history</summary>{rows.map((x,i)=><p key={i}>{x.date} · {basketball&&x.MIN+" min · "} {metric} {x[metric]??'—'}</p>)}</details>
  </>}
 </div>
}
