// Tiny ZIP reader (central directory + DecompressionStream) so compressed MusicXML (.mxl) imports with no library.
const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const MAX_UNPACKED = 64 * 1024 * 1024; // guard against zip bombs

async function inflateRaw(data) {
  const out = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
  if (out.byteLength > MAX_UNPACKED) throw new Error('Archive is too large');
  return new Uint8Array(out);
}

/** List entries: [{name, method, csize, usize, offset}] */
export function zipEntries(bytes) {
  let e = -1; for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (u32(bytes, i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('Not a zip file');
  const n = u16(bytes, e + 10); let p = u32(bytes, e + 16); const list = [];
  for (let i = 0; i < n; i++) {
    if (u32(bytes, p) !== 0x02014b50) throw new Error('Corrupt zip');
    const nl = u16(bytes, p + 28), xl = u16(bytes, p + 30), cl = u16(bytes, p + 32);
    list.push({ name: new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nl)), method: u16(bytes, p + 10), csize: u32(bytes, p + 20), usize: u32(bytes, p + 24), offset: u32(bytes, p + 42) });
    p += 46 + nl + xl + cl;
  }
  return list;
}

export async function zipRead(bytes, entry) {
  if (entry.usize > MAX_UNPACKED) throw new Error('Archive is too large');
  const o = entry.offset; if (u32(bytes, o) !== 0x04034b50) throw new Error('Corrupt zip');
  const start = o + 30 + u16(bytes, o + 26) + u16(bytes, o + 28); const raw = bytes.subarray(start, start + entry.csize);
  if (entry.method === 0) return raw;
  if (entry.method === 8) return inflateRaw(raw);
  throw new Error('Unsupported zip compression');
}

/** Return the score XML text from a .mxl archive (follows META-INF/container.xml, falls back to the first .xml). */
export async function mxlToXml(buffer) {
  const bytes = new Uint8Array(buffer); const list = zipEntries(bytes); const text = async (en) => new TextDecoder().decode(await zipRead(bytes, en));
  const cont = list.find((x) => x.name === 'META-INF/container.xml'); let target = null;
  if (cont) target = /full-path="([^"]+)"/.exec(await text(cont))?.[1] || null;
  const en = (target && list.find((x) => x.name === target)) || list.find((x) => /\.(xml|musicxml)$/i.test(x.name) && !/^META-INF\//i.test(x.name));
  if (!en) throw new Error('No score found inside the .mxl file');
  return text(en);
}
