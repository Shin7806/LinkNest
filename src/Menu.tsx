import type { ReactNode } from "react";
import { Menu } from "@base-ui/react/menu";
import { ContextMenu } from "@base-ui/react/context-menu";
import { MoreHorizontal } from "lucide-react";

export type MenuEntry = { label: string; icon: ReactNode; onSelect?: () => void; href?: string; danger?: boolean } | "separator" | false | null | undefined;
const container = () => (document.fullscreenElement as HTMLElement | null) ?? undefined;

function Entries({ entries }: { entries: MenuEntry[] }) {
  return <>{entries.map((entry, index) =>
    !entry ? null
      : entry === "separator" ? <Menu.Separator key={index} className="menu-separator" />
        : entry.href ? <Menu.LinkItem key={entry.label} className="menu-item" href={entry.href} target="_blank" rel="noreferrer" closeOnClick>{entry.icon}{entry.label}</Menu.LinkItem>
          : <Menu.Item key={entry.label} className={"menu-item" + (entry.danger ? " danger" : "")} onClick={entry.onSelect}>{entry.icon}{entry.label}</Menu.Item>)}</>;
}
/** The "more" button on a card or row. */
export function ActionMenu({ label, entries, className = "", icon, side = "bottom" }: { label: string; entries: MenuEntry[]; className?: string; icon?: ReactNode; side?: "top" | "bottom" }) {
  return <Menu.Root modal={false}>
    <Menu.Trigger className={"icon-button menu-trigger " + className} aria-label={label}>{icon || <MoreHorizontal size={17} />}</Menu.Trigger>
    <Menu.Portal container={container()}>
      <Menu.Positioner className="floating-layer" align="end" side={side} sideOffset={6} collisionPadding={8}>
        <Menu.Popup className="menu glass"><Entries entries={entries} /></Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  </Menu.Root>;
}
/** The same actions on right-click or long press. */
export function ContextActions({ entries, children, ...props }: { entries: MenuEntry[]; children: ReactNode } & React.HTMLAttributes<HTMLElement>) {
  return <ContextMenu.Root>
    <ContextMenu.Trigger render={<article {...props} />}>{children}</ContextMenu.Trigger>
    <ContextMenu.Portal container={container()}>
      <ContextMenu.Positioner className="floating-layer" collisionPadding={8}>
        <ContextMenu.Popup className="menu glass"><Entries entries={entries} /></ContextMenu.Popup>
      </ContextMenu.Positioner>
    </ContextMenu.Portal>
  </ContextMenu.Root>;
}
