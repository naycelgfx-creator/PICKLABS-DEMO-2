import {SportsArchive} from './SportsArchive'
import {lazy,Suspense} from 'react'
import {WorkspaceErrorBoundary} from '../localResearch/WorkspaceErrorBoundary'
const LocalTools=import.meta.env.DEV&&import.meta.env.MODE==='local-research'?lazy(()=>import('../localResearch/LocalResearchPanel').then(m=>({default:m.LocalResearchPanel}))):null
import {LiveFeed} from './LiveFeed'
import {Scenarios,PaperDesk} from './PaperDesk'
import {AuditPanel} from './AuditPanel'
import {Soccer} from './Soccer'
import { useState } from 'react'
import { forecast, header } from './forecast'

const pct=(v:number)=>(100*v).toFixed(2)+'%'
export function PopularBetsView(){
  const [csv,setCsv]=useState(header+'\n')
  const [error,setError]=useState('')
  const [result,setResult]=useState<ReturnType<typeof forecast>|null>(null)
  function update(value:string){setCsv(value);setResult(null);setError('')}
  return <section className="min-h-screen bg-slate-950 text-white p-4 md:p-8">
    <div className="max-w-4xl mx-auto space-y-5">
      <p className="uppercase text-xs tracking-widest text-primary">PickLabs / Forecast Lab</p>
      <h1 className="font-bold text-2xl">Match & player forecast</h1>
      <p>Use one player or team and one exact market, including the line. Two outcomes only. Exclude pushes, voids, parlays and three-way soccer results. Use pregame information only.</p>
      <SportsArchive/>
      <WorkspaceErrorBoundary><LiveFeed csv={csv} update={update}/></WorkspaceErrorBoundary>
      {LocalTools&&<WorkspaceErrorBoundary><Suspense fallback="Loading local tools…"><LocalTools/></Suspense></WorkspaceErrorBoundary>}
      <Scenarios/>
      <PaperDesk key={result?result.key+result.targetDate:'idle'} result={result}/>
      <Soccer/>
      <details className="rounded-xl border border-white/15 p-4 text-sm">
        <summary className="cursor-pointer font-bold">CSV guide & calculation</summary>
        <div className="mt-3 space-y-2">
          <p>For matchup history, append ,opponentName to the header and the opposing team to every row. Use consistent names. One row per UTC date (YYYY-MM-DD). Use home, away or neutral from the selected side’s perspective. Choose open or closed for the roof. Keep roof type consistent. Leave weather blank indoors. Avoid commas inside fields.</p>
          <p>Use prior 10-game hit rate (%) for form and prior 10-game win rates (%) for team and opponent. Enter projected player minutes (0 for team markets), number of absent regular starters, days of rest and travel in km. Outdoors enter forecast °C, wind km/h and rain probability (%).</p>
          <p>Enter decimal prices for the selection and its opposite from the same book at a consistent pregame time. Record 1 for a win, 0 for a loss. End with one target row marked ?. Past targets run in replay mode.</p>
          <p>The model removes the two-way margin, then adjusts for historical outcomes minus market expectations. Weights halve every 180 days and for different venues. Larger differences in the other inputs reduce weight. A 30-game prior limits adjustments.</p>
          <p>Each test game uses only earlier dates. Lower Brier loss is better. Sizing requires 30 tests after 20 initial games, 15 weighted games, lower loss than the market and positive estimated value. Quarter Kelly equals 0.25 × estimated return / (decimal price − 1), capped at 1% per selection. These are experimental settings. Related bets can compound losses.</p>
        </div>
      </details>
      <div className="flex flex-wrap gap-4 text-sm">
        <a className="text-primary underline" download="picklabs.csv" href={'data:text/csv;charset=utf-8,'+encodeURIComponent(header+'\n')}>Download CSV header</a>
        <input type="file" aria-label="Load history CSV" accept=".csv" className="max-w-full" onChange={async e=>{
          const file=e.target.files?.[0]
          if(!file)return
          update('')
          if(file.size>2000000)return setError('File exceeds 2 MB')
          try{update(await file.text())}catch{setError('Cannot read file')}
        }}/>
      </div>
      <textarea aria-label="Pregame history and target" spellCheck={false} wrap="off" className="w-full rounded-xl p-3 bg-black/30 font-mono text-xs" rows={7} value={csv} onChange={e=>update(e.target.value)}/>
      <button className="bg-emerald-400 text-black font-bold rounded-lg px-5 py-3" onClick={()=>{
        try{setResult(forecast(csv));setError('')}catch(e){setResult(null);setError(e instanceof Error?e.message:'Check data')}
      }}>Run forecast</button>
      {error&&<p role="alert">{error}</p>}
      {result&&<div aria-live="polite" className="space-y-3">
        <h2 className="font-bold break-words">{result.key.split(',').join(' · ')}</h2>
        <dl className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {Object.entries({'Market fair':pct(result.fair),'Model estimate':pct(result.probability),'Est. return':pct(result.ev),'Paper Kelly':pct(result.fraction)}).map(([label,value])=>
            <div key={label} className="p-3 rounded-xl bg-white/5"><dt className="text-xs">{label}</dt><dd className="text-lg font-bold">{value}</dd></div>)}
        </dl>
        {result.reason&&<p>Size withheld · {result.reason}</p>}
        <p>{result.profile} · Experimental similarity weights</p>
        {result.rival&&<p>Against {result.rival} · {result.wins} hits in {result.meetings} prior games at this line</p>}
        <p>Weighted games {result.weight.toFixed(1)} · Forward tests {result.count} · Brier loss {result.model?.toFixed(4)??'—'} vs market {result.market?.toFixed(4)??'—'}</p>
        <AuditPanel result={result}/>
      </div>}
      <p className="text-xs">Experimental simulation only. Inputs are user supplied and unverified. Results do not establish future profitability.</p>
    </div>
  </section>
}
