import { NextResponse } from "next/server";
import { prisma } from "../../../../lib/prisma";
import { requireCourier } from "../../../../lib/adminGuard";
import { bookingInclude, toApiBooking } from "../../../../lib/bookings";
import { addDays, toISODate, todayISO } from "../../../../lib/dates";
import type { CourierStage, CourierTask } from "../../../../types/courier";

// GET /api/courier/tasks — замовлення з доставкою кур'єром DBJU, які потребують дії
export async function GET() {
  const g = await requireCourier();
  if (g.error) return g.error;

  const horizon = addDays(todayISO(), 2); // показуємо завдання на найближчі дні
  const rows = await prisma.booking.findMany({
    where: { deliveryMethod: "COURIER", status: { in: ["PAID", "PICKED_UP"] } },
    include: { ...bookingInclude, product: { select: { ...bookingInclude.product.select, includedKit: true } } },
    orderBy: [{ startDate: "asc" }],
  });

  const tasks: CourierTask[] = [];
  for (const row of rows) {
    const b = toApiBooking(row); // повна адреса власника — кур'єру потрібна
    const outbound = b.acts.find((a) => a.kind === "OUTBOUND") ?? null;
    const back = b.acts.find((a) => a.kind === "RETURN") ?? null;
    let stage: CourierStage;
    let date: string;
    if (b.status === "PAID") {
      date = b.startDate;
      stage = !outbound ? "COLLECT_FROM_OWNER" : !outbound.senderSignedAt ? "AWAIT_OWNER_SIGN" : "DELIVER_TO_RENTER";
    } else {
      date = b.endDate;
      stage = !back ? "COLLECT_FROM_RENTER" : !back.senderSignedAt ? "AWAIT_RENTER_SIGN" : "RETURN_TO_OWNER";
    }
    if (date > horizon && (stage === "COLLECT_FROM_OWNER" || stage === "COLLECT_FROM_RENTER")) continue;
    const kit = Array.isArray(row.product.includedKit) ? row.product.includedKit.filter((x): x is string => typeof x === "string") : [];
    tasks.push({
      bookingId: b.id,
      code: b.code,
      stage,
      date,
      product: { id: b.product.id, name: b.product.name, image: b.product.image, itemValue: b.product.itemValue, includedKit: kit },
      owner: { name: b.owner.name, phone: b.owner.phone, address: row.product.location },
      renter: { name: b.renter.name, phone: b.renter.phone, address: b.deliveryAddress ?? "" },
      care: b.protection,
      depositAmount: b.depositAmount,
      outbound,
      back,
    });
  }
  tasks.sort((a, b) => a.date.localeCompare(b.date));
  return NextResponse.json({ today: todayISO(), tasks, generatedAt: toISODate(new Date()) });
}
