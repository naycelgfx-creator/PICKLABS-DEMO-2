import {test} from 'node:test'
import assert from 'node:assert/strict'
import {form,profileLoader} from './matchStats.ts'
test('minutes weighted per 90 and missing values',()=>{
 const rows=[{minutes:'30',shots:'0'},{minutes:'90',shots:'2'},{minutes:'90',shots:null}]
 assert.deepEqual(form(rows,'shots'),{n:2,mean:1,per90:1.5,deviation:1})
 assert.equal(form(rows,'xg'),null)
})
test('coalesces requests and keeps last success on failed refresh',async()=>{
 let n=0
 const l=profileLoader(async()=>{if(n++===1)throw Error();return n})
 assert.deepEqual(await Promise.all([l.get('a'),l.get('a')]),[1,1])
 await assert.rejects(l.get('a'))
 assert.equal(l.cached('a').value,1)
 assert.equal(await l.get('a'),3)
})
