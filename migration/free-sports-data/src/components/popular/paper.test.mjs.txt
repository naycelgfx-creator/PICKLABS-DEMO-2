import {test} from 'node:test'
import assert from 'node:assert/strict'
import {logHeader,project,overlap,score,addEntry,validate} from './paper.ts'
const raw=[logHeader,...Array.from({length:5},(_,i)=>'2024-01-0'+(i+1)+',A,shots,90,3')].join('\n')
test('minute scenario and identity validation',()=>{
 assert.equal(project(raw,90,30).limited,1)
 assert.equal(project(raw,90,0).base,3)
 assert.throws(()=>project(raw.replace('A','B'),90,30))
 assert.throws(()=>project(raw,60,90))
})
test('overlap',()=>assert.deepEqual(overlap('ABC,p\nabc,Q\nb,P'),['Shared game abc','Repeated player p']))
const now=Date.now(),start=now+86400000
const entry=i=>({key:'k'+i,event:'event'+i,day:new Date(start).toISOString().slice(0,10),start,logged:now,p:.75,fair:.5,price:2,stake:1,outcome:null})
test('limits, duplicates and observations',()=>{
 const rows=[1,2,3].map(entry)
 assert.throws(()=>addEntry(rows,entry(4)))
 assert.throws(()=>addEntry(rows.slice(0,1),{...entry(4),event:'EVENT1'}))
 assert.throws(()=>addEntry(rows,entry(2)))
 assert.equal(addEntry(rows,{...entry(4),stake:0}).length,4)
 assert.ok(!validate({...entry(1),p:NaN}))
})
test('settlement ignores pending and voids',()=>{
 const r=score([entry(1),{...entry(2),outcome:'void'},{...entry(3),outcome:1}])
 assert.deepEqual(r,{n:1,net:1,model:.0625,market:.25})
})
