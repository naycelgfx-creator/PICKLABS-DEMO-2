const leagues=['en.1','es.1','it.1','de.1','fr.1','nfl']
export default async function handler(req,res){
 const {league,season}=req.query
 if(req.method!=='GET'||!leagues.includes(league)||typeof season!=='string'||!/^20\d\d$/.test(season)||+season<2020||+season>2025)return res.status(400).json({error:'Invalid archive selection'})
 const nfl=league==='nfl'
 const url=nfl?'https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv':
 'https://raw.githubusercontent.com/openfootball/football.json/master/'+season+'-'+String(+season+1).slice(-2)+'/'+league+'.json'
 try{
   const response=await fetch(url,{signal:AbortSignal.timeout(12000)})
   if(!response.ok)throw Error()
   const games=[]
   if(nfl){
     const [head,...lines]=(await response.text()).trim().split(/\r?\n/)
     const keys=head.replaceAll('"','').split(',')
     for(const line of lines){
       // Read by column name, including quoted fields and commas.
       const cells=(line.match(/(?:^|,)(?:"(?:[^"]|"")*"|[^,]*)/g)||[]).map(x=>x.replace(/^,/,'').replace(/^"|"$/g,''))
       const get=k=>cells[keys.indexOf(k)]
       if(get('season')!==season||!['home_score','away_score'].every(k=>/^\d+$/.test(get(k))))continue
       games.push({id:get('game_id'),date:get('gameday'),home:get('home_team'),away:get('away_team'),home_score:+get('home_score'),away_score:+get('away_score')})
     }
   }else{
     for(const m of (await response.json()).matches){
       const ft=m.score?.ft
       if(Array.isArray(ft)&&ft.length===2&&ft.every(Number.isInteger))games.push({id:[m.date,m.team1,m.team2].join(':'),date:m.date,home:m.team1,away:m.team2,home_score:ft[0],away_score:ft[1]})
     }
   }
   if(!games.length)throw Error()
   res.setHeader('Cache-Control','public, max-age=600, s-maxage=86400')
   return res.status(200).json({source:nfl?'nflverse':'OpenFootball',games})
 }catch{return res.status(502).json({error:'Archive unavailable for this season'})}
}
