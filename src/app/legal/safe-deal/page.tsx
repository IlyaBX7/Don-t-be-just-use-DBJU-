import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "../../../components/Footer/Footer";
import { SAFE_DEAL_RULES } from "../../../lib/safeDeal";
import { POST_COMMISSION_RATE, POST_MIN_DAYS, POST_CARRIERS } from "../../../lib/pricing";

export const metadata: Metadata = {
  title: "Правила безпечної угоди — DBJU",
  description: "Як орендувати й здавати речі поштою по всій Україні: анкета безпеки, Дія.Підпис, відео пакування, депозит.",
};

export default function SafeDealPage() {
  return (
    <>
      <div className="dbju-page-container dbju-legal" style={{ maxWidth: "820px" }}>
        <h1>Правила безпечної угоди DBJU</h1>
        <p className="dbju-legal-meta">Оренда по Україні поштою · підписуються через Дія.Підпис · частина публічної оферти</p>

        <h2>Як це працює</h2>
        <ul>
          <li>У Києві речі доставляє кур&apos;єр DBJU. В інших містах діє «Безпечна угода»: власник і орендар домовляються в чаті DBJU й самі відправляють річ поштою ({POST_CARRIERS.join(", ")}).</li>
          <li>Кожен учасник один раз проходить верифікацію через BankID або Дію, заповнює <Link href="/profile/safety">анкету безпеки</Link> і підписує ці Правила.</li>
          <li>Мінімальний строк оренди поштою — {POST_MIN_DAYS} днів. Комісія DBJU — {Math.round(POST_COMMISSION_RATE * 100)}% від вартості оренди, утримується з виплати власнику. Пересилку в обидва боки оплачує орендар.</li>
          <li>Захист від випадкових пошкоджень можна додати опцією DBJU Care при бронюванні.</li>
        </ul>

        <h2>Правила</h2>
        <ol>
          {SAFE_DEAL_RULES.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ol>
        <p>
          Див. також <Link href="/legal/terms">Правила користування</Link> і <Link href="/legal/privacy">Політику конфіденційності</Link>.
        </p>
      </div>
      <Footer />
    </>
  );
}
