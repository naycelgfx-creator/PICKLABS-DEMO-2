import type {Match} from './matchStats.ts'
export const template='player_id,match_id,date,opponent,venue,minutes,goals,assists,xg,shots,on_target,corners_taken,yellow_cards,red_cards,saves'
export function parseMatches(raw:string){
  const [head,...lines]=raw.trim().split(/\r?\n/)
  if(head!==template||!lines.length||lines.length>5000)throw Error('Use the template with 1–5000 appearances')
  const fields=template.split(','),seen=new Set<string>()
  let player=''
  return lines.map((line,i)=>{
    const c=line.split(',').map(x=>x.trim())
    const [id,game,date,,venue,m]=c
    const t=Date.parse(date+'T00:00:00Z')
    if(c.length!==fields.length||c.slice(0,6).some(x=>!x)||seen.has(game)||(player&&player!==id)||
       !Number.isFinite(t)||t>Date.now()||new Date(t).toISOString().slice(0,10)!==date||
       !['home','away','neutral'].includes(venue)||Number(m)<1||Number(m)>150||
       c.some((v,j)=>j>=5&&v&&(!(j===8?/^\d+(\.\d+)?$/:/^\d+$/).test(v)||Number(v)>10000))||
       (c[9]&&Number(c[10])>Number(c[9])))throw Error('Check match row '+(i+2))
    seen.add(game);player=id
    return Object.fromEntries(fields.map((k,j)=>[k,c[j]||null])) as Match
  }).sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,50)
}