import type { Prisma } from "@prisma/client";

// Завершення оренди і суперечки про пошкодження (бізнес-план, стандарт DBJU Check):
// нове пошкодження покриває DBJU Care (якщо орендар обрав опцію — до оцінної вартості речі),
// решту — застава. Оплата поки симульована: суми лише фіксуються в базі.

export const MAX_CLAIM_PHOTOS = 6;

type Tx = Prisma.TransactionClient;

// Річ повернулась власнику: лічильник оренд +1, товар знову доступний
export async function finishRental(tx: Tx, booking: { id: string; productId: string }, data: Prisma.BookingUpdateInput) {
  await tx.product.update({ where: { id: booking.productId }, data: { rentalCount: { increment: 1 } } });
  await tx.product.updateMany({ where: { id: booking.productId, status: "RENTED" }, data: { status: "AVAILABLE" } });
  return tx.booking.update({ where: { id: booking.id }, data: { status: "COMPLETED", completedAt: new Date(), ...data } });
}

// Максимальна компенсація: застава + покриття DBJU Care
export const maxCompensation = (b: { depositAmount: number; careLimit: number }) => b.depositAmount + b.careLimit;

// Скільки покриває DBJU Care (fromFund) і скільки утримується із застави
export function splitCompensation(amount: number, deposit: number, careLimit: number) {
  const fromFund = Math.min(amount, careLimit);
  const fromDeposit = Math.min(amount - fromFund, deposit);
  return { fromDeposit, fromFund, total: fromDeposit + fromFund, depositReturned: deposit - fromDeposit };
}

export async function resolveDispute(
  tx: Tx,
  booking: { id: string; productId: string; depositAmount: number; careLimit: number },
  disputeId: string,
  amount: number,
  resolution: string,
  resolvedById: string | null
) {
  const c = splitCompensation(amount, booking.depositAmount, booking.careLimit);
  await tx.dispute.update({
    where: { id: disputeId },
    data: {
      status: "RESOLVED",
      resolution: resolution.slice(0, 2000),
      awardedFromDeposit: c.fromDeposit,
      awardedFromFund: c.fromFund,
      resolvedById,
      resolvedAt: new Date(),
    },
  });
  await finishRental(tx, booking, { ownerCompensation: c.total });
  return c;
}
