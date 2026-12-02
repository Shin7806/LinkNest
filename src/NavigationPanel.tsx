import { useEffect, useState, type ReactNode } from "react";
import { Dialog } from "@base-ui/react/dialog";

/** A fixed sidebar on wide screens; a modal drawer with focus handling on phones. */
export function NavigationPanel({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const [mobile, setMobile] = useState(() => matchMedia("(max-width: 760px)").matches);
  useEffect(() => {
    const media = matchMedia("(max-width: 760px)");
    const update = () => { setMobile(media.matches); if (!media.matches) onClose(); };
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [onClose]);
  if (!mobile) return <aside id="library-sidebar" className="sidebar">{children}</aside>;
  return <Dialog.Root open={open} onOpenChange={(value) => { if (!value) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Backdrop className="dialog-backdrop" />
      <Dialog.Popup render={<aside />} id="library-sidebar" className="sidebar drawer" finalFocus={() => document.querySelector<HTMLElement>(".mobile-menu") || true}>
        <Dialog.Title className="sr-only">Library navigation</Dialog.Title>
        {children}
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>;
}
