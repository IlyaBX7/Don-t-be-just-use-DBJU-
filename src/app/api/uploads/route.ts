import crypto from "crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "../../../lib/session";
import { MAX_UPLOAD_BYTES, MAX_VIDEO_BYTES, MIME_BY_EXT, detectImageExt, detectVideoExt } from "../../../lib/uploads";
import { getStorage } from "../../../lib/storage";
import { processImage, type ImageKind } from "../../../lib/images";
import { hit } from "../../../lib/rateLimit";

// POST /api/uploads?kind=product|avatar|report|video (multipart/form-data, поле "file") → { url }
// Фото стискається у WebP, зменшується і очищується від метаданих (EXIF/GPS).
// Відео (kind=video: пакування, розпакування, огляд DBJU Check) зберігається як є — MP4, MOV або WebM до 40 МБ.
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Потрібно увійти в акаунт" }, { status: 401 });
  if (!(await hit(`upload:${user.id}`, 60, 60 * 60 * 1000))) {
    return NextResponse.json({ error: "Забагато завантажень. Спробуйте пізніше." }, { status: 429 });
  }
  const kindParam = new URL(request.url).searchParams.get("kind");
  if (kindParam === "video") return uploadVideo(request);
  const kind: ImageKind = kindParam === "avatar" || kindParam === "report" ? kindParam : "product";

  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return NextResponse.json({ error: "Некоректний запит" }, { status: 400 });
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Файл не передано" }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: "Фото завелике (максимум 5 МБ)" }, { status: 413 });
  }

  const buf = Buffer.from(await file.arrayBuffer());
  const ext = detectImageExt(buf);
  if (!ext) {
    return NextResponse.json({ error: "Підтримуються лише JPG, PNG, WEBP або GIF" }, { status: 415 });
  }

  let processed: Buffer;
  try {
    processed = await processImage(buf, kind);
  } catch {
    return NextResponse.json({ error: "Не вдалося обробити фото. Спробуйте інший файл." }, { status: 415 });
  }

  const name = `${crypto.randomBytes(16).toString("hex")}.webp`;
  try {
    await getStorage().put(name, processed, MIME_BY_EXT.webp);
  } catch (error) {
    console.error("Помилка збереження фото:", error);
    return NextResponse.json({ error: "Не вдалося зберегти фото. Спробуйте ще раз." }, { status: 502 });
  }

  return NextResponse.json({ url: `/api/uploads/${name}` }, { status: 201 });
}

async function uploadVideo(request: Request) {
  // Розмір перевіряємо ще до читання тіла, щоб не тримати в пам'яті завеликий файл
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_VIDEO_BYTES + 1024 * 1024) {
    return NextResponse.json({ error: "Відео завелике (максимум 40 МБ). Зніміть коротше відео." }, { status: 413 });
  }
  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return NextResponse.json({ error: "Некоректний запит" }, { status: 400 });
  }
  if (!(file instanceof File)) return NextResponse.json({ error: "Файл не передано" }, { status: 400 });
  if (file.size > MAX_VIDEO_BYTES) {
    return NextResponse.json({ error: "Відео завелике (максимум 40 МБ). Зніміть коротше відео." }, { status: 413 });
  }
  const buf = Buffer.from(await file.arrayBuffer());
  const ext = detectVideoExt(buf);
  if (!ext) return NextResponse.json({ error: "Підтримуються відео MP4, MOV або WebM" }, { status: 415 });

  const name = `${crypto.randomBytes(16).toString("hex")}.${ext}`;
  try {
    await getStorage().put(name, buf, MIME_BY_EXT[ext]);
  } catch (error) {
    console.error("Помилка збереження відео:", error);
    return NextResponse.json({ error: "Не вдалося зберегти відео. Спробуйте ще раз." }, { status: 502 });
  }
  return NextResponse.json({ url: `/api/uploads/${name}` }, { status: 201 });
}
