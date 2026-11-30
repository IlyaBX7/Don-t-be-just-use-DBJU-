import type { ProductCategoryKey } from "./product";

export type BookingStatus = "PAID" | "PICKED_UP" | "RETURNED" | "DISPUTED" | "COMPLETED" | "CANCELLED";
export type DeliveryMethod = "PICKUP" | "COURIER" | "POST";

// Електронний акт DBJU Check (огляд і фото стану речі при передачі, з підписами сторін)
export interface BookingAct {
  id: string;
  kind: "OUTBOUND" | "RETURN"; // OUTBOUND — від власника до орендаря, RETURN — назад
  byCourier: boolean; // склав кур'єр DBJU (інакше — відправник у «Безпечній угоді»)
  createdByName: string;
  photos: string[];
  video: string | null;
  checklist: { complete: boolean; works: boolean; clean: boolean };
  notes: string | null;
  damageFound: boolean;
  trackingNumber: string | null; // ТТН
  receiverVideo: string | null; // відео розпакування
  senderSignedAt: string | null;
  receiverSignedAt: string | null;
  createdAt: string;
}

export interface BookingDispute {
  status: "OPEN" | "CONTESTED" | "RESOLVED";
  reason: string;
  photos: string[];
  claimAmount: number;
  renterResponse: string | null;
  resolution: string | null;
  awardedFromDeposit: number;
  awardedFromFund: number;
  createdAt: string;
  resolvedAt: string | null;
}

export interface BookingParty {
  id: string;
  name: string;
  avatar: string;
  avatarUrl: string | null;
  phone: string | null;
}

// Бронювання у форматі API (/api/bookings)
export interface Booking {
  id: string;
  code: string;
  status: BookingStatus;
  product: {
    id: string;
    name: string;
    categoryKey: ProductCategoryKey;
    accentColor: string;
    image: string | null;
    location: string;
    city: string | null;
    itemValue: number; // оцінна вартість (оголошена цінність посилки)
    pricePerDay: number;
    price3Days: number | null;
    priceWeek: number | null;
  };
  renter: BookingParty;
  owner: BookingParty;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD, включно
  days: number;
  deliveryMethod: DeliveryMethod;
  deliveryAddress: string | null; // куди доставити орендарю: адреса в Києві або відділення пошти
  returnAddress: string | null; // «Безпечна угода»: відділення власника для повернення
  rentAmount: number;
  deliveryCost: number;
  protection: boolean;
  protectionCost: number; // ціна DBJU Care
  careLimit: number; // до якої суми DBJU Care покриває пошкодження (0 — Care не обрано)
  serviceFee: number; // сервісний збір орендаря (у поточній моделі 0)
  ownerCommission: number; // комісія DBJU з власника (30% кур'єр / 15% пошта)
  ownerPayout: number; // отримує власник
  totalAmount: number;
  depositAmount: number;
  returnPhoto: string | null;
  ownerNote: string | null;
  paidAt: string;
  pickedUpAt: string | null;
  returnedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  pickupPhotos: string[]; // фото стану при отриманні (орендар)
  handoverPhotos: string[]; // фото стану при передачі (власник)
  ownerCompensation: number; // компенсація власнику за пошкодження
  bonusUsed: number;
  acts: BookingAct[];
  unreadMessages: number;
  dispute: BookingDispute | null;
  reviewedByRenter: boolean;
  reviewedByOwner: boolean;
}
