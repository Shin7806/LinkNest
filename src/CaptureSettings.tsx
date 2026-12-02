import { brand } from "./brand.mjs";
import { useEffect, useRef } from "react";
import { Clipboard, Copy, MousePointerClick, Share } from "lucide-react";
import { quickSaveScript } from "./paths";
import type { Tell } from "./types";

export function CaptureSettings({ tell }: { tell: Tell }) {
  const link = useRef<HTMLAnchorElement>(null);
  // React strips javascript: links, and this one is only ever our own script.
  useEffect(() => link.current?.setAttribute("href", quickSaveScript()), []);
  return <>
    <h2>Quick save</h2><p className="section-note">Save the page you’re on without copying its link.</p>
    <div className="bookmarklet"><a ref={link} className="primary" draggable onClick={(e) => { e.preventDefault(); tell("Drag this button to your bookmarks bar."); }}>Save to {brand.name}</a><p>Drag this button to your bookmarks bar.</p></div>
    <ol className="steps">
      <li>Show your bookmarks bar with Ctrl Shift B, or ⌘ Shift B on a Mac.</li>
      <li>Drag the button above onto it.</li>
      <li>On any video page, click it. A small window opens with the link filled in.</li>
    </ol>
    <p className="field-hint">On YouTube it also remembers where you are in the video. The link is passed inside your browser and is not sent to a server.</p>
    <button className="secondary" onClick={() => void navigator.clipboard.writeText(quickSaveScript()).then(() => tell("Copied. Create a bookmark and paste this as its address.")).catch(() => tell("Your browser blocked copying."))}><Copy size={14} />Copy instead of dragging</button>
    <h3>Other quick ways</h3>
    <ul className="tips">
      <li><Clipboard size={17} /><span><strong>Paste anywhere</strong>With {brand.name} open, press Ctrl V or ⌘ V to add the links you copied.</span></li>
      <li><MousePointerClick size={17} /><span><strong>Drag a link in</strong>Drop a link on any folder to save it there.</span></li>
      <li><Share size={17} /><span><strong>Share from your phone</strong>On Android, install {brand.name} from the browser menu and it appears in the share sheet.</span></li>
    </ul>
  </>;
}
