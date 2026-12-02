import test from "node:test";
import assert from "node:assert/strict";
import { scanDriveFolder } from "../src/drive.mjs";
test("Drive scan follows nested folders and pagination, with no file-content downloads", async () => {
  const calls = [];
  const fetchImpl = async (raw) => {
    const u = new URL(raw);
    calls.push(u);
    if (!u.pathname.endsWith("/files"))
      return {
        ok: true,
        json: async () => ({
          id: "root",
          name: "Collection",
          mimeType: "application/vnd.google-apps.folder",
        }),
      };
    const q = u.searchParams.get("q");
    let result;
    if (q.includes("'root'"))
      result = u.searchParams.get("pageToken")
        ? { files: [{ id: "v2", name: "2.mp4", mimeType: "video/mp4" }] }
        : {
            nextPageToken: "page2",
            files: [
              {
                id: "sub",
                name: "Season",
                mimeType: "application/vnd.google-apps.folder",
              },
            ],
          };
    else
      result = { files: [{ id: "v1", name: "1.mp4", mimeType: "video/mp4" }] };
    return { ok: true, json: async () => result };
  };
  const out = await scanDriveFolder("root", "test-token", { fetchImpl });
  assert.equal(out.folders.length, 2);
  assert.equal(out.videos.length, 2);
  assert.equal(calls.length, 4);
  assert.ok(calls.every((c) => !c.searchParams.has("alt")));
});
test("Drive cancellation stops before fetching more pages and expired authorization is explicit", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    () =>
      scanDriveFolder("root", "token", {
        signal: controller.signal,
        fetchImpl: () => assert.fail("Should not fetch"),
      }),
    { name: "AbortError" },
  );
  await assert.rejects(
    () =>
      scanDriveFolder("root", "token", {
        fetchImpl: async () => ({ ok: false, status: 401 }),
      }),
    /expired/,
  );
});
