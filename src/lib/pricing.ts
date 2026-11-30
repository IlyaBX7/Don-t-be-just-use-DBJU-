// Тарифи DBJU за бізнес-планом (розділ 4.1 «Цінова стратегія», Додаток В).
// Використовується і в браузері (показ ціни), і на сервері (фактичні суми), тому без серверних імпортів.
//
//   Київ — кур'єр DBJU з оглядом DBJU Check:
//     орендар платить:  оренда + доставка й повернення 200 ₴ (+ DBJU Care, якщо обрав)
//     власник отримує:  70% від оренди (комісія DBJU — 30%)
//   Уся Україна — «Безпечна угода» поштою:
//     орендар платить:  оренда (+ DBJU Care); пересилку в обидва боки оплачує перевізнику сам
//     власник отримує:  85% від оренди (комісія DBJU — 15%); мінімальний строк — 5 днів
//   Застава лише блокується на картці і не входить у розрахунок.

export type DeliveryMethod = "PICKUP" | "COURIER" | "POST";

// --- Комісія з власника ---
export const COURIER_COMMISSION_RATE = 0.3; // Київ, кур'єр DBJU
export const POST_COMMISSION_RATE = 0.15; // «Безпечна угода» поштою
export const commissionRate = (method: DeliveryMethod) => (method === "POST" ? POST_COMMISSION_RATE : COURIER_COMMISSION_RATE);

// --- Доставка ---
export const COURIER_CITY = "Київ"; // у 1-й рік кур'єри DBJU працюють лише в Києві
export const COURIER_FEE = 200; // кур'єр забирає річ у власника, привозить орендарю і повертає назад
export const POST_MIN_DAYS = 5; // мінімальний строк оренди поштою
export const POST_CARRIERS = ["Нова пошта", "Укрпошта", "Meest"] as const;

export const DELIVERY_OPTIONS: Record<DeliveryMethod, { title: string; cost: number }> = {
  COURIER: { title: "Кур'єр DBJU (доставка й повернення)", cost: COURIER_FEE },
  POST: { title: "«Безпечна угода» поштою", cost: 0 },
  PICKUP: { title: "Самовивіз", cost: 0 }, // лише для старих бронювань
};

export const isCourierCity = (city: string | null | undefined) => city === COURIER_CITY;

// --- DBJU Care: необов'язковий захист від випадкових пошкоджень, ціна залежить від вартості речі ---
export const CARE_TIERS = [
  { upTo: 3_000, fee: 50 },
  { upTo: 10_000, fee: 100 },
  { upTo: Infinity, fee: 150 },
] as const;
export function careFee(itemValue: number): number {
  return CARE_TIERS.find((t) => itemValue <= t.upTo)!.fee;
}

// --- DBJU+: підписка з 2-го року (безкоштовна доставка, −15% на оренду). Поки вимкнена. ---
export const PLUS_ENABLED = false;
export const PLUS_PRICE = 99;
export const PLUS_DISCOUNT_RATE = 0.15;

// --- Змінні витрати на замовлення (фінансовий план, 5.3–5.5) ---
export const ACQUIRING_RATE = 0.025; // еквайринг, від суми, яку сплачує орендар
export const SINGLE_TAX_RATE = 0.05; // єдиний податок ФОП 3 групи, від доходу платформи
export const COURIER_TRIP_COST = 110; // пальне й знос авто кур'єра на одне замовлення (61,6 тис. / 560 доставок)
export const CLEANING_COST_PER_ORDER = 10; // засоби для чистки, чохол
// --- Постійні витрати, грн/міс (точка беззбитковості, 7.4) ---
export const FIXED_COSTS_MONTHLY = 74_200;

export interface PriceInput {
  pricePerDay: number;
  price3Days?: number | null;
  priceWeek?: number | null;
}

// Гроші рахуємо в цілих гривнях; відсотки округлюємо до гривні
const pct = (amount: number, rate: number) => Math.round(amount * rate);

// Вартість самої оренди за N діб з урахуванням пакетних тарифів власника
export function rentCost(p: PriceInput, days: number): number {
  if (days >= 7 && p.priceWeek) return Math.round((p.priceWeek / 7) * days);
  if (days >= 3 && p.price3Days) return Math.round((p.price3Days / 3) * days);
  return p.pricePerDay * days;
}

// Розподіл оренди між власником і DBJU
export interface Split {
  rentAmount: number; // вартість оренди, встановлена власником
  serviceFee: number; // сервісний збір орендаря — у поточній моделі 0
  ownerCommission: number; // комісія DBJU з власника (30% або 15%)
  ownerPayout: number; // отримує власник
}

export function splitRent(rentAmount: number, method: DeliveryMethod): Split {
  const ownerCommission = pct(rentAmount, commissionRate(method));
  return { rentAmount, serviceFee: 0, ownerCommission, ownerPayout: rentAmount - ownerCommission };
}

export interface QuoteOptions {
  care?: boolean; // DBJU Care
  itemValue?: number; // оцінна вартість речі (для ціни DBJU Care)
  isPlus?: boolean;
}

export interface Quote extends Split {
  deliveryCost: number;
  careFee: number;
  plusDiscount: number; // знижка DBJU+ (−15% від оренди; власник отримує свою частку повністю)
  platformRevenue: number; // дохід DBJU: комісія + доставка + DBJU Care − знижка
  totalAmount: number; // сплачує орендар на сайті
}

export function quote(p: PriceInput, days: number, method: DeliveryMethod, opts: QuoteOptions = {}): Quote {
  const rentAmount = rentCost(p, days);
  const split = splitRent(rentAmount, method);
  const plus = PLUS_ENABLED && Boolean(opts.isPlus);
  const deliveryCost = plus ? 0 : DELIVERY_OPTIONS[method].cost;
  const care = opts.care ? careFee(opts.itemValue ?? 0) : 0;
  const plusDiscount = plus ? pct(rentAmount, PLUS_DISCOUNT_RATE) : 0;
  return {
    ...split,
    deliveryCost,
    careFee: care,
    plusDiscount,
    platformRevenue: split.ownerCommission + deliveryCost + care - plusDiscount,
    totalAmount: rentAmount + deliveryCost + care - plusDiscount,
  };
}

// Юніт-економіка одного замовлення
export interface UnitEconomics {
  revenue: number;
  acquiring: number;
  courier: number;
  cleaning: number;
  tax: number;
  margin: number;
}

export function unitEconomics(platformRevenue: number, paidByRenter: number, method: DeliveryMethod): UnitEconomics {
  const acquiring = pct(paidByRenter, ACQUIRING_RATE);
  const courier = method === "COURIER" ? COURIER_TRIP_COST : 0;
  const cleaning = method === "COURIER" ? CLEANING_COST_PER_ORDER : 0;
  const tax = pct(platformRevenue, SINGLE_TAX_RATE);
  return {
    revenue: platformRevenue,
    acquiring,
    courier,
    cleaning,
    tax,
    margin: platformRevenue - acquiring - courier - cleaning - tax,
  };
}

// Точка беззбитковості: постійні витрати / маржинальний дохід з замовлення
export function breakEvenOrders(fixedCosts: number, marginPerOrder: number): number | null {
  return marginPerOrder > 0 ? Math.ceil(fixedCosts / marginPerOrder) : null;
}

export function pluralDays(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "доба";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "доби";
  return "діб";
}
