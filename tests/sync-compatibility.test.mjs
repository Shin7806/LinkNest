import test from 'node:test';import assert from 'node:assert/strict';import {emptyLibrary} from '../src/model.mjs';import {libraryContent,libraryHash,reviewedRemote} from '../src/sync.mjs';
test('older reviewed backups migrate without accepting changed content or another account',async()=>{
 const library=emptyLibrary();library.folders=[{id:'root',name:'Films',parentId:null}];
 const old=JSON.parse(libraryContent(library));delete old.settings.showWatchingSpace;delete old.settings.closedFolderIds;old.folders.forEach(f=>delete f.pinned);
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(old)));const hash=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');const checkpoint={account:'account',hash};
 assert.equal(await reviewedRemote(library,await libraryHash(library),checkpoint,'account'),true);
 const changed=structuredClone(library);changed.folders[0].name='Changed remotely';assert.equal(await reviewedRemote(changed,await libraryHash(changed),checkpoint,'account'),false);
 changed.folders[0].pinned=true;assert.equal(await reviewedRemote(changed,await libraryHash(changed),checkpoint,'account'),false);
 assert.equal(await reviewedRemote(library,await libraryHash(library),checkpoint,'other'),false);
});
