import test from "node:test";
import assert from "node:assert/strict";
import {
  disconnectDriveSession,
  DRIVE_READONLY_SCOPE,
  getDriveSession,
  invalidateDriveSession,
  listDriveFolders,
  requestDriveToken,
  subscribeDriveSession,
} from "../src/drive.mjs";
const CLIENT = "test-client.apps.googleusercontent.com";
const APPDATA = "https://www.googleapis.com/auth/drive.appdata";
function mockGoogle(responses) {
  const originalWindow = globalThis.window,
    originalFetch = globalThis.fetch,
    calls = [],
    accountCalls = [];
  globalThis.window = {
    google: {
      accounts: {
        oauth2: {
          initTokenClient(config) {
            calls.push(config);
            return {
              requestAccessToken() {
                queueMicrotask(() => config.callback(responses.shift()));
              },
            };
          },
        },
      },
    },
  };
  globalThis.fetch = async (url, options) => {
    accountCalls.push({ url, options });
    return {
      ok: true,
      json: async () => ({
        user: {
          displayName: "Test account",
          emailAddress: "test@example.test",
          permissionId: options.headers.Authorization.endsWith("second")
            ? "account-2"
            : "account-1",
        },
      }),
    };
  };
  return {
    calls,
    accountCalls,
    restore() {
      disconnectDriveSession();
      globalThis.window = originalWindow;
      globalThis.fetch = originalFetch;
    },
  };
}
test("Google tokens are reused for actual granted scopes and account changes replace prior identity", async () => {
  const env = mockGoogle([
    { access_token: "first", expires_in: 3600, scope: DRIVE_READONLY_SCOPE },
    {
      access_token: "second",
      expires_in: 3600,
      scope: `${DRIVE_READONLY_SCOPE} ${APPDATA}`,
    },
  ]);
  const snapshots = [],
    unsubscribe = subscribeDriveSession((session) => snapshots.push(session));
  try {
    assert.equal(await requestDriveToken(CLIENT), "first");
    assert.equal(await requestDriveToken(CLIENT), "first");
    assert.equal(env.calls.length, 1);
    assert.equal(getDriveSession().account.permissionId, "account-1");
    assert.equal(getDriveSession().valid, true);
    assert.equal(env.accountCalls.length, 1);
    assert.match(env.accountCalls[0].url, /about\?fields=user/);
    assert.equal(await requestDriveToken(CLIENT, APPDATA), "second");
    assert.equal(env.calls.length, 2);
    assert.equal(env.calls[1].include_granted_scopes, true);
    assert.ok(env.calls[1].scope.includes(DRIVE_READONLY_SCOPE));
    assert.ok(env.calls[1].scope.includes(APPDATA));
    assert.equal(getDriveSession().account.permissionId, "account-2");
    assert.equal(await requestDriveToken(CLIENT), "second");
    const copy = getDriveSession();
    copy.scopes.length = 0;
    copy.account.permissionId = "changed";
    assert.equal(getDriveSession().scopes.length, 2);
    assert.equal(getDriveSession().account.permissionId, "account-2");
    assert.equal(snapshots.length, 2);
  } finally {
    unsubscribe();
    env.restore();
  }
});
test("expiry needs a new user request; partial scopes and invalidation cannot reuse a token", async () => {
  const originalNow = Date.now;
  let now = 100000;
  Date.now = () => now;
  const env = mockGoogle([
    { access_token: "first", expires_in: 60, scope: DRIVE_READONLY_SCOPE },
    { access_token: "second", expires_in: 60, scope: DRIVE_READONLY_SCOPE },
    { access_token: "partial", expires_in: 60, scope: DRIVE_READONLY_SCOPE },
  ]);
  try {
    await requestDriveToken(CLIENT);
    now += 61000;
    assert.equal(getDriveSession().valid, false);
    assert.equal(env.calls.length, 1);
    await requestDriveToken(CLIENT);
    assert.equal(env.calls.length, 2);
    invalidateDriveSession("old-token");
    assert.equal(getDriveSession().valid, true);
    invalidateDriveSession("second");
    assert.equal(getDriveSession().valid, false);
    await assert.rejects(
      requestDriveToken(CLIENT, `${DRIVE_READONLY_SCOPE} ${APPDATA}`),
      /required permissions/,
    );
    assert.ok(!getDriveSession().scopes.includes(APPDATA));
    disconnectDriveSession();
    assert.equal(getDriveSession(), null);
  } finally {
    Date.now = originalNow;
    env.restore();
  }
});
test("client changes invalidate account state; appdata-only grants do not request a profile", async () => {
  const env = mockGoogle([
    { access_token: "first", expires_in: 3600, scope: DRIVE_READONLY_SCOPE },
    { access_token: "appdata", expires_in: 3600, scope: APPDATA },
  ]);
  try {
    await requestDriveToken(CLIENT);
    await requestDriveToken("other-client.apps.googleusercontent.com", APPDATA);
    assert.equal(
      getDriveSession().clientId,
      "other-client.apps.googleusercontent.com",
    );
    assert.equal(getDriveSession().account, null);
    assert.deepEqual(getDriveSession().scopes, [APPDATA]);
    assert.equal(env.accountCalls.length, 1);
  } finally {
    env.restore();
  }
});
test("folder browsing escapes search input and supports shared drives and pagination", async () => {
  const controller = new AbortController();
  const page = await listDriveFolders("test-token", "folder-id", {
    signal: controller.signal,
    query: "summer's \\ collection",
    pageToken: "next-page",
    fetchImpl: async (url, options) => {
      const u = new URL(url),
        q = u.searchParams.get("q");
      assert.equal(
        u.origin + u.pathname,
        "https://www.googleapis.com/drive/v3/files",
      );
      assert.ok(
        q.startsWith(
          "'folder-id' in parents and trashed = false and mimeType = 'application/vnd.google-apps.folder'",
        ),
      );
      assert.ok(q.includes("summer\\'s \\\\ collection"));
      assert.equal(u.searchParams.get("pageToken"), "next-page");
      assert.equal(u.searchParams.get("supportsAllDrives"), "true");
      assert.equal(u.searchParams.get("includeItemsFromAllDrives"), "true");
      assert.equal(options.headers.Authorization, "Bearer test-token");
      assert.equal(options.signal, controller.signal);
      return {
        ok: true,
        json: async () => ({
          nextPageToken: "more",
          files: [
            {
              id: "folder2",
              name: "Collection",
              mimeType: "application/vnd.google-apps.folder",
            },
            { id: "video", name: "ignore", mimeType: "video/mp4" },
          ],
        }),
      };
    },
  });
  assert.equal(page.folders.length, 1);
  assert.equal(page.pageToken, "more");
  await assert.rejects(
    listDriveFolders("test-token", "root' or true", {
      fetchImpl: () => assert.fail("must not fetch"),
    }),
    /valid Drive folder/,
  );
  controller.abort();
  await assert.rejects(
    listDriveFolders("test-token", "root", {
      signal: controller.signal,
      fetchImpl: () => assert.fail("must not fetch"),
    }),
    { name: "AbortError" },
  );
});
test("Drive folder 401 invalidates only the rejected current token", async () => {
  const env = mockGoogle([
    { access_token: "first", expires_in: 3600, scope: DRIVE_READONLY_SCOPE },
  ]);
  try {
    await requestDriveToken(CLIENT);
    await assert.rejects(
      listDriveFolders("first", "root", {
        fetchImpl: async () => ({ ok: false, status: 401 }),
      }),
      /expired/,
    );
    assert.equal(getDriveSession().valid, false);
    assert.equal(getDriveSession().token, "");
  } finally {
    env.restore();
  }
});

function tabStorage(kind = "sessionStorage") {
  const original = Object.getOwnPropertyDescriptor(
    globalThis,
    kind,
  );
  const data = new Map();
  Object.defineProperty(globalThis, kind, {
    configurable: true,
    value: {
      getItem: (key) => data.get(key) || null,
      setItem: (key, value) => data.set(key, String(value)),
      removeItem: (key) => data.delete(key),
    },
  });
  return {
    data,
    restore() {
      if (original)
        Object.defineProperty(globalThis, kind, original);
      else delete globalThis[kind];
    },
  };
}
const freshDrive = () =>
  import(`../src/drive.mjs?test-reload=${crypto.randomUUID()}`);

test("a same-tab page reload reuses the unexpired access grant without another Google popup", async () => {
  const storage = tabStorage();
  const env = mockGoogle([
    {
      access_token: "reload-token",
      expires_in: 3600,
      scope: `${DRIVE_READONLY_SCOPE} ${APPDATA}`,
    },
  ]);
  let reloaded;
  try {
    await requestDriveToken(CLIENT, `${DRIVE_READONLY_SCOPE} ${APPDATA}`);
    assert.equal(storage.data.size, 3);
    reloaded = await freshDrive();
    assert.equal(reloaded.getDriveSession().valid, true);
    assert.equal(reloaded.getDriveSession().account.permissionId, "account-1");
    assert.equal(
      await reloaded.requestDriveToken(CLIENT, APPDATA),
      "reload-token",
    );
    assert.equal(env.calls.length, 1);
    reloaded.disconnectDriveSession();
    assert.equal(storage.data.has("linknest.google.access.v1"), false);
    assert.equal(storage.data.has("linknest.google.account.v1"), false);
    assert.equal(storage.data.has("linknest.google.connection-history.v1"), true);
    const afterDisconnect = await freshDrive();
    assert.equal(afterDisconnect.getDriveSession(), null);
  } finally {
    reloaded?.disconnectDriveSession();
    env.restore();
    storage.restore();
  }
});

test("expired persisted access is discarded while account hint simplifies the next user authorization", async () => {
  const storage = tabStorage();
  const env = mockGoogle([
    { access_token: "old-token", expires_in: 60, scope: DRIVE_READONLY_SCOPE },
    {
      access_token: "new-token",
      expires_in: 3600,
      scope: DRIVE_READONLY_SCOPE,
    },
  ]);
  const originalNow = Date.now;
  let now = originalNow();
  Date.now = () => now;
  let reloaded;
  try {
    await requestDriveToken(CLIENT);
    now += 61000;
    reloaded = await freshDrive();
    assert.equal(reloaded.getDriveSession().valid, false);
    assert.equal(reloaded.getDriveSession().token, "");
    assert.equal(storage.data.has("linknest.google.access.v1"), false);
    assert.equal(storage.data.has("linknest.google.account.v1"), true);
    assert.equal(
      env.calls.length,
      1,
      "expiry must not open a popup automatically",
    );
    assert.equal(await reloaded.requestDriveToken(CLIENT), "new-token");
    assert.equal(env.calls[1].login_hint, "test@example.test");
  } finally {
    Date.now = originalNow;
    reloaded?.disconnectDriveSession();
    env.restore();
    storage.restore();
  }
});

test("equivalent and subset concurrent requests share exactly one Google popup", async () => {
  const env = mockGoogle([
    {
      access_token: "shared-token",
      expires_in: 3600,
      scope: `${DRIVE_READONLY_SCOPE} ${APPDATA}`,
    },
  ]);
  try {
    const first = requestDriveToken(
      CLIENT,
      `${DRIVE_READONLY_SCOPE} ${APPDATA}`,
    );
    const equivalent = requestDriveToken(
      CLIENT,
      `${APPDATA} ${DRIVE_READONLY_SCOPE}`,
    );
    const subset = requestDriveToken(CLIENT, DRIVE_READONLY_SCOPE);
    assert.equal(first, equivalent);
    assert.equal(first, subset);
    assert.deepEqual(await Promise.all([first, equivalent, subset]), [
      "shared-token",
      "shared-token",
      "shared-token",
    ]);
    assert.equal(env.calls.length, 1);
  } finally {
    env.restore();
  }
});

test("disconnect prevents a late Google callback from restoring the connection", async () => {
  const storage = tabStorage(),
    env = mockGoogle([]);
  let callback;
  globalThis.window.google.accounts.oauth2.initTokenClient = (config) => {
    callback = config.callback;
    return { requestAccessToken() {} };
  };
  try {
    const pending = requestDriveToken(CLIENT);
    const rejected = assert.rejects(pending, /connection changed/);
    await Promise.resolve();
    disconnectDriveSession();
    await rejected;
    await callback({
      access_token: "late-token",
      expires_in: 3600,
      scope: DRIVE_READONLY_SCOPE,
    });
    assert.equal(getDriveSession(), null);
    assert.equal(storage.data.size, 0);
  } finally {
    env.restore();
    storage.restore();
  }
});

test("malformed or overlong persisted grants cannot bypass client, scope, or lifetime validation", async () => {
  const storage = tabStorage();
  try {
    const now = Date.now();
    const valid = {
      version: 1,
      token: "test-token",
      clientId: CLIENT,
      scopes: [DRIVE_READONLY_SCOPE],
      issuedAt: now,
      expiresAt: now + 3600000,
    };
    for (const invalid of [
      { ...valid, clientId: "other-host.test" },
      { ...valid, scopes: ["not-a-scope"] },
      { ...valid, expiresAt: now + 86400001 },
      { ...valid, issuedAt: now + 120000 },
      { ...valid, token: "with spaces" },
      { ...valid, scopes: [] },
    ]) {
      globalThis.sessionStorage.setItem(
        "linknest.google.access.v1",
        JSON.stringify(invalid),
      );
      const reloaded = await freshDrive();
      assert.equal(reloaded.getDriveSession(), null);
      assert.equal(storage.data.has("linknest.google.access.v1"), false);
      reloaded.disconnectDriveSession();
    }
  } finally {
    storage.restore();
  }
});

test("blocked tab storage falls back to the in-memory connection", async () => {
  const original = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  );
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    get() {
      throw new Error("Storage blocked");
    },
  });
  const env = mockGoogle([
    {
      access_token: "memory-token",
      expires_in: 3600,
      scope: DRIVE_READONLY_SCOPE,
    },
  ]);
  try {
    assert.equal(await requestDriveToken(CLIENT), "memory-token");
    assert.equal(await requestDriveToken(CLIENT), "memory-token");
    assert.equal(env.calls.length, 1);
  } finally {
    env.restore();
    if (original) Object.defineProperty(globalThis, "sessionStorage", original);
    else delete globalThis.sessionStorage;
  }
});

test("API rejection clears the persisted grant and account hint before another page reload", async () => {
  const storage = tabStorage();
  const env = mockGoogle([
    {
      access_token: "rejected-token",
      expires_in: 3600,
      scope: DRIVE_READONLY_SCOPE,
    },
  ]);
  try {
    await requestDriveToken(CLIENT);
    assert.equal(storage.data.size, 3);
    await assert.rejects(
      listDriveFolders("rejected-token", "root", {
        fetchImpl: async () => ({ ok: false, status: 401 }),
      }),
      /expired/,
    );
    assert.equal(storage.data.has("linknest.google.access.v1"), false);
    assert.equal(storage.data.has("linknest.google.account.v1"), false);
    assert.equal(storage.data.has("linknest.google.connection-history.v1"), true);
    const reloaded = await freshDrive();
    assert.equal(reloaded.getDriveSession(), null);
  } finally {
    env.restore();
    storage.restore();
  }
});

test("requesting more permissions during a popup does not open a second popup", async () => {
  const env = mockGoogle([
    {
      access_token: "readonly-token",
      expires_in: 3600,
      scope: DRIVE_READONLY_SCOPE,
    },
  ]);
  try {
    const pending = requestDriveToken(CLIENT);
    await assert.rejects(
      requestDriveToken(CLIENT, `${DRIVE_READONLY_SCOPE} ${APPDATA}`),
      /current Google connection/,
    );
    assert.equal(await pending, "readonly-token");
    assert.equal(env.calls.length, 1);
  } finally {
    env.restore();
  }
});

test("coalesced scope upgrade cannot resolve a token missing another waiting caller's permission", async () => {
  const env = mockGoogle([
    {
      access_token: "readonly-token",
      expires_in: 3600,
      scope: DRIVE_READONLY_SCOPE,
    },
    { access_token: "appdata-only-token", expires_in: 3600, scope: APPDATA },
  ]);
  try {
    await requestDriveToken(CLIENT);
    invalidateDriveSession("readonly-token");
    const upgrade = requestDriveToken(CLIENT, APPDATA);
    const browsing = requestDriveToken(CLIENT, DRIVE_READONLY_SCOPE);
    assert.equal(
      upgrade,
      browsing,
      "both callers share one pending Google popup",
    );
    await Promise.all([
      assert.rejects(upgrade, /required permissions/),
      assert.rejects(browsing, /required permissions/),
    ]);
    assert.equal(env.calls.length, 2);
    assert.equal(getDriveSession().valid, false);
    assert.equal(getDriveSession().token, "");
  } finally {
    env.restore();
  }
});

test("a new tab reuses a valid browser grant and disconnect clears both caches", async()=>{
 const local=tabStorage("localStorage"), tab=tabStorage();
 const env=mockGoogle([{access_token:"browser-token",expires_in:3600,scope:DRIVE_READONLY_SCOPE}]);
 try {
  const first=await freshDrive(); await first.requestDriveToken(CLIENT);
  tab.data.clear();
  const second=await freshDrive();
  assert.equal(await second.requestDriveToken(CLIENT),"browser-token");
  assert.equal(env.calls.length,1);
  second.disconnectDriveSession();
  const third=await freshDrive(); assert.equal(third.getDriveSession(),null);
  assert.equal(local.data.has("linknest.google.access.v1"),false);
 } finally {env.restore();tab.restore();local.restore();}
});

test("disconnect in another tab invalidates an already hydrated connection",async()=>{
 const local=tabStorage("localStorage"),tab=tabStorage();
 const env=mockGoogle([{access_token:"shared-token",expires_in:3600,scope:DRIVE_READONLY_SCOPE}]);
 let changed;
 globalThis.window.addEventListener=(name,callback)=>{if(name==="storage")changed=callback};
 try {
  const drive=await freshDrive();drive.getDriveSession();await drive.requestDriveToken(CLIENT);
  assert.equal(drive.getDriveSession().valid,true);
  local.data.clear();changed({key:"linknest.google.access.v1"});
  assert.equal(drive.getDriveSession(),null);
  assert.equal(tab.data.has("linknest.google.access.v1"),false);
 }finally{env.restore();tab.restore();local.restore()}
});
