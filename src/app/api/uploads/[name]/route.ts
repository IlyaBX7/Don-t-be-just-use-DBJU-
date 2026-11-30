import { NextResponse, type NextRequest } from "next/server";
import { MIME_BY_EXT, UPLOAD_NAME_RE } from "../../../../lib/uploads";
import { getStorage } from "../../../../lib/storage";

// GET /api/uploads/:name — віддає фото зі сховища (локальна папка або хмара)
export async function GET(req: NextRequest, ctx: RouteContext<"/api/uploads/[name]">) {
  const { name } = await ctx.params;
  if (!UPLOAD_NAME_RE.test(name)) {
    return NextResponse.json({ error: "Не знайдено" }, { status: 404 });
  }
  try {
    const data = await getStorage().get(name);
    if (!data) return NextResponse.json({ error: "Не знайдено" }, { status: 404 });
    const ext = name.split(".").pop()!;
    const headers: Record<string, string> = {
      "Content-Type": MIME_BY_EXT[ext],
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Accept-Ranges": "bytes",
    };
    // Відео в Safari відтворюється лише з підтримкою часткових запитів (Range)
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
    if (range && (range[1] || range[2])) {
      const size = data.length;
      let start = range[1] ? Number(range[1]) : size - Number(range[2]);
      let end = range[1] && range[2] ? Number(range[2]) : size - 1;
      start = Math.max(0, start);
      end = Math.min(end, size - 1);
      if (start > end) {
        return new NextResponse(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
      }
      return new NextResponse(new Uint8Array(data.subarray(start, end + 1)), {
        status: 206,
        headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
      });
    }
    return new NextResponse(new Uint8Array(data), { headers });
  } catch (error) {
    console.error("Помилка читання фото:", error);
    return NextResponse.json({ error: "Сховище тимчасово недоступне" }, { status: 502 });
  }
}
