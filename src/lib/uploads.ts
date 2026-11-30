import path from "path";

// Файли зберігаються в <проєкт>/uploads і віддаються через /api/uploads/<ім'я>
export const UPLOAD_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), "uploads");
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 40 * 1024 * 1024; // відео пакування / огляду — до 40 МБ
export const UPLOAD_NAME_RE = /^[a-f0-9]{32}\.(jpg|png|webp|gif|mp4|mov|webm)$/;

const URL_RE = /^\/api\/uploads\/[a-f0-9]{32}\.(jpg|png|webp|gif)$/;
const VIDEO_URL_RE = /^\/api\/uploads\/[a-f0-9]{32}\.(mp4|mov|webm)$/;

// Посилання на завантажене фото
export function isUploadUrl(v: unknown): v is string {
  return typeof v === "string" && URL_RE.test(v);
}

// Посилання на завантажене відео
export function isVideoUrl(v: unknown): v is string {
  return typeof v === "string" && VIDEO_URL_RE.test(v);
}

export const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
};

// Відео: MP4/MOV (контейнер ISO BMFF — «ftyp» з 4-го байта) або WebM (EBML)
export function detectVideoExt(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf.subarray(4, 8).toString("ascii") === "ftyp") {
    return buf.subarray(8, 10).toString("ascii") === "qt" ? "mov" : "mp4";
  }
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return "webm";
  return null;
}

// Визначаємо тип за вмістом файлу, а не за назвою чи заголовком браузера
export function detectImageExt(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return "webp";
  if (buf.subarray(0, 4).toString("ascii") === "GIF8") return "gif";
  return null;
}
