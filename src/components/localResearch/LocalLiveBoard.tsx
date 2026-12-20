import {useEffect,useState} from 'react';
import {SportsImage} from './SportsImage';
type Competitor={id?:string;name?:string;score?:string|number;logo?:string;side?:string};
type Snapshot={source:string;fetched_at:string;stale?:boolean;events:{id:string;name?:string;date?:string;status?:string;competitions:{id?:string;competitors:Competitor[]}[]}[]};
export function LocalLiveBoard({league}:{league:string}){
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
 const [error,setError]=useState('');
 const [revision,setRevision]=useState(0);
 const [busy,setBusy]=useState(false);
 useEffect(()=>{
  if(!league)return;
  let active=true;
  let controller:AbortController|undefined;
  async function load(){
   if(controller)return;
   const request=new AbortController();controller=request;
   const timer=setTimeout(()=>request.abort(),25000);
   setBusy(true);
   try{
    const response=await fetch('/local-research/scores/'+encodeURIComponent(league),{signal:request.signal});
    if(!response.ok)throw new Error('Unavailable');
    const data:Snapshot=await response.json();
    if(active){setSnapshot(data);setError('');}
   }catch{if(active)setError('Refresh unavailable. Previously displayed scores may be outdated.');}
   finally{clearTimeout(timer);controller=undefined;if(active)setBusy(false);}
  }
  setSnapshot(null);setError('');void load();
  const interval=setInterval(()=>{if(!document.hidden)void load();},60000);
  return()=>{active=false;clearInterval(interval);controller?.abort();};
 },[league,revision]);
 return <section className="rounded-xl border border-border-muted p-3 space-y-3">
  <div className="flex flex-wrap justify-between items-center gap-2"><h3 className="font-semibold">{league.toUpperCase()} scoreboard</h3><button type="button" disabled={busy||!league} onClick={()=>setRevision(v=>v+1)} className="min-h-[44px] px-3 border rounded-lg">Refresh</button></div>
  <p role="status" className="text-xs text-text-muted">{busy?'Checking provider…':error||(!snapshot?'No scoreboard loaded':snapshot.stale?'Offline snapshot':'Provider snapshot')}</p>
  {snapshot&&<><p className="text-xs text-text-muted">Source: {snapshot.source} · Retrieved: {snapshot.fetched_at}</p>
  {!snapshot.events.length&&<p>No events returned for this selection.</p>}
  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">{snapshot.events.map(event=><article key={event.id} className="border border-border-muted rounded-xl p-3 min-w-0"><p className="text-xs text-text-muted">{event.status??'Status unavailable'} · {event.date??''}</p><h4 className="text-sm font-medium">{event.name??'Game'}</h4>{event.competitions.map((competition,i)=><div key={competition.id??i}>{competition.competitors.map((team,j)=><div key={team.id??j} className="flex items-center gap-2 py-1"><SportsImage src={team.logo} name={team.name??'Unknown'} kind="team" size={32}/><span className="flex-1 text-sm">{team.name??'Unknown'}</span><span className="font-semibold tabular-nums">{team.score??'—'}</span></div>)}</div>)}</article>)}</div></>}
 </section>;
}
