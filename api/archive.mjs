const leagues=['en.1','es.1','it.1','de.1','fr.1','nfl']
export default async function handler(req,res){
 const {league,season,date}=req.query
 const feeds={nba:'basketball/nba',wnba:'basketball/wnba',nhl:'hockey/nhl',mlb:'baseball/mlb'}
 if(req.method==='GET'&&typeof league==='string'&&Object.hasOwn(feeds,league)){
   if(typeof date!=='string'||!/^20[2-3]\d-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return res.status(400).json({error:'Invalid date'})
   try{
     const response=await fetch('https://site.api.espn.com/apis/site/v2/sports/'+feeds[league]+'/scoreboard?limit=100&dates='+date.replaceAll('-',''),{signal:AbortSignal.timeout(9000)})
     if(!response.ok)throw Error()
     const games=[]
     for(const event of (await response.json()).events){
       if(!event.status?.type?.completed)continue
       const teams=event.competitions[0].competitors
       const h=teams.find(t=>t.homeAway==='home'),a=teams.find(t=>t.homeAway==='away')
       if(![h,a].every(t=>t?.team?.displayName&&/^\d+$/.test(t.score)))continue
       games.push({id:event.id,date,home:h.team.displayName,away:a.team.displayName,home_score:+h.score,away_score:+a.score})
     }
     res.setHeader('Cache-Control','public, max-age=60, s-maxage=300')
     return res.json({source:'ESPN',games,...(!games.length?{error:'No completed games on this date.'}:{})})
   }catch{return res.status(502).json({error:'Scoreboard unavailable. Try again later.'})}
 }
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
   let supplemental=false
   if(league==='it.1'&&season==='2024'){
     // https://www.laseriea.org/serie-a-2024-2025/giornata-38/
     for(const [day,home,away,home_score,away_score] of [
       [23,'Como 1907','FC Internazionale Milano',0,2],[23,'SSC Napoli','Cagliari Calcio',2,0],
       [24,'Bologna FC 1909','Genoa CFC',1,3],[24,'AC Milan','AC Monza',2,0],
       [25,'Atalanta BC','Parma Calcio 1913',2,3],[25,'Empoli FC','Hellas Verona FC',1,2],
       [25,'SS Lazio','US Lecce',0,1],[25,'Torino FC','AS Roma',0,2],
       [25,'Udinese Calcio','ACF Fiorentina',2,3],[25,'Venezia FC','Juventus FC',2,3]
     ]){
       if(games.some(g=>g.home===home&&g.away===away))continue
       const date='2025-05-'+day
       games.push({id:[date,home,away].join(':'),date,home,away,home_score,away_score})
       supplemental=true
     }
   }
   if(!games.length)throw Error()
   res.setHeader('Cache-Control','public, max-age=600, s-maxage=86400')
   return res.status(200).json({source:nfl?'nflverse':supplemental?'OpenFootball + laseriea.org':'OpenFootball',games})
 }catch{return res.status(502).json({error:'Archive unavailable for this season'})}
}
