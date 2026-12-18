import {test} from 'node:test'
import assert from 'node:assert/strict'
import {template,parseMatches} from './soccerData.ts'
test('match import preserves unknowns and rejects duplicates',()=>{
 const row='p,g,2024-02-01,A,home,90,0,1,,2,1,0,0,0,'
 const raw=template+'\n'+row
 assert.equal(parseMatches(raw)[0].xg,null)
 assert.equal(parseMatches(raw)[0].goals,'0')
 assert.throws(()=>parseMatches(raw+'\n'+row))
 assert.throws(()=>parseMatches(raw.replace(',2,1,',',0,1,')))
})