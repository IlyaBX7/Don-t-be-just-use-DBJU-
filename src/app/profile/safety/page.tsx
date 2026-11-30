"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeftIcon } from "../../../components/Icons";
import { Footer } from "../../../components/Footer/Footer";
import { useApp } from "../../../components/AppProvider";
import { LoginRequired, PageLoading, ErrorBox } from "../../../components/LoginRequired";
import { api } from "../../../lib/api";
import { POST_CARRIERS } from "../../../lib/pricing";
import { SAFE_DEAL_RULES, SAFETY_ROLE_LABELS, type SafetyProfile, type SafetyRole } from "../../../lib/safeDeal";
import type { CurrentUser } from "../../../types/user";

// Анкета безпеки «Безпечної угоди» (бізнес-план, Додаток В.1) і підписання Правил через Дія.Підпис

const EMPTY: SafetyProfile = {
  birthDate: "",
  city: "",
  carrier: "Нова пошта",
  branch: "",
  role: "BOTH",
  purpose: "",
  socials: "",
  consents: { deposit: false, video: false, personalData: false },
};

export default function SafetyPage() {
  const { user, loading, setUser } = useApp();
  const [form, setForm] = useState<SafetyProfile>(EMPTY);
  const [signedAt, setSignedAt] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [rulesRead, setRulesRead] = useState(false);
  const [step, setStep] = useState<"form" | "signing" | "done">("form");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    api<{ profile: SafetyProfile | null; signedAt: string | null }>("/api/user/safety")
      .then((r) => {
        if (r.profile) setForm(r.profile);
        setSignedAt(r.signedAt);
        setLoaded(true);
      })
      .catch((e) => setError(e.message));
  }, [user]);

  if (loading) return <PageLoading />;

  const set = <K extends keyof SafetyProfile>(k: K, v: SafetyProfile[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setConsent = (k: keyof SafetyProfile["consents"], v: boolean) => setForm((f) => ({ ...f, consents: { ...f.consents, [k]: v } }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStep("signing");
    try {
      await new Promise((r) => setTimeout(r, 1500)); // Дія.Підпис: підтвердження в застосунку Дія
      const r = await api<{ user: CurrentUser }>("/api/user/safety", { method: "POST", json: { profile: form, acceptRules: rulesRead } });
      setUser(r.user);
      setSignedAt(r.user.safetySignedAt);
      setStep("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не вдалося зберегти анкету");
      setStep("form");
    }
  };

  const canSubmit =
    rulesRead && form.consents.deposit && form.consents.video && form.consents.personalData && form.birthDate && form.city && form.branch;

  return (
    <>
      <div className="dbju-page-container" style={{ maxWidth: "760px" }}>
        <div style={{ marginBottom: "16px" }}>
          <Link href="/profile" style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "14px", fontWeight: 700, color: "var(--text-secondary)" }}>
            <ArrowLeftIcon size={16} /> <span>Профіль</span>
          </Link>
        </div>
        <h1 className="dbju-main-title" style={{ fontSize: "34px", marginBottom: "8px" }}>«Безпечна угода» поштою</h1>
        <p style={{ color: "var(--text-secondary)", marginTop: 0 }}>
          Оренда по всій Україні: ви домовляєтеся в чаті DBJU і відправляєте річ поштою, а безпеку забезпечують верифікація, анкета,
          Правила з електронним підписом і оплата лише через платформу. Анкету заповнюють один раз.
        </p>

        {!user ? (
          <LoginRequired title="Увійдіть, щоб заповнити анкету" text="Анкета потрібна для оренди та здачі речей поштою." />
        ) : !loaded ? (
          error ? <ErrorBox message={error} /> : <PageLoading />
        ) : !user.isVerified || !user.phone ? (
          <div className="dbju-demo-note">
            Спершу {!user.isVerified ? "підтвердьте особу через Дію або BankID" : ""}
            {!user.isVerified && !user.phone ? " і " : ""}
            {!user.phone ? "додайте номер телефону" : ""} — у{" "}
            <Link href="/profile/edit" style={{ fontWeight: 800 }}>Редагуванні профілю</Link>. ПІБ і дата народження підтверджуються через BankID
            або Дію, без фото документів.
          </div>
        ) : step === "done" ? null : (
          <form onSubmit={submit} className="dbju-settings-card" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            {signedAt && (
              <div className="dbju-ai-notice">
                ✅ Правила підписано {new Date(signedAt).toLocaleDateString("uk-UA", { timeZone: "Europe/Kyiv" })}. Змінивши анкету, ви підпишете її знову.
              </div>
            )}
            <div className="dbju-settings-grid">
              <label className="dbju-form-group">
                <span className="dbju-form-label">ПІБ (з верифікації)</span>
                <input className="dbju-form-input" value={user.name} disabled />
              </label>
              <label className="dbju-form-group">
                <span className="dbju-form-label">Дата народження *</span>
                <input type="date" className="dbju-form-input" value={form.birthDate} onChange={(e) => set("birthDate", e.target.value)} required />
              </label>
              <label className="dbju-form-group">
                <span className="dbju-form-label">Телефон</span>
                <input className="dbju-form-input" value={user.phone ?? ""} disabled />
              </label>
              <label className="dbju-form-group">
                <span className="dbju-form-label">Email</span>
                <input className="dbju-form-input" value={user.email} disabled />
              </label>
            </div>

            <h3 className="dbju-safety-h">Доставка</h3>
            <div className="dbju-settings-grid">
              <label className="dbju-form-group">
                <span className="dbju-form-label">Місто *</span>
                <input className="dbju-form-input" value={form.city} onChange={(e) => set("city", e.target.value)} maxLength={80} placeholder="Одеса" required />
              </label>
              <label className="dbju-form-group">
                <span className="dbju-form-label">Служба доставки *</span>
                <select className="dbju-form-input" value={form.carrier} onChange={(e) => set("carrier", e.target.value as SafetyProfile["carrier"])}>
                  {POST_CARRIERS.map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
              <label className="dbju-form-group" style={{ gridColumn: "1 / -1" }}>
                <span className="dbju-form-label">Відділення або поштомат *</span>
                <input className="dbju-form-input" value={form.branch} onChange={(e) => set("branch", e.target.value)} maxLength={120} placeholder="Відділення №12, вул. Дерибасівська, 5" required />
              </label>
            </div>

            <h3 className="dbju-safety-h">Участь</h3>
            <div className="dbju-settings-grid">
              <label className="dbju-form-group">
                <span className="dbju-form-label">Роль *</span>
                <select className="dbju-form-input" value={form.role} onChange={(e) => set("role", e.target.value as SafetyRole)}>
                  {(Object.keys(SAFETY_ROLE_LABELS) as SafetyRole[]).map((r) => <option key={r} value={r}>{SAFETY_ROLE_LABELS[r]}</option>)}
                </select>
              </label>
              <label className="dbju-form-group">
                <span className="dbju-form-label">Соцмережа (за бажанням)</span>
                <input className="dbju-form-input" value={form.socials} onChange={(e) => set("socials", e.target.value)} maxLength={200} placeholder="https://instagram.com/…" />
              </label>
              {form.role !== "OWNER" && (
                <label className="dbju-form-group" style={{ gridColumn: "1 / -1" }}>
                  <span className="dbju-form-label">Для чого зазвичай орендуєте (за бажанням)</span>
                  <input className="dbju-form-input" value={form.purpose} onChange={(e) => set("purpose", e.target.value)} maxLength={300} placeholder="Походи на вихідні, ремонт у квартирі" />
                </label>
              )}
            </div>
            {form.role !== "RENTER" && (
              <span className="dbju-settings-hint" style={{ margin: 0 }}>
                Для власника: фото, оціночну вартість і серійний номер речі вказуйте в кожному оголошенні — вони визначають депозит і оголошену цінність посилки.
              </span>
            )}

            <h3 className="dbju-safety-h">Згоди</h3>
            <label className="dbju-filter-check" style={{ alignItems: "flex-start" }}>
              <input type="checkbox" checked={form.consents.deposit} onChange={(e) => setConsent("deposit", e.target.checked)} />
              <span>Погоджуюсь, що оплата і депозит проходять лише через DBJU, а картка верифікується платіжним сервісом</span>
            </label>
            <label className="dbju-filter-check" style={{ alignItems: "flex-start" }}>
              <input type="checkbox" checked={form.consents.video} onChange={(e) => setConsent("video", e.target.checked)} />
              <span>Погоджуюсь знімати відео пакування (як власник) і розпакування (як орендар)</span>
            </label>
            <label className="dbju-filter-check" style={{ alignItems: "flex-start" }}>
              <input type="checkbox" checked={form.consents.personalData} onChange={(e) => setConsent("personalData", e.target.checked)} />
              <span>
                Погоджуюсь на обробку персональних даних (<Link href="/legal/privacy">Політика конфіденційності</Link>)
              </span>
            </label>

            <details className="dbju-act" open>
              <summary>Правила безпечної угоди DBJU</summary>
              <ol className="dbju-rules-list">
                {SAFE_DEAL_RULES.map((r) => <li key={r}>{r}</li>)}
              </ol>
            </details>
            <label className="dbju-filter-check" style={{ alignItems: "flex-start" }}>
              <input type="checkbox" checked={rulesRead} onChange={(e) => setRulesRead(e.target.checked)} />
              <span>Я ознайомився(лась) з Правилами безпечної угоди і підписую їх електронним підписом</span>
            </label>

            {error && <ErrorBox message={error} />}
            <button type="submit" className="dbju-btn-primary" disabled={!canSubmit || step === "signing"}>
              {step === "signing" ? "Підписуємо через Дія.Підпис…" : "Підписати через Дія.Підпис"}
            </button>
          </form>
        )}

        {step === "done" && (
          <div className="dbju-settings-card" style={{ textAlign: "center", display: "flex", flexDirection: "column", gap: "10px", alignItems: "center" }}>
            <div style={{ fontSize: "44px" }}>✅</div>
            <h2 style={{ fontSize: "22px", fontWeight: 900, margin: 0 }}>Правила підписано</h2>
            <p style={{ color: "var(--text-secondary)", margin: 0 }}>
              Тепер ви можете орендувати й здавати речі поштою. Посилки надходитимуть на: {form.carrier}, {form.city}, {form.branch}.
            </p>
            <Link href="/catalog" className="dbju-btn-primary" style={{ padding: "12px 22px" }}>До каталогу</Link>
          </div>
        )}
      </div>
      <Footer />
    </>
  );
}
