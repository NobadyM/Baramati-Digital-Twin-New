import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Download, Share2, X } from "lucide-react";
import { renderStoryCard } from "../lib/shareCard";

export default function ShareModal({
  isOpen,
  onClose,
  aqi,
  dataTime,
  status,
  resolvedTheme = "light",
}) {
  const [preview, setPreview] = useState(null);
  const [blob, setBlob] = useState(null);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    let cancelled = false;
    setTimeout(() => setGenerating(true), 0);
    renderStoryCard({
      aqi,
      place: "baramati",
      dataTime,
      status,
      resolvedTheme,
    }).then((res) => {
      if (!cancelled) {
        setPreview(res.dataUrl);
        setBlob(res.blob);
        setGenerating(false);
      }
    });
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelled = true;
      window.removeEventListener("keydown", onKey);
    };
  }, [isOpen, aqi, dataTime, status, resolvedTheme, onClose]);

  const handleDownload = () => {
    if (!preview) return;
    const a = document.createElement("a");
    a.href = preview;
    a.download = "baramati-air-story.png";
    a.click();
  };

  const canShareFiles =
    typeof navigator !== "undefined" &&
    typeof navigator.canShare === "function" &&
    blob &&
    navigator.canShare({
      files: [new File([blob], "baramati-air-story.png", { type: "image/png" })],
    });

  const handleNativeShare = async () => {
    if (!blob || !canShareFiles) return;
    try {
      const file = new File([blob], "baramati-air-story.png", { type: "image/png" });
      await navigator.share({
        title: "baramati air",
        text: `modelled US AQI: ${aqi ?? "unavailable"} · open-meteo & cams`,
        files: [file],
      });
    } catch {
      // User dismissed share sheet
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0"
            style={{ backgroundColor: "var(--backdrop)" }}
          />
          <motion.div
            initial={{ y: 28, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 28, opacity: 0, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 300, damping: 26 }}
            className="neutral-panel relative z-10 flex max-h-[92dvh] w-full max-w-sm flex-col items-center gap-4 overflow-y-auto rounded-[28px] p-5"
          >
            <div className="flex w-full items-center justify-between">
              <h3 id="share-modal-title" className="font-display text-xl lowercase text-text">
                share story (9:16)
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="pill-icon-btn"
                style={{ backgroundColor: "var(--control-bg)" }}
                aria-label="close share modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div
              className="flex aspect-[9/16] w-full max-w-[260px] items-center justify-center overflow-hidden rounded-[22px]"
              style={{ backgroundColor: "var(--control-bg)" }}
            >
              {generating || !preview ? (
                <span className="text-sm font-semibold lowercase text-muted">making card…</span>
              ) : (
                <img
                  src={preview}
                  alt="baramati air 9:16 share story card preview"
                  className="h-full w-full object-cover"
                />
              )}
            </div>

            <div className="flex w-full gap-2">
              <button
                type="button"
                onClick={handleDownload}
                disabled={!preview}
                className="pill-btn pill-btn-accent flex-1"
              >
                <Download className="h-4 w-4" />
                <span>download png</span>
              </button>
              {canShareFiles && (
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="pill-btn"
                  style={{ backgroundColor: "var(--control-bg)" }}
                  aria-label="share story image"
                >
                  <Share2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
