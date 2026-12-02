import test from 'node:test';
import assert from 'node:assert/strict';
import {searchLibrary} from '../src/library-search.mjs';
test('search includes folder descriptions and video creators without changing library ordering',()=>{
 const library={folders:[{id:'a',name:'Films',description:'Space documentaries'},{id:'b',name:'Other'}],videos:[{id:'v',title:'Launch',creator:'Space Lab',url:'https://example.com'}]};
 assert.deepEqual(searchLibrary(library,'SPACE').folders.map(f=>f.id),['a']);
 assert.equal(searchLibrary(library,'space').videos.length,1);
 assert.deepEqual(searchLibrary(library,'missing'),{folders:[],videos:[]});
});
test('blank search offers latest three per category and search has no silent result cap',()=>{
 const list=Array.from({length:105},(_,i)=>({id:String(i),name:'match',title:'match',createdAt:i}));
 const library={folders:list,videos:list};
 assert.deepEqual(searchLibrary(library,' ').folders.map(f=>f.id),['104','103','102']);
 assert.equal(searchLibrary(library,'match').videos.length,105);
 assert.equal(list[0].id,'0');
});
