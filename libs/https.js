// Self-signed HTTPS for LAN testing. Browsers only expose the microphone on https:// or localhost,
// so http://192.168.x.x:3020 cannot use the mic; https://192.168.x.x:3021 can (after accepting the cert once).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import selfsigned from 'selfsigned';
import { fileURLToPath } from 'node:url';

export function lanIps() {
  return Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
}

export async function devCert() {
  const dir = path.join(process.env.DATA_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data'), 'certs');
  const file = path.join(dir, 'dev.json'); const ips = lanIps();
  try { const c = JSON.parse(fs.readFileSync(file, 'utf8')); if (ips.every((ip) => c.ips.includes(ip)) && c.exp > Date.now() + 864e5 * 30) return c; } catch { /* regenerate */ }
  const altNames = [{ type: 2, value: 'localhost' }, { type: 7, ip: '127.0.0.1' }, ...ips.map((ip) => ({ type: 7, ip }))];
  const p = await selfsigned.generate([{ name: 'commonName', value: 'Node.Gitarista dev' }], { days: 825, keySize: 2048, algorithm: 'sha256', extensions: [{ name: 'subjectAltName', altNames }] });
  const c = { key: p.private, cert: p.cert, ips, exp: Date.now() + 825 * 864e5 };
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, JSON.stringify(c));
  return c;
}
