import {test} from 'node:test'
import assert from 'node:assert/strict'
import handler from '../../../api/player.mjs'
test('signed metrics, zero, missing values and duplicate games',async()=>{
 const event={eventId:1,stats:['-2','0','--']}
 global.fetch=async()=>({ok:true,json:async()=>({labels:['+/-','G','A'],names:['plusMinus','goals','assists'],events:{1:{gameDate:'2025-01-01'}},seasonTypes:[{categories:[{events:[event,event]}]}]})})
 const res={setHeader(){},status(n){this.code=n;return this},json(x){return x}}
 const result=await handler({method:'GET',query:{league:'nhl',id:'23'}},res)
 assert.deepEqual(result.rows,[{date:'2025-01-01','PLUS MINUS':-2,GOALS:0}])
 await handler({method:'GET',query:{league:'unknown',id:'23'}},res)
 assert.equal(res.code,400)
})