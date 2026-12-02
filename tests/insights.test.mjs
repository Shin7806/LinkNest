import test from 'node:test';import assert from 'node:assert/strict';import {libraryInsights} from '../src/insights.mjs';
test('dashboard uses recorded progress, clamps positions and excludes completed items from continue',()=>{
 const result=libraryInsights({folders:[{}],videos:[{id:'a',progress:50,duration:100},{id:'b',progress:999,duration:100},{id:'c',progress:-5,duration:50},{id:'d',progress:NaN}]});
 assert.equal(result.progressSeconds,150);assert.equal(result.started,2);assert.deepEqual(result.continuing.map(v=>v.id),['a']);assert.equal(result.videos,4);assert.equal(result.folders,1);
});
