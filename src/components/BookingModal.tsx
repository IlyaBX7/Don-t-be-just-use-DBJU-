"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Product } from "../types/product";
import { api } from "../lib/api";
import { addDays, daysInclusive, formatRange, MONTHS_NOM, parseISODate } from "../lib/dates";
import Link from "next/link";
import { CARE_TIERS, COURIER_CITY, COURIER_FEE, POST_MIN_DAYS, pluralDays, quote } from "../lib/pricing";
import type { SafetyProfile } from "../lib/safeDeal";
import { useApp } from "./AppProvider";
import { ErrorBox } from "./LoginRequired";
import { isRentedNow, rentalLongLabel, rentalShortLabel } from "../lib/rentalStatus";
import {
  ArrowLeftIcon,
  ScooterIcon,
  ShieldCheckIcon,
  CheckIcon
} from "./Icons";

interface BookingModalProps {
  product: Product;
  onClose: () => void;
  initialDays?: number;
}

interface Range {
  start: string;
  end: string;
}

const MAX_AHEAD_DAYS = 90;
const MAX_DAYS = 30;

function isBooked(day: string, booked: Range[]) {
  return booked.some((r) => day >= r.start && day <= r.end);
}

function rangeIsFree(start: string, end: string, booked: Range[]) {
  return !booked.some((r) => r.start <= end && r.end >= start);
}

// Перший вільний проміжок потрібної довжини, починаючи з сьогодні
function firstFreeRange(today: string, days: number, booked: Range[]): Range | null {
  for (let i = 0; i <= MAX_AHEAD_DAYS; i++) {
    const start = addDays(today, i);
    const end = addDays(start, days - 1);
    if (rangeIsFree(start, end, booked)) return { start, end };
  }
  return null;
}

export const BookingModal = ({ product, onClose, initialDays }: BookingModalProps) => {
  const router = useRouter();
  const { user, isPlus, openAuth, refreshStats, stats } = useApp();
  const [useBonus, setUseBonus] = useState(true);

  const [today, setToday] = useState<string | null>(null);
  const [rental, setRental] = useState<{ rentedUntil: string | null; rentalPhase: "IN_USE" | "RETURNING" | null }>({
    rentedUntil: product.rentedUntil,
    rentalPhase: product.rentalPhase,
  });
  const [booked, setBooked] = useState<Range[]>([]);
  const [startDate, setStartDate] = useState<string | null>(null);
  const [endDate, setEndDate] = useState<string | null>(null);
  // true — дату отримання вже обрано, наступний клік задає дату повернення
  const [pickingEnd, setPickingEnd] = useState(false);
  const [monthOffset, setMonthOffset] = useState(0);

  // Київ — кур'єр DBJU; уся Україна — «Безпечна угода» поштою
  const [deliveryMethod, setDeliveryMethod] = useState<"COURIER" | "POST">(product.courierAvailable ? "COURIER" : "POST");
  const [courierAddress, setCourierAddress] = useState("");
  const [care, setCare] = useState(false);
  const minDays = deliveryMethod === "POST" ? Math.max(product.minRentDays, POST_MIN_DAYS) : product.minRentDays;

  // Анкета безпеки — потрібна для оренди поштою
  const [safety, setSafety] = useState<{ profile: SafetyProfile | null; signedAt: string | null } | null>(null);
  useEffect(() => {
    if (!user || deliveryMethod !== "POST" || safety) return;
    api<{ profile: SafetyProfile | null; signedAt: string | null }>("/api/user/safety")
      .then(setSafety)
      .catch(() => setSafety({ profile: null, signedAt: null }));
  }, [user, deliveryMethod, safety]);
  const safetyReady = Boolean(safety?.signedAt && safety.profile);

  const [isPaying, setIsPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  // Зайняті дати з бази
  useEffect(() => {
    api<{ today: string; booked: Range[]; rentedUntil: string | null; rentalPhase: "IN_USE" | "RETURNING" | null }>(`/api/products/${product.id}/availability`)
      .then((data) => {
        setToday(data.today);
        setRental({ rentedUntil: data.rentedUntil, rentalPhase: data.rentalPhase });
        setPickingEnd(false);
        setBooked(data.booked);
        const startMin = product.courierAvailable ? product.minRentDays : Math.max(product.minRentDays, POST_MIN_DAYS);
        const len = Math.max(initialDays ?? startMin, startMin);
        const free = firstFreeRange(data.today, len, data.booked);
        if (free) {
          setStartDate(free.start);
          setEndDate(free.end);
          const s = parseISODate(free.start);
          const t = parseISODate(data.today);
          setMonthOffset((s.getUTCFullYear() - t.getUTCFullYear()) * 12 + s.getUTCMonth() - t.getUTCMonth());
        }
      })
      .catch(() => setError("Не вдалося завантажити календар"));
  }, [product.id, product.minRentDays, product.courierAvailable, initialDays]);

  const lastBookable = today ? addDays(today, MAX_AHEAD_DAYS) : null;
  const daysCount = startDate && endDate ? daysInclusive(startDate, endDate) : 0;

  const prices = useMemo(
    () =>
      quote(
        {
          pricePerDay: product.rentalPricePerDay,
          price3Days: product.pricingTiers.threeDays,
          priceWeek: product.pricingTiers.week,
        },
        Math.max(daysCount, 1),
        deliveryMethod,
        { care, itemValue: product.itemValue, isPlus }
      ),
    [product, daysCount, deliveryMethod, care, isPlus]
  );

  // Бонуси реферальної програми покривають оренду й DBJU Care (не доставку)
  const bonusAvailable = stats?.bonusBalance ?? 0;
  const bonusApplied = useBonus ? Math.min(bonusAvailable, prices.rentAmount - prices.plusDiscount + prices.careFee) : 0;
  const payable = prices.totalAmount - bonusApplied;

  // Сітка місяця (тиждень з понеділка)
  const month = useMemo(() => {
    if (!today) return null;
    const t = parseISODate(today);
    const first = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + monthOffset, 1));
    const year = first.getUTCFullYear();
    const m = first.getUTCMonth();
    const daysInMonth = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
    const lead = (first.getUTCDay() + 6) % 7;
    const cells: (string | null)[] = Array(lead).fill(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(`${year}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
    }
    return { title: `${MONTHS_NOM[m]} ${year}`, cells };
  }, [today, monthOffset]);

  const maxOffset = 3;

  const handleDayClick = (day: string) => {
    setError(null);
    if (!pickingEnd || !startDate || day < startDate) {
      // Перший клік — дата отримання. Одразу показуємо мінімальний термін (якщо вільний),
      // щоб було видно ціну, але чекаємо другого кліку — дати повернення.
      const minEnd = addDays(day, minDays - 1);
      const minFits = rangeIsFree(day, minEnd, booked) && (!lastBookable || minEnd <= lastBookable);
      setStartDate(day);
      setEndDate(minFits ? minEnd : null);
      setPickingEnd(true);
      return;
    }
    // Другий клік — дата повернення
    if (!rangeIsFree(startDate, day, booked)) {
      setError("У вибраному проміжку є зайняті дні");
      return;
    }
    const len = daysInclusive(startDate, day);
    if (len > MAX_DAYS) {
      setError(`Максимальний термін оренди — ${MAX_DAYS} днів`);
      return;
    }
    if (len < minDays) {
      setError(`Мінімальний термін оренди — ${minDays} дн.${deliveryMethod === "POST" ? " (поштою)" : ""}`);
      return;
    }
    setEndDate(day);
    setPickingEnd(false);
  };

  const handlePay = async () => {
    if (!user) {
      openAuth("LOGIN");
      return;
    }
    if (!startDate || !endDate) {
      setError("Оберіть дати отримання та повернення");
      return;
    }
    if (deliveryMethod === "COURIER" && courierAddress.trim().length < 5) {
      setError(`Вкажіть адресу в м. ${COURIER_CITY}, куди кур'єр привезе річ`);
      return;
    }
    if (deliveryMethod === "POST" && !safetyReady) {
      setError("Для оренди поштою заповніть анкету безпеки й підпишіть Правила");
      return;
    }
    if (daysCount < minDays) {
      setError(`Мінімальний термін оренди — ${minDays} дн.${deliveryMethod === "POST" ? " (поштою)" : ""}`);
      return;
    }
    setIsPaying(true);
    setError(null);
    try {
      await api("/api/bookings", {
        method: "POST",
        json: {
          productId: product.id,
          startDate,
          endDate,
          deliveryMethod,
          deliveryAddress: courierAddress,
          care,
          useBonus: bonusApplied > 0,
        },
      });
      setIsSuccess(true);
      refreshStats();
      setTimeout(() => {
        onClose();
        router.push("/rentals");
      }, 1400);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не вдалося оформити бронювання");
      // Дати могли зайняти — оновлюємо календар
      api<{ today: string; booked: Range[] }>(`/api/products/${product.id}/availability`)
        .then((d) => setBooked(d.booked))
        .catch(() => {});
    } finally {
      setIsPaying(false);
    }
  };

  const isOwnProduct = user?.id === product.ownerId;

  const deliveryCards: { key: "COURIER" | "POST"; icon: React.ReactNode; title: string; sub: string; price: string }[] = [
    ...(product.courierAvailable
      ? [{
          key: "COURIER" as const,
          icon: <ScooterIcon size={20} />,
          title: "Кур'єр DBJU по Києву",
          sub: "Забере у власника, огляне й почистить (DBJU Check), привезе вам і забере назад",
          price: `${COURIER_FEE} ₴`,
        }]
      : []),
    ...(product.shippable
      ? [{
          key: "POST" as const,
          icon: <ShieldCheckIcon size={20} />,
          title: "«Безпечна угода» поштою",
          sub: `По всій Україні, від ${POST_MIN_DAYS} днів · пересилку в обидва боки оплачуєте перевізнику`,
          price: "за тарифом",
        }]
      : []),
  ];

  return (
    <div className="dbju-booking-modal-overlay" onClick={onClose}>
      <div
        className="dbju-booking-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="dbju-booking-header">
          <button
            type="button"
            className="dbju-gallery-back-btn"
            style={{ position: "static" }}
            onClick={onClose}
          >
            <ArrowLeftIcon size={20} />
          </button>
          <h2 className="dbju-booking-title">Бронювання</h2>
          <div style={{ width: 44 }} /> {/* balance spacer */}
        </div>

        <div style={{ fontSize: "14px", fontWeight: 800, textAlign: "center", marginTop: "-6px" }}>{product.name}</div>

        {isSuccess ? (
          <div style={{ textAlign: "center", padding: "40px 20px" }}>
            <div
              style={{
                width: "64px",
                height: "64px",
                borderRadius: "50%",
                background: "var(--brand-green)",
                color: "white",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: "20px"
              }}
            >
              <CheckIcon size={32} />
            </div>
            <h3 style={{ fontSize: "24px", fontWeight: "900", marginBottom: "8px" }}>
              Оренду успішно оформлено!
            </h3>
            <p style={{ color: "var(--text-secondary)", fontSize: "14px", lineHeight: 1.5 }}>
              Код доступу та всі етапи — у розділі <strong>«Мої оренди»</strong>.
            </p>
          </div>
        ) : isRentedNow(rental) ? (
          <div className="dbju-rented-banner" style={{ margin: "12px 0" }}>
            <strong>🔒 {rentalShortLabel(rental)}</strong>
            <span>{rentalLongLabel(rental)}</span>
            <button type="button" className="dbju-btn-secondary" style={{ alignSelf: "flex-start", marginTop: "6px" }} onClick={onClose}>
              Зрозуміло
            </button>
          </div>
        ) : isOwnProduct ? (
          <div style={{ textAlign: "center", padding: "32px 12px", color: "var(--text-secondary)" }}>
            Це ваше оголошення — орендувати власну річ не можна.
          </div>
        ) : (
          <>
            {/* Calendar widget */}
            <div className="dbju-calendar-card">
              <div className="dbju-cal-head">
                <div className="dbju-cal-nav">
                  <button type="button" disabled={monthOffset <= 0} onClick={() => setMonthOffset((m) => m - 1)} aria-label="Попередній місяць">‹</button>
                  <span className="dbju-cal-month">{month?.title ?? "…"}</span>
                  <button type="button" disabled={monthOffset >= maxOffset} onClick={() => setMonthOffset((m) => m + 1)} aria-label="Наступний місяць">›</button>
                </div>
                <span className="dbju-cal-range-text">
                  {startDate && endDate
                    ? `${formatRange(startDate, endDate)} · ${daysCount} ${pluralDays(daysCount)}${pickingEnd ? " — оберіть дату повернення" : ""}`
                    : startDate
                      ? "оберіть дату повернення"
                      : "оберіть дату отримання"}
                </span>
              </div>

              <div className="dbju-cal-weekdays">
                <span>Пн</span>
                <span>Вт</span>
                <span>Ср</span>
                <span>Чт</span>
                <span>Пт</span>
                <span>Сб</span>
                <span>Нд</span>
              </div>

              <div className="dbju-cal-days">
                {month?.cells.map((day, idx) => {
                  if (!day) return <div key={`e${idx}`} className="dbju-cal-day empty" />;
                  const past = today !== null && day < today;
                  const tooFar = lastBookable !== null && day > lastBookable;
                  const busy = isBooked(day, booked);
                  const disabled = past || tooFar || busy;
                  const isStart = day === startDate;
                  const isEnd = day === endDate;
                  const inRange = startDate && endDate && day > startDate && day < endDate;

                  let dayClass = "dbju-cal-day";
                  if (busy) dayClass += " booked";
                  else if (disabled) dayClass += " disabled";
                  if (isStart || isEnd) dayClass += " selected-edge";
                  else if (inRange) dayClass += " selected-range";

                  return (
                    <div
                      key={day}
                      className={dayClass}
                      style={{ opacity: past || tooFar ? 0.35 : 1 }}
                      title={busy ? "Зайнято" : undefined}
                      onClick={() => !disabled && handleDayClick(day)}
                    >
                      {Number(day.slice(8))}
                    </div>
                  );
                })}
              </div>
              {(booked.length > 0 || minDays > 1) && (
                <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "8px" }}>
                  {booked.length > 0 && <span style={{ color: "#DC2626" }}>Закреслені дні — зайняті. </span>}
                  {minDays > 1 && <span>Мінімальний термін: {minDays} дн.</span>}
                </div>
              )}
            </div>

            {/* Доставка */}
            <div>
              <h4 style={{ fontSize: "16px", fontWeight: "900", marginBottom: "12px" }}>
                Доставка
              </h4>
              <div className="dbju-delivery-options">
                {deliveryCards.map((c) => (
                  <div
                    key={c.key}
                    className={`dbju-delivery-card ${deliveryMethod === c.key ? "active" : ""}`}
                    onClick={() => {
                      setDeliveryMethod(c.key);
                      setError(null);
                    }}
                  >
                    <div className="dbju-delivery-left">
                      <div className="dbju-radio-circle">
                        {deliveryMethod === c.key && <div className="dbju-radio-dot" />}
                      </div>
                      {c.icon}
                      <div>
                        <div className="dbju-delivery-title">{c.title}</div>
                        <div className="dbju-delivery-sub">{c.sub}</div>
                      </div>
                    </div>
                    <div className="dbju-delivery-price">{c.price}</div>
                  </div>
                ))}
              </div>
              {deliveryMethod === "COURIER" && (
                <input
                  type="text"
                  value={courierAddress}
                  onChange={(e) => setCourierAddress(e.target.value)}
                  placeholder={`Адреса в м. ${COURIER_CITY}: вулиця, будинок, квартира`}
                  maxLength={200}
                  className="dbju-form-input"
                  style={{ marginTop: "10px", width: "100%" }}
                />
              )}
              {deliveryMethod === "POST" && user && safety && (
                safetyReady ? (
                  <div className="dbju-settings-hint" style={{ marginTop: "10px" }}>
                    Посилку надішлемо на: <strong>{safety.profile!.carrier}, {safety.profile!.city}, {safety.profile!.branch}</strong>.
                    Змінити — в <Link href="/profile/safety">анкеті безпеки</Link>.
                  </div>
                ) : (
                  <div className="dbju-demo-note" style={{ marginTop: "10px" }}>
                    Щоб орендувати поштою, один раз заповніть анкету безпеки й підпишіть Правила безпечної угоди через Дія.Підпис.{" "}
                    <Link href="/profile/safety" style={{ fontWeight: 800 }}>Заповнити анкету →</Link>
                  </div>
                )
              )}
              {deliveryMethod === "POST" && minDays > product.minRentDays && (
                <div className="dbju-settings-hint" style={{ marginTop: "6px" }}>Мінімальний строк оренди поштою — {POST_MIN_DAYS} днів.</div>
              )}
            </div>

            {/* DBJU Care — окрема опція, ціна залежить від вартості речі */}
            <label className={`dbju-protection-card ${care ? "active" : ""}`} style={{ cursor: "pointer" }}>
              <div className="dbju-protection-left">
                <ShieldCheckIcon size={24} color="var(--brand-green)" />
                <div>
                  <div style={{ fontSize: "15px", fontWeight: "800" }}>
                    DBJU Care · {quote({ pricePerDay: 0 }, 1, deliveryMethod, { care: true, itemValue: product.itemValue }).careFee} ₴
                  </div>
                  <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                    Захист від випадкових пошкоджень до оцінної вартості речі ({product.itemValue.toLocaleString("uk-UA")} ₴) — збиток не утримується із застави.
                    Ціна за вартістю речі: {CARE_TIERS.map((t, i) => (i === CARE_TIERS.length - 1 ? `понад 10 тис. — ${t.fee} ₴` : `до ${t.upTo / 1000} тис. — ${t.fee} ₴`)).join(", ")}.
                  </div>
                </div>
              </div>
              <input type="checkbox" checked={care} onChange={(e) => setCare(e.target.checked)} style={{ width: 20, height: 20, accentColor: "var(--brand-green)" }} />
            </label>

            {/* Receipt Cost Breakdown */}
            <div className="dbju-receipt">
              <div className="dbju-receipt-row">
                <span>Оренда, {Math.max(daysCount, 1)} {pluralDays(Math.max(daysCount, 1))}</span>
                <span>{prices.rentAmount} ₴</span>
              </div>
              {prices.plusDiscount > 0 && (
                <div className="dbju-receipt-row" style={{ color: "var(--brand-green)" }}>
                  <span>Знижка DBJU+</span>
                  <span>−{prices.plusDiscount} ₴</span>
                </div>
              )}
              {deliveryMethod === "COURIER" ? (
                <div className="dbju-receipt-row">
                  <span>Доставка й повернення кур&apos;єром DBJU</span>
                  <span>{prices.deliveryCost} ₴</span>
                </div>
              ) : (
                <div className="dbju-receipt-row">
                  <span>Пересилка в обидва боки</span>
                  <span>оплачуєте на пошті</span>
                </div>
              )}
              {care && (
                <div className="dbju-receipt-row">
                  <span>DBJU Care</span>
                  <span>{prices.careFee} ₴</span>
                </div>
              )}

              {bonusAvailable > 0 && (
                <label className="dbju-receipt-row" style={{ cursor: "pointer", color: "var(--brand-green)" }}>
                  <span>
                    <input type="checkbox" checked={useBonus} onChange={(e) => setUseBonus(e.target.checked)} style={{ marginRight: "6px" }} />
                    Бонуси (є {bonusAvailable} ₴)
                  </span>
                  <span>{bonusApplied > 0 ? `−${bonusApplied} ₴` : "0 ₴"}</span>
                </label>
              )}

              <div className="dbju-receipt-divider" />

              <div className="dbju-receipt-total">
                <span>Разом</span>
                <span>{payable} ₴</span>
              </div>

              <div className="dbju-deposit-note">
                Застава {product.depositAmount} ₴ лише блокується на картці і повертається після того, як власник підтвердить повернення речі.
              </div>
            </div>

            {error && <ErrorBox message={error} />}

            {/* Action Pay Button */}
            <button
              type="button"
              className="dbju-btn-primary"
              style={{ width: "100%", padding: "16px", fontSize: "17px", borderRadius: "var(--radius-lg)" }}
              onClick={handlePay}
              disabled={isPaying || !today || deliveryCards.length === 0 || (deliveryMethod === "POST" && Boolean(user) && !safetyReady)}
            >
              {!user
                ? "Увійти, щоб забронювати"
                : isPaying
                  ? "Оплата..."
                  : startDate && endDate
                    ? `Оплатити ${payable} ₴`
                    : "Оберіть дати"}
            </button>
          </>
        )}
      </div>
    </div>
  );
};
