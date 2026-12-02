// Community moderation: reports, auto-hide after N distinct reporters, admin restore/delete.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb } from '../libs/db.js';
import { rebuildIndex } from './notation.js';

export const sheetsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'sheets');
export const communityDir = path.join(sheetsDir, 'community');
export const hiddenDir = path.join(sheetsDir, '_hidden'); // folders starting with "_" are skipped by rebuildIndex
export const hideAt = () => Number(process.env.REPORT_HIDE_AT) || 3;
export const isCommunityId = (id) => /^c-\d+-[a-f0-9]{8}$/.test(String(id));
export const isAdmin = (user) => !!user && String(process.env.ADMIN_USER_IDS || '').split(',').map((s) => s.trim()).includes(String(user.id));

export function report(sheetId, userId, reason) {
  const f = path.join(communityDir, `${sheetId}.json`); if (!fs.existsSync(f)) return { error: 'Sheet not found', status: 404 };
  getDb().prepare('INSERT OR REPLACE INTO reports(sheet_id, user_id, reason, created) VALUES(?,?,?,?)').run(sheetId, userId, String(reason || '').slice(0, 300), Date.now());
  const n = getDb().prepare('SELECT COUNT(DISTINCT user_id) AS n FROM reports WHERE sheet_id = ?').get(sheetId).n;
  let hidden = false;
  if (n >= hideAt()) { fs.mkdirSync(hiddenDir, { recursive: true }); fs.renameSync(f, path.join(hiddenDir, `${sheetId}.json`)); rebuildIndex(sheetsDir); hidden = true; }
  return { ok: true, reports: n, hidden };
}

export function listReports() {
  const rows = getDb().prepare('SELECT sheet_id, COUNT(*) AS n, MAX(created) AS last FROM reports GROUP BY sheet_id ORDER BY last DESC').all();
  return rows.map((r) => ({ ...r, hidden: fs.existsSync(path.join(hiddenDir, `${r.sheet_id}.json`)), reasons: getDb().prepare("SELECT reason FROM reports WHERE sheet_id = ? AND reason != '' LIMIT 10").all(r.sheet_id).map((x) => x.reason) }));
}

export function restore(sheetId) {
  if (!isCommunityId(sheetId)) return false;
  const f = path.join(hiddenDir, `${sheetId}.json`); if (!fs.existsSync(f)) return false;
  fs.mkdirSync(communityDir, { recursive: true }); fs.renameSync(f, path.join(communityDir, `${sheetId}.json`));
  getDb().prepare('DELETE FROM reports WHERE sheet_id = ?').run(sheetId); rebuildIndex(sheetsDir); return true;
}

export function removeSheet(sheetId) {
  if (!isCommunityId(sheetId)) return false;
  let gone = false;
  for (const d of [communityDir, hiddenDir]) { const f = path.join(d, `${sheetId}.json`); if (fs.existsSync(f)) { fs.unlinkSync(f); gone = true; } }
  getDb().prepare('DELETE FROM reports WHERE sheet_id = ?').run(sheetId); rebuildIndex(sheetsDir); return gone;
}
