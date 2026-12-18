import handler from '../../../api/feeds.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
const query={league:'nba',day:new Date().toISOString().slice(0,10).replaceAll('-',''),event:'7'}
const res={status(n){this.code=n;return this},json(data){return data},setHeader(){}}
const run=q=>handler({method:'GET',query:q},res)
test('reject unknown league and nonnumeric event',async()=>{
 for(const q of [{...query,league:'constructor'},{...query,event:'x'}]){await run(q);assert.equal(res.code,400)}
})
test('partial results on failed summary and missing data',async()=>{
 global.fetch=async url=>({ok:url.includes('scoreboard'),json:async()=>({events:[{id:7,name:'A'}]})})
 const r=await run(query);assert.equal(r.report,null);assert.equal(r.events[0].weather,'')
})
test('weather, injury and starter',async()=>{
 global.fetch=async()=>({ok:true,json:async()=>({header:{id:7},events:[{id:7,name:'A',weather:{temperature:0}}],injuries:[{injuries:[{athlete:{displayName:'A'},status:'Out'}]}],rosters:[{roster:[{starter:true,athlete:{displayName:'B'}}]}]})})
 const r=await run(query);assert.equal(r.events[0].weather,'0 °F');assert.equal(r.report.injuries.length,1);assert.equal(r.report.starters.length,1)
})
import {mergeLog} from './paper.ts'
import {draft} from './odds.ts'
import {header} from './forecast.ts'
test('transfer deduplicates and rejects conflicts',()=>{
 const e={key:'x',event:'1',day:'2024-01-01',logged:1,start:Date.parse('2024-01-01'),p:.5,fair:.5,price:2,stake:1,outcome:null}
 const data=JSON.stringify([{...e,outcome:1}])
 assert.equal(mergeLog([e],data)[0].outcome,1)
 assert.throws(()=>mergeLog([{...e,outcome:0}],data))
 assert.equal(e.outcome,null)
})
test('two-way prices and target order',async()=>{
 const id='7',date=new Date(Date.now()+86400000).toISOString()
 global.fetch=async()=>({ok:true,json:async()=>({header:{id},events:[{id,date,name:'A',status:{type:{name:'STATUS_SCHEDULED'}},competitions:[{competitors:['home','away'].map(homeAway=>({homeAway,team:{displayName:homeAway}}))}]}],pickcenter:[{provider:{name:'x'},homeTeamOdds:{moneyLine:-200},awayTeamOdds:{moneyLine:160}}]})})
 const r=await run(query),q=r.report.pairs[0]
 assert.equal(q.home,1.5)
 const s=draft(header,'nba',r.events[0],q,'away',r.at)
 assert.ok(s.endsWith('2.6,1.5,?'))
 assert.throws(()=>draft(s,'nba',r.events[0],q,'away',r.at))
 assert.deepEqual((await run({...query,league:'epl'})).report.pairs,[])
})
