// Generador de íconos PNG mínimos para la PWA.
// Ejecutar: node scripts/generate-icons.mjs
import fs from "fs";
import path from "path";
import zlib from "zlib";

const BG = [15, 23, 42]; // slate-900
const ACCENT = [56, 189, 248]; // sky-400
const WHITE = [255, 255, 255];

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

function writePNG(pixels, w, h, outPath) {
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

  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);

  fs.writeFileSync(outPath, png);
}

function drawIcon(pixels, w, h, maskable) {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.45;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const dx = x - cx;
      const dy = y - cy;
      if (maskable || dx * dx + dy * dy <= r * r) {
        pixels[i] = BG[0];
        pixels[i + 1] = BG[1];
        pixels[i + 2] = BG[2];
        pixels[i + 3] = 255;
      } else {
        pixels[i] = pixels[i + 1] = pixels[i + 2] = 0;
        pixels[i + 3] = 0;
      }
    }
  }

  // Android puede recortar el icono: el dibujo queda dentro del círculo seguro.
  const pad = Math.round(w * (maskable ? 0.25 : 0.2));
  const boxX = pad;
  const boxY = pad;
  const boxW = w - pad * 2;
  const boxH = h - pad * 2;
  const lineW = Math.max(2, Math.round(w * 0.025));

  function rect(x0, y0, x1, y1, color) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (x >= 0 && x < w && y >= 0 && y < h) {
          const i = (y * w + x) * 4;
          pixels[i] = color[0];
          pixels[i + 1] = color[1];
          pixels[i + 2] = color[2];
          pixels[i + 3] = 255;
        }
      }
    }
  }

  rect(boxX, boxY, boxX + boxW, boxY + lineW, WHITE);
  rect(boxX, boxY + boxH - lineW, boxX + boxW, boxY + boxH, WHITE);
  rect(boxX, boxY, boxX + lineW, boxY + boxH, WHITE);
  rect(boxX + boxW - lineW, boxY, boxX + boxW, boxY + boxH, WHITE);

  // Tres renglones: un punto y una línea, repartidos dentro del recuadro.
  const r2 = Math.round(w * 0.022);
  const dotX = Math.round(boxX + boxW * 0.24);
  for (const part of [0.28, 0.5, 0.72]) {
    const rowY = Math.round(boxY + boxH * part);
    rect(
      Math.round(boxX + boxW * 0.38),
      rowY - Math.floor(lineW / 2),
      Math.round(boxX + boxW * 0.8),
      rowY + Math.floor(lineW / 2),
      ACCENT
    );
    for (let dy = -r2; dy <= r2; dy++) {
      const half = Math.floor(Math.sqrt(r2 * r2 - dy * dy));
      rect(dotX - half, rowY + dy, dotX + half, rowY + dy, ACCENT);
    }
  }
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
  writePNG(pixels, size, size, path.join(dir, `${name}.png`));
  console.log("Generado: " + name);
}

console.log("Done.");
