// Optical music recognition (sheet PDF / photo -> MusicXML) through the optional Audiveris CLI.
// Audiveris is NOT bundled (Java, AGPL): install it where the server runs and set AUDIVERIS_CMD (path to the Audiveris launcher).
// The browser then converts the returned MusicXML with the same code as a normal .musicxml import.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import AdmZip from 'adm-zip';

export const MAX_BYTES = 20 * 1024 * 1024;
const TIMEOUT_MS = Number(process.env.OMR_TIMEOUT_MS) || 240_000;

/** Sniff the real type from magic bytes (never trust the file name / content-type). Returns pdf|png|jpg|tiff|null. */
export function sniff(buf) {
  if (buf.length < 12) return null;
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (buf[0] === 0x89 && buf.subarray(1, 4).toString('latin1') === 'PNG') return 'png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  const h = buf.subarray(0, 4).toString('latin1'); if (h === 'II*\0' || h === 'MM\0*') return 'tiff';
  return null;
}

export const omrAvailable = (cmd = process.env.AUDIVERIS_CMD) => !!cmd && fs.existsSync(cmd);

/** Pull the MusicXML text out of an Audiveris output folder (.mxl zip preferred, else .xml/.musicxml). */
export function readMusicXml(dir) {
  const files = fs.readdirSync(dir, { recursive: true }).map(String);
  const mxl = files.find((f) => /\.mxl$/i.test(f));
  if (mxl) {
    const zip = new AdmZip(path.join(dir, mxl)); let rootPath = null;
    try { rootPath = /full-path="([^"]+)"/.exec(zip.readAsText('META-INF/container.xml'))?.[1] || null; } catch { /* no container */ }
    const entry = (rootPath && zip.getEntry(rootPath)) || zip.getEntries().find((e) => !e.isDirectory && /\.(xml|musicxml)$/i.test(e.entryName) && !/^META-INF\//i.test(e.entryName));
    if (entry) return zip.readAsText(entry);
  }
  const xml = files.find((f) => /\.(musicxml|xml)$/i.test(f)); return xml ? fs.readFileSync(path.join(dir, xml), 'utf8') : null;
}

let busy = 0; // one recognition at a time: Audiveris is CPU/RAM heavy
/** Run recognition. opts.cmd / opts.args (fn(inputFile, outDir) => argv) exist for tests. Throws Error with .status for the HTTP layer. */
export async function recognize(buf, opts = {}) {
  const cmd = opts.cmd || process.env.AUDIVERIS_CMD;
  if (!omrAvailable(cmd)) throw Object.assign(new Error('Sheet recognition is not installed on this server (set AUDIVERIS_CMD).'), { status: 501 });
  const kind = sniff(buf); if (!kind) throw Object.assign(new Error('Unsupported file. Use a PDF, PNG, JPG or TIFF.'), { status: 415 });
  if (buf.length > MAX_BYTES) throw Object.assign(new Error('File too large (max 20 MB).'), { status: 413 });
  if (busy >= 1) throw Object.assign(new Error('Another sheet is being read. Try again in a minute.'), { status: 429 });
  busy++;
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'gitarista-omr-'));
  try {
    const input = path.join(work, `in-${crypto.randomBytes(4).toString('hex')}.${kind}`), out = path.join(work, 'out');
    fs.mkdirSync(out); fs.writeFileSync(input, buf);
    const args = (opts.args || ((i, o) => ['-batch', '-transcribe', '-export', '-output', o, '--', i]))(input, out);
    await new Promise((resolve, reject) => execFile(cmd, args, { timeout: TIMEOUT_MS, windowsHide: true, maxBuffer: 8 << 20 }, (err, _so, se) => (err ? reject(Object.assign(new Error('Recognition failed: ' + (String(se).trim().split('\n').pop() || err.message)), { status: 422 })) : resolve())));
    const xml = readMusicXml(out);
    if (!xml) throw Object.assign(new Error('No music was recognized. Try a sharper, straight, high-contrast scan (standard notation or tab, one part at a time).'), { status: 422 });
    return xml;
  } finally { busy--; fs.rmSync(work, { recursive: true, force: true }); }
}
