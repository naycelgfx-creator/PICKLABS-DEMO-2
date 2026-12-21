import {useState} from 'react'
import {projectStat,quoteBoard} from './projection'
const pct=(x:number)=>(x*100).toFixed(1)+'%'
export function StatEstimate({rows,metric,line,status,upcoming}:{rows:{date:string;[key:string]:string|number}[];metric:string;line:string;status:string;upcoming:boolean}){
 const [raw,setRaw]=useState('')
 const r=projectStat(rows.map(x=>({date:x.date,value:Number(x[metric])})),line===''?null:Number(line))
 if(!r)return <p>Five prior appearances with this stat are needed for a projection.</p>
 const blocked=upcoming&&!!status&&!/^(active|available|healthy)$/i.test(status.trim())
 let quotes:ReturnType<typeof quoteBoard>=[],error=''
 try{quotes=quoteBoard(raw)}catch(e){error=String(e)}
 return <div className="space-y-3 p-4 rounded-xl border border-white/10 bg-white/5 tabular-nums">
   <h4 className="font-semibold">{upcoming?'Player projection':'Historical replay'} · {metric}</h4>
   {blocked?<p>Projection withheld · {status}. Verify availability.</p>:<>
     {upcoming&&!status?.trim()&&<p className="text-amber-300">Availability unconfirmed. This estimate assumes the player participates.</p>}
     <p className="text-xl">{r.mean.toFixed(2)} <span className="text-sm">from {r.n} prior games</span></p>
     {r.prob!==null&&<p>Estimated over {pct(r.prob)} · Under {pct(1-r.prob)} · Pushes excluded</p>}
     {line!==''&&r.prob===null&&<p>Too few weighted results above or below this line to estimate probabilities.</p>}
     {r.pushes>0&&<p>{r.pushes} of {r.n} games landed exactly on the line.</p>}
     <p>Recent games carry more weight, halving every eight appearances. Over and under each start with one observation. Assumes the player participates.</p>
   </>}
   <section className="border-t border-white/10 pt-3 space-y-2 text-sm">
     <h5 className="font-semibold">How close were earlier estimates?</h5>
     {r.tests>0?<><p>Average miss across {r.tests} earlier games, using only the games before each one. Lower is better.</p>
       <div className="grid grid-cols-2 gap-2">
         <div className="rounded-lg bg-black/20 p-3">Weighted estimate<strong className="block text-lg">{r.mae?.toFixed(2)} {metric}</strong></div>
         <div className="rounded-lg bg-black/20 p-3">Last five average<strong className="block text-lg">{r.baseline?.toFixed(2)} {metric}</strong></div>
       </div>
       {r.error80===null?<p>Small sample. Fewer than 10 earlier estimates could be checked.</p>:<p>At least 80% of past weighted estimates missed by {Math.ceil(r.error80*100-1e-9)/100} {metric} or less. Future errors may be larger.</p>}
     </>:<p>More game history is needed to measure past errors.</p>}
   </section>
   {line!==''&&<details><summary>Compare prices for {metric} {line}</summary>
     <p>Same player, line and game only. Enter one book per row in the order book,over,under using decimal prices. Prices are manually supplied.</p>
     <textarea aria-label="Player market prices" className="w-full bg-black/30 p-2" value={raw} onChange={e=>setRaw(e.target.value)} maxLength={4000}/>
     {error&&<p role="alert">{error}</p>}
     {quotes.map(q=><p key={q.book}>{q.book} · Over {q.over} · Under {q.under} · No-vig over {pct(q.fair)}</p>)}
     {!!quotes.length&&<p>Highest over {Math.max(...quotes.map(q=>q.over))} · Highest under {Math.max(...quotes.map(q=>q.under))}</p>}
   </details>}
 </div>
}
