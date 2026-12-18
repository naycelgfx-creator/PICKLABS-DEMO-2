import {useState} from 'react'
import {MatchForm} from './MatchForm'
import {parseMatches,template} from './soccerData'
import type {Match} from './matchStats'

export function Soccer(){
  const [rows,setRows]=useState<Match[]>([])
  const [error,setError]=useState('')
  return <details className="rounded-xl p-4 border border-white/15 space-y-3 text-sm">
    <summary className="cursor-pointer font-bold">Soccer match form</summary>
    <p>One player per CSV. Use YYYY-MM-DD, home, away or neutral, and actual minutes. Leave unknown stats blank. Avoid commas within fields. Filters cover the latest 50 appearances.</p>
    <a className="underline text-emerald-400" download="soccer-matches.csv" href={'data:text/csv;charset=utf-8,'+encodeURIComponent(template+'\n')}>Download match template</a>
    <input className="block max-w-full" type="file" aria-label="Soccer match CSV" accept=".csv" onChange={async e=>{
      const file=e.target.files?.[0]
      if(!file)return
      setRows([]);setError('')
      try{
        if(file.size>1000000)throw Error('Maximum file size is 1 MB')
        setRows(parseMatches(await file.text()))
      }catch(err){setError(String(err))}
    }}/>
    {error&&<p role="alert">{error}</p>}
    {!!rows.length&&<><p>Player {rows[0].player_id}</p><MatchForm rows={rows}/>
    <div className="max-h-64 overflow-auto"><table className="whitespace-nowrap text-left"><thead><tr>{Object.keys(rows[0]).map(k=><th className="p-2" key={k}>{k}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.match_id}>{Object.entries(r).map(([k,v])=><td key={k} className="p-2">{v??'—'}</td>)}</tr>)}</tbody></table></div></>}
  </details>
}