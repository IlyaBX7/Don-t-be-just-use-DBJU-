"use client";

import React, { useState } from "react";
import Link from "next/link";
import { api } from "../lib/api";
import { addDays, formatDateTime, formatDay } from "../lib/dates";
import { POST_CARRIERS } from "../lib/pricing";
import type { Booking, BookingAct } from "../types/booking";
import { useApp } from "./AppProvider";
import { ErrorBox } from "./LoginRequired";
import { PhotoPicker, PhotoStrip } from "./PhotoPicker";
import { VideoPicker } from "./VideoPicker";

// Передача речі за стандартом DBJU Check:
//   Київ — кур'єр DBJU оглядає річ і складає акт, сторони підписують його по черзі;
//   «Безпечна угода» — відправник знімає відео пакування й вказує ТТН, отримувач підтверджує відео розпакування.

type Viewer = "renter" | "owner";

interface Props {
  booking: Booking;
  viewer: Viewer;
  onUpdate: (b: Booking) => void;
}

export const HandoverPanel = ({ booking: b, viewer, onUpdate }: Props) => {
  const { user } = useApp();
  const [modal, setModal] = useState<null | { type: "sign"; act: BookingAct } | { type: "ship"; kind: "OUTBOUND" | "RETURN" }>(null);

  if (b.deliveryMethod === "PICKUP") return null;
  const post = b.deliveryMethod === "POST";
  const outbound = b.acts.find((a) => a.kind === "OUTBOUND") ?? null;
  const back = b.acts.find((a) => a.kind === "RETURN") ?? null;
  const isOwner = viewer === "owner";

  // Що відбувається зараз і що треба зробити цьому користувачу
  let text = "";
  let action: React.ReactNode = null;
  const btn = (label: string, onClick: () => void) => (
    <button type="button" className="dbju-btn-primary" style={{ alignSelf: "flex-start", padding: "10px 18px" }} onClick={onClick}>
      {label}
    </button>
  );

  if (b.status === "PAID") {
    if (!post) {
      if (!outbound) {
        text = isOwner
          ? `Кур'єр DBJU приїде по річ ${formatDay(b.startDate)}: огляне, сфотографує й почистить її. Підготуйте річ і комплектацію — після огляду ви підпишете акт передачі.`
          : `Кур'єр DBJU забере річ у власника ${formatDay(b.startDate)}, огляне й почистить її та привезе вам. Перед отриманням ви побачите фото огляду й підпишете акт.`;
      } else if (!outbound.senderSignedAt) {
        text = isOwner ? "Кур'єр оглянув річ і склав акт DBJU Check. Перевірте фото й підпишіть акт передачі." : "Кур'єр оглядає річ у власника.";
        if (isOwner) action = btn("Перевірити й підписати акт", () => setModal({ type: "sign", act: outbound }));
      } else {
        text = isOwner
          ? "Ви підписали акт. Кур'єр везе річ орендарю."
          : "Кур'єр везе річ. Порівняйте її з фото в акті й підпишіть акт отримання — з цього моменту починається оренда.";
        if (!isOwner) action = btn("Перевірити й підписати акт", () => setModal({ type: "sign", act: outbound }));
      }
    } else if (!outbound) {
      if (isOwner) {
        if (!user?.safetySignedAt) {
          text = "Щоб відправити річ поштою, заповніть анкету безпеки й підпишіть Правила безпечної угоди.";
          action = <Link href="/profile/safety" className="dbju-btn-primary" style={{ alignSelf: "flex-start", padding: "10px 18px" }}>Заповнити анкету</Link>;
        } else {
          text = `Відправте річ протягом 24 годин на ${b.deliveryAddress}. Оголошена цінність посилки — ${b.product.itemValue.toLocaleString("uk-UA")} ₴. Пересилку оплачує орендар при отриманні.`;
          action = btn("Відправити річ", () => setModal({ type: "ship", kind: "OUTBOUND" }));
        }
      } else {
        text = `Власник відправить річ протягом 24 годин на ${b.deliveryAddress}. Ви отримаєте ТТН у сповіщеннях.`;
      }
    } else {
      text = isOwner
        ? `Відправлено, ТТН ${outbound.trackingNumber}. Чекаємо, поки орендар отримає посилку й підтвердить стан.`
        : `Річ відправлено, ТТН ${outbound.trackingNumber}. Отримуючи посилку, зніміть відео розпакування і підтвердьте отримання — без відео претензії щодо стану не приймаються.`;
      if (!isOwner) action = btn("Я отримав посилку", () => setModal({ type: "sign", act: outbound }));
    }
  } else if (b.status === "PICKED_UP") {
    if (!post) {
      if (!back) {
        text = isOwner
          ? `Кур'єр DBJU забере річ в орендаря ${formatDay(b.endDate)}, огляне й порівняє з першими фото та привезе вам.`
          : `Кур'єр DBJU забере річ ${formatDay(b.endDate)}. Він огляне її й порівняє з фото при видачі.`;
      } else if (!back.senderSignedAt) {
        text = isOwner ? "Кур'єр оглядає річ в орендаря." : "Кур'єр оглянув річ і склав акт повернення. Перевірте й підпишіть.";
        if (!isOwner) action = btn("Перевірити й підписати акт", () => setModal({ type: "sign", act: back }));
      } else {
        text = isOwner
          ? "Кур'єр везе річ вам. Перевірте її й підпишіть акт повернення."
          : "Ви підписали акт повернення. Кур'єр везе річ власнику.";
        if (isOwner) action = btn("Перевірити й підписати акт", () => setModal({ type: "sign", act: back }));
      }
    } else if (!back) {
      const deadline = formatDay(addDays(b.endDate, 1));
      text = isOwner
        ? `Орендар відправить річ назад не пізніше ${deadline}.`
        : `Відправте річ назад не пізніше ${deadline}${b.returnAddress ? ` на ${b.returnAddress}` : ""}: зніміть відео пакування й вкажіть ТТН. Оголошена цінність — ${b.product.itemValue.toLocaleString("uk-UA")} ₴, пересилку оплачуєте ви.`;
      if (!isOwner) action = btn("Відправити річ назад", () => setModal({ type: "ship", kind: "RETURN" }));
    } else {
      text = isOwner
        ? `Річ відправлено назад, ТТН ${back.trackingNumber}. Отримавши посилку, перевірте стан і підтвердьте.`
        : `Відправлено, ТТН ${back.trackingNumber}. Чекаємо, поки власник отримає посилку.`;
      if (isOwner) action = btn("Я отримав річ", () => setModal({ type: "sign", act: back }));
    }
  }

  return (
    <div className="dbju-handover">
      <div className="dbju-handover-head">
        <strong>{post ? "«Безпечна угода» поштою" : "Кур'єр DBJU · огляд DBJU Check"}</strong>
        {b.deliveryAddress && (
          <span>
            {post ? "Посилка — " : isOwner ? "Орендарю — " : "Доставка — "}
            {b.deliveryAddress}
          </span>
        )}
      </div>
      {text && <p className="dbju-handover-text">{text}</p>}
      {action}
      {outbound && <ActView act={outbound} post={post} />}
      {back && <ActView act={back} post={post} />}

      {modal?.type === "sign" && (
        <SignModal booking={b} act={modal.act} viewer={viewer} post={post} onClose={() => setModal(null)} onDone={(nb) => { onUpdate(nb); setModal(null); }} />
      )}
      {modal?.type === "ship" && (
        <ShipModal booking={b} kind={modal.kind} onClose={() => setModal(null)} onDone={(nb) => { onUpdate(nb); setModal(null); }} />
      )}
    </div>
  );
};

/* ---------- Акт ---------- */

function ActView({ act, post }: { act: BookingAct; post: boolean }) {
  const title = act.kind === "OUTBOUND" ? "передачі орендарю" : "повернення власнику";
  return (
    <details className="dbju-act" open={!act.receiverSignedAt}>
      <summary>
        Акт DBJU Check — {title}
        {act.damageFound && <span className="dbju-act-damage">зафіксовано пошкодження</span>}
      </summary>
      <div className="dbju-act-body">
        <span className="dbju-act-meta">
          {act.byCourier ? `Огляд провів кур'єр DBJU (${act.createdByName})` : `Склав відправник: ${act.createdByName}`} · {formatDateTime(act.createdAt)}
          {act.trackingNumber && ` · ТТН ${act.trackingNumber}`}
        </span>
        <div className="dbju-act-checks">
          <span className={act.checklist.complete ? "ok" : ""}>{act.checklist.complete ? "✓" : "—"} Комплектність повна</span>
          <span className={act.checklist.works ? "ok" : ""}>{act.checklist.works ? "✓" : "—"} Справна</span>
          <span className={act.checklist.clean ? "ok" : ""}>{act.checklist.clean ? "✓" : "—"} {act.byCourier ? "Почищено" : "Чиста"}</span>
        </div>
        {act.notes && <span style={{ whiteSpace: "pre-line" }}>{act.notes}</span>}
        <PhotoStrip title="Фото стану" photos={act.photos} />
        {act.video && <VideoLink url={act.video} label={post ? "Відео пакування" : "Відео огляду"} />}
        {act.receiverVideo && <VideoLink url={act.receiverVideo} label="Відео розпакування" />}
        <span className="dbju-act-meta">
          Підпис того, хто передає: {act.senderSignedAt ? `✅ ${formatDateTime(act.senderSignedAt)}` : "очікується"} · отримувача:{" "}
          {act.receiverSignedAt ? `✅ ${formatDateTime(act.receiverSignedAt)}` : "очікується"}
        </span>
      </div>
    </details>
  );
}

function VideoLink({ url, label }: { url: string; label: string }) {
  return (
    <div className="dbju-video-preview">
      <span className="dbju-form-label" style={{ margin: 0 }}>{label}</span>
      <video src={url} controls playsInline preload="metadata" />
    </div>
  );
}

/* ---------- Підписання акта ---------- */

function SignModal({
  booking: b,
  act,
  viewer,
  post,
  onClose,
  onDone,
}: {
  booking: Booking;
  act: BookingAct;
  viewer: Viewer;
  post: boolean;
  onClose: () => void;
  onDone: (b: Booking) => void;
}) {
  const receiving = (act.kind === "OUTBOUND") === (viewer === "renter");
  const needVideo = post && act.kind === "OUTBOUND"; // орендар підтверджує отримання посилки відео розпакування
  const [agree, setAgree] = useState(false);
  const [video, setVideo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [signing, setSigning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sign = async () => {
    setBusy(true);
    setError(null);
    setSigning(true);
    try {
      await new Promise((r) => setTimeout(r, 1200)); // Дія.Підпис: підтвердження в застосунку
      onDone(await api<Booking>(`/api/bookings/${b.id}`, { method: "PATCH", json: { action: "sign", kind: act.kind, video } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не вдалося підписати акт");
    } finally {
      setBusy(false);
      setSigning(false);
    }
  };

  const title = post
    ? receiving
      ? "Підтвердження отримання посилки"
      : "Акт відправлення"
    : receiving
      ? "Акт отримання речі"
      : "Акт передачі кур'єру";

  return (
    <div className="dbju-booking-modal-overlay" onClick={onClose}>
      <div className="dbju-booking-modal" style={{ maxWidth: "520px" }} onClick={(e) => e.stopPropagation()}>
        <h3 style={{ fontSize: "20px", fontWeight: 900 }}>{title}</h3>
        <p style={{ fontSize: "14px", color: "var(--text-secondary)", margin: 0 }}>
          «{b.product.name}». {receiving
            ? "Порівняйте річ з фото й описом в акті. Підписуючи, ви підтверджуєте, що отримали річ саме в такому стані."
            : "Підписуючи, ви підтверджуєте, що передаєте річ у стані, зафіксованому в акті."}
        </p>
        <ActView act={act} post={post} />
        {needVideo && (
          <VideoPicker
            value={video}
            onChange={setVideo}
            label="Відео розпакування *"
            hint="Знімайте одним кадром від закритої посилки до огляду речі з усіх боків. Без відео претензії щодо стану не приймаються."
          />
        )}
        {post && !needVideo && receiving && (
          <VideoPicker value={video} onChange={setVideo} label="Відео розпакування (рекомендуємо)" />
        )}
        <label className="dbju-filter-check" style={{ alignItems: "flex-start" }}>
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>Я перевірив(ла) річ: стан і комплектність відповідають акту</span>
        </label>
        {error && <ErrorBox message={error} />}
        <button type="button" className="dbju-btn-primary" disabled={busy || !agree || (needVideo && !video)} onClick={sign}>
          {signing ? "Підписуємо через Дія.Підпис…" : "Підписати акт · Дія.Підпис"}
        </button>
        {receiving && (
          <span className="dbju-settings-hint" style={{ margin: 0 }}>
            Є невідповідність? Не підписуйте — напишіть у чат бронювання{post ? " протягом 24 годин" : " або кур'єру"} з фото чи відео.
          </span>
        )}
      </div>
    </div>
  );
}

/* ---------- Відправлення поштою ---------- */

function ShipModal({
  booking: b,
  kind,
  onClose,
  onDone,
}: {
  booking: Booking;
  kind: "OUTBOUND" | "RETURN";
  onClose: () => void;
  onDone: (b: Booking) => void;
}) {
  const [video, setVideo] = useState<string | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [tracking, setTracking] = useState("");
  const [checklist, setChecklist] = useState({ complete: true, works: true, clean: true });
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      onDone(
        await api<Booking>(`/api/bookings/${b.id}`, {
          method: "PATCH",
          json: { action: "ship", kind, video, photos, tracking, checklist, notes },
        })
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не вдалося зберегти відправлення");
    } finally {
      setBusy(false);
    }
  };

  const toggle = (k: keyof typeof checklist) => setChecklist((c) => ({ ...c, [k]: !c[k] }));

  return (
    <div className="dbju-booking-modal-overlay" onClick={onClose}>
      <div className="dbju-booking-modal" style={{ maxWidth: "520px" }} onClick={(e) => e.stopPropagation()}>
        <h3 style={{ fontSize: "20px", fontWeight: 900 }}>{kind === "OUTBOUND" ? "Відправлення речі" : "Повернення поштою"}</h3>
        <ol className="dbju-ship-steps">
          <li>Зніміть відео пакування: стан речі з усіх боків, серійний номер (якщо є), комплектність і як ви закриваєте посилку.</li>
          <li>
            Відправте посилку {kind === "OUTBOUND" ? `на ${b.deliveryAddress}` : b.returnAddress ? `власнику на ${b.returnAddress}` : "власнику (адресу уточніть у чаті)"} з оголошеною цінністю{" "}
            <strong>{b.product.itemValue.toLocaleString("uk-UA")} ₴</strong>. {POST_CARRIERS.join(", ")} — на вибір.
          </li>
          <li>Вкажіть номер ТТН — отримувач побачить його в сповіщеннях.</li>
        </ol>
        <VideoPicker value={video} onChange={setVideo} label="Відео пакування *" />
        <PhotoPicker value={photos} onChange={setPhotos} max={6} kind="report" label="Фото речі (за бажанням)" />
        <div className="dbju-act-checks editable">
          <label><input type="checkbox" checked={checklist.complete} onChange={() => toggle("complete")} /> Комплектність повна</label>
          <label><input type="checkbox" checked={checklist.works} onChange={() => toggle("works")} /> Справна</label>
          <label><input type="checkbox" checked={checklist.clean} onChange={() => toggle("clean")} /> Чиста</label>
        </div>
        <input
          type="text"
          value={tracking}
          onChange={(e) => setTracking(e.target.value)}
          placeholder="Номер ТТН, напр. 20450000000000"
          maxLength={40}
          className="dbju-form-input"
        />
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          maxLength={1000}
          placeholder="Примітки (необов'язково): подряпини, особливості"
          className="dbju-form-input"
          style={{ resize: "vertical", fontFamily: "inherit" }}
        />
        {error && <ErrorBox message={error} />}
        <button type="button" className="dbju-btn-primary" disabled={busy || !video || tracking.trim().length < 8} onClick={send}>
          {busy ? "Зберігаємо…" : "Річ відправлено"}
        </button>
      </div>
    </div>
  );
}
