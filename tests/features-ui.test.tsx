import React, { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Player from "../src/Player";
import { CommandPalette } from "../src/CommandPalette";
import { VideoNotes } from "../src/VideoNotes";
import { StorageSettings } from "../src/StorageSettings";
import { AddDialog } from "../src/dialogs";
import { addLinks, emptyLibrary } from "../src/model.mjs";
import { openLibraryDB, updateLibrary, writeLibrary } from "../src/storage.mjs";
import { appPath, currentRoute, quickSaveScript, takeCapture } from "../src/paths";

vi.mock("../src/providers.mjs", async (original) => ({ ...(await original<any>()), fetchVideoMetadata: vi.fn(async () => null) }));
afterEach(() => { cleanup(); vi.useRealTimers(); delete (window as any).YT; window.history.replaceState(null, "", "/"); });
const YT = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
const two = () => addLinks(emptyLibrary(), [YT, "https://youtu.be/ERFeOgqk324"]).state as any;
const noop = () => {};

function mockYouTube() {
  const yt: any = { time: 12, state: 1, created: [] };
  (window as any).YT = { Player: class { constructor(_: any, options: any) { yt.events = options.events; yt.created.push(options); } getDuration() { return 200; } getCurrentTime() { return yt.time; } getPlayerState() { return yt.state; } seekTo(t: number) { yt.time = t; } playVideo() {} destroy() {} } };
  return yt;
}
function PlayerHarness({ library, autoplay, spy, seekTo = null }: any) {
  const [id, setId] = useState(library.videos[0].id);
  return <Player video={library.videos.find((v: any) => v.id === id)} queue={library.videos} minimized={false} seekTo={seekTo} autoplay={autoplay} tags={[]} onMinimize={noop} onExpand={noop} onClose={noop} onSelect={(next) => { spy.select(next); setId(next); }} onProgress={spy.progress} onFavorite={noop} onUpdate={spy.update} onWatched={noop} onAutoplay={noop} onQueueMove={noop} onQueueRemove={noop} onQueueClear={noop} tell={noop} />;
}
const spies = () => ({ select: vi.fn(), progress: vi.fn(), update: vi.fn() });

test("a finished YouTube video advances the queue and records completion on the right video", async () => {
  const yt = mockYouTube(), library = two(), spy = spies();
  library.videos[0].startAt = 90;
  render(<PlayerHarness library={library} autoplay spy={spy} />);
  await waitFor(() => expect(yt.created.length).toBe(1));
  expect(yt.created[0].playerVars.start).toBe(90);
  act(() => { yt.events.onReady(); yt.state = 0; yt.events.onStateChange({ data: 0 }); });
  expect(spy.select).toHaveBeenCalledWith(library.videos[1].id);
  expect(spy.progress).toHaveBeenCalledWith(library.videos[0].id, 200, 200);
  expect(spy.progress.mock.calls.every(([id]) => id === library.videos[0].id)).toBe(true);
});
test("autoplay off leaves the finished video in place, and a searched moment sets the start", async () => {
  const yt = mockYouTube(), library = two(), spy = spies();
  render(<PlayerHarness library={library} autoplay={false} spy={spy} seekTo={{ time: 45, key: 1 }} />);
  await waitFor(() => expect(yt.created.length).toBe(1));
  expect(yt.created[0].playerVars.start).toBe(45);
  act(() => { yt.events.onReady(); yt.state = 0; yt.events.onStateChange({ data: 0 }); });
  expect(spy.select).not.toHaveBeenCalled();
});
test("marking, naming and reopening a moment; notes are saved when the panel closes", async () => {
  const user = userEvent.setup(), seek = vi.fn();
  let video: any = two().videos[0];
  function Example() {
    const [v, setV] = useState(video);
    video = v;
    return <VideoNotes video={v} position={() => 134.7} onSeek={seek} onUpdate={(change) => setV((old: any) => ({ ...old, ...change(old) }))} onWatched={noop} tags={["wood"]} />;
  }
  const view = render(<Example />);
  await user.click(screen.getByRole("button", { name: "Mark this moment" }));
  await user.type(screen.getByLabelText("Description of 2:14"), "hinge{Enter}");
  expect(video.moments).toEqual([{ time: 134, text: "hinge" }]);
  await user.click(screen.getByRole("button", { name: "Play from 2:14, hinge" }));
  expect(seek).toHaveBeenCalledWith(134);
  await user.type(screen.getByLabelText("Tags"), "#Joinery,");
  expect(video.tags).toEqual(["Joinery"]);
  await user.type(screen.getByLabelText("Note"), "Keep for the kitchen");
  await user.tab();
  expect(video.note).toBe("Keep for the kitchen");
  view.unmount();
});
test("search opens a video at the moment that matched", async () => {
  const library = two(), onVideo = vi.fn(), user = userEvent.setup();
  Object.assign(library.videos[0], { title: "Cabinet", moments: [{ time: 134, text: "hinge explanation" }] });
  render(<CommandPalette library={library} onClose={noop} onView={noop} onVideo={onVideo} onResults={noop} onAdd={noop} onNewFolder={noop} onSettings={noop} onTheme={noop} />);
  await user.type(screen.getByRole("combobox"), "hinge");
  await user.keyboard("{Enter}");
  expect(onVideo).toHaveBeenCalledWith(library.videos[0], 134);
});
test("backup import previews a merge, and replacing can be undone", async () => {
  const fake = await import("fake-indexeddb");
  Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: fake.indexedDB });
  const db: any = await openLibraryDB("import-ui"), local = addLinks(emptyLibrary(), [YT]).state as any, user = userEvent.setup();
  await writeLibrary(db, local);
  let saved: any = local;
  function Example() {
    const [library, setLibrary] = useState(local);
    return <StorageSettings library={library} db={db} onDrive={noop} tell={noop} commit={async (change, options) => { saved = await updateLibrary(db, change, options); setLibrary(saved); return true; }} />;
  }
  render(<Example />);
  const file = () => new File([JSON.stringify(addLinks(emptyLibrary(), ["https://example.com/new.mp4"]).state)], "backup.json", { type: "application/json" });
  await user.upload(screen.getByLabelText("Import file"), file());
  expect(await screen.findByText(/Adds 1 video and 0 folders/)).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Merge backup" }));
  await waitFor(() => expect(saved.videos.length).toBe(2));
  await user.upload(screen.getByLabelText("Import file"), file());
  await user.click(await screen.findByRole("button", { name: "Replace" }));
  await user.click(screen.getByRole("button", { name: "Replace library" }));
  await waitFor(() => expect(saved.videos.length).toBe(1));
  await user.click(await screen.findByRole("button", { name: "Go back to this" }));
  await waitFor(() => expect(saved.videos.length).toBe(2));
  await user.upload(screen.getByLabelText("Import file"), new File(["{bad"], "x.json", { type: "application/json" }));
  expect((await screen.findByRole("alert")).textContent).toMatch(/damaged/);
  expect(saved.videos.length).toBe(2);
  db.close();
});
test("saving a known video at a new time adds a moment", async () => {
  const library = addLinks(emptyLibrary(), [YT]).state as any, user = userEvent.setup(), tell = vi.fn();
  let saved: any;
  render(<AddDialog library={library} folderId={null} initialURL={YT + "&t=134"} onClose={noop} tell={tell} onDrive={noop} commit={async (change) => { saved = change(library); return true; }} />);
  await user.click(screen.getByRole("button", { name: "Save to library" }));
  await waitFor(() => expect(saved?.videos[0].moments).toEqual([{ time: 134, text: "" }]));
  expect(saved.videos.length).toBe(1);
});
test("quick save accepts only web links, then clears them from the address bar", () => {
  window.history.replaceState(null, "", "/library#" + new URLSearchParams({ add: YT, t: "95" }));
  expect(takeCapture()).toEqual({ links: YT + "&t=95", title: "" });
  expect(window.location.hash).toBe("");
  window.history.replaceState(null, "", "/library#add=javascript%3Aalert(1)");
  expect(takeCapture()).toBeNull();
  window.history.replaceState(null, "", "/library?share_text=" + encodeURIComponent("Watch https://vimeo.com/1 now"));
  expect(takeCapture()?.links).toBe("https://vimeo.com/1");
  expect(quickSaveScript()).toContain("http://localhost" + appPath("library") + "#");
  expect(currentRoute("/library/settings/")).toBe("library/settings");
});
