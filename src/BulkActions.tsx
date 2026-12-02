import { brand } from "./brand.mjs";
import { useState } from "react";
import { CheckCheck, Copy, Download, Hash, MoveRight, Trash2, X } from "lucide-react";
import { Modal } from "./ui";
import { FolderSelect } from "./dialogs";
import { TagInput } from "./TagInput";
import { addTags, restoreVideos, tagCounts } from "./annotations.mjs";
import { bulkMove, bulkRemove } from "./bulk-actions.mjs";
import { descendants } from "./model.mjs";
import { exportBookmarks } from "./transfer.mjs";
import { downloadFile, today } from "./download";
import { notify } from "./Notifications";
import type { Commit, Library, Tell } from "./types";

type Action = "move" | "tag" | "delete" | null;
export function BulkActions({ library, videos, folders, onClear, onSelectAll, commit, tell }: { library: Library; videos: string[]; folders: string[]; onClear: () => void; onSelectAll?: () => void; commit: Commit; tell: Tell }) {
  const [action, setAction] = useState<Action>(null), [destination, setDestination] = useState<string | null>(null), [tags, setTags] = useState<string[]>([]), [busy, setBusy] = useState(false);
  const excluded = [...new Set(folders.flatMap((id) => [...descendants(library, id)]))] as string[];
  const count = videos.length + folders.length;
  const title = { move: "Move selected items", tag: "Add tags", delete: "Delete selected items?" }[action || "move"];
  const apply = async () => {
    setBusy(true);
    const ok = await commit((s) => (action === "move" ? bulkMove(s, videos, folders, destination) : action === "tag" ? addTags(s, videos, tags) : bulkRemove(s, videos, folders)) as Library);
    setBusy(false);
    if (!ok) return;
    if (action === "delete" && videos.length) notify({ text: "Moved to trash.", label: "Undo", action: () => void commit((s) => restoreVideos(s, videos) as Library) });
    else tell(action === "move" ? "Selected items moved." : action === "tag" ? "Tags added." : "Selected folders removed.");
    setAction(null);
    onClear();
  };
  return <>
    <div className="bulk-bar glass" role="region" aria-label="Selected items">
      <strong>{count} selected</strong>
      {onSelectAll && <button onClick={onSelectAll} title="Select all shown"><CheckCheck size={16} /><span>All</span></button>}
      <button disabled={!count} onClick={() => setAction("move")}><MoveRight size={16} /><span>Move</span></button>
      <button disabled={!videos.length} onClick={() => setAction("tag")}><Hash size={16} /><span>Tag</span></button>
      <button disabled={!videos.length} aria-label="Copy links" title="Copy links" onClick={() => void navigator.clipboard.writeText(library.videos.filter((v) => videos.includes(v.id)).map((v) => v.url).join("\n")).then(() => tell(`${videos.length} ${videos.length === 1 ? "link" : "links"} copied.`)).catch(() => tell("Your browser blocked copying."))}><Copy size={16} /></button>
      <button disabled={!videos.length} aria-label="Export selected" title="Export selected" onClick={() => downloadFile(`${brand.slug}-selection-${today()}.html`, exportBookmarks(library, videos), "text/html")}><Download size={16} /></button>
      <button disabled={!count} className="danger-text" onClick={() => setAction("delete")}><Trash2 size={16} /><span>Delete</span></button>
      <button className="icon-button" onClick={onClear} aria-label="Cancel selection"><X size={16} /></button>
    </div>
    {action && <Modal title={title} onClose={() => setAction(null)} description={action === "delete" ? "Videos go to the trash for 30 days. Folders are removed and any other videos inside them are kept." : undefined}>
      {action === "move" && <FolderSelect folders={library.folders} value={destination} onChange={setDestination} exclude={excluded} />}
      {action === "tag" && <TagInput value={tags} onChange={setTags} suggestions={tagCounts(library.videos).map((t) => t.tag)} />}
      <footer className="dialog-footer"><button className="secondary" onClick={() => setAction(null)}>Cancel</button><button className={action === "delete" ? "danger-button" : "primary"} disabled={busy || (action === "tag" && !tags.length)} onClick={() => void apply()}>{action === "move" ? "Move items" : action === "tag" ? "Add tags" : "Delete items"}</button></footer>
    </Modal>}
  </>;
}
