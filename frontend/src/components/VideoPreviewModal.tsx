import { useEffect } from "react";

export interface VideoPreviewModalProps {
  isOpen: boolean;
  videoUrl: string | null | undefined;
  title: string;
  onClose: () => void;
}

type ParsedVideoSource =
  | { kind: "iframe"; embedUrl: string; provider: "YouTube" | "Vimeo" }
  | { kind: "video"; src: string }
  | { kind: "external"; href: string };

const SAFE_ID_PATTERN = /^[A-Za-z0-9_-]+$/;

/** Convert YouTube, Vimeo, or direct media URLs into a safe player source. */
export function parseVideoSource(rawUrl: string): ParsedVideoSource | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }

  const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
  const pathParts = parsed.pathname.split("/").filter(Boolean);

  if (host === "youtu.be" && pathParts[0] && SAFE_ID_PATTERN.test(pathParts[0])) {
    return {
      kind: "iframe",
      embedUrl: `https://www.youtube.com/embed/${pathParts[0]}?autoplay=1&rel=0`,
      provider: "YouTube",
    };
  }

  if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
    const watchId = parsed.searchParams.get("v");
    if (watchId && SAFE_ID_PATTERN.test(watchId)) {
      return {
        kind: "iframe",
        embedUrl: `https://www.youtube.com/embed/${watchId}?autoplay=1&rel=0`,
        provider: "YouTube",
      };
    }
    if (
      (pathParts[0] === "embed" || pathParts[0] === "shorts") &&
      pathParts[1] &&
      SAFE_ID_PATTERN.test(pathParts[1])
    ) {
      return {
        kind: "iframe",
        embedUrl: `https://www.youtube.com/embed/${pathParts[1]}?autoplay=1&rel=0`,
        provider: "YouTube",
      };
    }
  }

  if (host === "vimeo.com" && pathParts[0] && /^\d+$/.test(pathParts[0])) {
    return {
      kind: "iframe",
      embedUrl: `https://player.vimeo.com/video/${pathParts[0]}?autoplay=1`,
      provider: "Vimeo",
    };
  }

  if (
    host === "player.vimeo.com" &&
    pathParts[0] === "video" &&
    pathParts[1] &&
    /^\d+$/.test(pathParts[1])
  ) {
    return {
      kind: "iframe",
      embedUrl: `https://player.vimeo.com/video/${pathParts[1]}?autoplay=1`,
      provider: "Vimeo",
    };
  }

  if (/\.(mp4|webm|ogg)$/i.test(parsed.pathname)) {
    return { kind: "video", src: parsed.toString() };
  }

  return { kind: "external", href: parsed.toString() };
}

/** Modal player for event trailers and video previews. */
export function VideoPreviewModal({
  isOpen,
  videoUrl,
  title,
  onClose,
}: VideoPreviewModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !videoUrl) return null;

  const source = parseVideoSource(videoUrl);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="video-preview-modal-title"
      data-testid="video-preview-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-4xl overflow-hidden rounded-2xl border border-border-subtle bg-surface-1 shadow-2xl">
        <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3.5">
          <div className="min-w-0 pr-4">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-accent">
              Trailer / Preview
            </p>
            <h2
              id="video-preview-modal-title"
              className="truncate text-base font-semibold text-ink-primary"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close video preview"
            className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink-primary"
          >
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="aspect-video w-full bg-black">
          {source?.kind === "iframe" ? (
            <iframe
              src={source.embedUrl}
              title={`${title} ${source.provider} preview`}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : source?.kind === "video" ? (
            <video
              src={source.src}
              controls
              autoPlay
              className="h-full w-full bg-black"
            >
              Your browser does not support video playback.
            </video>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
              <p className="text-sm text-ink-secondary">
                This video URL cannot be embedded directly.
              </p>
              {source?.kind === "external" && (
                <a
                  href={source.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover"
                >
                  Open Video in New Tab
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
