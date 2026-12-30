// Generador de íconos PNG mínimos para la PWA.
// Ejecutar: node scripts/generate-icons.mjs
import fs from "fs";
import path from "path";
import zlib from "zlib";

const TOP = [58, 63, 66];
const BOTTOM = [26, 28, 30];

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcBuf), 0);
  return Buffer.concat([len, crcBuf, crc]);
}

function encodePNG(pixels, w, h) {
  const rowBytes = w * 4;
  const stride = rowBytes + 1;
  const raw = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    raw[y * stride] = 0; // filtro none
    pixels.copy(raw, y * stride + 1, y * rowBytes, (y + 1) * rowBytes);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function drawIcon(pixels, w, h, maskable) {
  const radius = maskable ? 0 : w * 0.19;
  const rect = (x0, y0, x1, y1, r, color) => {
    for (let y = Math.round(y0); y < Math.round(y1); y++) {
      for (let x = Math.round(x0); x < Math.round(x1); x++) {
        const dx = Math.max(x0 + r - x - 0.5, x + 0.5 - (x1 - r), 0);
        const dy = Math.max(y0 + r - y - 0.5, y + 0.5 - (y1 - r), 0);
        const alpha = r
          ? Math.min(1, Math.max(0, r - Math.hypot(dx, dy) + 0.5))
          : 1;
        if (!alpha) continue;
        const i = (y * w + x) * 4;
        const [red, green, blue] = color(y / h);
        const under = pixels[i + 3] / 255;
        [red, green, blue].forEach((value, k) => {
          pixels[i + k] = Math.round(
            under ? value * alpha + pixels[i + k] * (1 - alpha) : value
          );
        });
        pixels[i + 3] = Math.round(255 * Math.max(alpha, under));
      }
    }
  };
  const steel = (t) => TOP.map((from, k) => from + (BOTTOM[k] - from) * t);
  rect(0, 0, w, h, radius, steel);
  // Provisional: icono liso hasta tener el logo definitivo.
}

const dir = path.join(process.cwd(), "public/icons");
const icons = [
  ["icon-192", 192],
  ["icon-512", 512],
  ["icon-180", 180],
  ["icon-maskable-512", 512, true],
];
for (const [name, size, maskable = false] of icons) {
  const pixels = Buffer.alloc(size * size * 4, 0);
  drawIcon(pixels, size, size, maskable);
  fs.writeFileSync(
    path.join(dir, `${name}.png`),
    encodePNG(pixels, size, size)
  );
  console.log("Generado: " + name);
}

// Un archivo ICO puede contener directamente un PNG.
const pixels = Buffer.alloc(48 * 48 * 4, 0);
drawIcon(pixels, 48, 48, false);
const png = encodePNG(pixels, 48, 48);
const header = Buffer.alloc(22);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);
header[6] = header[7] = 48;
header.writeUInt16LE(1, 10);
header.writeUInt16LE(32, 12);
header.writeUInt32LE(png.length, 14);
header.writeUInt32LE(22, 18);
fs.writeFileSync("src/app/favicon.ico", Buffer.concat([header, png]));

console.log("Done.");
