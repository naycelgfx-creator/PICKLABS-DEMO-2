import {useState} from 'react'
import {form,metrics,type Match} from './matchStats'

export function MatchForm({rows}:{rows:Match[]}){
  const [venue,setVenue]=useState('')
  const [opponent,setOpponent]=useState('')
  const [limit,setLimit]=useState(10)
  const sample=rows.filter(x=>(!venue||x.venue===venue)&&(!opponent||x.opponent===opponent)).slice(0,limit)
  const style='bg-neutral-900 rounded-lg p-2 max-w-full'
  return <div className="space-y-3 text-sm">
    <div className="flex flex-wrap gap-2">
      <select className={style} aria-label="Venue" value={venue} onChange={e=>setVenue(e.target.value)}>
        <option value="">All venues</option>{['home','away','neutral'].map(x=><option key={x}>{x}</option>)}
      </select>
      <select className={style} aria-label="Opponent" value={opponent} onChange={e=>setOpponent(e.target.value)}>
        <option value="">All opponents</option>{Array.from(new Set(rows.map(x=>x.opponent||''))).sort().map(x=><option key={x}>{x}</option>)}
      </select>
      <select className={style} aria-label="Match window" value={limit} onChange={e=>setLimit(Number(e.target.value))}>
        {[5,10,20,50].map(x=><option key={x} value={x}>Last {x}</option>)}
      </select>
    </div>
    <p>{sample.length} appearances from the newest {rows.length} records. Coverage counts only reported values. SD measures match-to-match variation.</p>
    <div className="overflow-x-auto"><table className="w-full text-left tabular-nums whitespace-nowrap">
      <thead><tr>{['Stat','Coverage','Average','Per 90','SD','Newest 5 vs prior 5¹'].map(x=><th className="p-2" key={x}>{x}</th>)}</tr></thead>
      <tbody>{metrics.map(key=>{
        const all=form(sample,key),a=form(sample.slice(0,5),key),b=form(sample.slice(5,10),key)
        return <tr key={key} className="border-t border-white/10">
          <td className="p-2">{key==='xg'?'xG':key.replace(/_/g,' ')}</td><td>{all?.n??0}/{sample.length}</td>
          <td>{all?.mean.toFixed(2)??'—'}</td><td>{all?.per90.toFixed(2)??'—'}</td><td>{all&&all.n>1?all.deviation.toFixed(2):'—'}</td>
          <td>{a?.n===5&&b?.n===5?(a.mean-b.mean).toFixed(2):'—'}</td>
        </tr>
      })}</tbody></table></div>
    <p className="text-xs">¹ Change in average per match, shown only for ten complete values. Raw match records below include all venues and opponents.</p>
  </div>
}
