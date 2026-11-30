import { NextResponse } from "next/server";
import { prisma } from "../../../../lib/prisma";
import { requireCourier } from "../../../../lib/adminGuard";
import { isUploadUrl, isVideoUrl } from "../../../../lib/uploads";
import { notify } from "../../../../lib/notify";

const MIN_PHOTOS = 2;
const MAX_PHOTOS = 8;

// POST /api/courier/acts { bookingId, kind, photos, video?, checklist, notes?, damageFound? }
// Кур'єр оглядає річ за стандартом DBJU Check і складає електронний акт; далі акт підписують сторони.
//   OUTBOUND — при заборі у власника (оренда ще не почалась)
//   RETURN   — при заборі в орендаря після оренди (порівняння з першими фото)
export async function POST(request: Request) {
  const g = await requireCourier();
  if (g.error) return g.error;
  const b = await request.json().catch(() => ({}));
  const kind = b.kind === "RETURN" ? "RETURN" : "OUTBOUND";

  const photos = Array.isArray(b.photos) ? [...new Set(b.photos as unknown[])] : [];
  if (photos.length < MIN_PHOTOS || photos.length > MAX_PHOTOS || !photos.every(isUploadUrl)) {
    return NextResponse.json({ error: `Сфотографуйте річ з усіх боків: ${MIN_PHOTOS}–${MAX_PHOTOS} фото` }, { status: 400 });
  }
  if (b.video !== undefined && b.video !== null && !isVideoUrl(b.video)) {
    return NextResponse.json({ error: "Некоректне відео" }, { status: 400 });
  }
  const c = (b.checklist ?? {}) as Record<string, unknown>;
  const checklist = { complete: c.complete === true, works: c.works === true, clean: c.clean === true };
  const notes = typeof b.notes === "string" ? b.notes.trim().slice(0, 1000) : "";
  const damageFound = b.damageFound === true;
  if (damageFound && notes.length < 5) {
    return NextResponse.json({ error: "Опишіть пошкодження в примітках" }, { status: 400 });
  }

  const booking = await prisma.booking.findUnique({
    where: { id: String(b.bookingId ?? "") },
    include: { acts: true, product: { select: { name: true } } },
  });
  if (!booking || booking.deliveryMethod !== "COURIER") {
    return NextResponse.json({ error: "Замовлення не знайдено" }, { status: 404 });
  }
  const expected = kind === "OUTBOUND" ? "PAID" : "PICKED_UP";
  if (booking.status !== expected) {
    return NextResponse.json({ error: kind === "OUTBOUND" ? "Річ уже передано орендарю" : "Оренда ще не почалась або вже завершена" }, { status: 409 });
  }
  if (booking.acts.some((a) => a.kind === kind)) {
    return NextResponse.json({ error: "Акт уже складено" }, { status: 409 });
  }

  await prisma.checkAct.create({
    data: {
      bookingId: booking.id,
      kind,
      createdById: g.courier.id,
      photos: photos as string[],
      video: b.video ?? null,
      checklist,
      notes: notes || null,
      damageFound,
    },
  });

  const name = booking.product.name;
  if (kind === "OUTBOUND") {
    await notify(booking.ownerId, {
      type: "ACT",
      title: "Підпишіть акт передачі кур'єру",
      body: `«${name}»: кур'єр DBJU оглянув річ і склав акт DBJU Check. Перевірте фото й підпишіть.`,
      link: "/profile/listings",
    });
  } else {
    await notify(booking.renterId, {
      type: "ACT",
      title: "Підпишіть акт повернення",
      body: `«${name}»: кур'єр DBJU оглянув річ${damageFound ? " і зафіксував пошкодження" : ""}. Перевірте акт і підпишіть.`,
      link: "/rentals",
    });
  }
  return NextResponse.json({ success: true }, { status: 201 });
}
