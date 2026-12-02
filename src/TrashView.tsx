import { useState } from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import { Cover, Modal } from "./ui";
import { TRASH_DAYS, purgeTrash, restoreVideos } from "./annotations.mjs";
import type { Commit, Library, Tell, TrashedVideo } from "./types";

export function TrashView({ library, commit, tell }: { library: Library; commit: Commit; tell: Tell }) {
  const [confirm, setConfirm] = useState<TrashedVideo[] | null>(null);
  const trash = library.trash || [];
  const left = (v: TrashedVideo) => Math.max(0, TRASH_DAYS - Math.floor((Date.now() - v.deletedAt) / 86400000));
  return <section className="trash">
    <header className="page-heading"><div><h1>Trash</h1><p>Removed videos keep their notes and covers for {TRASH_DAYS} days.</p></div>
      {trash.length > 0 && <button className="secondary" onClick={() => setConfirm(trash)}><Trash2 size={15} />Empty trash</button>}</header>
    {!trash.length && <div className="empty"><Trash2 size={22} /><h2>Nothing in the trash</h2><p>Videos you remove can be restored from here.</p></div>}
    <ul className="trash-list">{trash.map((v) => <li key={v.id}>
      <Cover video={v} /><span><strong>{v.title}</strong><small>{left(v)} {left(v) === 1 ? "day" : "days"} left</small></span>
      <button className="secondary" onClick={async () => { if (await commit((s) => restoreVideos(s, [v.id]) as Library)) tell("Video restored."); }}><RotateCcw size={14} />Restore</button>
      <button className="icon-button" aria-label={`Delete ${v.title} forever`} onClick={() => setConfirm([v])}><Trash2 size={16} /></button>
    </li>)}</ul>
    {confirm && <Modal title={confirm.length === 1 ? "Delete this video forever?" : `Delete ${confirm.length} videos forever?`} description="Their saved links, notes and covers cannot be recovered. The original videos are not affected." onClose={() => setConfirm(null)}>
      <footer className="dialog-footer"><button className="secondary" onClick={() => setConfirm(null)}>Keep</button><button className="danger-button" onClick={async () => { const ids = confirm.map((v) => v.id); setConfirm(null); if (await commit((s) => purgeTrash(s, ids) as Library)) tell("Deleted forever."); }}>Delete forever</button></footer>
    </Modal>}
  </section>;
}
