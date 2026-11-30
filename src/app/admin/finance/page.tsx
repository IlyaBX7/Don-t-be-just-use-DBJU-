"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AdminShell } from "../../../components/AdminShell";
import { useApp } from "../../../components/AppProvider";
import { PageLoading, ErrorBox } from "../../../components/LoginRequired";
import { api } from "../../../lib/api";
import { MONTHS_NOM } from "../../../lib/dates";
import {
  ACQUIRING_RATE,
  CARE_TIERS,
  CLEANING_COST_PER_ORDER,
  COURIER_COMMISSION_RATE,
  COURIER_FEE,
  COURIER_TRIP_COST,
  FIXED_COSTS_MONTHLY,
  POST_COMMISSION_RATE,
  POST_MIN_DAYS,
  SINGLE_TAX_RATE,
  breakEvenOrders,
  quote,
  unitEconomics,
} from "../../../lib/pricing";

interface MonthTotals {
  month: string;
  orders: number;
  ordersCourier: number;
  ordersPost: number;
  gmv: number;
  paidByRenters: number;
  ownerCommissions: number;
  delivery: number;
  care: number;
  revenue: number;
  ownerPayouts: number;
  acquiring: number;
  courier: number;
  cleaning: number;
  tax: number;
  margin: number;
  bonuses: number;
  insurancePayouts: number;
  fixedCosts: number;
  profit: number;
}

interface FinanceData {
  month: string;
  isCurrentMonth: boolean;
  totals: MonthTotals;
  previous: MonthTotals;
  trend: MonthTotals[];
  perOrder: { gmv: number; revenue: number; margin: number } | null;
  breakEven: { fixedCosts: number; ordersNeeded: number | null; basedOn: "actual" | "model"; marginPerOrder: number };
  pipeline: { orders: number; gmv: number; revenue: number };
  insuranceFund: { contributed: number; paidOut: number; balance: number };
}

const uah = (n: number) => `${n < 0 ? "−" : ""}${Math.abs(Math.round(n)).toLocaleString("uk-UA")} ₴`;
const num = (n: number) => Math.round(n).toLocaleString("uk-UA");
const pct = (r: number) => `${(r * 100).toLocaleString("uk-UA", { maximumFractionDigits: 1 })}%`;
const monthName = (m: string) => {
  const [y, mm] = m.split("-").map(Number);
  return `${MONTHS_NOM[mm - 1]} ${y}`;
};

function Delta({ now, before, goodWhenUp = true, money = true }: { now: number; before: number; goodWhenUp?: boolean; money?: boolean }) {
  const d = now - before;
  if (d === 0) return <span className="dbju-kpi-delta flat">без змін до мин. міс.</span>;
  const good = d > 0 === goodWhenUp;
  return (
    <span className={`dbju-kpi-delta ${good ? "good" : "bad"}`}>
      {d > 0 ? "▲" : "▼"} {money ? uah(Math.abs(d)) : num(Math.abs(d))} до мин. міс.
    </span>
  );
}

export default function FinancePage() {
  const { user, loading } = useApp();
  const now = new Date();
  const [month, setMonth] = useState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
  const [fixed, setFixed] = useState(String(FIXED_COSTS_MONTHLY));
  const [data, setData] = useState<FinanceData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || user.role !== "ADMIN") return;
    const t = setTimeout(() => {
      api<FinanceData>(`/api/admin/finance?month=${month}&fixed=${Number(fixed) || 0}`)
        .then((d) => {
          setData(d);
          setError(null);
        })
        .catch((err) => setError(err.message));
    }, 250);
    return () => clearTimeout(t);
  }, [user, month, fixed]);

  if (loading) return <PageLoading />;

  return (
    <AdminShell title="Фінанси платформи">
      <p style={{ color: "var(--text-secondary)", fontSize: "15px", margin: "0 0 16px" }}>
        Розрахунок за бізнес-планом DBJU: Київ — комісія {pct(COURIER_COMMISSION_RATE)} з власника + доставка {COURIER_FEE} ₴ + DBJU Care;
        «Безпечна угода» поштою — комісія {pct(POST_COMMISSION_RATE)}. Враховуються лише завершені оренди.
      </p>
      <div className="dbju-finance-controls">
        <label className="dbju-filter-label">
          Місяць
          <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="dbju-form-input" />
        </label>
        <label className="dbju-filter-label">
          Постійні витрати, ₴/міс
          <input type="number" min={0} step={1000} value={fixed} onChange={(e) => setFixed(e.target.value)} className="dbju-form-input" />
        </label>
      </div>

      {error && <ErrorBox message={error} />}
      {!data ? <PageLoading /> : <FinanceReport data={data} />}

      <DealCalculator />
    </AdminShell>
  );
}

function FinanceReport({ data }: { data: FinanceData }) {
  const t = data.totals;
  const p = data.previous;
  const be = data.breakEven;
  const progress = be.ordersNeeded ? Math.min(t.orders / be.ordersNeeded, 1) : 0;
  const reached = be.ordersNeeded !== null && t.orders >= be.ordersNeeded;
  const profitability = t.revenue > 0 ? t.profit / t.revenue : null;
  const per = (v: number) => (t.orders ? uah(v / t.orders) : "—");

  return (
    <>
      {/* Ключові показники */}
      <div className="dbju-kpi-row">
        <div className="dbju-kpi">
          <span className="dbju-kpi-label">Завершених оренд</span>
          <strong className="dbju-kpi-value">{num(t.orders)}</strong>
          <Delta now={t.orders} before={p.orders} money={false} />
        </div>
        <div className="dbju-kpi">
          <span className="dbju-kpi-label">Оборот оренд (GMV)</span>
          <strong className="dbju-kpi-value">{uah(t.gmv)}</strong>
          <Delta now={t.gmv} before={p.gmv} />
        </div>
        <div className="dbju-kpi">
          <span className="dbju-kpi-label">Дохід DBJU</span>
          <strong className="dbju-kpi-value">{uah(t.revenue)}</strong>
          <Delta now={t.revenue} before={p.revenue} />
        </div>
        <div className="dbju-kpi">
          <span className="dbju-kpi-label">Маржинальний дохід</span>
          <strong className="dbju-kpi-value">{uah(t.margin)}</strong>
          <Delta now={t.margin} before={p.margin} />
        </div>
        <div className="dbju-kpi">
          <span className="dbju-kpi-label">Прибуток</span>
          <strong className="dbju-kpi-value">{uah(t.profit)}</strong>
          <span className="dbju-kpi-delta flat">
            {profitability !== null ? `рентабельність ${pct(profitability)}` : "доходу ще немає"}
          </span>
        </div>
      </div>

      {/* Точка беззбитковості */}
      <section className="dbju-help-section dbju-finance-section">
        <h2>Точка беззбитковості · {monthName(data.month)}</h2>
        <p>
          Постійні витрати {uah(be.fixedCosts)} / маржа {uah(be.marginPerOrder)} з замовлення
          {be.basedOn === "model" ? " (за моделлю — фактичних замовлень ще немає)" : " (фактична середня за місяць)"}
          {" = "}
          <strong>{be.ordersNeeded !== null ? `${num(be.ordersNeeded)} замовлень на місяць` : "недосяжна: маржа ≤ 0"}</strong>
          {be.ordersNeeded !== null && ` (≈ ${num(be.ordersNeeded / 30)} на день)`}.
        </p>
        <div
          className="dbju-meter"
          role="meter"
          aria-valuemin={0}
          aria-valuemax={be.ordersNeeded ?? 0}
          aria-valuenow={t.orders}
          aria-label="Прогрес до точки беззбитковості"
        >
          <div className="dbju-meter-fill" style={{ width: `${progress * 100}%` }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", color: "var(--text-secondary)", marginTop: "6px", flexWrap: "wrap", gap: "6px" }}>
          <span>{num(t.orders)} з {be.ordersNeeded !== null ? num(be.ordersNeeded) : "—"} ({pct(progress)})</span>
          <span>
            {reached
              ? "✅ Беззбитковість досягнута"
              : be.ordersNeeded !== null
                ? `Ще ${num(be.ordersNeeded - t.orders)} замовлень до беззбитковості`
                : ""}
          </span>
        </div>
        {data.pipeline.orders > 0 && (
          <p className="dbju-settings-hint" style={{ marginTop: "10px" }}>
            В роботі ще {data.pipeline.orders} оплачених оренд на {uah(data.pipeline.gmv)} — потенційний дохід DBJU {uah(data.pipeline.revenue)} після їх завершення.
          </p>
        )}
      </section>

      {/* Юніт-економіка */}
      <section className="dbju-help-section dbju-finance-section">
        <h2>Дохід і змінні витрати</h2>
        <div className="dbju-table-wrap">
          <table className="dbju-finance-table">
            <thead>
              <tr><th>Стаття</th><th>Як рахується</th><th>За місяць</th><th>На 1 замовлення</th></tr>
            </thead>
            <tbody>
              <tr><td>Комісії з власників</td><td>{pct(COURIER_COMMISSION_RATE)} Київ ({num(t.ordersCourier)} замовл.) · {pct(POST_COMMISSION_RATE)} пошта ({num(t.ordersPost)})</td><td>{uah(t.ownerCommissions)}</td><td>{per(t.ownerCommissions)}</td></tr>
              <tr><td>Доставка й повернення кур&apos;єром</td><td>{COURIER_FEE} ₴ за замовлення в Києві</td><td>{uah(t.delivery)}</td><td>{per(t.delivery)}</td></tr>
              <tr><td>DBJU Care</td><td>{CARE_TIERS.map((c) => `${c.fee} ₴`).join(" / ")} за вартістю речі</td><td>{uah(t.care)}</td><td>{per(t.care)}</td></tr>
              <tr className="strong"><td>Дохід платформи</td><td>комісії + доставка + Care</td><td>{uah(t.revenue)}</td><td>{per(t.revenue)}</td></tr>
              <tr><td>Еквайринг</td><td>{pct(ACQUIRING_RATE)} від сплаченого орендарем</td><td>−{uah(t.acquiring)}</td><td>{t.orders ? `−${per(t.acquiring)}` : "—"}</td></tr>
              <tr><td>Пальне й знос авто кур&apos;єра</td><td>{COURIER_TRIP_COST} ₴ за замовлення в Києві</td><td>−{uah(t.courier)}</td><td>{t.orders ? `−${per(t.courier)}` : "—"}</td></tr>
              <tr><td>Чистка, чохли</td><td>{CLEANING_COST_PER_ORDER} ₴ за замовлення в Києві</td><td>−{uah(t.cleaning)}</td><td>{t.orders ? `−${per(t.cleaning)}` : "—"}</td></tr>
              <tr><td>Єдиний податок (ФОП 3 гр.)</td><td>{pct(SINGLE_TAX_RATE)} від доходу</td><td>−{uah(t.tax)}</td><td>{t.orders ? `−${per(t.tax)}` : "—"}</td></tr>
              <tr className="strong"><td>Маржинальний дохід</td><td></td><td>{uah(t.margin)}</td><td>{per(t.margin)}</td></tr>
              <tr><td>Бонуси реферальної програми</td><td>маркетинг, оплачено бонусами</td><td>−{uah(t.bonuses)}</td><td>{t.orders ? `−${per(t.bonuses)}` : "—"}</td></tr>
              <tr><td>Компенсації за пошкодження (DBJU Care)</td><td>рішення у суперечках</td><td>−{uah(t.insurancePayouts)}</td><td></td></tr>
              <tr><td>Постійні витрати</td><td>за місяць</td><td>−{uah(t.fixedCosts)}</td><td></td></tr>
              <tr className="strong"><td>Прибуток</td><td></td><td>{uah(t.profit)}</td><td></td></tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Рух грошей */}
      <section className="dbju-help-section dbju-finance-section">
        <h2>Рух грошей</h2>
        <div className="dbju-table-wrap">
          <table className="dbju-finance-table">
            <tbody>
              <tr className="strong"><td>Сплатили орендарі на сайті</td><td>{uah(t.paidByRenters)}</td></tr>
              <tr><td>· з них оренда (GMV)</td><td>{uah(t.gmv)}</td></tr>
              <tr><td>· з них доставка кур&apos;єром</td><td>{uah(t.delivery)}</td></tr>
              <tr><td>· з них DBJU Care</td><td>{uah(t.care)}</td></tr>
              <tr className="strong"><td>Нараховано власникам (70% / 85% від оренди)</td><td>{uah(t.ownerPayouts)}</td></tr>
              <tr className="strong"><td>Залишилось платформі</td><td>{uah(t.revenue)}</td></tr>
              <tr><td>Компенсації з резерву DBJU Care цього місяця</td><td>{uah(t.insurancePayouts)}</td></tr>
              <tr><td>Резерв DBJU Care за весь час: продано / виплачено</td><td>{uah(data.insuranceFund.contributed)} / {uah(data.insuranceFund.paidOut)}</td></tr>
              <tr className="strong"><td>Залишок резерву DBJU Care</td><td>{uah(data.insuranceFund.balance)}</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Динаміка */}
      <section className="dbju-help-section dbju-finance-section">
        <h2>Останні 6 місяців</h2>
        <div className="dbju-table-wrap">
          <table className="dbju-finance-table">
            <thead>
              <tr><th>Місяць</th><th>Замовлень</th><th>GMV</th><th>Дохід DBJU</th><th>Маржинальний дохід</th><th>Прибуток</th></tr>
            </thead>
            <tbody>
              {data.trend.map((m) => (
                <tr key={m.month} className={m.month === data.month ? "strong" : ""}>
                  <td>{monthName(m.month)}</td>
                  <td>{num(m.orders)}</td>
                  <td>{uah(m.gmv)}</td>
                  <td>{uah(m.revenue)}</td>
                  <td>{uah(m.margin)}</td>
                  <td>{uah(m.profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

// Калькулятор однієї угоди за тарифами бізнес-плану
function DealCalculator() {
  const [price, setPrice] = useState("200");
  const [days, setDays] = useState("3");
  const [method, setMethod] = useState<"COURIER" | "POST">("COURIER");
  const [care, setCare] = useState(true);
  const [value, setValue] = useState("2000");

  const r = useMemo(() => {
    const pd = Math.max(0, Math.round(Number(price) || 0));
    const minDays = method === "POST" ? POST_MIN_DAYS : 1;
    const d = Math.min(30, Math.max(minDays, Math.round(Number(days) || 1)));
    const q = quote({ pricePerDay: pd }, d, method, { care, itemValue: Math.max(0, Number(value) || 0) });
    const u = unitEconomics(q.platformRevenue, q.totalAmount, method);
    return { q, u, d, be: breakEvenOrders(FIXED_COSTS_MONTHLY, u.margin) };
  }, [price, days, method, care, value]);

  return (
    <section className="dbju-help-section dbju-finance-section" style={{ marginTop: "16px" }}>
      <h2>Калькулятор угоди</h2>
      <p className="dbju-settings-hint">За замовчуванням — середній чек з бізнес-плану: 600 ₴ оренди, кур&apos;єр по Києву, DBJU Care.</p>
      <div className="dbju-finance-controls">
        <label className="dbju-filter-label">Ціна за добу, ₴<input type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} className="dbju-form-input" /></label>
        <label className="dbju-filter-label">Діб<input type="number" min={1} max={30} value={days} onChange={(e) => setDays(e.target.value)} className="dbju-form-input" /></label>
        <label className="dbju-filter-label">
          Доставка
          <select value={method} onChange={(e) => setMethod(e.target.value as "COURIER" | "POST")} className="dbju-form-input">
            <option value="COURIER">Київ, кур&apos;єр ({COURIER_FEE} ₴)</option>
            <option value="POST">Україна, «Безпечна угода»</option>
          </select>
        </label>
        <label className="dbju-filter-label">Вартість речі, ₴<input type="number" min={0} value={value} onChange={(e) => setValue(e.target.value)} className="dbju-form-input" /></label>
        <label className="dbju-filter-check"><input type="checkbox" checked={care} onChange={(e) => setCare(e.target.checked)} /> DBJU Care</label>
      </div>
      <div className="dbju-calc-grid">
        <table className="dbju-finance-table">
          <caption>Хто скільки сплачує і отримує ({r.d} діб)</caption>
          <tbody>
            <tr><td>Оренда (GMV)</td><td>{uah(r.q.rentAmount)}</td></tr>
            {method === "COURIER" && <tr><td>Доставка й повернення кур&apos;єром</td><td>+{uah(r.q.deliveryCost)}</td></tr>}
            {care && <tr><td>DBJU Care</td><td>+{uah(r.q.careFee)}</td></tr>}
            <tr className="strong"><td>Сплачує орендар на сайті</td><td>{uah(r.q.totalAmount)}</td></tr>
            {method === "POST" && <tr><td>Пересилка (оплачує орендар перевізнику)</td><td>за тарифом</td></tr>}
            <tr><td>Комісія DBJU з власника ({pct(method === "POST" ? POST_COMMISSION_RATE : COURIER_COMMISSION_RATE)})</td><td>−{uah(r.q.ownerCommission)}</td></tr>
            <tr className="strong"><td>Отримує власник</td><td>{uah(r.q.ownerPayout)}</td></tr>
            <tr className="strong"><td>Дохід DBJU</td><td>{uah(r.q.platformRevenue)}</td></tr>
          </tbody>
        </table>
        <table className="dbju-finance-table">
          <caption>Юніт-економіка для DBJU</caption>
          <tbody>
            <tr><td>Дохід платформи</td><td>{uah(r.u.revenue)}</td></tr>
            <tr><td>Еквайринг ({pct(ACQUIRING_RATE)} від {uah(r.q.totalAmount)})</td><td>−{uah(r.u.acquiring)}</td></tr>
            {method === "COURIER" && <tr><td>Пальне й знос авто кур&apos;єра</td><td>−{uah(r.u.courier)}</td></tr>}
            {method === "COURIER" && <tr><td>Чистка, чохли</td><td>−{uah(r.u.cleaning)}</td></tr>}
            <tr><td>Єдиний податок ({pct(SINGLE_TAX_RATE)})</td><td>−{uah(r.u.tax)}</td></tr>
            <tr className="strong"><td>Маржинальний дохід</td><td>{uah(r.u.margin)}</td></tr>
            <tr><td>Беззбитковість при {uah(FIXED_COSTS_MONTHLY)}/міс</td><td>{r.be !== null ? `${num(r.be)} замовл.` : "недосяжна"}</td></tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
