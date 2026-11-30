import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "../../components/Footer/Footer";
import { CARE_TIERS, COURIER_CITY, COURIER_FEE, POST_COMMISSION_RATE, POST_MIN_DAYS } from "../../lib/pricing";

const pct = (r: number) => `${Math.round(r * 100)}%`;

export const metadata: Metadata = {
  title: "Допомога — DBJU",
  description: "Як працює оренда в DBJU: кур'єр з оглядом DBJU Check у Києві, «Безпечна угода» поштою по Україні, DBJU Care.",
};

const SECTIONS = [
  { id: "how-it-works", title: "Як працює оренда" },
  { id: "rent-out", title: "Як здати свою річ" },
  { id: "delivery", title: "Доставка" },
  { id: "check", title: "Огляд DBJU Check" },
  { id: "safe-deal", title: "«Безпечна угода» поштою" },
  { id: "insurance", title: "DBJU Care" },
  { id: "faq", title: "Часті запитання" },
  { id: "terms", title: "Правила безпечної оренди" },
  { id: "privacy", title: "Політика конфіденційності" },
];

export default function HelpPage() {
  return (
    <>
      <div className="dbju-page-container" style={{ maxWidth: "860px" }}>
        <h1 className="dbju-main-title" style={{ fontSize: "36px" }}>Допомога</h1>
        <p style={{ color: "var(--text-secondary)", fontSize: "15px", margin: "4px 0 20px" }}>
          Усе про оренду та здачу речей у DBJU
        </p>

        <nav style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "24px" }}>
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="dbju-category-chip">
              {s.title}
            </a>
          ))}
        </nav>

        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <section id="how-it-works" className="dbju-help-section">
            <h2>Як працює оренда</h2>
            <ul>
              <li><strong>Бронювання.</strong> Оберіть річ, дати в календарі та доставку. Зайняті дні в календарі закреслені.</li>
              <li><strong>Оплата.</strong> Сплачуєте оренду{" "}(у Києві — ще доставку кур&apos;єром {COURIER_FEE} ₴) і, за бажанням, DBJU Care. Застава лише блокується на картці.</li>
              <li><strong>Отримання.</strong> Кур&apos;єр DBJU забирає річ у власника, оглядає й чистить її та привозить вам. Ви перевіряєте річ за актом DBJU Check і підписуєте його в розділі <Link href="/rentals">«Мої оренди»</Link>.</li>
              <li><strong>Повернення.</strong> В останній день оренди кур&apos;єр забирає річ, знову оглядає її й порівнює з першими фото, а власник підписує акт повернення.</li>
              <li><strong>Завершення.</strong> Власник підтверджує стан — застава автоматично розблоковується.</li>
            </ul>
            <p style={{ marginTop: "8px" }}>
              Поза Києвом діє <a href="#safe-deal">«Безпечна угода» поштою</a>. Продовжити оренду можна до повернення, якщо наступні дні вільні.
              Скасувати бронювання можна, поки річ не передано кур&apos;єру чи не відправлено, — кошти повертаються повністю.
            </p>
          </section>

          <section id="rent-out" className="dbju-help-section">
            <h2>Як здати свою річ</h2>
            <ul>
              <li>Натисніть <Link href="/rent-out">«Здати річ»</Link>, додайте до 4 фото, опис, ціну, заставу й оцінну вартість речі.</li>
              <li>Підказка ціни показує середню вартість схожих речей у каталозі.</li>
              <li>У Києві ви отримуєте 70% від вартості оренди: DBJU сам забирає, оглядає, чистить і повертає річ. Поштою по Україні — 85%.</li>
              <li>Усі бронювання ваших речей — у розділі <Link href="/profile/listings">«Мої оголошення»</Link>. Там же ви підписуєте акти й підтверджуєте повернення.</li>
              <li>Дохід за кожну завершену оренду зараховується на баланс у профілі, звідки його можна вивести на картку.</li>
              <li>Оголошення можна будь-коли сховати з каталогу або видалити (якщо немає активних бронювань).</li>
            </ul>
          </section>

          <section id="delivery" className="dbju-help-section">
            <h2>Доставка</h2>
            <ul>
              <li><strong>{COURIER_CITY} — кур&apos;єр DBJU, {COURIER_FEE} ₴.</strong> Кур&apos;єр забирає річ у власника, привозить вам у день оренди або наступного дня і забирає назад. Річ перевозиться в багаторазовому чохлі DBJU.</li>
              <li><strong>Уся Україна — «Безпечна угода» поштою.</strong> Сторони самі відправляють річ Новою поштою, Укрпоштою або Meest; пересилку в обидва боки оплачує орендар. Мінімальний строк — {POST_MIN_DAYS} днів.</li>
              <li>Самовивозу немає: точну адресу власника бачить лише кур&apos;єр.</li>
            </ul>
          </section>

          <section id="check" className="dbju-help-section">
            <h2>Огляд DBJU Check</h2>
            <ol>
              <li>При заборі у власника кур&apos;єр оглядає річ, фотографує з усіх боків, перевіряє комплектність і справність, робить базову чистку. Власник підписує електронний акт.</li>
              <li>Орендар при отриманні бачить фото з акта, перевіряє річ і підписує акт отримання.</li>
              <li>При поверненні кур&apos;єр знову оглядає річ і порівнює з першими фото. Нове пошкодження покриває DBJU Care або застава.</li>
            </ol>
          </section>

          <section id="safe-deal" className="dbju-help-section">
            <h2>«Безпечна угода» поштою</h2>
            <ul>
              <li>Один раз пройдіть верифікацію через Дію або BankID, заповніть <Link href="/profile/safety">анкету безпеки</Link> і підпишіть Правила через Дія.Підпис.</li>
              <li>Власник відправляє річ протягом 24 годин: знімає відео пакування й вказує ТТН. Посилка йде з оголошеною цінністю, що дорівнює оцінці речі.</li>
              <li>Орендар знімає відео розпакування й підтверджує отримання. Повертає річ не пізніше наступного дня після завершення оренди.</li>
              <li>Комісія DBJU — {pct(POST_COMMISSION_RATE)}. Оплата й застава — лише через платформу, спілкування — лише в чаті DBJU. Повні правила — <Link href="/legal/safe-deal">тут</Link>.</li>
            </ul>
          </section>

          <section id="insurance" className="dbju-help-section">
            <h2>DBJU Care</h2>
            <p>
              Необов&apos;язкова опція при бронюванні: випадкові пошкодження покриває DBJU — до оцінної вартості речі, а застава лишається
              недоторканою. Ціна залежить від вартості речі:{" "}
              {CARE_TIERS.map((t, i) => (i === CARE_TIERS.length - 1 ? `понад 10 тис. ₴ — ${t.fee} ₴` : `до ${t.upTo / 1000} тис. ₴ — ${t.fee} ₴`)).join(", ")}.
              Без DBJU Care збиток утримується із застави.
            </p>
          </section>

          <section id="faq" className="dbju-help-section">
            <h2>Часті запитання</h2>
            <ul>
              <li><strong>Чи можна забрати річ самому?</strong> Ні: у Києві річ привозить кур&apos;єр DBJU з оглядом DBJU Check, в інших містах — пошта.</li>
              <li><strong>Чи можна орендувати власну річ?</strong> Ні, бронювати можна лише чужі оголошення.</li>
              <li><strong>Як розраховується ціна?</strong> Від 3 діб діє тариф «3 доби», від 7 — тижневий (якщо власник їх вказав).</li>
              <li><strong>Максимальний термін оренди?</strong> 30 днів за одне бронювання, бронювати можна до 90 днів наперед.</li>
              <li><strong>Куди писати?</strong> <a href="mailto:support@dbju.com.ua">support@dbju.com.ua</a></li>
            </ul>
          </section>

          <section id="terms" className="dbju-help-section">
            <h2>Правила безпечної оренди</h2>
            <ul>
              <li>Повертайте річ у тому ж стані та комплектації, що й отримали.</li>
              <li>Не передавайте орендовану річ третім особам.</li>
              <li>Власник зобов&apos;язаний надати річ, що відповідає опису та фото.</li>
              <li>Спірні ситуації вирішуються за актами DBJU Check та через підтримку.</li>
            </ul>
          </section>

          <section id="privacy" className="dbju-help-section">
            <h2>Політика конфіденційності</h2>
            <p>
              Ми зберігаємо лише дані, потрібні для оренди. Публічно видно лише місто, а точну адресу бачить тільки кур&apos;єр DBJU.
              Повний текст — <Link href="/legal/privacy">Політика конфіденційності</Link>, умови
              сервісу — <Link href="/legal/terms">Правила користування</Link>.
            </p>
          </section>
        </div>
      </div>
      <Footer />
    </>
  );
}
