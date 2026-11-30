import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "../../../lib/prisma";
import { getCurrentUser } from "../../../lib/session";
import {
  BLOCKING_STATUSES,
  bookingInclude,
  isPlusActive,
  makeBookingCode,
  toApiBooking,
} from "../../../lib/bookings";
import { daysInclusive, isISODate, parseISODate, todayISO, addDays, formatDay, formatRange, toISODate } from "../../../lib/dates";
import { notify } from "../../../lib/notify";
import { bonusBalance } from "../../../lib/referrals";
import { ACTIVE_RENTAL_STATUSES } from "../../../lib/products";
import { quote, isCourierCity, POST_MIN_DAYS, COURIER_CITY, type DeliveryMethod } from "../../../lib/pricing";
import { postAddress, readSafetyProfile } from "../../../lib/safeDeal";

const MAX_DAYS = 30;
const MAX_AHEAD_DAYS = 90;

class BookingError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

// GET /api/bookings?role=renter (мої оренди) | role=owner (бронювання моїх речей)
export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Потрібно увійти в акаунт" }, { status: 401 });

  const role = request.nextUrl.searchParams.get("role") === "owner" ? "owner" : "renter";
  const bookings = await prisma.booking.findMany({
    where: role === "owner" ? { ownerId: user.id } : { renterId: user.id },
    include: bookingInclude,
    orderBy: [{ startDate: "asc" }, { createdAt: "asc" }],
  });
  return NextResponse.json(bookings.map((b) => toApiBooking(b, user.id)));
}

// POST /api/bookings — бронювання та «оплата» оренди
export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) throw new BookingError("Потрібно увійти в акаунт", 401);

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") throw new BookingError("Некоректний запит");
    const { productId, startDate, endDate } = body;
    // Київ — кур'єр DBJU; уся Україна — «Безпечна угода» поштою. Самовивозу немає.
    const deliveryMethod = body.deliveryMethod as DeliveryMethod;
    const courierAddress =
      typeof body.deliveryAddress === "string" ? body.deliveryAddress.trim().replace(/\s+/g, " ").slice(0, 200) : "";

    if (typeof productId !== "string") throw new BookingError("Не вказано товар");
    if (!isISODate(startDate) || !isISODate(endDate)) throw new BookingError("Оберіть дати оренди");
    if (deliveryMethod !== "COURIER" && deliveryMethod !== "POST") throw new BookingError("Оберіть спосіб доставки");
    if (deliveryMethod === "COURIER" && courierAddress.length < 5) {
      throw new BookingError("Вкажіть адресу в Києві, куди кур'єр привезе річ");
    }
    const safety = readSafetyProfile(user.safetyProfile);
    if (deliveryMethod === "POST" && (!user.safetySignedAt || !safety)) {
      throw new BookingError("Для оренди поштою заповніть анкету безпеки й підпишіть Правила безпечної угоди", 403);
    }

    const today = todayISO();
    if (startDate < today) throw new BookingError("Не можна бронювати минулі дати");
    if (startDate > addDays(today, MAX_AHEAD_DAYS)) {
      throw new BookingError(`Бронювати можна не більше ніж на ${MAX_AHEAD_DAYS} днів наперед`);
    }
    if (endDate < startDate) throw new BookingError("Дата повернення раніше дати отримання");
    const days = daysInclusive(startDate, endDate);
    if (days > MAX_DAYS) throw new BookingError(`Максимальний термін оренди — ${MAX_DAYS} днів`);

    const created = await prisma.$transaction(async (tx) => {
      // Блокуємо рядок товару, щоб два бронювання не зайняли ті самі дати одночасно
      await tx.$queryRaw`SELECT id FROM Product WHERE id = ${productId} FOR UPDATE`;
      const product = await tx.product.findUnique({ where: { id: productId } });
      if (!product || product.status === "HIDDEN") throw new BookingError("Товар недоступний", 404);
      const owner = await tx.user.findUnique({ where: { id: product.ownerId }, select: { blockedAt: true } });
      if (owner?.blockedAt) throw new BookingError("Товар недоступний", 404);
      if (user.blockedAt) throw new BookingError("Ваш акаунт заблоковано. Зверніться в підтримку.", 403);
      if (product.ownerId === user.id) throw new BookingError("Не можна орендувати власну річ");

      // Поки річ в орендаря (або чекає підтвердження повернення) — нові бронювання закриті
      const activeRental = await tx.booking.findFirst({
        where: { productId, status: { in: [...ACTIVE_RENTAL_STATUSES] } },
        orderBy: { endDate: "desc" },
      });
      if (activeRental) {
        throw new BookingError(
          activeRental.status === "RETURNED"
            ? "Річ щойно повернули — бронювання відкриється, щойно власник підтвердить її стан."
            : `Річ зараз в оренді до ${formatDay(toISODate(activeRental.endDate))}. Бронювання відкриється після повернення.`,
          409
        );
      }
      if (days < product.minRentDays) {
        throw new BookingError(`Мінімальний термін оренди цієї речі — ${product.minRentDays} дн.`);
      }
      if (deliveryMethod === "COURIER" && !isCourierCity(product.city)) {
        throw new BookingError(`Кур'єр DBJU поки працює лише в м. ${COURIER_CITY}. Цю річ можна орендувати поштою.`);
      }
      if (deliveryMethod === "POST") {
        if (!product.shippable) throw new BookingError("Цю річ не відправляють поштою — лише кур'єром DBJU по Києву");
        if (days < POST_MIN_DAYS) throw new BookingError(`Мінімальний строк оренди поштою — ${POST_MIN_DAYS} днів`);
      }

      const conflict = await tx.booking.findFirst({
        where: {
          productId,
          status: { in: BLOCKING_STATUSES },
          startDate: { lte: parseISODate(endDate) },
          endDate: { gte: parseISODate(startDate) },
        },
      });
      if (conflict) throw new BookingError("Ці дати вже зайняті. Оберіть інші.", 409);

      const itemValue = product.itemValue ?? product.depositAmount;
      const care = body.care === true;
      const q = quote(
        {
          pricePerDay: product.rentalPricePerDay,
          price3Days: product.price3Days,
          priceWeek: product.priceWeek,
        },
        days,
        deliveryMethod,
        { care, itemValue, isPlus: isPlusActive(user.plusUntil) }
      );

      // Бонуси реферальної програми: зменшують суму для орендаря, власник отримує свою частку повністю
      let bonusUsed = 0;
      if (body.useBonus === true) {
        await tx.$queryRaw`SELECT id FROM User WHERE id = ${user.id} FOR UPDATE`;
        const balance = await bonusBalance(user.id, tx);
        bonusUsed = Math.max(0, Math.min(balance, q.rentAmount - q.plusDiscount + q.careFee));
      }

      const created = await tx.booking.create({
        data: {
          bonusUsed,
          code: makeBookingCode(),
          productId,
          renterId: user.id,
          ownerId: product.ownerId,
          startDate: parseISODate(startDate),
          endDate: parseISODate(endDate),
          days,
          deliveryMethod,
          // Куди доставити: адреса в Києві для кур'єра або відділення пошти з анкети безпеки
          deliveryAddress: deliveryMethod === "COURIER" ? `${COURIER_CITY}, ${courierAddress}` : postAddress(safety!),
          // Розподіл грошей за бізнес-планом: комісія DBJU з власника 30% (кур'єр) або 15% (пошта)
          rentAmount: q.rentAmount,
          serviceFee: 0,
          ownerCommission: q.ownerCommission,
          ownerPayout: q.ownerPayout,
          deliveryCost: q.deliveryCost,
          protection: care, // DBJU Care — окрема опція
          protectionCost: q.careFee,
          careLimit: care ? itemValue : 0,
          totalAmount: q.totalAmount - bonusUsed,
          depositAmount: product.depositAmount,
        },
        include: bookingInclude,
      });
      if (bonusUsed > 0) {
        await tx.bonusTransaction.create({
          data: { userId: user.id, amount: -bonusUsed, reason: "BOOKING", bookingId: created.id, uniqueKey: `use:${created.id}` },
        });
      }
      return created;
    });

    const range = formatRange(startDate, endDate);
    await notify(created.ownerId, {
      type: "NEW_BOOKING",
      title: "Нове бронювання",
      body:
        deliveryMethod === "POST"
          ? `${user.name} орендує «${created.product.name}» на ${range} поштою. Відправте річ протягом 24 годин: відео пакування + ТТН. Ви отримаєте ${created.ownerPayout} ₴.`
          : `${user.name} орендує «${created.product.name}» на ${range}. Кур'єр DBJU забере річ ${formatDay(startDate)}. Ви отримаєте ${created.ownerPayout} ₴.`,
      link: "/profile/listings",
    });
    if (deliveryMethod === "COURIER") {
      const couriers = await prisma.user.findMany({ where: { role: "COURIER", blockedAt: null }, select: { id: true } });
      for (const c of couriers) {
        await notify(c.id, {
          type: "COURIER_TASK",
          title: "Нове замовлення для кур'єра",
          body: `«${created.product.name}»: забрати у власника ${formatDay(startDate)}, повернути ${formatDay(endDate)}.`,
          link: "/courier",
        });
      }
    }

    return NextResponse.json(toApiBooking(created, user.id), { status: 201 });
  } catch (error) {
    if (error instanceof BookingError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Помилка бронювання:", error);
    return NextResponse.json({ error: "Не вдалося оформити бронювання" }, { status: 500 });
  }
}
