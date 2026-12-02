process.env.DB_FILE = ':memory:';
process.env.ALLOW_DEV_LOGIN = '1';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../libs/app.js';
import { closeDb } from '../libs/db.js';

const server = createApp().listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
after(() => { server.close(); closeDb(); });
const call = async (p, method = 'GET', body, token) => {
  const r = await fetch(base + p, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json() };
};

test('auth + progress merge + ratings + comments', async () => {
  assert.equal((await call('/api/progress')).status, 401);
  const { json: a } = await call('/api/auth/dev', 'POST', { name: 'ann' });
  assert.ok(a.token);
  assert.equal((await call('/api/auth/me', 'GET', null, a.token)).json.user.name, 'ann');

  await call('/api/progress', 'PUT', { progress: { 'ode-to-joy': { best: 500, stars: 3, acc: 0.8, plays: 2, lastAt: 1 } } }, a.token);
  await call('/api/progress', 'PUT', { progress: { 'ode-to-joy': { best: 300, stars: 5, acc: 0.5, plays: 1, lastAt: 2 } } }, a.token);
  const p = (await call('/api/progress', 'GET', null, a.token)).json.progress['ode-to-joy'];
  assert.deepEqual([p.best, p.stars, p.plays], [500, 5, 2]); // max-merge

  const { json: b } = await call('/api/auth/dev', 'POST', { name: 'bob' });
  await call('/api/ratings/ode-to-joy', 'PUT', { stars: 5 }, a.token);
  await call('/api/ratings/ode-to-joy', 'PUT', { stars: 3 }, b.token);
  assert.deepEqual((await call('/api/ratings')).json.ratings['ode-to-joy'], { avg: 4, n: 2 });

  await call('/api/comments/ode-to-joy', 'POST', { text: '<b>Nice</b>' }, a.token);
  const cs = (await call('/api/comments/ode-to-joy')).json.comments;
  assert.equal(cs.length, 1); assert.equal(cs[0].name, 'ann'); // stored raw; UI must escape
  assert.equal((await call('/api/comments/bad id!', 'POST', { text: 'x' }, a.token)).status, 400);
  assert.equal((await call('/api/auth/google', 'POST', { credential: 'x' })).status, 400); // not configured
});

test('community publish validates, owns and indexes sheets', async () => {
  const { json: a } = await call('/api/auth/dev', 'POST', { name: 'cara' });
  const { json: b } = await call('/api/auth/dev', 'POST', { name: 'dan' });
  const lesson = { title: 'My Tune', composer: 'Cara', level: 'beginner', genre: 'folk', bpm: 90, license: 'CC0', timeSig: [4, 4], tuning: 'dropD', tracks: [{ part: 'lead', notes: [{ t: 0, d: 1, midi: 60, lyric: 'la' }, { t: 1, d: 1, midi: 62, s: 3, f: 7 }] }] };
  assert.equal((await call('/api/community/sheets', 'POST', { lesson })).status, 401);
  assert.equal((await call('/api/community/sheets', 'POST', { lesson: { ...lesson, license: 'All rights reserved' } }, a.token)).status, 400);
  assert.equal((await call('/api/community/sheets', 'POST', { lesson: { ...lesson, tracks: [{ part: 'lead', notes: [{ t: 0, d: 1, midi: 5 }] }] } }, a.token)).status, 400);
  assert.equal((await call('/api/community/sheets', 'POST', { lesson: { ...lesson, tuning: 'banjo' } }, a.token)).status, 400);
  const { json: ok } = await call('/api/community/sheets', 'POST', { lesson }, a.token);
  assert.match(ok.id, /^c-\d+-[a-f0-9]{8}$/);
  const idx = await (await fetch(`${base}/sheets/index.json`)).json();
  const item = idx.items.find((s) => s.id === ok.id);
  assert.equal(item.creator, 'cara'); assert.equal(item.noteCount, 2); assert.equal(item.tuning, 'dropD');
  const saved = await (await fetch(`${base}/sheets/${item.path}`)).json(); assert.deepEqual([saved.tracks[0].part, saved.tracks[0].notes[1].s, saved.tracks[0].notes[1].f], ['lead', 3, 7]);
  assert.equal((await call('/api/community/sheets', 'POST', { lesson: { ...lesson, communityId: ok.id } }, b.token)).status, 403); // not owner
  assert.equal((await call(`/api/community/sheets/${ok.id}`, 'DELETE', null, b.token)).status, 403);
  assert.equal((await call(`/api/community/sheets/${ok.id}`, 'DELETE', null, a.token)).status, 200);
});

test('scores + leaderboards', async () => {
  const SHEET = (await (await fetch(`${base}/sheets/index.json`)).json()).items.find((i) => i.noteCount >= 40)?.id; assert.ok(SHEET, 'a starter sheet with 40+ notes exists');
  const { json: a } = await call('/api/auth/dev', 'POST', { name: 'eve' });
  const { json: b } = await call('/api/auth/dev', 'POST', { name: 'fay' });
  const ok = { sheetId: SHEET, score: 1500, acc: 0.9, stars: 4, combo: 20, speed: 1, perfect: 20, good: 5, bad: 1, missed: 2 };
  process.env.SCORE_MIN_RATIO = '0'; // tests cannot wait a whole song
  const sc = async (body, tok, sheetId = body.sheetId) => { const t = tok ? (await call('/api/scores/start', 'POST', { sheetId }, tok)).json.token : undefined; return call('/api/scores', 'POST', { ...body, runToken: t }, tok); };
  assert.equal((await call('/api/scores', 'POST', ok)).status, 401);
  assert.equal((await sc({ ...ok, sheetId: 'nope' }, a.token)).status, 400);
  assert.equal((await sc({ ...ok, score: 9999999 }, a.token)).status, 400);
  assert.equal((await sc({ ...ok, perfect: 9999 }, a.token)).status, 400);
  assert.equal((await call('/api/scores', 'POST', ok, a.token)).status, 400); // no run token
  assert.equal((await call('/api/scores', 'POST', { ...ok, runToken: (await call('/api/scores/start', 'POST', { sheetId: SHEET }, b.token)).json.token }, a.token)).status, 400); // someone else's token
  process.env.SCORE_MIN_RATIO = '0.6'; assert.equal((await sc(ok, a.token)).status, 400); process.env.SCORE_MIN_RATIO = '0'; // instant "finish" rejected
  assert.equal((await sc(ok, a.token)).json.rank, 1);
  assert.equal((await sc({ ...ok, score: 2000 }, b.token)).json.rank, 1);
  assert.equal((await sc({ ...ok, score: 800 }, a.token)).json.rank, 2); // your best (1500) is still rank 2
  const lb = (await call(`/api/leaderboard/sheet/${SHEET}`)).json.rows;
  assert.deepEqual(lb.map((r) => [r.name, r.score]), [['fay', 2000], ['eve', 1500]]);
  assert.equal((await call('/api/leaderboard/global')).json.rows[0].name, 'fay');
});

test('community: report auto-hides, owner deletes, profile, admin gate', async () => {
  process.env.REPORT_HIDE_AT = '2';
  const { json: owner } = await call('/api/auth/dev', 'POST', { name: 'olga' });
  const lesson = { title: 'Report me', composer: 'x', level: 'beginner', bpm: 100, license: 'CC0', tracks: [{ part: 'lead', notes: [{ t: 0, d: 1, midi: 60 }, { t: 1, d: 1, midi: 62 }, { t: 2, d: 1, midi: 64 }] }] };
  const { json: pub } = await call('/api/community/sheets', 'POST', { lesson }, owner.token); assert.ok(pub.id, JSON.stringify(pub));
  const r1 = (await call('/api/auth/dev', 'POST', { name: 'r1' })).json, r2 = (await call('/api/auth/dev', 'POST', { name: 'r2' })).json;
  assert.equal((await call(`/api/community/sheets/${pub.id}/report`, 'POST', { reason: 'spam' })).status, 401);
  assert.equal((await call('/api/community/sheets/ode-to-joy/report', 'POST', {}, r1.token)).status, 400);
  assert.equal((await call(`/api/community/sheets/${pub.id}/report`, 'POST', { reason: 'spam' }, r1.token)).json.hidden, false);
  assert.equal((await call(`/api/community/sheets/${pub.id}/report`, 'POST', { reason: 'spam' }, r1.token)).json.hidden, false); // same user twice counts once
  assert.equal((await call(`/api/community/sheets/${pub.id}/report`, 'POST', {}, r2.token)).json.hidden, true);
  const idx = await (await fetch(base + '/sheets/index.json')).json(); assert.ok(!idx.items.some((i) => i.id === pub.id));
  assert.equal((await call('/api/admin/reports', 'GET', null, r1.token)).status, 403);
  assert.equal((await call('/api/me/profile', 'GET', null, owner.token)).json.user.name, 'olga');
  assert.equal((await call('/api/me/name', 'PUT', { name: 'Olga P' }, owner.token)).json.name, 'Olga P');
  const { json: pub2 } = await call('/api/community/sheets', 'POST', { lesson }, owner.token);
  assert.equal((await call(`/api/community/sheets/${pub2.id}`, 'DELETE', null, r1.token)).status, 403);
  assert.equal((await call(`/api/community/sheets/${pub2.id}`, 'DELETE', null, owner.token)).json.ok, true);
  const { removeSheet } = await import('../functions/moderation.js'); removeSheet(pub.id); // tidy the hidden file
});
