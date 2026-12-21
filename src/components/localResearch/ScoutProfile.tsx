import {MatchForm} from '../forecastLab/MatchForm'
import {profileLoader} from '../forecastLab/matchStats'
import { useEffect, useState } from 'react';
import { SportsImage } from './SportsImage';

type HistorySection = { available: boolean; records: Array<Record<string, string | null>> };
type Profile = {
  player: { id: string; name: string; club?: string; country?: string; position?: string; portrait?: string };
  history: Record<string, HistorySection>;
  historical: boolean;
};
const labels:Record<string,string>={matches:'Match form',performances:'Career performances',injuries:'Injury history',national:'National team',transfers:'Transfers',values:'Market values',teammates:'Teammates'};
const loader=profileLoader<Profile>(async id=>{
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),15000)
  try{
    const r=await fetch('/local-research/soccer/players/'+encodeURIComponent(id)+'/history',{signal:controller.signal,cache:'no-store'})
    if(!r.ok)throw Error()
    const data=await r.json()
    if(String(data?.player?.id)!==id||!data.history)throw Error()
    return data
  }finally{clearTimeout(timer)}
})
export function ScoutProfile({id,onClose,pinned,toggle}:{id:string;onClose:()=>void;pinned?:boolean;toggle?:(name:string)=>void}) {
  const [profile,setProfile]=useState<Profile|null>(null);
  const [error,setError]=useState('');
  const [category,setCategory]=useState('performances');
  const [stamp,setStamp]=useState(0)
  const [retry,setRetry]=useState(0)
  useEffect(()=>{
    let active=true
    const cached=loader.cached(id)
    setProfile(cached?.value??null);setStamp(cached?.at??0);setError('')
    const refresh=()=>loader.get(id).then(data=>{
      if(active){setProfile(data);setStamp(Date.now());setError('')}
    }).catch(()=>{if(active)setError('Refresh failed. Check the local service and imported dataset.')})
    void refresh()
    const timer=setInterval(()=>{if(!document.hidden)void refresh()},120000)
    return ()=>{active=false;clearInterval(timer)}
  },[id,retry])
  const section=profile?.history[category];
  const columns=Array.from(new Set(section?.records.flatMap(row=>Object.keys(row))??[])).filter(k=>k!=='player_id');
  return <section className="rounded-xl border border-border-muted p-3 sm:p-4 space-y-3 min-w-0 max-w-full break-words">
    <div className="flex justify-between items-center gap-2"><h3 className="font-semibold">Scout player profile</h3><button type="button" onClick={onClose} className="min-h-[44px] px-3">Close</button></div>
    {error&&<p role="alert">{error} <button onClick={()=>setRetry(x=>x+1)}>Retry</button></p>}
    {!profile?(error?null:<p role="status">Loading profile…</p>):<>
      <div className="flex flex-wrap gap-3 text-sm"><span>{error?'Cached':'Last loaded'} · {new Date(stamp).toLocaleString()}</span>
      {toggle&&<button type="button" className="text-emerald-400" onClick={()=>toggle(profile.player.name)}>{pinned?'Unpin player':'Pin player'}</button>}</div>
      <div className="flex gap-3 items-center"><SportsImage src={profile.player.portrait} name={profile.player.name} size={64}/><div><h4 className="font-semibold">{profile.player.name}</h4><p className="text-xs text-text-muted">{[profile.player.club,profile.player.country,profile.player.position].filter(Boolean).join(' · ')}</p></div></div>
      <p className="text-xs text-text-muted">Historical imported data; not a live roster or medical report. Up to 50 records per category.</p>
      <div className="flex flex-wrap gap-2">{Object.keys(labels).map(k=><button type="button" key={k} aria-pressed={category===k} onClick={()=>setCategory(k)} className={'min-h-[44px] rounded-lg border border-border-muted px-3 text-sm '+(category===k?'bg-primary text-black':'')}>{labels[k]}</button>)}</div>
      {category==='matches'&&section?.available&&<MatchForm rows={section.records}/>}
      {category==='matches'&&!section?.available&&<p>Import a matches CSV with import_soccer_history.py to enable match form.</p>}
      {!section?.available?<p>Dataset not imported.</p>:!section.records.length?<p>No records in imported dataset.</p>:<div role="region" aria-label="Scrollable historical statistics" tabIndex={0} className="overflow-x-auto max-w-full overscroll-x-contain"><table className="text-xs w-full text-left"><thead><tr>{columns.map(k=><th key={k} className="p-2 whitespace-nowrap">{k.replace(/_/g,' ')}</th>)}</tr></thead><tbody>{section.records.map((row,i)=><tr key={i} className="border-t border-border-muted">{columns.map(k=><td key={k} className="p-2 whitespace-nowrap">{row[k]??'—'}</td>)}</tr>)}</tbody></table></div>}
    </>}
  </section>;
}
