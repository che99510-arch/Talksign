const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function base64ToBytes(encoded: string): Uint8Array {
  const clean = encoded.replace(/[^A-Za-z0-9+/]/g, '');
  const output = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let buffer = 0;
  let bits = 0;
  let index = 0;
  for (const char of clean) {
    buffer = (buffer << 6) | BASE64.indexOf(char);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      output[index] = (buffer >> bits) & 0xff;
      index += 1;
    }
  }
  return output.subarray(0, index);
}

export function pcmBytes(data: string | Int16Array | Float32Array): Uint8Array {
  if (typeof data === 'string') return base64ToBytes(data);
  if (data instanceof Int16Array) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  const pcm = new Int16Array(data.length);
  for (let i = 0; i < data.length; i += 1) {
    pcm[i] = Math.max(-32768, Math.min(32767, Math.round(data[i] * 32767)));
  }
  return new Uint8Array(pcm.buffer);
}
