import test from 'node:test';
import assert from 'node:assert/strict';
import {listDriveFolders} from '../src/drive.mjs';
test('Drive browsing includes only importable videos alongside folders when requested', async()=>{
 let request;
 const page=await listDriveFolders('test','root',{includeVideos:true,fetchImpl:async url=>{request=new URL(url);return {ok:true,json:async()=>({files:[{id:'f',name:'Folder',mimeType:'application/vnd.google-apps.folder'},{id:'v',name:'Film',mimeType:'video/mp4'},{id:'d',name:'Document',mimeType:'application/pdf'}]})}}});
 assert.match(request.searchParams.get('q'),/mimeType contains 'video\/'/);
 assert.equal(page.folders.length,1);
 assert.deepEqual(page.videos.map(x=>x.id),['v']);
});
