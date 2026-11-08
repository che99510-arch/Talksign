const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { toQR } = require('toqr');

const url = process.argv[2];
if (!url) {
  console.error('Usage: node scripts/make-expo-qr.cjs <Expo Go URL> [output.png]');
  process.exit(1);
}

const modules = toQR(url);
const count = Math.sqrt(modules.length);
const quietZone = 4;
const scale = 9;
const width = (count + quietZone * 2) * scale;
const rowBytes = width * 3 + 1;
const pixels = Buffer.alloc(rowBytes * width);

for (let y = 0; y < width; y++) {
  const moduleRow = Math.floor(y / scale) - quietZone;
  for (let x = 0; x < width; x++) {
    const moduleCol = Math.floor(x / scale) - quietZone;
    const dark = moduleRow >= 0 && moduleRow < count && moduleCol >= 0 && moduleCol < count
      && modules[moduleRow * count + moduleCol] === 0;
    const offset = y * rowBytes + 1 + x * 3;
    const color = dark ? [29, 25, 54] : [255, 255, 255];
    pixels[offset] = color[0];
    pixels[offset + 1] = color[1];
    pixels[offset + 2] = color[2];
  }
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 1) ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  chunk.write(type, 4, 4, 'ascii');
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, 8 + data.length)), 8 + data.length);
  return chunk;
}

const header = Buffer.alloc(13);
header.writeUInt32BE(width, 0);
header.writeUInt32BE(width, 4);
header[8] = 8;
header[9] = 2;
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  pngChunk('IHDR', header),
  pngChunk('IDAT', zlib.deflateSync(pixels)),
  pngChunk('IEND', Buffer.alloc(0)),
]);

const output = process.argv[3] ?? path.join(process.cwd(), 'expo-go-qr.png');
fs.writeFileSync(output, png);
console.log(`Saved QR for ${url} to ${output}`);
