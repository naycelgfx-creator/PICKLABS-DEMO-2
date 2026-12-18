export default async function handler(req,res){
 const {league,id}=req.query
 if(req.method!=='GET'||!['nba','wnba'].includes(league)||typeof id!=='string'||!/^\d{1,12}$/.test(id))return res.status(400).json({error:'Invalid request'})
 try{
  const response=await fetch('https://site.web.api.espn.com/apis/common/v3/sports/basketball/'+league+'/athletes/'+id+'/gamelog',{redirect:'error',signal:AbortSignal.timeout(7500)})
  if(!response.ok)throw Error()
  const data=await response.json()
  const rows=[],seen=new Set()
  const labels=data.labels.map(x=>String(x).toUpperCase())
  for(const season of data.seasonTypes||[])for(const cat of season.categories||[])for(const event of cat.events||[]){
    const game=data.events?.[event.eventId],date=Date.parse(game?.gameDate)
    if(!game||!Number.isFinite(date)||date>=Date.now()||seen.has(event.eventId)||!Array.isArray(event.stats))continue
    const row={date:new Date(date).toISOString().slice(0,10)}
    for(const name of ['MIN','PTS','REB','AST','STL','BLK','TO']){
      const x=event.stats[labels.indexOf(name)]
      if(/^\d{1,3}(\.\d+)?$/.test(String(x)))row[name]=Number(x)
    }
    if(!row.MIN)continue
    seen.add(event.eventId);rows.push(row)
  }
  res.setHeader('Cache-Control','public, max-age=120, s-maxage=1800')
  return res.status(200).json({rows:rows.sort((a,b)=>b.date.localeCompare(a.date)).slice(0,30)})
 }catch{return res.status(502).json({error:'Player logs unavailable'})}
}
