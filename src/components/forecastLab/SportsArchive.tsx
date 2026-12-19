import {useState} from 'react'
type Game={date:string;home:string;away:string;home_score:number;away_score:number}
const sources={'en.1':'England','es.1':'Spain','it.1':'Italy','de.1':'Germany','fr.1':'France',nfl:'NFL',nba:'NBA',mlb:'MLB',nhl:'NHL',wnba:'WNBA'}
function parse(data:unknown):Game[]{
 const records=Array.isArray(data)?data:(data as {games:unknown[]})?.games
 if(!Array.isArray(records)||!records.length||records.length>20000)throw Error('Select 1–20,000 games.')
 const seen=new Set<string>()
 const games:Game[]=[]
 for(const r of records){
   if(r?.home_score==null||r.away_score==null)continue
   const {home_score,away_score}=r
   const date=r.date||r.match_date,home=r.home||r.home_team?.home_team_name,away=r.away||r.away_team?.away_team_name
   if(![home,away,date].every(v=>typeof v==='string'&&v.trim())||home===away||!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||![home_score,away_score].every(x=>Number.isInteger(x)&&x>=0))throw Error('Invalid match record')
   const key=JSON.stringify([date,home,away,r.id??r.match_id])
   if(seen.has(key))continue
   seen.add(key);games.push({date,home,away,home_score,away_score})
 }
 if(!games.length)throw Error('No completed games available')
 return games.sort((a,b)=>b.date.localeCompare(a.date))
}
export function SportsArchive(){
 const [league,setLeague]=useState('en.1'),[season,setSeason]=useState('2024'),[games,setGames]=useState<Game[]>([]),[team,setTeam]=useState(''),[note,setNote]=useState(''),[busy,setBusy]=useState(false)
 const daily=['nba','mlb','nhl','wnba'].includes(league)
 const [date,setDate]=useState(()=>new Date(Date.now()-86400000).toISOString().slice(0,10))
 function reset(){setGames([]);setTeam('');setNote('')}
 async function load(file?:File){
  reset();setBusy(true)
  try{
   if(file&&file.size>10000000)throw Error('Maximum 10 MB')
   const data=file?JSON.parse(await file.text()):await (await fetch('/api/archive?league='+league+(daily?'&date='+date:'&season='+season))).json()
   if(data.error)throw Error(String(data.error))
   setGames(parse(data));setNote(file?'Local file · '+file.name:data.source+' · '+(daily?date:season))
  }catch(e){setNote(String(e))}finally{setBusy(false)}
 }
 const selected=games.filter(g=>!team||g.home===team||g.away===team)
 const draws=selected.filter(g=>g.home_score===g.away_score).length
 const wins=selected.filter(g=>g.home===team?g.home_score>g.away_score:g.away_score>g.home_score).length
 const style='rounded-lg p-2 bg-slate-900 max-w-full'
 return <details className="rounded-xl border border-white/15 p-4 text-sm">
  <summary className="font-bold cursor-pointer">Sports Archive · Scores</summary>
  <fieldset disabled={busy} className="mt-3 space-y-3">
   <p>Historical scores from <a className="underline" href="https://github.com/openfootball/football.json">OpenFootball</a> and <a className="underline" href="https://github.com/nflverse/nfldata">nflverse</a>. NBA, MLB, NHL and WNBA show completed games by date from ESPN. Soccer seasons use their starting year.</p>
   <div className="flex flex-wrap gap-2">
    <select className={style} aria-label="Archive league" value={league} onChange={e=>{reset();setLeague(e.target.value)}}>{Object.entries(sources).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
    {daily?<input className={style} type="date" aria-label="Game date" value={date} onChange={e=>{reset();setDate(e.target.value)}}/>:<select className={style} aria-label="Season" value={season} onChange={e=>{reset();setSeason(e.target.value)}}>{[2025,2024,2023,2022,2021,2020].map(y=><option key={y}>{y}</option>)}</select>}
    <button className="text-emerald-400" onClick={()=>load()}>Load scores</button>
   </div>
   <p>Or open a StatsBomb match JSON or PickLabs export from nba_api, MLB-StatsAPI or nflverse. Files stay in your browser.</p>
   <input aria-label="Local game archive" className="max-w-full" type="file" accept=".json" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void load(file)}}/>
   <p role="status">{busy?'Loading archive…':note}</p>
   {!!games.length&&<>
    <select className={style} aria-label="Filter team" value={team} onChange={e=>setTeam(e.target.value)}><option value="">All teams</option>{[...new Set(games.flatMap(g=>[g.home,g.away]))].sort().map(t=><option key={t}>{t}</option>)}</select>
    <p>{selected.length} games {team&&' · Wins '+wins+' · Draws '+draws+' · Losses '+(selected.length-wins-draws)}</p>
    <div className="max-h-72 overflow-auto">{selected.slice(0,500).map((g,i)=><div className="py-2 border-t border-white/10" key={i}>{g.date} · {g.home} {g.home_score} – {g.away_score} {g.away}</div>)}</div>
    {selected.length>500&&<p>Showing the most recent 500 results.</p>}
   </>}
  </fieldset>
 </details>
}
