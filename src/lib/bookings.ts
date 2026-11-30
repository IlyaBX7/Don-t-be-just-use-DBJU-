import crypto from "crypto";
import type { Prisma, BookingStatus } from "@prisma/client";
import type { Booking, BookingAct, BookingParty } from "../types/booking";
import { CATEGORIES } from "./products";
import { toISODate } from "./dates";
import { postAddress, readSafetyProfile } from "./safeDeal";

// Статуси, при яких річ зайнята на ці дати
export const BLOCKING_STATUSES: BookingStatus[] = ["PAID", "PICKED_UP", "RETURNED", "DISPUTED"];

const partySelect = { id: true, name: true, avatar: true, avatarUrl: true, phone: true, safetyProfile: true } satisfies Prisma.UserSelect;

export const bookingInclude = {
  product: {
    select: {
      id: true,
      name: true,
      category: true,
      images: true,
      location: true,
      city: true,
      itemValue: true,
      depositAmount: true,
      rentalPricePerDay: true,
      price3Days: true,
      priceWeek: true,
    },
  },
  renter: { select: partySelect },
  owner: { select: partySelect },
  reviews: { select: { authorId: true } },
  dispute: true,
  messages: { where: { readAt: null }, select: { senderId: true } }, // для лічильника непрочитаних
  acts: { include: { createdBy: { select: { name: true, role: true } } } },
} satisfies Prisma.BookingInclude;

const photos = (v: Prisma.JsonValue | null): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

type BookingRow = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

function party(u: BookingRow["renter"]): BookingParty {
  return {
    id: u.id,
    name: u.name,
    avatar: u.avatar || u.name.slice(0, 2).toUpperCase(),
    avatarUrl: u.avatarUrl,
    phone: u.phone,
  };
}

function ownerPostAddress(profile: Prisma.JsonValue | null): string | null {
  const p = readSafetyProfile(profile);
  return p ? postAddress(p) : null;
}

const iso = (d: Date | null) => (d ? d.toISOString() : null);

function toApiAct(a: BookingRow["acts"][number]): BookingAct {
  const c = a.checklist && typeof a.checklist === "object" && !Array.isArray(a.checklist) ? (a.checklist as Record<string, unknown>) : {};
  return {
    id: a.id,
    kind: a.kind,
    byCourier: a.createdBy.role === "COURIER" || a.createdBy.role === "ADMIN",
    createdByName: a.createdBy.name,
    photos: photos(a.photos),
    video: a.video,
    checklist: { complete: c.complete === true, works: c.works === true, clean: c.clean === true },
    notes: a.notes,
    damageFound: a.damageFound,
    trackingNumber: a.trackingNumber,
    receiverVideo: a.receiverVideo,
    senderSignedAt: iso(a.senderSignedAt),
    receiverSignedAt: iso(a.receiverSignedAt),
    createdAt: a.createdAt.toISOString(),
  };
}

// viewerId — хто дивиться (для лічильника непрочитаних повідомлень).
// Увага: не передавайте цю функцію напряму в .map() — індекс потрапить у viewerId.
export function toApiBooking(b: BookingRow, viewerId?: string): Booking {
  const images = Array.isArray(b.product.images) ? b.product.images : [];
  const firstImage = typeof images[0] === "string" ? images[0] : null;
  // Точну адресу власника бачать лише власник і кур'єр; орендарю (крім старих бронювань із самовивозом) — лише місто
  const hideAddress = viewerId === b.renterId && b.deliveryMethod !== "PICKUP";
  return {
    id: b.id,
    code: b.code,
    status: b.status,
    product: {
      id: b.product.id,
      name: b.product.name,
      categoryKey: b.product.category,
      accentColor: CATEGORIES[b.product.category].accent,
      image: firstImage,
      location: hideAddress ? b.product.city ?? b.product.location.split(",")[0] : b.product.location,
      city: b.product.city,
      itemValue: b.product.itemValue ?? b.product.depositAmount,
      pricePerDay: b.product.rentalPricePerDay,
      price3Days: b.product.price3Days,
      priceWeek: b.product.priceWeek,
    },
    renter: party(b.renter),
    owner: party(b.owner),
    startDate: toISODate(b.startDate),
    endDate: toISODate(b.endDate),
    days: b.days,
    deliveryMethod: b.deliveryMethod,
    deliveryAddress: b.deliveryAddress,
    returnAddress: b.deliveryMethod === "POST" ? ownerPostAddress(b.owner.safetyProfile) : null,
    rentAmount: b.rentAmount,
    deliveryCost: b.deliveryCost,
    protection: b.protection,
    protectionCost: b.protectionCost,
    careLimit: b.careLimit,
    serviceFee: b.serviceFee,
    ownerCommission: b.ownerCommission,
    ownerPayout: b.ownerPayout,
    totalAmount: b.totalAmount,
    depositAmount: b.depositAmount,
    returnPhoto: b.returnPhoto,
    ownerNote: b.ownerNote,
    paidAt: b.paidAt.toISOString(),
    pickedUpAt: iso(b.pickedUpAt),
    returnedAt: iso(b.returnedAt),
    completedAt: iso(b.completedAt),
    cancelledAt: iso(b.cancelledAt),
    pickupPhotos: photos(b.pickupPhotos),
    handoverPhotos: photos(b.handoverPhotos),
    ownerCompensation: b.ownerCompensation,
    bonusUsed: b.bonusUsed,
    acts: b.acts.map(toApiAct),
    unreadMessages: viewerId ? b.messages.filter((m) => m.senderId !== viewerId).length : 0,
    dispute: b.dispute
      ? {
          status: b.dispute.status,
          reason: b.dispute.reason,
          photos: photos(b.dispute.photos),
          claimAmount: b.dispute.claimAmount,
          renterResponse: b.dispute.renterResponse,
          resolution: b.dispute.resolution,
          awardedFromDeposit: b.dispute.awardedFromDeposit,
          awardedFromFund: b.dispute.awardedFromFund,
          createdAt: b.dispute.createdAt.toISOString(),
          resolvedAt: iso(b.dispute.resolvedAt),
        }
      : null,
    reviewedByRenter: b.reviews.some((r) => r.authorId === b.renterId),
    reviewedByOwner: b.reviews.some((r) => r.authorId === b.ownerId),
  };
}

// Код замовлення: DBJU-4821-A3F9 (показується власнику чи кур'єру при передачі)
export function makeBookingCode(): string {
  const digits = crypto.randomInt(1000, 10000);
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `DBJU-${digits}-${suffix}`;
}

export function isPlusActive(plusUntil: Date | null): boolean {
  return Boolean(plusUntil && plusUntil > new Date());
}
