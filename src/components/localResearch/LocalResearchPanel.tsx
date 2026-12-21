import { LocalLiveBoard } from './LocalLiveBoard';
import { ScoutProfile } from './ScoutProfile';
import { SportsImage } from './SportsImage';
import { useState, useEffect } from 'react';
import { localResearch, type ResearchResult, type SoccerPlayer } from '../../lib/localResearch';

export function LocalResearchPanel() {
  const [league, setLeague] = useState('nba');
  const [leagues, setLeagues] = useState<string[]>([]);
  const [leagueError, setLeagueError] = useState(false);
  useEffect(() => {
    let active = true;
    localResearch.leagues().then(data => { if (active) { setLeagues(data.leagues); setLeague(current => data.leagues.includes(current) ? current : (data.leagues[0] ?? '')); } }).catch(() => { if (active) setLeagueError(true); });
    return () => { active = false; };
  }, []);
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState<ResearchResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function run() {
    if (busy || !question.trim() || !leagues.includes(league)) return;
    setBusy(true); setError(''); setResult(null);
    try { setResult(await localResearch.analyze(league, question.trim())); }
    catch { setError('Local research is unavailable. Start the local backend and Ollama, then try again.'); }
    finally { setBusy(false); }
  }
  const [playerQuery,setPlayerQuery] = useState('');
  const [players,setPlayers] = useState<SoccerPlayer[]>([]);
  const [playerStatus,setPlayerStatus] = useState('');
  const [searching,setSearching] = useState(false);
  async function searchPlayers() {
    if (searching || playerQuery.trim().length < 2) return;
    setSearching(true); setPlayers([]); setPlayerStatus('');
    try {
      const data = await localResearch.soccerPlayers(playerQuery.trim());
      setPlayers(data.players); setPlayerStatus(data.players.length ? 'Historical player records — clubs may have changed.' : 'No players found.');
    } catch { setPlayerStatus('Player directory unavailable. Import the soccer dataset and start the local service.'); }
    finally { setSearching(false); }
  }
  const [universalQuery,setUniversalQuery] = useState('');
  const [matches,setMatches] = useState<Array<{type:string;id?:string;name:string;sport:string;portrait?:string;club?:string}>>([]);
  const [searchStatus,setSearchStatus] = useState('');
  const [universalBusy,setUniversalBusy] = useState(false);
  async function universalSearch() {
    if (universalBusy || universalQuery.trim().length < 2) return;
    setUniversalBusy(true); setMatches([]); setSearchStatus('');
    try {
      const response = await fetch('/local-research/search?q='+encodeURIComponent(universalQuery.trim()), {signal:AbortSignal.timeout(15000)});
      if (!response.ok) throw new Error('Search unavailable');
      const data = await response.json();
      setMatches(data.results);
      setSearchStatus((data.results.length ? data.results.length+' results. ' : 'No matches. ') + (data.coverage.historical_soccer ? 'Historical soccer and league coverage.' : 'League coverage only; import soccer data.'));
    } catch { setSearchStatus('Search unavailable. Check the local service.'); }
    finally { setUniversalBusy(false); }
  }
  const [health,setHealth] = useState<{cache:{cached_scoreboards:number;storage:string};supported_leagues:string[];soccer_database_present:boolean;integrity_ok:boolean}|null>(null);
  const [healthStatus,setHealthStatus] = useState('');
  const [healthBusy,setHealthBusy] = useState(false);
  async function checkHealth() {
    setHealthBusy(true); setHealthStatus(''); setHealth(null);
    try {
      const response = await fetch('/local-research/diagnostics',{signal:AbortSignal.timeout(10000)});
      if (!response.ok) throw new Error('Diagnostics unavailable');
      setHealth(await response.json());
    } catch { setHealthStatus('Diagnostics unavailable. Check the local service and database.'); }
    finally { setHealthBusy(false); }
  }
  const [replayDate,setReplayDate] = useState('');
  const [replayStatus,setReplayStatus] = useState('');
  const [replayEvents,setReplayEvents] = useState<Array<{id:string;name?:string;status?:string}>>([]);
  const [syncBusy,setSyncBusy] = useState(false);
  async function leagueAction(replay:boolean) {
    if (syncBusy || !leagues.includes(league) || (replay && !replayDate)) return;
    setSyncBusy(true); setReplayStatus(''); setReplayEvents([]);
    const date = replayDate.replace(/-/g,'');
    try {
      const response = await fetch('/local-research/'+(replay?'replay':'sync')+'/'+encodeURIComponent(league)+(date?'?date='+encodeURIComponent(date):''),{method:replay?'GET':'POST',signal:AbortSignal.timeout(30000)});
      if (!response.ok) throw new Error(response.status===404?'No saved scoreboard for this selection.':'Local data service unavailable.');
      const data = await response.json();
      if (replay) {setReplayEvents(data.events);setReplayStatus('Saved snapshot: '+data.fetched_at);}
      else setReplayStatus((data.refreshed?'Refreshed':'Offline snapshot')+' · '+data.event_count+' events · '+data.fetched_at);
    } catch(e) {setReplayStatus(e instanceof Error?e.message:'Request failed');}
    finally {setSyncBusy(false);}
  }
  const [backupBusy,setBackupBusy] = useState(false);
  const [backupStatus,setBackupStatus] = useState('');
  async function createBackup() {
    setBackupBusy(true); setBackupStatus('');
    try {
      const response = await fetch('/local-research/backup',{method:'POST',signal:AbortSignal.timeout(30000)});
      if (!response.ok) throw new Error('Backup failed');
      const data = await response.json();
      setBackupStatus('Saved '+data.filename+' ('+Math.ceil(data.bytes/1024)+' KB)');
    } catch {setBackupStatus('Backup not confirmed. Check local storage before retrying.');}
    finally {setBackupBusy(false);}
  }
  const [autoLeagues,setAutoLeagues] = useState<string[]>([]);
  const [autoInterval,setAutoInterval] = useState(300);
  const [autoStatus,setAutoStatus] = useState<{running:boolean;stopping:boolean;leagues:string[];results:Record<string,{ok:boolean;checked_at:string}>}|null>(null);
  const [autoError,setAutoError] = useState('');
  const [autoBusy,setAutoBusy] = useState(false);
  async function autoAction(action:'start'|'stop'|'status') {
    setAutoBusy(true);setAutoError('');
    try {
      const response=await fetch('/local-research/autosync/'+action,{method:action==='status'?'GET':'POST',headers:action==='start'?{'Content-Type':'application/json'}:undefined,body:action==='start'?JSON.stringify({leagues:autoLeagues,interval:autoInterval}):undefined,signal:AbortSignal.timeout(10000)});
      if(!response.ok) throw new Error('AutoSync request failed');
      setAutoStatus(await response.json());
    } catch {setAutoError('AutoSync status not confirmed. Check the local service.');}
    finally {setAutoBusy(false);}
  }
  const [pins,setPins]=useState<{id:string;name:string}[]>(()=>{
    try{const list=JSON.parse(localStorage.getItem('picklabs.scout.pins')||'[]')
      if(Array.isArray(list))return list.filter(x=>typeof x?.id==='string'&&typeof x.name==='string').slice(0,50)
    }catch{/* saved pins unreadable: start with none */}
    return []
  })
  const [pinError,setPinError]=useState('')
  function pin(id:string,name:string){
    const next=pins.some(x=>x.id===id)?pins.filter(x=>x.id!==id):[...pins,{id,name}]
    if(next.length>50){setPinError('Unpin a player first. Maximum 50.');return}
    setPins(next)
    try{localStorage.setItem('picklabs.scout.pins',JSON.stringify(next));setPinError('')}
    catch{setPinError('Pins available for this session only.')}
  }
  const [scoutId,setScoutId]=useState<string|null>(null);
  const [workspace,setWorkspace]=useState<{mode:'easy'|'pro';density:'compact'|'comfortable';favoriteLeagues:string[]}>(()=>{try{const v=JSON.parse(localStorage.getItem('picklabs.workspace.v1')||'null');if(v&&['easy','pro'].includes(v.mode)&&['compact','comfortable'].includes(v.density)&&Array.isArray(v.favoriteLeagues))return {...v,favoriteLeagues:v.favoriteLeagues.filter((x:unknown)=>typeof x==='string').slice(0,10)};}catch{/* saved settings unreadable: use defaults */}return {mode:'pro',density:'comfortable',favoriteLeagues:[]};});
  useEffect(()=>{try{localStorage.setItem('picklabs.workspace.v1',JSON.stringify(workspace));}catch{/* storage blocked: the workspace still works, it just isn't remembered */}},[workspace]);
  return <section className="picklabs-studio rounded-2xl border border-border-muted bg-neutral-900 p-3 sm:p-4 min-w-0 max-w-full break-words" data-density={workspace.density} style={{display:"flex",flexDirection:"column",gap:workspace.density==="compact"?8:16}}>
    <div className="rounded-xl border border-border-muted p-3 space-y-3">
      <h2 className="font-semibold">Workspace preferences</h2>
      <div className="flex flex-wrap gap-2">
        {(['easy','pro'] as const).map(mode=><button key={mode} type="button" aria-pressed={workspace.mode===mode} onClick={()=>setWorkspace(w=>({...w,mode}))} className="min-h-[44px] rounded-lg border border-border-muted px-3">{mode==='easy'?'Easy mode':'Pro mode'}{workspace.mode===mode?' ✓':''}</button>)}
        <button type="button" onClick={()=>setWorkspace(w=>({...w,density:w.density==='compact'?'comfortable':'compact'}))} className="min-h-[44px] rounded-lg border border-border-muted px-3">Density: {workspace.density}</button>
        <button type="button" onClick={()=>setWorkspace({mode:'pro',density:'comfortable',favoriteLeagues:[]})} className="min-h-[44px] px-3">Reset preferences</button>
      </div>
      <div className="flex flex-wrap gap-2">{workspace.favoriteLeagues.filter(l=>leagues.includes(l)).map(l=><button type="button" key={l} onClick={()=>setLeague(l)} className="min-h-[44px] rounded-lg border border-border-muted px-3">{l.toUpperCase()}</button>)}</div>
      <button type="button" disabled={!leagues.includes(league)||(!workspace.favoriteLeagues.includes(league)&&workspace.favoriteLeagues.length>=10)} onClick={()=>setWorkspace(w=>({...w,favoriteLeagues:w.favoriteLeagues.includes(league)?w.favoriteLeagues.filter(l=>l!==league):[...w.favoriteLeagues,league]}))} className="min-h-[44px] px-3">{workspace.favoriteLeagues.includes(league)?'Remove':'Favorite'} {league.toUpperCase()}</button>
    </div>
    {!!pins.length&&<div className="flex flex-wrap gap-2 items-center text-sm"><strong>Pinned players</strong>{pins.map(x=><button key={x.id} className="rounded-lg px-3 py-2 border border-border-muted" type="button" onClick={()=>setScoutId(x.id)}>{x.name}</button>)}</div>}
    {pinError&&<p role="status">{pinError}</p>}
    {scoutId && <ScoutProfile pinned={pins.some(x=>x.id===scoutId)} toggle={name=>pin(scoutId,name)} key={scoutId} id={scoutId} onClose={()=>setScoutId(null)}/>}
    <div className="space-y-3 border-b border-border-muted pb-4">
      <h2 className="text-lg font-semibold text-text-main">Universal Search</h2>
      <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void universalSearch();}}>
        <input aria-label="Search players, clubs and leagues" className="input-field flex-1 min-w-0 text-base" value={universalQuery} maxLength={100} disabled={universalBusy} onChange={e=>setUniversalQuery(e.target.value)} placeholder="Players, clubs, leagues"/>
        <button disabled={universalBusy || universalQuery.trim().length<2} className="min-h-[44px] rounded-xl bg-primary px-4 text-black font-semibold disabled:opacity-50">{universalBusy?'Searching…':'Search'}</button>
      </form>
      <p role="status" className="text-xs text-text-muted">{searchStatus}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">{matches.map((item,i)=><article key={item.type+':'+(item.id??item.name)+':'+i} className="rounded-xl border border-border-muted p-3 min-w-0 flex items-center gap-3">
        <SportsImage src={item.portrait} name={item.name} size={40} kind={item.type==='player'?'player':item.type==='club'?'team':'league'}/>
        <div className="min-w-0"><p className="text-sm font-semibold break-words">{item.type==='player' && item.id?<button type="button" className="underline text-left" onClick={()=>setScoutId(item.id!)}>{item.name}</button>:item.name}</p><p className="text-xs text-text-muted">{[item.type,item.sport,item.club].filter(Boolean).join(' · ')}</p></div>
      </article>)}</div>
    </div>
    <div hidden={workspace.mode==='easy'} className="border-b border-border-muted pb-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-text-main">System diagnostics</h2>
        <button type="button" disabled={healthBusy} onClick={()=>void checkHealth()} className="min-h-[44px] rounded-xl border border-border-muted px-4 disabled:opacity-50">{healthBusy?'Checking…':'Check system'}</button>
      </div>
      <p role="status" className="text-xs text-text-muted">{healthStatus}</p>
      <button type="button" disabled={backupBusy} onClick={()=>void createBackup()} className="min-h-[44px] rounded-xl border border-border-muted px-4 disabled:opacity-50">{backupBusy?'Saving…':'Back up scoreboards'}</button>
      <p role="status" className="text-xs text-text-muted">{backupStatus}</p>
      {health && <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {[['Database integrity',health.integrity_ok?'Passed':'Check required'],['Cached scoreboards',String(health.cache.cached_scoreboards)],['Configured leagues',String(health.supported_leagues.length)],['Soccer database',health.soccer_database_present?'File present':'Not imported']].map(([label,value])=><div key={label} className="rounded-xl border border-border-muted p-3"><dt className="text-xs text-text-muted">{label}</dt><dd className="font-semibold text-text-main">{value}</dd></div>)}
      </dl>}
    </div>
    <div hidden={workspace.mode==='easy'} className="border-b border-border-muted pb-4 space-y-3">
      <h2 className="text-lg font-semibold">Background synchronization</h2>
      <p className="text-xs text-text-muted">Select up to ten leagues. Runs while the local service is active.</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 min-w-0">{leagues.map(l=><label key={l} className="flex items-center gap-2 min-h-[44px]"><input type="checkbox" checked={autoLeagues.includes(l)} disabled={autoBusy||!!autoStatus?.running||(!autoLeagues.includes(l)&&autoLeagues.length>=10)} onChange={e=>setAutoLeagues(old=>e.target.checked?[...old,l]:old.filter(x=>x!==l))}/>{l.toUpperCase()}</label>)}</div>
      <label className="block text-sm">Refresh interval<select className="input-field mt-1 w-full min-w-0 text-base" value={autoInterval} disabled={autoBusy||!!autoStatus?.running} onChange={e=>setAutoInterval(Number(e.target.value))}>{[300,900,1800,3600,86400].map(s=><option key={s} value={s}>{s/60} minutes</option>)}</select></label>
      <div className="flex flex-wrap gap-2">{(['start','stop','status'] as const).map(action=><button key={action} type="button" className="min-h-[44px] rounded-xl border border-border-muted px-3 disabled:opacity-50" disabled={autoBusy||(action==='start'&&(!autoLeagues.length||!!autoStatus?.running))} onClick={()=>void autoAction(action)}>{action==='status'?'Check status':action==='start'?'Start sync':'Stop sync'}</button>)}</div>
      <p role="status" className="text-xs text-text-muted">{autoError||(autoStatus?(autoStatus.running?(autoStatus.stopping?'Stopping':'Running'):'Stopped'):'Status not checked')}</p>
      {autoStatus&&Object.entries(autoStatus.results).map(([l,v])=><p key={l} className="text-xs">{l.toUpperCase()} · {v.ok?'Refreshed':'Unavailable or stale'} · {v.checked_at}</p>)}
    </div>
    <h2 className="text-lg font-semibold text-text-main">Local AI research</h2>
    <p className="text-sm text-text-muted">Summarize available scoreboard data. Results may be incomplete.</p>
    <label className="block text-sm text-text-main">League
      <select className="input-field mt-1 w-full min-w-0 text-base" value={league} disabled={busy || !leagues.length} onChange={e=>setLeague(e.target.value)}>
        {leagues.map(l=><option key={l} value={l}>{l.toUpperCase()}</option>)}
      </select>
    </label>
    <LocalLiveBoard key={league} league={league}/>
    <div className="rounded-xl border border-border-muted p-3 space-y-2">
      <h3 className="font-semibold">League synchronization and historical replay</h3>
      <label className="block text-sm">Snapshot date (optional for refresh)
        <input type="date" className="input-field mt-1 w-full min-w-0 text-base" value={replayDate} disabled={syncBusy} onChange={e=>setReplayDate(e.target.value)}/>
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="min-h-[44px] rounded-xl border border-border-muted px-3 disabled:opacity-50" disabled={syncBusy || !leagues.includes(league)} onClick={()=>void leagueAction(false)}>Refresh league</button>
        <button type="button" className="min-h-[44px] rounded-xl border border-border-muted px-3 disabled:opacity-50" disabled={syncBusy || !replayDate || !leagues.includes(league)} onClick={()=>void leagueAction(true)}>Load saved games</button>
      </div>
      <p role="status" className="text-xs text-text-muted">{syncBusy?'Loading…':replayStatus}</p>
      {replayEvents.map(event=><div key={event.id} className="border-t border-border-muted py-2 text-sm">{event.name??event.id} <span className="text-text-muted">{event.status??''}</span></div>)}
    </div>
    {leagueError && <p role="alert" className="text-sm text-red-400">League directory unavailable. Start the local service and reload.</p>}
    <form onSubmit={e=>{e.preventDefault();void run();}} className="space-y-3">
      <label className="block text-sm text-text-main">Research question
        <textarea className="input-field mt-1 w-full min-w-0 text-base" rows={3} maxLength={2000} value={question} disabled={busy} onChange={e=>setQuestion(e.target.value)} placeholder="Summarize today's game results"/>
      </label>
      <button type="submit" disabled={busy || !question.trim() || !leagues.includes(league)} className="min-h-[44px] rounded-xl bg-primary px-4 text-black font-semibold disabled:opacity-50">{busy?'Analyzing…':'Analyze'}</button>
    </form>
    <div className="border-t border-border-muted pt-4 space-y-3">
      <h3 className="font-semibold text-text-main">Soccer player directory</h3>
      <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void searchPlayers();}}>
        <input aria-label="Soccer player name" className="input-field flex-1 min-w-0 text-base" maxLength={100} value={playerQuery} disabled={searching} onChange={e=>setPlayerQuery(e.target.value)} placeholder="Search player name"/>
        <button className="min-h-[44px] rounded-xl bg-primary px-4 text-black font-semibold disabled:opacity-50" disabled={searching || playerQuery.trim().length<2}>{searching?'Searching…':'Search'}</button>
      </form>
      <p role="status" className="text-xs text-text-muted">{playerStatus}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {players.map(player=><article key={player.id} className="flex items-center gap-3 rounded-xl border border-border-muted p-3 min-w-0">
          <SportsImage src={player.portrait} name={player.name}/>
          <div className="min-w-0"><p className="font-medium break-words text-text-main"><button type="button" className="underline text-left" onClick={()=>setScoutId(player.id)}>{player.name}</button></p><p className="text-xs break-words text-text-muted">{[player.club,player.country,player.position].filter(Boolean).join(' · ')}</p></div>
        </article>)}
      </div>
    </div>
    {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
    {result && <div aria-live="polite" className="space-y-2"><p className="whitespace-pre-wrap break-words text-sm text-text-main">{result.answer}</p><p className="text-xs text-text-muted">Source: {result.source ?? 'Unknown'} · {result.fetched_at ?? 'Timestamp unavailable'}{result.stale ? " · Offline snapshot" : ""}</p></div>}
  </section>;
}
