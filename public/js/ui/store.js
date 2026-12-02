// Local-first persistence (guest / localStorage). Server sync is layered on in the accounts phase.
const KEY = 'gitarista.v1';
const blank = () => ({ mine: {}, projects: {}, progress: {}, ratings: {}, prefs: { mode: 'dark', accent: 'cyan' }, settings: {} });
let data;
try { data = { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { data = blank(); }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* private mode */ } };

export const store = {
  onChange: () => {}, // set by account.js to trigger cloud sync
  save,
  get: () => data,
  /** User-made sheets live on this device (id "my-…") until published. */
  saveSheet(s) { data.mine[s.id] = s; save(); },
  saveProject(p) { (data.projects ||= {})[p.id] = p; save(); },
  deleteProject(id) { delete data.projects?.[id]; save(); },
  deleteSheet(id) { delete data.mine[id]; save(); },
  setPref(k, v) { data.prefs[k] = v; save(); },
  setSetting(k, v) { data.settings[k] = v; save(); },
  rate(id, n) { data.ratings[id] = n; save(); this.onChange(); },
  record(id, r) {
    const p = data.progress[id] || { plays: 0, best: 0, stars: 0 };
    p.plays++; p.best = Math.max(p.best, r.score); p.stars = Math.max(p.stars, r.stars); p.acc = Math.max(p.acc || 0, r.acc); p.lastAt = Date.now();
    data.progress[id] = p; save(); this.onChange();
  },
};
