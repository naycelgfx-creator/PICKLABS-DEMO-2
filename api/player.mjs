const leagues={nba:'basketball/nba',wnba:'basketball/wnba',mlb:'baseball/mlb',nhl:'hockey/nhl',nfl:'football/nfl',epl:'soccer/eng.1',mls:'soccer/usa.1',ucl:'soccer/uefa.champions',laliga:'soccer/esp.1',seriea:'soccer/ita.1',bundesliga:'soccer/ger.1',ligue1:'soccer/fra.1',nwsl:'soccer/usa.nwsl',wsl:'soccer/eng.w.1',ligamx:'soccer/mex.1',uel:'soccer/uefa.europa',worldcup:'soccer/fifa.world',portugal:'soccer/por.1',eredivisie:'soccer/ned.1'}
export default async function handler(req,res){
 const {league,id}=req.query
 if(req.method!=='GET'||typeof league!=='string'||!Object.hasOwn(leagues,league)||typeof id!=='string'||!/^\d{1,12}$/.test(id))return res.status(400).json({error:'Invalid request'})
 try{
  const response=await fetch('https://site.web.api.espn.com/apis/common/v3/sports/'+leagues[league]+'/athletes/'+id+'/gamelog',{redirect:'error',signal:AbortSignal.timeout(7500)})
  if(!response.ok)throw Error()
  const data=await response.json()
  const rows=[],seen=new Set()
  const basketball=['nba','wnba'].includes(league)
  const labels=data.labels.map((x,i)=>basketball?String(x).toUpperCase():String(data.names?.[i]||x).replace(/([a-z])([A-Z])/g,'$1 $2').toUpperCase().slice(0,60))
  for(const season of data.seasonTypes||[])for(const cat of season.categories||[])for(const event of cat.events||[]){
    const game=data.events?.[event.eventId],date=Date.parse(game?.gameDate)
    if(!game||!Number.isFinite(date)||date>=Date.now()||seen.has(event.eventId)||!Array.isArray(event.stats))continue
    const row={date:new Date(date).toISOString().slice(0,10)}
    for(const name of basketball?['MIN','PTS','REB','AST','STL','BLK','TO']:labels){
      if(!/^[A-Z0-9 ._%-]+$/.test(name)||labels.indexOf(name)!==labels.lastIndexOf(name))continue
      const x=event.stats[labels.indexOf(name)]
      if(/^-?\d{1,5}(\.\d+)?$/.test(String(x)))row[name]=Number(x)
    }
    if(basketball?!row.MIN:Object.keys(row).length===1)continue
    seen.add(event.eventId);rows.push(row)
  }
  res.setHeader('Cache-Control','public, max-age=120, s-maxage=1800')
  return res.status(200).json({rows:rows.sort((a,b)=>b.date.localeCompare(a.date)).slice(0,30)})
 }catch{return res.status(502).json({error:'Player logs unavailable'})}
}
