import { useEffect, useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import {
  X,
  Image as ImageIcon,
  Check,
} from "lucide-react";
import { parseSource, PRESETS } from "./model.mjs";
import { SOURCE_LABELS } from "./library-search.mjs";
import { appPath } from "./paths";
import { brand } from "./brand.mjs";
import type { Video } from "./types";
export const sourceLabel = (kind: string) => (SOURCE_LABELS as Record<string, string>)[kind] || "Link";
export function Mark({ small = false }: { small?: boolean }) {
  return (
    <span className={"brand-mark " + (small ? "small" : "")} aria-hidden="true">
      <img src={appPath("logo.webp")} alt="" width={small ? 28 : 34} height={small ? 28 : 34} />
    </span>
  );
}
/** The name as drawn in the logo: light, then bold. */
export const Wordmark = () => <span className="wordmark">{brand.lead}<b>{brand.tail}</b></span>;
export function Modal({
  title,
  description,
  children,
  onClose,
  wide = false,
  className = "",
  titleIcon,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  onClose: () => void;
  wide?: boolean;
  className?: string;
  titleIcon?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Portal container={(document.fullscreenElement as HTMLElement | null) ?? undefined}>
      <Dialog.Backdrop className="dialog-backdrop" />
      <Dialog.Viewport className="modal-shade">
      <Dialog.Popup
        ref={ref}
        className={"modal " + (wide ? "wide" : "") + " " + className}
        initialFocus={(interaction) => interaction === "touch" ? ref.current : ref.current?.querySelector<HTMLElement>("[data-autofocus]") || true}
      >
        <header className="modal-heading">
          <div>
            <Dialog.Title>{titleIcon}{title}</Dialog.Title>
            {description && <Dialog.Description>{description}</Dialog.Description>}
          </div>
          <button
            className="icon-button"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </header>
        {children}
      </Dialog.Popup>
      </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Cover({
  video,
  large = false,
}: {
  video: Video;
  large?: boolean;
}) {
  const source = parseSource(video.url);
  const [failed, setFailed] = useState(false);
  const img =
    video.coverData ||
    (video.useProviderThumbnail !== false
      ? video.providerThumbnail || source.thumbnail
      : null);
  useEffect(() => setFailed(false), [img]);
  return (
    <div className={`cover-art cover-${video.cover} ${large ? "large" : ""}`}>
      {img && !failed ? (
        <img
          src={img}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        <>
          <span className="landscape land-back" />
          <span className="landscape land-front" />
          <span className="cover-sun" />
          <span className="cover-lines" />
        </>
      )}
    </div>
  );
}
export async function imageFromFile(file: File): Promise<string> {
  if (
    !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)
  )
    throw new Error("Choose a JPG, PNG, WebP or GIF image.");
  if (file.size > 10 * 1024 * 1024)
    throw new Error("Choose an image smaller than 10 MB.");
  const bitmap = await createImageBitmap(file);
  const ratio = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
  canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.83);
}
export function CoverPicker({
  cover,
  coverData,
  automaticThumbnail = null,
  automaticSelected = false,
  onAutomatic,
  onChange,
  onError,
}: {
  cover: string;
  coverData: string | null;
  automaticThumbnail?: string | null;
  automaticSelected?: boolean;
  onAutomatic?: () => void;
  onChange: (cover: string, data: string | null) => void;
  onError: (text: string) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="cover-picker">
      <label className="field-label">Cover artwork</label>
      <div className="cover-options">
        {automaticThumbnail && (
          <button
            type="button"
            className={
              "automatic-cover " + (automaticSelected ? "selected" : "")
            }
            aria-label="Use video thumbnail"
            aria-pressed={automaticSelected}
            onClick={onAutomatic}
          >
            <img
              src={automaticThumbnail}
              alt="Video thumbnail"
              onError={(e) => {
                e.currentTarget.style.visibility = "hidden";
              }}
            />
            {automaticSelected && <Check size={15} />}
          </button>
        )}
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            className={`cover-option cover-art cover-${p} ${cover === p && !coverData && !automaticSelected ? "selected" : ""}`}
            aria-label={`${p} preset cover`}
            aria-pressed={cover === p && !coverData && !automaticSelected}
            onClick={() => onChange(p, null)}
          >
            <span className="landscape land-back" />
            <span className="landscape land-front" />
            <span className="cover-sun" />
            {cover === p && !coverData && !automaticSelected && (
              <Check size={15} />
            )}
          </button>
        ))}
        <button
          type="button"
          className={"upload-cover " + (coverData ? "selected" : "")}
          onClick={() => file.current?.click()}
          aria-label="Choose a local cover image"
        >
          {coverData ? (
            <img src={coverData} alt="Custom cover" />
          ) : (
            <ImageIcon size={19} />
          )}
        </button>
      </div>
      <input
        ref={file}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        hidden
        onChange={async (e) => {
          try {
            if (e.target.files?.[0])
              onChange(cover, await imageFromFile(e.target.files[0]));
          } catch (err) {
            onError((err as Error).message);
          }
          e.target.value = "";
        }}
      />
    </div>
  );
}
