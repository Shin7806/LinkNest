export type Moment = { time: number; text: string };
export type Video = {
  creator?: string;
  providerThumbnail?: string | null;
  id: string;
  url: string;
  title: string;
  folderId: string | null;
  createdAt: number;
  favorite: boolean;
  cover: string;
  coverData: string | null;
  progress: number;
  progressUpdatedAt?: number;
  duration: number;
  customTitle: boolean;
  driveId?: string | null;
  useProviderThumbnail?: boolean;
  /** Where a pasted link asked to begin. Separate from progress and from moments. */
  startAt?: number;
  /** Manual override for videos finished elsewhere. */
  watched?: boolean;
  note?: string;
  tags?: string[];
  moments?: Moment[];
};
export type TrashedVideo = Video & { deletedAt: number };
export type Folder = {
  playlistId?: string;
  pinned?: boolean;
  description?: string;
  createdAt?: number;
  driveAccount?: string;
  iconType?: "line" | "emoji" | "image";
  icon?: string;
  iconData?: string | null;
  id: string;
  name: string;
  parentId: string | null;
  driveId?: string | null;
};
export type Filter = { source: string; status: string; tag: string; query: string };
export type SavedView = Filter & { id: string; name: string };
export type ViewLayout = { mode: "grid" | "list"; columns: number; rows: number };
export type Library = {
  version: 1;
  videos: Video[];
  folders: Folder[];
  trash?: TrashedVideo[];
  views?: SavedView[];
  profile: { name: string; avatar: string | null };
  settings: {
    showWatchingSpace?: boolean;
    closedFolderIds?: string[] | null;
    theme: "dark" | "light" | "system";
    clientId: string;
    lastBackupAt?: number;
    lastExportAt?: number;
    autoplay?: boolean;
    driveAutoSave?: boolean;
    driveSyncCheckpoint?: { account: string; hash: string } | null;
    accent?: string;
    customAccent?: string;
    density?: "comfortable" | "compact";
    textSize?: "standard" | "large";
    showDailyFact?: boolean;
    sidebarCollapsed?: boolean;
    reducedMotion: boolean;
    shortcuts?: Record<string, string>;
    viewLayouts?: { videos?: ViewLayout; folders?: ViewLayout };
  };
  updatedAt: number;
};
/** `recovery` keeps the library being replaced, so the change can be undone later. */
export type Commit = (change: (library: Library) => Library, options?: { recovery?: string }) => Promise<boolean>;
export type Tell = (text: string) => void;
export type Notice = { text: string; action?: () => void; label?: string } | null;
