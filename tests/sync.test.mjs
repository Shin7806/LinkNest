import test from "node:test";
import assert from "node:assert/strict";
import { emptyLibrary, addLinks } from "../src/model.mjs";
import {
  readCloudBackup,
  writeCloudBackup,
  libraryHash,
  SyncConflictError,
} from "../src/sync.mjs";

const reply = (body, status = 200, headers = {}) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers,
  });
function cloud(initial = null) {
  let library = initial,
    version = 1,
    writes = 0;
  const fetchImpl = async (raw, options = {}) => {
    const url = new URL(raw);
    assert.equal(options.headers.Authorization, "Bearer memory-token");
    if (options.method === "POST" || options.method === "PATCH") {
      writes++;
      assert.equal(url.searchParams.get("uploadType"), "multipart");
      if (options.method === "PATCH")
        assert.equal(options.headers["If-Match"], '"etag-1"');
      const parts = options.body.split("\r\n");
      library = JSON.parse(
        parts.find((part) => part.startsWith('{"version":1')),
      );
      version++;
      return reply({
        id: "backup",
        version: String(version),
        modifiedTime: "2026-11-09T00:00:00Z",
      });
    }
    if (url.pathname.endsWith("/files")) {
      assert.equal(url.searchParams.get("spaces"), "appDataFolder");
      assert.ok(
        url.searchParams.get("q").includes("linknest-library-v1.json"),
      );
      return reply({
        files: library
          ? [
              {
                id: "backup",
                version: String(version),
                modifiedTime: "2026-11-09T00:00:00Z",
              },
            ]
          : [],
      });
    }
    if (url.searchParams.get("alt") === "media") return reply(library);
    return reply(
      {
        id: "backup",
        version: String(version),
        modifiedTime: "2026-11-09T00:00:00Z",
      },
      200,
      { ETag: '"etag-1"' },
    );
  };
  return {
    fetchImpl,
    get writes() {
      return writes;
    },
    change(next) {
      library = next;
      version++;
    },
  };
}

test("cloud read returns validated library and stable hash independent of local save time", async () => {
  const library = addLinks(emptyLibrary(), [
    "https://example.com/video.mp4",
  ]).state;
  const api = cloud(library);
  const backup = await readCloudBackup("memory-token", api);
  assert.equal(backup.library.videos[0].url, "https://example.com/video.mp4");
  assert.equal(backup.version, "1");
  assert.equal(backup.hash, await libraryHash({ ...library, updatedAt: 1 }));
});

test("first backup creates a hidden application-data JSON file", async () => {
  const api = cloud();
  const saved = await writeCloudBackup(
    emptyLibrary(),
    "memory-token",
    null,
    api,
  );
  assert.equal(saved.id, "backup");
  assert.equal(api.writes, 1);
});

test("known remote backup updates only after comparing the remote version and content", async () => {
  const library = emptyLibrary(),
    api = cloud(library);
  const previous = await readCloudBackup("memory-token", api);
  const next = addLinks(library, ["https://example.com/new.mp4"]).state;
  const saved = await writeCloudBackup(next, "memory-token", previous, api);
  assert.equal(saved.library.videos.length, 1);
  assert.equal(api.writes, 1);
});

test("another device changing the backup blocks an overwrite", async () => {
  const library = emptyLibrary(),
    api = cloud(library);
  const previous = await readCloudBackup("memory-token", api);
  api.change(addLinks(library, ["https://example.com/other.mp4"]).state);
  await assert.rejects(
    () => writeCloudBackup(library, "memory-token", previous, api),
    SyncConflictError,
  );
  assert.equal(api.writes, 0);
});

test("a backup appearing after an empty check cannot be overwritten", async () => {
  const api = cloud(emptyLibrary());
  await assert.rejects(
    () => writeCloudBackup(emptyLibrary(), "memory-token", null, api),
    SyncConflictError,
  );
  assert.equal(api.writes, 0);
});

test("invalid local and remote backups are rejected before writing", async () => {
  const api = cloud({ version: 999 });
  await assert.rejects(() => readCloudBackup("memory-token", api), /supported/);
  await assert.rejects(
    () => writeCloudBackup({ version: 999 }, "memory-token", null, api),
    /supported/,
  );
  assert.equal(api.writes, 0);
});

test("expired Google access and conditional-write races have actionable errors", async () => {
  await assert.rejects(
    () =>
      readCloudBackup("memory-token", {
        fetchImpl: async () => reply({}, 401),
      }),
    /expired.*Reconnect/,
  );
  const api = cloud(emptyLibrary());
  const previous = await readCloudBackup("memory-token", api);
  await assert.rejects(
    () =>
      writeCloudBackup(emptyLibrary(), "memory-token", previous, {
        fetchImpl: (url, options) =>
          options.method === "PATCH"
            ? reply({}, 412)
            : api.fetchImpl(url, options),
      }),
    SyncConflictError,
  );
});

test("a backup changing while it is downloaded is never treated as a reviewed snapshot", async () => {
  const api = cloud(emptyLibrary());
  await assert.rejects(
    () =>
      readCloudBackup("memory-token", {
        fetchImpl: async (url, options) => {
          const response = await api.fetchImpl(url, options);
          if (new URL(url).searchParams.get("alt") === "media")
            api.change(emptyLibrary());
          return response;
        },
      }),
    SyncConflictError,
  );
});

test("duplicate backups and oversized remote files stop before downloading their contents", async () => {
  for (const files of [
    [{ id: "a" }, { id: "b" }],
    [{ id: "a", version: "1", size: 30 * 1024 * 1024 }],
  ]) {
    let calls = 0;
    await assert.rejects(
      () =>
        readCloudBackup("memory-token", {
          fetchImpl: async () => {
            assert.equal(++calls, 1);
            return reply({ files });
          },
        }),
      /More than one|28 MB/,
    );
  }
});

test("cancelled cloud reads never call the network", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    () =>
      readCloudBackup("memory-token", {
        signal: controller.signal,
        fetchImpl: () => assert.fail("Aborted request reached network"),
      }),
    { name: "AbortError" },
  );
});

test("large custom-image backups use resumable uploads without exposing tokens to other hosts", async () => {
  const library = emptyLibrary();
  library.profile.avatar = "data:image/png;base64," + "A".repeat(2800000);
  library.videos = addLinks(library, [
    "https://example.com/a.mp4",
  ]).state.videos;
  library.videos[0].coverData = library.profile.avatar;
  let stage = 0;
  const saved = await writeCloudBackup(library, "memory-token", null, {
    fetchImpl: async (raw, options) => {
      const url = new URL(raw);
      if (!options.method) return reply({ files: [] });
      if (options.method === "POST") {
        assert.equal(url.searchParams.get("uploadType"), "resumable");
        assert.deepEqual(JSON.parse(options.body).parents, ["appDataFolder"]);
        stage++;
        return new Response(null, {
          status: 200,
          headers: {
            Location:
              "https://www.googleapis.com/upload/drive/v3/files?upload_id=safe",
          },
        });
      }
      assert.equal(options.method, "PUT");
      stage++;
      assert.equal(JSON.parse(options.body).videos.length, 1);
      return reply({ id: "backup", version: "1" });
    },
  });
  assert.equal(saved.id, "backup");
  assert.equal(stage, 2);
  await assert.rejects(
    () =>
      writeCloudBackup(library, "memory-token", null, {
        fetchImpl: async (_url, options) => {
          if (!options.method) return reply({ files: [] });
          if (options.method === "POST")
            return new Response(null, {
              status: 200,
              headers: { Location: "https://untrusted.example/upload" },
            });
          assert.fail("Token was sent to an unexpected upload host");
        },
      }),
    /unexpected upload/,
  );
});
