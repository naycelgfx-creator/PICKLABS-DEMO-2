import {useEffect,useMemo,useState} from 'react'
import {compareQuotes,quoteHeader} from './audit'
import type {forecast} from './forecast'

type Result=ReturnType<typeof forecast>
const pct=(n:number)=>(100*n).toFixed(1)+'%'
const dateOf=(day:number)=>new Date(day*86400000).toISOString().slice(0,10)

function Quotes({result:r}:{result:Result}){
  const [threshold,setThreshold]=useState("")
  const [raw,setRaw]=useState(quoteHeader+'\n')
  const [now,setNow]=useState(Date.now)
  useEffect(()=>{
    const timer=setInterval(()=>setNow(Date.now()),15000)
    return ()=>clearInterval(timer)
  },[])
  const {rows,error}=useMemo(()=>{
    try{return {rows:compareQuotes(raw,r.probability,now),error:''}}
    catch(e){return {rows:[],error:e instanceof Error?e.message:'Invalid quotes'}}
  },[raw,r.probability,now])
  const best=r.reason==="Historical replay"?undefined:rows.find(x=>!x.stale)?.price
  return <div className="space-y-2 rounded-xl border border-white/15 p-4">
    <h3 className="font-semibold">Compare imported prices</h3>
    <p>{r.targetDate} · {r.key.split(',').join(' · ')} {r.rival&&'vs '+r.rival}</p>
    <p>Paste snapshots for this exact event, side and line only. Use UTC timestamps like 2026-12-18T12:00:00Z and both decimal prices. First means earliest imported. Quotes expire after 15 minutes. This comparison uses the forecast above and never changes its paper stake.</p>
    <p>Optional fifth column phase accepts open, update or close. Only mark verified closing prices. Closed quotes are excluded from current comparisons.</p>
    <label>Price alert <input className="w-28 rounded-lg p-2 bg-black/30" type="number" min="1.01" step="0.01" placeholder="Decimal" value={threshold} onChange={e=>setThreshold(e.target.value)}/></label>
    {best&&Number(threshold)>1&&best>=Number(threshold)&&<p role="status" className="text-emerald-400">Imported price reached {best}</p>}
    <textarea aria-label="Book prices CSV" className="w-full rounded-lg bg-black/30 p-3 font-mono text-xs" rows={4} wrap="off" value={raw} onChange={e=>{setNow(Date.now());setRaw(e.target.value)}}/>
    {raw.trim()!==quoteHeader&&error&&<p role="alert">{error}</p>}
    {!!rows.length&&<div className="overflow-x-auto">
      <table className="w-full text-left whitespace-nowrap tabular-nums">
        <thead><tr>{['Book','First','Latest','No-vig','Est. return','Age','Status'].map(x=><th key={x} className="p-2">{x}</th>)}</tr></thead>
        <tbody>{rows.map(x=><tr key={x.book} className={x.stale?'text-gray-400':''}>
          <td className="p-2">{x.book}</td><td className="p-2">{x.first}</td><td className="p-2">{x.price}</td>
          <td className="p-2">{pct(x.fair)}</td><td className="p-2">{x.stale||r.reason==='Historical replay'?'—':pct(x.ev)}</td>
          <td className="p-2">{Math.floor((now-x.ts)/60000)} min</td><td className="p-2">{x.closing?'Closed':r.reason==='Historical replay'?'Replay':x.stale?'Stale':x.price===best?'Highest price':'Recent'}</td>
        </tr>)}</tbody>
      </table>
      {rows.filter(x=>x.history.length>1).map(x=>{
        const points=x.history,prices=points.map(t=>t.price)
        const lo=Math.min(...prices),hi=Math.max(...prices)
        const coords=points.map(t=>[2+296*(t.ts-points[0].ts)/(x.ts-points[0].ts),hi===lo?30:56-52*(t.price-lo)/(hi-lo)].join(',')).join(' ')
        return <details key={x.book} className="p-2">
          <summary className="cursor-pointer">{x.book} · {points.length} snapshots · {x.first} → {x.price}{x.closing?' · Forecast price vs close '+pct(r.price/x.price-1):''}</summary>
          <svg className="w-full max-w-md text-emerald-400" viewBox="0 0 300 60" role="img" aria-label={'Decimal price range '+lo+' to '+hi}><polyline points={coords} fill="none" stroke="currentColor" strokeWidth="2"/></svg>
          <div className="max-h-40 overflow-auto">{points.map(t=><p key={t.ts}>{new Date(t.ts).toISOString()} · {t.price}</p>)}</div>
        </details>
      })}
    </div>}
  </div>
}

export function AuditPanel({result:r}:{result:Result}){
  const a=r.audit
  const data=['date,venue,model,market,win,fraction,balance',...a.history.map(x=>[dateOf(x.day),x.site,x.probability,x.fair,x.win,x.fraction,x.bank].join(','))].join('\n')
  return <div className="space-y-4 text-sm">
    <div className="rounded-xl border border-white/15 p-4 space-y-3">
      <h3 className="font-semibold">Forward test · {r.count} games</h3>
      {a.splits.map(s=><p key={s.site} className="capitalize">{s.site} · {s.hits}/{s.n} hits · {pct(s.predicted)} average estimate</p>)}
      {a.interval?<><p>90% range for Brier improvement · {a.interval[0].toFixed(4)} to {a.interval[1].toFixed(4)}</p>
        <p>{a.interval[0]>0?'Model had lower error across the central range.':a.interval[1]<0?'Market had lower error across the central range.':'Inconclusive. The range includes zero.'}</p>
        <p>10,000 resamples of five-game blocks from this history. Positive differences favor the model. These ranges describe the sample and cannot establish future returns.</p></>:<p>Need at least 30 forward tests to estimate uncertainty.</p>}
      <h3 className="font-semibold">Paper replay · {a.bets} simulated positions</h3>
      <p>100 starting units → {a.bank.toFixed(2)} · Peak drawdown {pct(a.drawdown)} · Longest losing streak {a.longest}</p>
      <p>Uses up to 100 forward games. The first 30 tests establish the comparison. Each later position uses prior evidence and that game’s imported pregame price, with quarter Kelly capped at 1%. One market at a time.</p>
      {a.range&&<p>90% resampled ending balance · {a.range[0].toFixed(2)} to {a.range[1].toFixed(2)} units</p>}
      {!!r.count&&<a download="picklabs-replay.csv" className="underline text-emerald-400" href={'data:text/csv;charset=utf-8,'+encodeURIComponent(data)}>Export game-by-game replay</a>}
    </div>
    {<Quotes key={JSON.stringify([r.key,r.targetDate,r.rival])} result={r}/>}
  </div>
}
