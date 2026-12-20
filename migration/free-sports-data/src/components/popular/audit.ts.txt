export type Trial={day:number;site:string;probability:number;fair:number;price:number;win:number;weight:number}
export function audit(trials:Trial[]){
  let bank=100,high=100,drawdown=0,streak=0,longest=0,gain=0
  const history=trials.map((r,i)=>{
    // Use only evidence accumulated before this game.
    const edge=r.price*r.probability-1
    const fraction=i>=30&&gain>0&&r.weight>=15&&edge>0?Math.min(.01,.25*edge/(r.price-1)):0
    const change=fraction*(r.win*r.price-1)
    bank*=1+change
    high=Math.max(bank,high)
    drawdown=Math.max(drawdown,1-bank/high)
    if(fraction)streak=r.win?0:streak+1
    longest=Math.max(longest,streak)
    const delta=(r.fair-r.win)**2-(r.probability-r.win)**2
    gain+=delta
    return {...r,change,delta,bank,fraction}
  })
  const bets=history.filter(x=>x.fraction>0)
  const splits=['home','away','neutral'].map(site=>{
    const rows=history.filter(x=>x.site===site)
    return {site,n:rows.length,hits:rows.reduce((a,x)=>a+x.win,0),predicted:rows.reduce((a,x)=>a+x.probability,0)/Math.max(1,rows.length)}
  }).filter(x=>x.n)
  // Seeded circular block bootstrap preserves short runs of dependent observations.
  let seed=20261218
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const gains:number[]=[],ends:number[]=[]
  const n=history.length
  if(n>=30){
    for(let k=0;k<10000;k++){
      let g=0,b=100,j=0
      for(let i=0;i<n;i++){
        if(i%5===0)j=Math.floor(random()*n)
        const row=history[j]
        g+=row.delta
        b*=1+row.change
        j=(j+1)%n
      }
      gains.push(g/n);ends.push(b)
    }
    gains.sort((a,b)=>a-b);ends.sort((a,b)=>a-b)
  }
  return {history,splits,bank,drawdown,longest,bets:bets.length,
    interval:n>=30?[gains[499],gains[9499]]:null,
    range:bets.length>=10?[ends[499],ends[9499]]:null}
}

export const quoteHeader='book,utc,price,other'
export function compareQuotes(raw:string,p:number,now:number){
  const [head,...lines]=raw.trim().split(/\r?\n/)
  const marked=head===quoteHeader+',phase'
  if((!marked&&head!==quoteHeader)||!lines.length||lines.length>2000)throw Error('Use the header with 1–2,000 quotes')
  type Quote={book:string;ts:number;price:number;fair:number;closing:boolean}
  const books=new Map<string,Quote[]>()
  lines.forEach((line,i)=>{
    const fields=line.split(',').map(s=>s.trim())
    const [book,stamp,a,b]=fields
    const ts=Date.parse(stamp),price=Number(a),other=Number(b)
    if(fields.length!==(marked?5:4)||(marked&&!['open','update','close'].includes(fields[4]))||!book||book.length>60||!Number.isFinite(ts)||ts>now||
      new Date(ts).toISOString().replace('.000Z','Z')!==stamp||
      ![a,b].every(v=>/^\d+(\.\d+)?$/.test(v)&&Number(v)>1&&Number(v)<=1000))
      throw Error('Invalid book, UTC time or decimal odds on row '+(i+2))
    const key=book.toLowerCase(),rows=books.get(key)||[]
    if(rows.some(x=>x.ts===ts))throw Error('Duplicate book and time on row '+(i+2))
    rows.push({book,ts,price,closing:fields[4]==='close',fair:other/(price+other)})
    books.set(key,rows)
  })
  return Array.from(books.values(),rows=>{
    rows.sort((a,b)=>a.ts-b.ts)
    const last=rows[rows.length-1]
    if(rows.slice(0,-1).some(x=>x.closing))throw Error('Closing quote must be last for '+last.book)
    return {...last,history:rows,first:rows[0].price,ev:p*last.price-1,stale:last.closing||now-last.ts>=15*60000}
  }).sort((a,b)=>Number(a.stale)-Number(b.stale)||b.price-a.price)
}
