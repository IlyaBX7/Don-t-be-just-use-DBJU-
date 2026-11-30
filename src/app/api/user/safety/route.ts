import { NextResponse } from "next/server";
import { prisma } from "../../../../lib/prisma";
import { getCurrentUser, toPublicUser } from "../../../../lib/session";
import { parseSafetyProfile, readSafetyProfile } from "../../../../lib/safeDeal";

// Анкета безпеки «Безпечної угоди» (оренда поштою) і підписання Правил через Дія.Підпис.
// GET — поточна анкета; POST { profile } — зберегти анкету і підписати Правила.
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Потрібно увійти в акаунт" }, { status: 401 });
  return NextResponse.json({
    profile: readSafetyProfile(user.safetyProfile),
    signedAt: user.safetySignedAt?.toISOString() ?? null,
    isVerified: user.isVerified,
    phone: user.phone,
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Потрібно увійти в акаунт" }, { status: 401 });
  if (!user.isVerified) {
    return NextResponse.json({ error: "Спочатку підтвердьте особу через Дію або BankID у «Редагуванні профілю»" }, { status: 403 });
  }
  if (!user.phone) {
    return NextResponse.json({ error: "Додайте номер телефону в «Редагуванні профілю»" }, { status: 400 });
  }
  const body = await request.json().catch(() => ({}));
  const parsed = parseSafetyProfile(body.profile);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  if (body.acceptRules !== true) {
    return NextResponse.json({ error: "Ознайомтеся з Правилами безпечної угоди і підпишіть їх" }, { status: 400 });
  }
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { safetyProfile: parsed.profile as object, safetySignedAt: new Date() },
  });
  return NextResponse.json({ success: true, user: toPublicUser(updated) });
}
