import test from 'node:test';import assert from 'node:assert/strict';import {emptyLibrary,validateLibrary} from '../src/model.mjs';
test('home preference, root pins and expansion persist through backup validation',()=>{
 const s=emptyLibrary();s.folders=[{id:'root',name:'Root',parentId:null,pinned:true},{id:'nested',name:'Nested',parentId:'root',pinned:true}];s.settings.showWatchingSpace=false;s.settings.closedFolderIds=['root','stale','root'];
 const safe=validateLibrary(JSON.parse(JSON.stringify(s)));
 assert.equal(safe.settings.showWatchingSpace,false);assert.deepEqual(safe.settings.closedFolderIds,['root']);assert.equal(safe.folders[0].pinned,true);assert.equal(safe.folders[1].pinned,false);
 const initial=validateLibrary(emptyLibrary());assert.equal(initial.settings.showWatchingSpace,true);assert.equal(initial.settings.closedFolderIds,null);
});
