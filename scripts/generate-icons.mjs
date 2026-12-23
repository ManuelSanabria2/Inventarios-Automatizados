// Generador de íconos PNG mínimos para la PWA.
// Ejecutar: node scripts/generate-icons.mjs
import fs from "fs";
import path from "path";
import zlib from "zlib";

const BG = [15, 23, 42]; // slate-900
const ACCENT = [56, 189, 248]; // sky-400
const WHITE = [255, 255, 255];

function crc32(buf) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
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

  const idat = zlib.deflateRawSync(raw);

  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);

  fs.writeFileSync(outPath, png);
}

function drawIcon(pixels, w, h) {
  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) * 0.45;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) {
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

  const pad = w * 0.2;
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

  const innerPad = lineW * 3;
  rect(
    boxX + innerPad,
    boxY + innerPad,
    boxX + boxW - innerPad,
    boxY + innerPad + lineW,
    ACCENT
  );
  rect(
    boxX + innerPad,
    boxY + innerPad * 5,
    boxX + boxW - innerPad,
    boxY + innerPad * 5 + lineW,
    ACCENT
  );
  rect(
    boxX + innerPad,
    boxY + innerPad * 7,
    boxX + boxW - innerPad,
    boxY + innerPad * 7 + lineW,
    ACCENT
  );

  const r2 = Math.max(2, Math.round(w * 0.018));
  const cxIcon = Math.round(boxX + innerPad * 1.5);
  for (const cy2 of [
    boxY + innerPad * 4,
    boxY + innerPad * 6,
    boxY + innerPad * 8,
  ]) {
    for (let dy = -r2; dy <= r2; dy++) {
      for (let dx = -r2; dx <= r2; dx++) {
        if (dx * dx + dy * dy <= r2 * r2) {
          const x = cxIcon + dx;
          const y = Math.round(cy2) + dy;
          if (x >= 0 && x < w && y >= 0 && y < h) {
            const i = (y * w + x) * 4;
            pixels[i] = ACCENT[0];
            pixels[i + 1] = ACCENT[1];
            pixels[i + 2] = ACCENT[2];
            pixels[i + 3] = 255;
          }
        }
      }
    }
  }
}

const dir = path.join(process.cwd(), "public/icons");
const sizes = [192, 512, 180];
for (const size of sizes) {
  const pixels = Buffer.alloc(size * size * 4, 0);
  drawIcon(pixels, size, size);
  writePNG(pixels, size, size, path.join(dir, `icon-${size}.png`));
  console.log("Generado: icon-" + size + "px");
}

console.log("Done.");
