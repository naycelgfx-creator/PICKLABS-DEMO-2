import {test} from 'node:test'
import assert from 'node:assert/strict'
import {projectStat,quoteBoard} from './projection.ts'
const rows=Array.from({length:10},(_,i)=>({date:'2026-01-'+String(i+1).padStart(2,'0'),value:2}))
test('historical target cannot influence its estimate',()=>{
 const r=projectStat([...rows,{date:'2026-01-11',value:8}],2)
 assert.equal(r.tests,6);assert.equal(r.mae,1);assert.equal(r.baseline,1)
 assert.equal(r.prob,null)
})
test('no estimate for small samples and pushes excluded',()=>{
 assert.equal(projectStat(rows.slice(0,4),1),null)
 assert.ok(projectStat(rows,1).prob>.8)
 assert.equal(projectStat(rows,2).prob,null)
})
test('normalize prices and reject duplicate providers',()=>{
 assert.equal(quoteBoard('A,3,1.5')[0].fair,1/3)
 assert.throws(()=>quoteBoard('A,2,2\na,3,3'))
 assert.throws(()=>quoteBoard('x,1,2'))
})
