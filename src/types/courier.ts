import type { BookingAct } from "./booking";

// Етап роботи кур'єра з замовленням
export type CourierStage =
  | "COLLECT_FROM_OWNER" // забрати у власника: огляд, фото, акт
  | "AWAIT_OWNER_SIGN" // акт складено, чекаємо підпис власника
  | "DELIVER_TO_RENTER" // везти орендарю, той перевіряє й підписує
  | "COLLECT_FROM_RENTER" // забрати в орендаря після оренди: огляд і порівняння з першими фото
  | "AWAIT_RENTER_SIGN" // акт повернення складено, чекаємо підпис орендаря
  | "RETURN_TO_OWNER"; // везти власнику, той перевіряє й підписує

export interface CourierParty {
  name: string;
  phone: string | null;
  address: string;
}

export interface CourierTask {
  bookingId: string;
  code: string;
  stage: CourierStage;
  date: string; // YYYY-MM-DD — коли виконати
  product: { id: string; name: string; image: string | null; itemValue: number; includedKit: string[] };
  owner: CourierParty;
  renter: CourierParty;
  care: boolean;
  depositAmount: number;
  outbound: BookingAct | null; // перший акт — для порівняння при поверненні
  back: BookingAct | null;
}
