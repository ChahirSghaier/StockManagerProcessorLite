const fs = require('fs');
const path = require('path');

const W = 164;
const H = 314;
const ROW_BYTES = W * 3;
const STRIDE = Math.ceil(ROW_BYTES / 4) * 4;
const PIXEL_OFFSET = 54;
const FILE_SIZE = PIXEL_OFFSET + STRIDE * H;

// Couleurs SMP Lite (BGR)
const BG = [0x1a, 0x29, 0x17];        // vert foncé #17291a
const ACCENT = [0x4a, 0x9e, 0x2e];     // vert accent #2e9e4a
const TEXT = [0xff, 0xff, 0xff];       // blanc

const buf = Buffer.alloc(FILE_SIZE);

// BMP file header (14 bytes)
buf.write('BM', 0, 'ascii');
buf.writeUInt32LE(FILE_SIZE, 2);
buf.writeUInt32LE(PIXEL_OFFSET, 10);

// DIB header (40 bytes)
buf.writeUInt32LE(40, 14);            // header size
buf.writeInt32LE(W, 18);              // width
buf.writeInt32LE(H, 22);              // height (positive = bottom-up)
buf.writeUInt16LE(1, 26);             // planes
buf.writeUInt16LE(24, 28);            // bpp

// Pixel data (bottom-up, BGR)
for (let y = 0; y < H; y++) {
  const rowStart = PIXEL_OFFSET + (H - 1 - y) * STRIDE;
  for (let x = 0; x < W; x++) {
    const p = rowStart + x * 3;
    // Dégradé vertical subtil
    const t = y / H;
    if (t < 0.08) {
      // Bande étroite en haut avec l'accent
      buf[p] = ACCENT[0];     // B
      buf[p + 1] = ACCENT[1]; // G
      buf[p + 2] = ACCENT[2]; // R
    } else {
      // Fond foncé avec léger dégradé
      const fade = 1 - (t - 0.08) / 0.92;
      buf[p] = Math.round(BG[0] * (1 + fade * 0.15));
      buf[p + 1] = Math.round(BG[1] * (1 + fade * 0.15));
      buf[p + 2] = Math.round(BG[2] * (1 + fade * 0.15));
    }
  }
}

const outPath = path.join(__dirname, '..', 'build', 'installer-sidebar.bmp');
fs.writeFileSync(outPath, buf);
console.log(`Sidebar BMP créée : ${outPath} (${W}x${H}, ${FILE_SIZE} octets)`);
