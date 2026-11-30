// «Безпечна угода DBJU»: оренда по Україні поштою (бізнес-план, Додаток В).
// Кожен учасник один раз заповнює анкету безпеки і підписує Правила через Дія.Підпис.
// Спільний модуль для сервера й браузера — без серверних імпортів.

import { POST_CARRIERS, POST_MIN_DAYS } from "./pricing";

export type SafetyRole = "RENTER" | "OWNER" | "BOTH";

export interface SafetyProfile {
  birthDate: string; // YYYY-MM-DD
  city: string;
  carrier: (typeof POST_CARRIERS)[number];
  branch: string; // відділення / поштомат
  role: SafetyRole;
  purpose: string; // для орендаря: мета й строк оренди
  socials: string; // необов'язково
  consents: {
    deposit: boolean; // згода на депозит
    video: boolean; // згода знімати відео пакування / розпакування
    personalData: boolean; // згода на обробку персональних даних
  };
}

export const SAFETY_ROLE_LABELS: Record<SafetyRole, string> = {
  RENTER: "Орендар",
  OWNER: "Власник",
  BOTH: "І орендар, і власник",
};

// Правила безпечної угоди (Додаток В.2) — підписуються через Дія.Підпис
export const SAFE_DEAL_RULES: string[] = [
  "Оплата і депозит — лише через платформу DBJU. Гроші утримуються DBJU і передаються власнику після того, як орендар підтвердив отримання; депозит повертається після повернення речі. Оплата напряму між користувачами заборонена.",
  "Спілкування — лише в чаті DBJU: історія листування зберігається і є доказом у разі суперечки.",
  "Власник знімає відео пакування речі з показом її стану та серійного номера; орендар знімає відео розпакування у відділенні або одразу після отримання.",
  "Посилка відправляється з оголошеною цінністю, що дорівнює оцінці речі; пересилку в обидва боки оплачує орендар.",
  "Строки: власник відправляє річ протягом 24 годин після підтвердження угоди; орендар відправляє її назад не пізніше наступного дня після завершення строку оренди.",
  `Мінімальний строк оренди поштою — ${POST_MIN_DAYS} днів; поштою дозволено передавати лише компактні речі.`,
  "Пошкодження або невідповідність опису потрібно повідомити в чат протягом 24 годин з фото чи відео. Рішення ухвалює служба підтримки DBJU за доказами; компенсація — з депозиту або DBJU Care.",
  "За кожен день прострочення повернення стягується штраф у розмірі добової ставки оренди.",
  "Після кожної угоди сторони ставлять одна одній оцінку й залишають відгук. За порушення — попередження, блокування акаунта, а в разі шахрайства — передання даних правоохоронним органам.",
  "Правила є частиною публічної оферти DBJU; підписані електронним підписом, вони мають юридичну силу.",
];

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

function age(birthDate: string, now = new Date()): number {
  const [y, m, d] = birthDate.split("-").map(Number);
  let a = now.getUTCFullYear() - y;
  if (now.getUTCMonth() + 1 < m || (now.getUTCMonth() + 1 === m && now.getUTCDate() < d)) a--;
  return a;
}

// Перевіряє анкету; повертає нормалізовану анкету або текст помилки
export function parseSafetyProfile(v: unknown): { ok: true; profile: SafetyProfile } | { ok: false; error: string } {
  const b = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const str = (k: string, max: number) => String(b[k] ?? "").trim().replace(/\s+/g, " ").slice(0, max);
  const consents = (b.consents && typeof b.consents === "object" ? b.consents : {}) as Record<string, unknown>;

  const birthDate = str("birthDate", 10);
  if (!ISO_RE.test(birthDate) || Number.isNaN(Date.parse(birthDate))) return { ok: false, error: "Вкажіть дату народження" };
  const a = age(birthDate);
  if (a < 18 || a > 110) return { ok: false, error: "Брати участь у «Безпечній угоді» можна з 18 років" };

  const city = str("city", 80);
  if (city.length < 2) return { ok: false, error: "Вкажіть місто" };
  const carrier = str("carrier", 20);
  if (!(POST_CARRIERS as readonly string[]).includes(carrier)) return { ok: false, error: "Оберіть службу доставки" };
  const branch = str("branch", 120);
  if (branch.length < 1) return { ok: false, error: "Вкажіть відділення або поштомат" };

  const role = b.role === "RENTER" || b.role === "OWNER" || b.role === "BOTH" ? b.role : null;
  if (!role) return { ok: false, error: "Оберіть роль" };

  const socials = str("socials", 200);
  if (socials && !/^https?:\/\/\S+$/i.test(socials)) return { ok: false, error: "Посилання на соцмережу має починатися з https://" };

  if (consents.deposit !== true || consents.video !== true || consents.personalData !== true) {
    return { ok: false, error: "Потрібні всі три згоди: депозит, відеофіксація та обробка персональних даних" };
  }

  return {
    ok: true,
    profile: {
      birthDate,
      city,
      carrier: carrier as SafetyProfile["carrier"],
      branch,
      role,
      purpose: str("purpose", 300),
      socials,
      consents: { deposit: true, video: true, personalData: true },
    },
  };
}

// Адреса доставки для посилки: «Нова пошта, Одеса, Відділення №12»
export function postAddress(p: Pick<SafetyProfile, "carrier" | "city" | "branch">): string {
  return `${p.carrier}, ${p.city}, ${p.branch}`.slice(0, 255);
}

export function readSafetyProfile(v: unknown): SafetyProfile | null {
  const r = parseSafetyProfile(v);
  return r.ok ? r.profile : null;
}
