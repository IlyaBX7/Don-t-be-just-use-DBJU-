"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useApp } from "../../components/AppProvider";
import { EmptyState, ErrorBox, LoginRequired, PageLoading } from "../../components/LoginRequired";
import { PhotoPicker, PhotoStrip } from "../../components/PhotoPicker";
import { VideoPicker } from "../../components/VideoPicker";
import { ProductThumb } from "../../components/ProductThumb";
import { api } from "../../lib/api";
import { formatDay } from "../../lib/dates";
import type { CourierStage, CourierTask } from "../../types/courier";

// Кабінет кур'єра DBJU: забір у власника, огляд DBJU Check, доставка, забір після оренди і повернення власнику

const STAGE: Record<CourierStage, { label: string; hint: string; tone: "todo" | "wait" | "go" }> = {
  COLLECT_FROM_OWNER: { label: "Забрати у власника", hint: "Огляньте річ, сфотографуйте з усіх боків, зробіть базову чистку й складіть акт", tone: "todo" },
  AWAIT_OWNER_SIGN: { label: "Чекаємо підпис власника", hint: "Власник підписує акт передачі у своєму кабінеті", tone: "wait" },
  DELIVER_TO_RENTER: { label: "Доставити орендарю", hint: "Орендар перевіряє річ за актом і підписує отримання", tone: "go" },
  COLLECT_FROM_RENTER: { label: "Забрати в орендаря", hint: "Огляньте річ і порівняйте з фото при видачі; нові пошкодження зафіксуйте в акті", tone: "todo" },
  AWAIT_RENTER_SIGN: { label: "Чекаємо підпис орендаря", hint: "Орендар підписує акт повернення", tone: "wait" },
  RETURN_TO_OWNER: { label: "Повернути власнику", hint: "Власник перевіряє річ і підписує акт повернення", tone: "go" },
};

export default function CourierPage() {
  const { user, loading } = useApp();
  const [tasks, setTasks] = useState<CourierTask[] | null>(null);
  const [today, setToday] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [actFor, setActFor] = useState<CourierTask | null>(null);

  const allowed = user?.role === "COURIER" || user?.role === "ADMIN";
  const load = useCallback(async () => {
    try {
      const r = await api<{ today: string; tasks: CourierTask[] }>("/api/courier/tasks");
      setTasks(r.tasks);
      setToday(r.today);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Помилка");
    }
  }, []);

  useEffect(() => {
    if (!allowed) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- завантаження даних з API
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [allowed, load]);

  if (loading) return <PageLoading />;
  if (!user) return <LoginRequired title="Кабінет кур'єра" text="Увійдіть в акаунт кур'єра DBJU" />;
  if (!allowed) {
    return (
      <div className="dbju-page-container">
        <EmptyState icon="🚚" title="Лише для кур'єрів DBJU" text="Доступ надає адміністратор." />
      </div>
    );
  }

  return (
    <div className="dbju-page-container" style={{ maxWidth: "900px" }}>
      <h1 className="dbju-page-title">Кабінет кур&apos;єра</h1>
      <p style={{ color: "var(--text-secondary)", marginTop: "-6px" }}>
        Стандарт DBJU Check: огляд і фото речі з усіх боків при кожній передачі, базова чистка, перевезення в чохлі DBJU.
      </p>
      {error && <ErrorBox message={error} />}
      {!tasks ? (
        <PageLoading />
      ) : tasks.length === 0 ? (
        <EmptyState icon="✅" title="Завдань немає" text="Нові замовлення з'являться тут і в сповіщеннях." />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {tasks.map((t) => (
            <TaskCard key={`${t.bookingId}-${t.stage}`} task={t} today={today} onAct={() => setActFor(t)} />
          ))}
        </div>
      )}
      {actFor && (
        <ActForm
          task={actFor}
          onClose={() => setActFor(null)}
          onDone={() => {
            setActFor(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function Party({ role, p }: { role: string; p: CourierTask["owner"] }) {
  return (
    <div className="dbju-courier-party">
      <span className="dbju-form-label" style={{ margin: 0 }}>{role}</span>
      <strong>{p.name}</strong>
      {p.phone && <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}>{p.phone}</a>}
      <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.address)}`} target="_blank" rel="noreferrer">
        📍 {p.address}
      </a>
    </div>
  );
}

function TaskCard({ task: t, today, onAct }: { task: CourierTask; today: string; onAct: () => void }) {
  const s = STAGE[t.stage];
  const collect = t.stage === "COLLECT_FROM_OWNER" || t.stage === "COLLECT_FROM_RENTER";
  const toRenter = t.stage === "COLLECT_FROM_OWNER" || t.stage === "AWAIT_OWNER_SIGN" || t.stage === "DELIVER_TO_RENTER";
  return (
    <div className={`dbju-courier-task ${s.tone}`}>
      <div className="dbju-active-item-header">
        <div className="dbju-active-item-icon" style={{ position: "relative", overflow: "hidden" }}>
          <ProductThumb image={t.product.image} categoryKey="repair" iconSize={28} />
        </div>
        <div>
          <h2 className="dbju-active-item-title" style={{ fontSize: "17px" }}>{t.product.name}</h2>
          <div className="dbju-active-item-sub">
            {t.code} · {t.date === today ? "сьогодні" : formatDay(t.date)} · вартість {t.product.itemValue.toLocaleString("uk-UA")} ₴
            {t.care && " · DBJU Care"}
          </div>
        </div>
        <span className={`dbju-status-pill ${s.tone === "todo" ? "paid" : s.tone === "go" ? "picked" : "returned"}`} style={{ marginLeft: "auto" }}>
          {s.label}
        </span>
      </div>
      <p className="dbju-handover-text">{s.hint}</p>
      <div className="dbju-courier-route">
        <Party role={toRenter ? "Звідки — власник" : "Звідки — орендар"} p={toRenter ? t.owner : t.renter} />
        <span aria-hidden style={{ fontSize: "20px" }}>→</span>
        <Party role={toRenter ? "Куди — орендар" : "Куди — власник"} p={toRenter ? t.renter : t.owner} />
      </div>
      {t.product.includedKit.length > 0 && (
        <span style={{ fontSize: "13px" }}>Комплектація: {t.product.includedKit.join(", ")}</span>
      )}
      {t.outbound && t.stage !== "COLLECT_FROM_OWNER" && <PhotoStrip title="Фото при видачі (акт передачі)" photos={t.outbound.photos} />}
      {collect && (
        <button type="button" className="dbju-btn-primary" style={{ alignSelf: "flex-start", padding: "10px 18px" }} onClick={onAct}>
          Скласти акт огляду
        </button>
      )}
    </div>
  );
}

function ActForm({ task: t, onClose, onDone }: { task: CourierTask; onClose: () => void; onDone: () => void }) {
  const kind = t.stage === "COLLECT_FROM_OWNER" ? "OUTBOUND" : "RETURN";
  const [photos, setPhotos] = useState<string[]>([]);
  const [video, setVideo] = useState<string | null>(null);
  const [checklist, setChecklist] = useState({ complete: true, works: true, clean: true });
  const [damageFound, setDamageFound] = useState(false);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toggle = (k: keyof typeof checklist) => setChecklist((c) => ({ ...c, [k]: !c[k] }));

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/api/courier/acts", { method: "POST", json: { bookingId: t.bookingId, kind, photos, video, checklist, notes, damageFound } });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Помилка");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dbju-booking-modal-overlay" onClick={onClose}>
      <div className="dbju-booking-modal" style={{ maxWidth: "560px" }} onClick={(e) => e.stopPropagation()}>
        <h3 style={{ fontSize: "20px", fontWeight: 900 }}>Акт DBJU Check · {kind === "OUTBOUND" ? "забір у власника" : "забір в орендаря"}</h3>
        <span style={{ fontSize: "14px", color: "var(--text-secondary)" }}>{t.product.name} · {t.code}</span>
        {kind === "RETURN" && t.outbound && (
          <>
            <PhotoStrip title="Порівняйте з фото при видачі" photos={t.outbound.photos} />
            {t.outbound.notes && <span style={{ fontSize: "13px" }}>Примітки при видачі: {t.outbound.notes}</span>}
          </>
        )}
        <PhotoPicker value={photos} onChange={setPhotos} max={8} kind="report" label="Фото з усіх боків (2–8)" />
        <VideoPicker value={video} onChange={setVideo} label="Відео огляду (за бажанням)" />
        <div className="dbju-act-checks editable">
          <label><input type="checkbox" checked={checklist.complete} onChange={() => toggle("complete")} /> Комплектність повна</label>
          <label><input type="checkbox" checked={checklist.works} onChange={() => toggle("works")} /> Справна</label>
          <label><input type="checkbox" checked={checklist.clean} onChange={() => toggle("clean")} /> Базову чистку зроблено</label>
        </div>
        {kind === "RETURN" && (
          <label className="dbju-filter-check">
            <input type="checkbox" checked={damageFound} onChange={(e) => setDamageFound(e.target.checked)} /> Є нове пошкодження порівняно з видачею
          </label>
        )}
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          maxLength={1000}
          placeholder={damageFound ? "Опишіть пошкодження: що, де, наскільки серйозне" : "Примітки: подряпини, сліди використання, серійний номер"}
          className="dbju-form-input"
          style={{ resize: "vertical", fontFamily: "inherit" }}
        />
        {error && <ErrorBox message={error} />}
        <button type="button" className="dbju-btn-primary" disabled={busy || photos.length < 2 || (damageFound && notes.trim().length < 5)} onClick={submit}>
          {busy ? "Зберігаємо…" : "Зберегти акт і передати на підпис"}
        </button>
      </div>
    </div>
  );
}
