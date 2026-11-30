"use client";

import React, { useRef, useState } from "react";
import { uploadVideo } from "../lib/api";
import { ErrorBox } from "./LoginRequired";

interface Props {
  value: string | null;
  onChange: (url: string | null) => void;
  label: string;
  hint?: string;
}

// Одне відео: на телефоні відкриває камеру, на комп'ютері — вибір файлу
export const VideoPicker = ({ value, onChange, label, hint }: Props) => {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    if (f.size > 40 * 1024 * 1024) {
      setError("Відео завелике (максимум 40 МБ). Зніміть коротше відео — 30–60 секунд достатньо.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onChange(await uploadVideo(f));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не вдалося завантажити відео");
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  };

  return (
    <div className="dbju-form-group">
      <span className="dbju-form-label">{label}</span>
      {value ? (
        <div className="dbju-video-preview">
          <video src={value} controls playsInline preload="metadata" />
          <button type="button" className="dbju-btn-small" onClick={() => onChange(null)}>Зняти інше</button>
        </div>
      ) : (
        <button type="button" className="dbju-btn-small" disabled={busy} onClick={() => ref.current?.click()} style={{ alignSelf: "flex-start" }}>
          {busy ? "Завантаження…" : "🎥 Зняти або обрати відео"}
        </button>
      )}
      {hint && <span className="dbju-settings-hint" style={{ margin: 0 }}>{hint}</span>}
      <input ref={ref} type="file" accept="video/*" capture="environment" hidden onChange={(e) => pick(e.target.files)} />
      {error && <ErrorBox message={error} />}
    </div>
  );
};
