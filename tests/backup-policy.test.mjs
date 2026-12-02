import test from 'node:test';import assert from 'node:assert/strict';import {backupPrompt} from '../src/backup-policy.mjs';
test('backup reminders require previous connection and setup, and distinguish reconnect from a manual backup',()=>{
 assert.equal(backupPrompt({configured:false,previouslyConnected:true,valid:false}),null);
 assert.equal(backupPrompt({configured:true,previouslyConnected:false,valid:false}),null);
 assert.equal(backupPrompt({configured:true,previouslyConnected:true,valid:false}),'reconnect');
 assert.equal(backupPrompt({configured:true,previouslyConnected:true,valid:true}),'manual-backup');
});
