import test from 'node:test';
import assert from 'node:assert/strict';
import {playbackHistory,recordPlaybackProgress,groupPlaybackHistory} from '../src/history.mjs';
import {emptyLibrary,addLinks,validateLibrary} from '../src/model.mjs';
const video={id:'a',title:'Morning walk',url:'https://example.com/a.mp4',creator:'Alex',progress:20,duration:100};
test('history includes legacy progress and sorts recorded updates first',()=>{
 const rows=playbackHistory([video,{...video,id:'b',progress:0},{...video,id:'c',progressUpdatedAt:200},{...video,id:'d',progressUpdatedAt:100}]);
 assert.deepEqual(rows.map(row=>row.video.id),['c','d','a']);assert.equal(rows[2].updatedAt,0);
 assert.equal(playbackHistory([video],'alex').length,1);assert.equal(playbackHistory([video],'no match').length,0);
});
test('history clamps playback positions and handles unknown duration',()=>{
 assert.equal(playbackHistory([{...video,progress:120}])[0].position,100);
 assert.equal(playbackHistory([{...video,progress:100}])[0].completed,true);
 assert.equal(playbackHistory([{...video,duration:0}])[0].completed,false);
});
test('idle player polling preserves the saved update time',()=>{
 assert.equal(recordPlaybackProgress(video,20,100,1000),video);
 assert.equal(recordPlaybackProgress(video,NaN,100,1000),video);
 assert.equal(recordPlaybackProgress(video,21,100,1000).progressUpdatedAt,1000);
});
test('backup validation preserves real progress timestamps and leaves legacy dates unknown',()=>{
 const library=addLinks(emptyLibrary(),['https://example.com/a.mp4']).state;
 library.videos[0].progress=20;library.videos[0].progressUpdatedAt=Date.now()-1000;
 assert.equal(validateLibrary(JSON.parse(JSON.stringify(library))).videos[0].progressUpdatedAt,library.videos[0].progressUpdatedAt);
 delete library.videos[0].progressUpdatedAt;
 assert.equal(validateLibrary(library).videos[0].progressUpdatedAt,0);
 library.videos[0].progressUpdatedAt=Date.now()+999999;
 assert.equal(validateLibrary(library).videos[0].progressUpdatedAt,0);
});

test('history groups by local day with ordinal dates and undated legacy activity',()=>{
 const now=new Date(2026,1,14,12), entries=[{updatedAt:+new Date(2026,1,14,1)},{updatedAt:+new Date(2026,1,13,23)},{updatedAt:+new Date(2026,1,12,12)},{updatedAt:0}];
 assert.deepEqual(groupPlaybackHistory(entries,now).map(group=>group.label),['Today','Yesterday','12th February, 2026','Earlier activity']);
});
test('legacy final polling tick is recognized as completed without changing playback position',()=>{const row=playbackHistory([{...video,progress:703,duration:704}])[0];assert.equal(row.completed,true);assert.equal(row.position,703);assert.equal(playbackHistory([{...video,progress:97,duration:100}])[0].completed,false)});
