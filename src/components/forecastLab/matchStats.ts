export type Match=Record<string,string|null>
export const metrics=['goals','assists','xg','shots','on_target','corners_taken','yellow_cards','red_cards','saves']
export function form(rows:Match[],key:string){
  const sample=rows.filter(r=>r[key]!=null&&r[key]?.trim()!==''&&Number.isFinite(Number(r[key]))&&Number(r.minutes)>0)
  if(!sample.length)return null
  const total=sample.reduce((a,r)=>a+Number(r[key]),0)
  const minutes=sample.reduce((a,r)=>a+Number(r.minutes),0)
  const mean=total/sample.length
  const deviation=Math.sqrt(sample.reduce((a,r)=>a+(Number(r[key])-mean)**2,0)/sample.length)
  return {n:sample.length,mean,deviation,per90:90*total/minutes}
}

export function profileLoader<T>(fetcher:(id:string)=>Promise<T>){
  const pending=new Map<string,Promise<T>>()
  const cache=new Map<string,{value:T;at:number}>()
  function get(id:string){
    const active=pending.get(id)
    if(active)return active
    const task=fetcher(id).then(value=>{
      cache.delete(id)
      if(cache.size>=16)cache.delete(cache.keys().next().value!)
      cache.set(id,{value,at:Date.now()})
      return value
    }).finally(()=>pending.delete(id))
    pending.set(id,task)
    return task
  }
  return {get,cached:(id:string)=>cache.get(id)}
}
