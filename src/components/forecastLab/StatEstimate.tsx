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
 return <div className="space-y-2 p-3 rounded-xl bg-white/5">
   <h4 className="font-semibold">{upcoming?'Player projection':'Historical replay'} · {metric}</h4>
   {blocked?<p>Projection withheld · {status}. Verify availability.</p>:<>
     <p className="text-xl">{r.mean.toFixed(2)} <span className="text-sm">from {r.n} prior games</span></p>
     {r.prob!==null&&<p>Estimated over {pct(r.prob)} · Under {pct(1-r.prob)} · Pushes excluded</p>}
     <p>Recent games carry more weight, halving every eight appearances. Over and under each start with one observation. Assumes the player participates.</p>
   </>}
   {r.tests>0&&<p>Mean absolute error over {r.tests} earlier projections · Weighted {r.mae?.toFixed(2)} · Last-five average {r.baseline?.toFixed(2)}. Lower is better.</p>}
   {line!==''&&<details><summary>Compare prices for {metric} {line}</summary>
     <p>Same player, line and game only. Enter one book per row in the order book,over,under using decimal prices. Prices are manually supplied.</p>
     <textarea aria-label="Player market prices" className="w-full bg-black/30 p-2" value={raw} onChange={e=>setRaw(e.target.value)} maxLength={4000}/>
     {error&&<p role="alert">{error}</p>}
     {quotes.map(q=><p key={q.book}>{q.book} · Over {q.over} · Under {q.under} · No-vig over {pct(q.fair)}</p>)}
     {!!quotes.length&&<p>Highest over {Math.max(...quotes.map(q=>q.over))} · Highest under {Math.max(...quotes.map(q=>q.under))}</p>}
   </details>}
 </div>
}
