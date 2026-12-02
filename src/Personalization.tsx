import {CustomAccent} from './CustomAccent';
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
  Folder, Film, Music, BookOpen, Play, Camera, Heart, Star, Globe, Headphones, Archive, GraduationCap,
  Upload, Check, Bookmark, Flag, Tag, Inbox, Clock, Calendar, List, Video, Tv, Radio, Mic, Podcast, Disc, Clapperboard,
  Brain, Lightbulb, Notebook, Library as LibraryIcon, Newspaper, Pen, Ruler, Calculator, Languages, Microscope,
  Code, Terminal, Laptop, Palette, Brush, Scissors, WandSparkles, Sparkles, PenTool, Layers, LayoutGrid, Compass,
  Map, Mountain, Trees, Sun, Moon, Cloud, Plane, Train, Bike, Coffee, Utensils, Briefcase, Building, Users, ChartColumn,
  Target, Trophy, Rocket, Gift, ShoppingBag, Shield, Gamepad2, Dumbbell, Search, Shuffle, X,
} from "lucide-react";
import { FOLDER_EMOJIS, ACCENTS, findFolderChoices } from "./customization.mjs";
import { imageFromFile } from "./ui";
import type { Folder as FolderType, Library } from "./types";
const icons = {
  folder: Folder, film: Film, music: Music, book: BookOpen, play: Play, camera: Camera, heart: Heart, star: Star,
  globe: Globe, headphones: Headphones, archive: Archive, graduation: GraduationCap, bookmark: Bookmark, flag: Flag,
  tag: Tag, inbox: Inbox, clock: Clock, calendar: Calendar, check: Check, list: List, video: Video, tv: Tv, radio: Radio,
  mic: Mic, podcast: Podcast, disc: Disc, clapperboard: Clapperboard, brain: Brain, lightbulb: Lightbulb, notebook: Notebook,
  library: LibraryIcon, newspaper: Newspaper, pen: Pen, ruler: Ruler, calculator: Calculator, languages: Languages,
  microscope: Microscope, code: Code, terminal: Terminal, laptop: Laptop, palette: Palette, brush: Brush, scissors: Scissors,
  wand: WandSparkles, sparkles: Sparkles, pentool: PenTool, layers: Layers, layout: LayoutGrid, compass: Compass,
  map: Map, mountain: Mountain, trees: Trees, sun: Sun, moon: Moon, cloud: Cloud, plane: Plane, train: Train, bike: Bike,
  coffee: Coffee, utensils: Utensils, briefcase: Briefcase, building: Building, users: Users, chart: ChartColumn,
  target: Target, trophy: Trophy, rocket: Rocket, gift: Gift, shoppingbag: ShoppingBag, shield: Shield, gamepad: Gamepad2, dumbbell: Dumbbell,
};
function FolderGlyphContent({
  folder,
  size = 20,
}: {
  folder: FolderType;
  size?: number;
}) {
  if (folder.iconType === "image" && folder.iconData)
    return (
      <img
        className="folder-custom-image"
        src={folder.iconData}
        alt=""
        style={{ width: size, height: size }}
      />
    );
  if (folder.iconType === "emoji" && FOLDER_EMOJIS.includes(folder.icon || ""))
    return (
      <span
        className="folder-emoji"
        aria-hidden="true"
        style={{ fontSize: size }}
      >
        {folder.icon}
      </span>
    );
  const Icon = icons[folder.icon as keyof typeof icons] || Folder;
  return <Icon size={size} strokeWidth={1.6} />;
}
export function FolderGlyph({folder,size=20}:{folder:FolderType;size?:number}) {
 return <span className="folder-glyph-wrap"><FolderGlyphContent folder={folder} size={size}/>{folder.driveId && <span className="drive-folder-badge" title="Google Drive"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l8 14-3 5H4l-3-5L9 3Zm0 0 8 14M15 3 7 17m-6 0h22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/></svg></span>}</span>
}
export function FolderIconPicker({
  value, onChange, onError,
}: {
  value: FolderType;
  onChange: (v: Pick<FolderType, "icon" | "iconType" | "iconData">) => void;
  onError: (s: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"line" | "emoji" | "upload">(value.iconType === "image" ? "upload" : value.iconType === "emoji" ? "emoji" : "line");
  const [query, setQuery] = useState("");
  const [uploading, setUploading] = useState(false);
  const [position, setPosition] = useState({ left: 0, top: 0, width: 370, maxHeight: 460 });
  const root = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const id = useId();
  const groups: { label: string; items: { value: string; label: string; keywords: string }[] }[] = findFolderChoices(tab, query);
  const options = groups.flatMap((section) => section.items);
  const close = (restore = false) => {
    setOpen(false);
    if (restore) trigger.current?.focus({ preventScroll: true });
  };
  const choose = (icon: string) => {
    onError("");
    onChange({ icon, iconType: tab === "emoji" ? "emoji" : "line", iconData: null });
    close(true);
  };
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect) return;
      const viewport = window.visualViewport;
      const left = viewport?.offsetLeft || 0, top = viewport?.offsetTop || 0;
      const width = viewport?.width || window.innerWidth, height = viewport?.height || window.innerHeight;
      const popupWidth = Math.min(370, width - 32);
      const popupHeight = Math.min(460, height - 32);
      const below = top + height - rect.bottom - 7;
      const above = rect.top - top - 7;
      const preferredTop = below < popupHeight && above > below ? rect.top - popupHeight - 7 : rect.bottom + 7;
      setPosition({ left: Math.max(left + 16, Math.min(rect.left, left + width - popupWidth - 16)), top: Math.max(top + 16, Math.min(preferredTop, top + height - popupHeight - 16)), width: popupWidth, maxHeight: popupHeight });
    };
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) close(); };
    const scroll = (event: Event) => { if (!(event.target instanceof Node) || !popup.current?.contains(event.target)) place(); };
    place();
    if (tab !== "upload") search.current?.focus({ preventScroll: true });
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", place);
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
    };
  }, [open, tab]);
  useEffect(() => {
    if (!open || tab !== "upload") return;
    popup.current?.querySelector<HTMLButtonElement>(".folder-upload-button")?.focus({ preventScroll: true });
  }, [open, tab]);
  return (
    <div className="folder-inline-picker" ref={root} onBlur={(event) => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node)) close();
    }}>
      <button type="button" className="folder-icon-trigger" ref={trigger} aria-label="Choose folder icon" title="Change icon" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => { setQuery(""); setOpen((previous) => !previous); }}>
        <FolderGlyph folder={value} size={29} />
      </button>
      {open && <div id={id} className="folder-icon-popover" role="dialog" aria-label="Choose folder icon" ref={popup} style={position} onKeyDown={(event) => {
        if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(true); }
        if (event.key === "Enter" && event.target instanceof HTMLInputElement) { event.preventDefault(); event.stopPropagation(); }
      }}>
        <div className="folder-icon-popover-heading">
          <div className="folder-icon-tabs" aria-label="Icon type">
            {([ ["line", "Icons"], ["emoji", "Emoji"], ["upload", "Upload"] ] as const).map(([key, label]) => <button type="button" key={key} aria-pressed={tab === key} onClick={() => { setTab(key); setQuery(""); }}>{label}</button>)}
          </div>
          <button type="button" className="folder-picker-close" aria-label="Close icon picker" onClick={() => close(true)}><X size={15} /></button>
        </div>
        {tab !== "upload" ? <>
          <div className="folder-icon-search-row">
            <div><Search size={15} /><input ref={search} type="search" aria-label={tab === "emoji" ? "Search emoji" : "Search icons"} placeholder={tab === "emoji" ? "Search emoji…" : "Search icons…"} value={query} onChange={(event) => setQuery(event.target.value)} /></div>
            <button type="button" className="folder-icon-random" aria-label="Choose a random icon" title="Random" disabled={!options.length} onClick={() => choose(options[Math.floor(Math.random() * options.length)].value)}><Shuffle size={17} /></button>
          </div>
          <div className="folder-icon-categories">
            {groups.map((section) => <section key={section.label} aria-label={section.label}>
              <h4>{section.label}</h4>
              <div className="folder-choice-grid">{section.items.map((item) => <button type="button" key={item.value} title={item.label} aria-label={item.label} aria-pressed={value.iconType === tab && value.icon === item.value} onClick={() => choose(item.value)}>
                <FolderGlyph folder={{ ...value, driveId: null, icon: item.value, iconType: tab === "emoji" ? "emoji" : "line", iconData: null }} size={23} />
              </button>)}</div>
            </section>)}
            {!options.length && <p className="folder-icon-no-results">No {tab === "emoji" ? "emoji" : "icons"} found. Try another word.</p>}
          </div>
        </> : <div className="folder-icon-upload">
          {value.iconType === "image" && value.iconData ? <FolderGlyph folder={value} size={54} /> : <Upload size={29} />}
          <p>Choose an image for this folder.</p>
          <button type="button" className="secondary folder-upload-button" disabled={uploading} onClick={() => file.current?.click()}><Upload size={15} />{uploading ? "Reading image…" : "Upload image"}</button>
          <small>PNG, JPG, WebP or GIF · up to 10 MB</small>
          {value.iconType === "image" && <button type="button" className="text-button" onClick={() => { onChange({ icon: "folder", iconType: "line", iconData: null }); close(true); }}>Remove image</button>}
        </div>}
      </div>}
      <input type="file" ref={file} hidden accept="image/png,image/jpeg,image/webp,image/gif" onChange={async (event) => {
        const input = event.currentTarget;
        const selected = input.files?.[0];
        if (!selected) return;
        setUploading(true);
        onError("");
        try {
          const iconData = await imageFromFile(selected);
          onChange({ icon: "folder", iconType: "image", iconData });
          close(true);
        } catch (error) { onError((error as Error).message); }
        finally { setUploading(false); input.value = ""; }
      }} />
    </div>
  );
}
export function AccentPicker({
  library,
  commit,
}: {
  library: Library;
  commit: (change: (s: Library) => Library) => Promise<boolean>;
}) {
  return (
    <div className="accent-section">
      <h3>Accent color</h3>
      <div className="accent-options">
        {ACCENTS.filter(accent=>accent!=="slate").map((accent) => (
          <button
            key={accent}
            className={"accent-choice " + accent}
            aria-pressed={(library.settings.accent || "amber") === accent}
            onClick={() =>
              commit((s) => ({ ...s, settings: { ...s.settings, accent } }))
            }
          >
            <span className="accent-swatch" />
            {accent[0].toUpperCase() + accent.slice(1)}
            {(library.settings.accent || "amber") === accent && (
              <Check size={13} />
            )}
          </button>
        ))}
        <CustomAccent library={library} commit={commit}/>
      </div>
    </div>
  );
}
