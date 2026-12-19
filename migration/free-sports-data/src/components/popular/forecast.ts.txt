import {audit,type Trial} from './audit.ts'
// One pregame snapshot per day for one subject and exact binary market.
export const header = 'date,league,subject,market,venue,roof,form,team,opponent,minutes,absent,rest,travelKm,tempC,windKph,rainPct,price,other,win'
const scales = [20,20,20,20,2,3,1500,10,15,40]
const names = header.split(',')
// Experimental priors, evaluated on earlier games only.
function profile(key:string){
  const code=key.split(',')[0].toLowerCase()
  if(['nba','wnba','ncaab','ncaaw'].includes(code))return {name:'Basketball',half:90,minutes:10,rest:2}
  if(['nfl','ncaaf','cfl'].includes(code))return {name:'Football',half:365,minutes:20,rest:5}
  if(['mlb','ncaabaseball'].includes(code))return {name:'Baseball',half:75,minutes:40,rest:2}
  if(['nhl','ncaahockey'].includes(code))return {name:'Hockey',half:120,minutes:6,rest:2}
  if('soccer epl mls ucl laliga seriea bundesliga ligue1 ligamx eredivisie portugal uel worldcup nwsl wsl brazil argentina efl facup uecl libertadores sudamericana'.split(' ').includes(code))return {name:'Soccer',half:210,minutes:25,rest:4}
  return {name:'General',half:180,minutes:20,rest:3}
}
type Row = {rival:string;day:number; key:string; site:string; roof:string; factors:number[]; price:number; fair:number; win:number}

function parse(line:string,index:number,extended:boolean):Row {
  const c=line.split(',').map(x=>x.trim())
  const fail=(why:string):never=>{throw Error('Row '+(index+2)+' • '+why)}
  if(c.length!==names.length+Number(extended) || (extended&&!c[19]) || c.slice(0,6).some(x=>!x)) fail('Check column count and identity')
  const [date,league,subject,market,site,roof]=c
  const day=Date.parse(date+'T00:00:00Z')/86400000
  if(!Number.isInteger(day)||new Date(day*86400000).toISOString().slice(0,10)!==date) fail('Use YYYY-MM-DD')
  if(!['home','away','neutral'].includes(site)||!['open','closed'].includes(roof)) fail('Check venue and roof')
  function number(i:number,min:number,max:number){
    const n=Number(c[i])
    if(!/^-?\d+(\.\d+)?$/.test(c[i])||n<min||n>max) fail('Check '+names[i])
    return n
  }
  const factors=[number(6,0,100),number(7,0,100),number(8,0,100),number(9,0,600),number(10,0,100),number(11,0,365),number(12,0,40000)]
  if(roof==='open') factors.push(number(13,-70,65),number(14,0,400),number(15,0,100))
  const price=number(16,1.001,1000), other=number(17,1.001,1000)
  if(!['0','1','?'].includes(c[18])) fail('Use 1, 0 or ?')
  return {rival:c[19]||"",day,key:[league,subject,market].join(','),site,roof,factors,price,fair:other/(price+other),win:Number(c[18])}
}

function estimate(history:Row[],target:Row){
  const sport=profile(target.key)
  const units=[...scales]
  units[3]=sport.minutes
  units[5]=sport.rest
  let weight=0,residual=0
  for(const r of history){
    const first=target.key.endsWith(',moneyline') ? 1 : 0
    const distance=r.factors.reduce((d,v,i)=>i<first ? d : d+Math.abs(v-target.factors[i])/units[i],0)/(r.factors.length-first)
    const w=2**(-(target.day-r.day)/sport.half-distance-(r.site===target.site?0:1))
    weight+=w
    residual+=w*(r.win-r.fair)
  }
  // Shrink historical pricing errors toward zero with 30 prior games.
  const probability=Math.min(1,Math.max(0,target.fair+residual/(30+weight)))
  return {probability,weight}
}

export function forecast(csv:string){
  const [first,...lines]=csv.trim().split(/\r?\n/)
  const extended=first===header+",opponentName"
  if((first!==header&&!extended)||!lines.length||lines.length>5001) throw Error('Use the template with up to 5,000 games and one target')
  const rows=lines.map((line,i)=>parse(line,i,extended))
  const target=rows.pop()!
  if(!Number.isNaN(target.win)) throw Error('Last row must be the upcoming game with ?')
  const today=Math.floor(Date.now()/86400000)
  const seen=new Set<number>()
  for(const row of rows){
    if(row.key!==target.key||row.roof!==target.roof) throw Error('Use one league, subject, market and roof type')
    if(seen.has(row.day)||row.day>=target.day||row.day>=today||Number.isNaN(row.win)) throw Error('Use distinct completed days before today and the target')
    seen.add(row.day)
  }
  rows.sort((a,b)=>a.day-b.day)
  const {probability,weight}=estimate(rows,target)
  const trials:Trial[]=[]
  let model=0,market=0
  const start=Math.max(20,rows.length-100)
  const count=Math.max(0,rows.length-start)
  for(let i=start;i<rows.length;i++){
    const r=rows[i]
    const prediction=estimate(rows.slice(0,i),r)
    trials.push({...r,...prediction})
    model+=(prediction.probability-r.win)**2
    market+=(r.fair-r.win)**2
  }
  const ev=probability*target.price-1
  const reason=target.day<today?'Historical replay':count<30?'Need 50 settled games':weight<15?'Too few comparable games':model>=market?'No improvement over market':ev<=0?'No positive estimated edge':''
  const games=rows.filter(r=>target.rival&&r.rival.toLowerCase()===target.rival.toLowerCase())
  return {price:target.price,audit:audit(trials),targetDate:new Date(target.day*86400000).toISOString().slice(0,10),profile:profile(target.key).name,rival:target.rival,meetings:games.length,wins:games.reduce((sum,r)=>sum+r.win,0),key:target.key, fair:target.fair, probability,weight,count,model:count?model/count:null,market:count?market/count:null,
    ev,reason,fraction:reason?0:Math.min(.01,.25*ev/(target.price-1))}
}

