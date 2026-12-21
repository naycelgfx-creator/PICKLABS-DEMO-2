type Sample={date:string;value:number}
export function projectStat(history:Sample[],line:number|null){
  const rows=history.filter(x=>Number.isFinite(x.value)).sort((a,b)=>b.date.localeCompare(a.date))
  if(rows.length<5)return null
  function estimate(sample:Sample[]){
    let total=0,weight=0,over=0,under=0
    sample.slice(0,20).forEach(({value},i)=>{
      const w=2**(-i/8)
      total+=w*value
      weight+=w
      if(line!==null&&value>line)over+=w
      if(line!==null&&value<line)under+=w
    })
    return {mean:total/weight,prob:over+under>=4?(over+1)/(over+under+2):null}
  }
  const errors:number[]=[],baseline:number[]=[]
  for(const r of rows){
    const prior=rows.filter(x=>x.date<r.date)
    if(prior.length<5)continue
    errors.push(Math.abs(estimate(prior).mean-r.value))
    const last=prior.slice(0,5)
    baseline.push(Math.abs(last.reduce((s,x)=>s+x.value,0)/5-r.value))
  }
  const avg=(xs:number[])=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null
  const sorted=[...errors].sort((a,b)=>a-b)
  // Descriptive only. This is not a prediction interval for the next game.
  const error80=sorted.length>=10?sorted[Math.ceil(sorted.length*0.8)-1]:null
  const sample=rows.slice(0,20)
  const pushes=sample.filter(x=>x.value===line).length
  return {...estimate(rows),error80,pushes,n:Math.min(20,rows.length),tests:errors.length,mae:avg(errors),baseline:avg(baseline)}
}
export function quoteBoard(raw:string){
 if(!raw.trim())return []
 const seen=new Set<string>()
 return raw.trim().split(/\r?\n/).map(row=>{
   const [book,a,b,...rest]=row.split(',').map(s=>s.trim())
   if(!book||rest.length||seen.has(book.toLowerCase())||![a,b].every(x=>/^\d+(\.\d+)?$/.test(x)&&+x>1&&+x<=1000))throw Error('Use one row per book with both decimal prices.')
   seen.add(book.toLowerCase())
   return {book,over:+a,under:+b,fair:+b/(+a + +b)}
 })
}
