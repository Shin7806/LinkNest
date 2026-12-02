import test from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { emptyLibrary, validateLibrary } from "../src/model.mjs";
import { openLibraryDB, writeLibrary, readLibrary, updateLibrary } from "../src/storage.mjs";
import { autoSyncDecision, driveAccountKey, libraryHash, syncLocalChanges, createSyncOperation, SYNC_SCOPE } from "../src/sync.mjs";

const account = { clientId: "client.apps.googleusercontent.com", account: { permissionId: "google-account-1" } };
const checkpoint = { account: "client.apps.googleusercontent.com|google-account-1", hash: "a".repeat(64) };

test("automatic backup opt-in and reviewed account checkpoint survive saving and reopening the library", async () => {
  globalThis.indexedDB = indexedDB;
  const name = "auto-sync-" + crypto.randomUUID();
  const db = await openLibraryDB(name);
  const library = emptyLibrary();
  library.settings.driveAutoSave = true;
  library.settings.driveSyncCheckpoint = checkpoint;
  await writeLibrary(db, library);
  await updateLibrary(db, (state) => ({ ...state, profile: { ...state.profile, name: "Changed while settings were closed" } }));
  db.close();
  const reopened = await openLibraryDB(name);
  const saved = await readLibrary(reopened);
  assert.equal(saved.settings.driveAutoSave, true);
  assert.deepEqual(saved.settings.driveSyncCheckpoint, checkpoint);
  reopened.close();
});

test("old backups default to manual saving and invalid automatic checkpoints are discarded", () => {
  assert.equal(validateLibrary(emptyLibrary()).settings.driveAutoSave, false);
  const invalid = emptyLibrary();
  invalid.settings.driveAutoSave = "true";
  invalid.settings.driveSyncCheckpoint = { account: "account", hash: "malformed" };
  const clean = validateLibrary(invalid);
  assert.equal(clean.settings.driveAutoSave, false);
  assert.equal(clean.settings.driveSyncCheckpoint, null);
});

test("autosave preferences and sync bookkeeping do not make cloud contents differ", async () => {
  const library = emptyLibrary();
  const changed = structuredClone(library);
  changed.settings.driveAutoSave = true;
  changed.settings.driveSyncCheckpoint = checkpoint;
  changed.settings.lastBackupAt = Date.now();
  assert.equal(await libraryHash(library), await libraryHash(changed));
});

test("automatic saving resumes only from a reviewed checkpoint for this Google account", () => {
  assert.equal(driveAccountKey(account), checkpoint.account);
  assert.equal(autoSyncDecision("b".repeat(64), checkpoint.hash, checkpoint, checkpoint.account), "save");
  assert.equal(autoSyncDecision("b".repeat(64), "c".repeat(64), checkpoint, checkpoint.account), "review");
  assert.equal(autoSyncDecision("b".repeat(64), checkpoint.hash, checkpoint, "other-account"), "review");
  assert.equal(autoSyncDecision("b".repeat(64), checkpoint.hash, null, checkpoint.account), "review");
  assert.equal(autoSyncDecision(checkpoint.hash, checkpoint.hash, null, checkpoint.account), "matching");
  assert.equal(autoSyncDecision(checkpoint.hash, null, checkpoint, checkpoint.account), "missing");
  assert.equal(driveAccountKey({ clientId: account.clientId, account: null }), null);
});

test("automatic sync saves changes without mounting or opening a settings panel", async () => {
  const previous = emptyLibrary();
  previous.settings.clientId = account.clientId;
  const local = structuredClone(previous);
  local.settings.driveAutoSave = true;
  local.settings.driveSyncCheckpoint = { account: checkpoint.account, hash: await libraryHash(previous) };
  local.profile.name = "Edited outside settings";
  let writes = 0;
  const fetchImpl = async (raw, options) => {
    const url = new URL(raw);
    const response = (body, headers = {}) => new Response(JSON.stringify(body), { headers });
    if (options.method === "PATCH") {
      writes++;
      const payload = JSON.parse(options.body.split("\r\n").find((part) => part.startsWith('{"version":1')));
      assert.equal(payload.profile.name, "Edited outside settings");
      assert.equal(options.headers["If-Match"], '"reviewed"');
      return response({ id: "backup", version: "2" });
    }
    if (url.pathname.endsWith("/files")) return response({ files: [{ id: "backup", version: "1" }] });
    if (url.searchParams.get("alt") === "media") return response(previous);
    return response({ id: "backup", version: "1" }, { ETag: '"reviewed"' });
  };
  const result = await syncLocalChanges(local, { ...account, valid: true, scopes: [SYNC_SCOPE], token: "memory-token" }, { fetchImpl });
  assert.equal(result.kind, "saved");
  assert.equal(result.snapshot.library.profile.name, "Edited outside settings");
  assert.equal(writes, 1);
});

test("automatic sync leaves another device's changed backup untouched and waits for review", async () => {
  const library = emptyLibrary();
  library.settings.clientId = account.clientId;
  library.settings.driveAutoSave = true;
  library.settings.driveSyncCheckpoint = checkpoint;
  const other = structuredClone(library); other.profile.name = "Another device";
  const result = await syncLocalChanges(library, { ...account, valid: true, scopes: [SYNC_SCOPE], token: "memory-token" }, { fetchImpl: async (raw, options) => {
    assert.equal(options.method, undefined, "Review must not write remote data");
    const url = new URL(raw);
    return new Response(JSON.stringify(url.pathname.endsWith("/files") ? { files: [{ id: "backup", version: "2" }] } : url.searchParams.get("alt") === "media" ? other : { id: "backup", version: "2" }));
  } });
  assert.equal(result.kind, "review");
  assert.equal(result.snapshot.library.profile.name, "Another device");
});

test("expired authorization and disabled automatic preference never trigger a cloud request", async () => {
  const library = emptyLibrary();
  const fetchImpl = () => assert.fail("A disconnected/disabled automatic save reached Google");
  assert.equal((await syncLocalChanges(library, null, { fetchImpl })).kind, "disabled");
  library.settings.driveAutoSave = true;
  assert.equal((await syncLocalChanges(library, { ...account, valid: false }, { fetchImpl })).kind, "disconnected");
});

test("disconnect or Google account changes during an automatic read abort before any cloud write", async () => {
  for (const changed of [null, { ...account, valid: true, token: "new-token", account: { permissionId: "different-google-account" } }, { ...account, valid: true, token: "refreshed-token" }]) {
    const grant = { ...account, valid: true, scopes: [SYNC_SCOPE], token: "current-token" };
    const operation = createSyncOperation(grant);
    const previous = emptyLibrary(); previous.settings.clientId = account.clientId;
    const local = structuredClone(previous);
    local.settings.driveAutoSave = true;
    local.settings.driveSyncCheckpoint = { account: checkpoint.account, hash: await libraryHash(previous) };
    local.profile.name = "Local edit waiting for upload";
    let writes = 0;
    await assert.rejects(() => syncLocalChanges(local, grant, { signal: operation.signal, fetchImpl: async (raw, options) => {
      if (options.method) writes++;
      const url = new URL(raw);
      if (url.pathname.endsWith("/files")) return new Response(JSON.stringify({ files: [{ id: "backup", version: "1" }] }));
      if (url.searchParams.get("alt") === "media") return new Response(JSON.stringify(previous));
      // The user disconnects/switches account after the remote content was read,
      // just before the automatic save could start its guarded write.
      operation.sessionChanged(changed);
      return new Response(JSON.stringify({ id: "backup", version: "1" }));
    } }), { name: "AbortError" });
    assert.equal(operation.signal.aborted, true);
    assert.equal(writes, 0);
  }
});
