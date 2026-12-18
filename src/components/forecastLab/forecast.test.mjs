import {test} from 'node:test'
import assert from 'node:assert/strict'
import {forecast,header} from './forecast.ts'
const day=i=>new Date(Date.now()+i*86400000).toISOString().slice(0,10)
const row=(i,w)=>[day(i),'league','player','shots over 1.5','home','open',60,70,40,90,1,4,100,20,8,10,2,2,w].join(',')
const csv=(n,win)=>[header,...Array.from({length:n},(_,i)=>row(i-n,win(i))),row(1,'?')].join('\n')
test('no vig and low sample guard',()=>{
 const r=forecast(csv(4,()=>1))
 assert.equal(r.fair,.5);assert.equal(r.fraction,0)
})
test('walk forward and capped Kelly',()=>{
 const r=forecast(csv(60,()=>1))
 assert.equal(r.count,40);assert.ok(r.model<r.market);assert.equal(r.fraction,.01)
 assert.equal(forecast(csv(60,()=>0)).fraction,0)
 assert.equal(forecast(csv(60,i=>i%2)).fraction,0)
})
test('reject leakage, duplicate, bad price and mixed player',()=>{
 const c=csv(3,()=>1)
 for(const bad of [c.replace(day(-3),day(2)),c.replace(day(-3),day(-1)),c.replace(',2,2,',',1,2,'),c.replace('player','other')])assert.throws(()=>forecast(bad))
})
test('weather affects only open venues',()=>{
 const c=csv(60,()=>1)
 const change=s=>s.replace('20,8,10,2,2,?', '40,80,90,2,2,?')
 assert.ok(forecast(change(c)).probability<forecast(c).probability)
 const inside=c.replaceAll('open','closed')
 assert.deepEqual(forecast(change(inside)),forecast(inside))
})
test('quarter Kelly below cap and exact de-vig',()=>{
 const r=forecast(csv(60,i=>Number(i%2===0||i>=48)).replace('2,2,?', '2,1.58,?'))
 const p=forecast(csv(0,()=>0).replace('2,2,?', '3,1.5,?'))
 assert.equal(p.fair,1/3)
 assert.ok(r.fraction>0&&r.fraction<.01)
 assert.equal(r.fraction,.25*r.ev)
})
test('matchup history isolates named opponents',()=>{
 const data=csv(3,()=>1).replaceAll('league,player','epl,player').split('\n').map((x,i)=>x+','+['opponentName','A','B','A','A'][i]).join('\n')
 const r=forecast(data)
 assert.equal(r.profile,'Soccer')
 assert.equal(r.meetings,2)
 assert.equal(r.wins,2)
})
import {audit,compareQuotes,quoteHeader} from './audit.ts'
test('no look-ahead in paper replay and reproducible uncertainty',()=>{
 const a=forecast(csv(65,()=>1)).audit
 assert.equal(a.bets,15)
 assert.equal(a.history[29].bank,100)
 assert.equal(a.history[30].bank,101)
 assert.deepEqual(a.interval,forecast(csv(65,()=>1)).audit.interval)
 assert.equal(a.splits[0].hits,45)
 assert.equal(a.range.length,2)
})
test('paper losses compound, track high water and stop at no evidence',()=>{
 const rows=Array.from({length:35},(_,i)=>({day:i,site:'away',probability:.8,fair:.5,price:2,win:Number(i<30),weight:20}))
 const r=audit(rows)
 assert.equal(r.longest,5)
 assert.ok(Math.abs(r.drawdown-(1-.99**5))<1e-9)
 assert.equal(r.range,null)
 assert.equal(audit(rows.map(x=>({...x,weight:0}))).bets,0)
})
test('use latest per book, mark old data, exclude invalid snapshots',()=>{
 const now=Date.parse('2026-12-01T12:00:00Z')
 const raw=[quoteHeader,'A,2026-12-01T11:59:00Z,2,2','a,2026-12-01T11:45:00Z,3,1.4','B,2026-12-01T11:45:00Z,5,1.2'].join('\n')
 const q=compareQuotes(raw,.55,now)
 assert.equal(q.length,2);assert.equal(q[0].first,3);assert.equal(q[0].fair,.5)
 assert.equal(q[1].stale,true)
 for(const bad of [raw.replace('11:59','12:01'),raw.replace('11:59','11:45'),raw.replace(',2,2',',0,2')])assert.throws(()=>compareQuotes(bad,.55,now))
})
test('only an explicit last close counts and cannot rank as fresh',()=>{
 const raw='book,utc,price,other,phase\nA,2025-01-01T09:00:00Z,2,2,open\nA,2025-01-01T10:00:00Z,1.8,2.1,close'
 const now=Date.parse('2025-01-01T10:01:00Z')
 const [q]=compareQuotes(raw,.5,now)
 assert.equal(q.closing,true);assert.equal(q.stale,true);assert.equal(q.history.length,2)
 assert.throws(()=>compareQuotes(raw.replace('open','close'),.5,now))
})
