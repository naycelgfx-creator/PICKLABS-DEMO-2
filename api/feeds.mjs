const leagues={nba:'basketball/nba',wnba:'basketball/wnba',mlb:'baseball/mlb',nhl:'hockey/nhl',nfl:'football/nfl',epl:'soccer/eng.1',mls:'soccer/usa.1',ucl:'soccer/uefa.champions',laliga:'soccer/esp.1',seriea:'soccer/ita.1',bundesliga:'soccer/ger.1',ligue1:'soccer/fra.1',nwsl:'soccer/usa.nwsl',wsl:'soccer/eng.w.1',ligamx:'soccer/mex.1',uel:'soccer/uefa.europa',worldcup:'soccer/fifa.world',portugal:'soccer/por.1',eredivisie:'soccer/ned.1'}
const list=x=>Array.isArray(x)?x:[]
const str=x=>typeof x==='string'?x.slice(0,160):''
function pairs(rows){
 const result=[]
 for(const r of list(rows)){
   const book=str(r?.provider?.name)
   function price(side){
     const a=Number(r?.moneyline?.[side]?.close?.odds??r?.[side+'TeamOdds']?.moneyLine)
     return Number.isInteger(a)&&Math.abs(a)>=100&&Math.abs(a)<=99900?Number((a>0?1+a/100:1-100/a).toFixed(5)):0
   }
   const home=price('home'),away=price('away')
   if(book&&home&&away&&!price('draw')&&!r.drawOdds&&!result.some(x=>x.book===book))result.push({book,home,away})
 }
 return result
}
function normalize(e){
 const c=e.competitions?.[0],teams=list(c?.competitors),w=c?.weather||e.weather
 const scores=teams.map(t=>[str(t.team?.abbreviation),str(t.score)].join(' ')).join(' · ')
 const name=side=>str(teams.find(t=>t.homeAway===side)?.team?.displayName)
 const winner=e.status?.type?.completed===true&&e.status.type.name==='STATUS_FINAL'&&teams.filter(t=>t.winner===true).length===1?str(teams.find(t=>t.winner===true)?.team?.displayName):''
 return {winner,home:name('home'),away:name('away'),neutral:c?.neutralSite===true,indoor:c?.venue?.indoor===true,
 temp:Number.isFinite(w?.temperature)?Number(((w.temperature-32)*5/9).toFixed(1)):null,
 pregame:e.status?.type?.name==='STATUS_SCHEDULED',id:String(e.id),name:str(e.name),date:str(e.date),status:str(e.status?.type?.shortDetail),scores,venue:str(c?.venue?.fullName),
 weather:c?.venue?.indoor===true?'Indoor': [str(w?.displayValue),Number.isFinite(w?.temperature)?w.temperature+' °F':''].filter(Boolean).join(' · ')}
}
function details(d){
 const injuries=[],starters=[],markets=[]
 for(const g of list(d.injuries))for(const i of list(g.injuries)){
 const name=str(i.athlete?.displayName)
 if(name)injuries.push([str(g.team?.displayName),name,str(i.status)||str(i.status?.name)||'Unknown status'].filter(Boolean).join(' · '))
 }
 for(const g of [...list(d.rosters),...list(d.boxscore?.players)]){
 for(const p of [...list(g.roster),...list(g.statistics).flatMap(s=>list(s.athletes))]){
 if(p.starter===true&&str(p.athlete?.displayName))starters.push([str(g.team?.displayName),str(p.athlete.displayName)].filter(Boolean).join(' · '))
 }}
 for(const m of list(d.pickcenter)){
 const parts=[str(m.details),Number.isFinite(m.overUnder)?'Total '+m.overUnder:''].filter(Boolean)
 if(parts.length&&str(m.provider?.name))markets.push([str(m.provider.name),...parts].join(' · '))
 }
 const people=new Map()
 function add(person,status=''){
   const id=String(person?.id),name=str(person?.displayName)
   if(/^\d{1,12}$/.test(id)&&name)people.set(id,{id,name,status:status||people.get(id)?.status||''})
 }
 for(const group of list(d.rosters))for(const x of list(group.roster))add(x.athlete)
 for(const group of list(d.leaders))for(const cat of list(group.leaders))for(const x of list(cat.leaders))add(x.athlete)
 for(const group of list(d.boxscore?.players))for(const cat of list(group.statistics))for(const x of list(cat.athletes))add(x.athlete)
 for(const group of list(d.injuries))for(const x of list(group.injuries))add(x.athlete,str(x.status)||str(x.status?.name))
 return {people:[...people.values()],injuries,starters:[...new Set(starters)],markets,conditions:str(d.gameInfo?.weather?.displayValue)}
}
export default async function handler(req,res){
 if(req.method!=='GET')return res.status(405).end()
 const {league,day,event}=req.query
 if(typeof league!=='string'||!Object.hasOwn(leagues,league)||typeof day!=='string'||!/^\d{8}$/.test(day)||
 (event!==undefined&&(typeof event!=='string'||!/^\d{1,14}$/.test(event))))return res.status(400).json({error:'Invalid request'})
 const date=Date.parse(day.slice(0,4)+'-'+day.slice(4,6)+'-'+day.slice(6))
 if(!Number.isFinite(date)||Math.abs(Date.now()-date)>367*86400000)return res.status(400).json({error:'Date outside range'})
 const base='https://site.api.espn.com/apis/site/v2/sports/'+leagues[league]
 const get=async path=>{
 const r=await fetch(base+path,{redirect:'error',signal:AbortSignal.timeout(6500)})
 if(!r.ok)throw Error()
 return r.json()
 }
 try{
 const board=await get('/scoreboard?dates='+day+'&limit=100')
 if(!Array.isArray(board.events))throw Error()
 const events=board.events.filter(e=>e?.id&&e.name).map(normalize)
 let report=null
 if(event&&events.some(e=>e.id===event)){
 try{
 const data=await get('/summary?event='+event)
 if(String(data.header?.id)===event)report={...details(data),pairs:['nba','wnba','mlb','nhl'].includes(league)?pairs([...list(data.pickcenter),...list(board.events.find(e=>String(e.id)===event)?.competitions?.[0]?.odds)]):[]}
 }catch{/* Keep the schedule available during a summary outage. */}
 }
 res.setHeader('Cache-Control','public, max-age=15, s-maxage=90')
 return res.status(200).json({events,report,at:Date.now()})
 }catch{return res.status(502).json({error:'Schedule unavailable'})}
}
