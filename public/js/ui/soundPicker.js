import { manifest, setSound, currentSound, userBanks, saveUserBank, deleteUserBank } from '../audio/sf.js';
import { esc } from './library.js';

/** HTML for the sound selector (place anywhere), then call bindSoundPicker(root). */
export const soundPickerHtml = () => `<div class="soundpick"><label>Sound <select class="sf-select"><option value="builtin">Built-in guitar</option></select></label>
  <div class="row"><button class="sf-add" type="button">Add .sf2</button><button class="sf-del" type="button" hidden>Remove</button><small class="muted sf-msg"></small></div>
  <small class="muted sf-info"></small></div>`;

export async function bindSoundPicker(root) {
  const sel = root.querySelector('.sf-select'), msg = root.querySelector('.sf-msg'), info = root.querySelector('.sf-info'), del = root.querySelector('.sf-del');
  const banks = await manifest(); const mine = await userBanks();
  sel.innerHTML = '<option value="builtin">Built-in guitar</option>' +
    banks.map((b) => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('') + mine.map((n) => `<option value="user:${esc(n)}">★ ${esc(n)}</option>`).join('');
  const show = () => {
    const b = banks.find((x) => x.id === sel.value); del.hidden = !sel.value.startsWith('user:');
    info.innerHTML = b ? `${esc(b.license)} · ${esc(b.attribution)} · <a href="${esc(b.source)}" target="_blank" rel="noopener">source</a>` : sel.value.startsWith('user:') ? 'Your own SoundFont (stays on this device).' : banks.length ? '' : 'No SoundFonts installed: run <code>npm run soundfonts</code> on the server, or add your own .sf2.';
  };
  const choose = async (id) => {
    sel.disabled = true; try { await setSound(id, (t) => { msg.textContent = t; }); } catch (e) { msg.textContent = 'SoundFont error: ' + e.message; sel.value = 'builtin'; await setSound('builtin'); } finally { sel.disabled = false; show(); }
  };
  sel.value = [...sel.options].some((o) => o.value === currentSound()) ? currentSound() : 'builtin';
  sel.onchange = () => choose(sel.value); show();
  if (sel.value !== 'builtin') choose(sel.value); // restore last choice
  root.querySelector('.sf-add').onclick = () => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.sf2,.sf3';
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return; msg.textContent = 'Saving…';
      try { await saveUserBank(f.name, await f.arrayBuffer()); const o = new Option(`★ ${f.name}`, `user:${f.name}`); sel.add(o); sel.value = o.value; await choose(o.value); } catch (e) { msg.textContent = 'Could not save: ' + e.message; }
    }; inp.click();
  };
  del.onclick = async () => { const id = sel.value; if (!id.startsWith('user:') || !confirm('Remove this SoundFont from this device?')) return; await deleteUserBank(id.slice(5)); sel.querySelector(`option[value="${CSS.escape(id)}"]`)?.remove(); sel.value = 'builtin'; await choose('builtin'); };
}
