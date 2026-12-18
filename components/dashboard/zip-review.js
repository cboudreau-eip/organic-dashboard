const digest = '3bc141b14dd0636d04d35381c53c7da3e4a18a794575fb802d56a432275b66df';
const cacheKey = 'growth-review:' + digest;

// Only the reviewed, byte-identical offline report can run. No business data ships in the bundle.
export async function verifyReview(html) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(html));
  const actual = Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2,'0')).join('');
  return actual === digest;
}

export function mountZipReview(root, signal) {
  const doc = root.ownerDocument;
  const host = doc.createElement('div');
  host.hidden = true;
  host.id = 'zip-review-host';
  root.querySelector('#app').before(host);
  host.innerHTML = `
    <section class="card" style="padding:20px">
      <h2>Growth Hunter · ZIP opportunities</h2>
      <p>Open Growth-Hunter-Demo.html to explore the December 18 snapshot. The report stays in this browser. No dashboard records will change.</p>
      <p><label><input type="checkbox" style="width:auto"> Remember the report on this device</label></p>
      <input aria-label="Open Growth Hunter demo" type="file" accept=".html">
      <p role="status"></p>
    </section>
    <div hidden>
      <button type="button" style="margin-bottom:8px">Close and forget report</button>
      <iframe title="Growth Hunter ZIP opportunities" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
        referrerpolicy="no-referrer" style="border:0;width:100%;height:80dvh;display:block"></iframe>
    </div>`;
  const picker = host.querySelector('[type=file]');
  const remember = host.querySelector('[type=checkbox]');
  const status = host.querySelector('[role=status]');
  const frame = host.querySelector('iframe');
  const panel = host.querySelector('section');
  const storage = () => doc.defaultView.localStorage;
  let revision = 0;
  async function open(html, save) {
    const version = ++revision;
    if (!await verifyReview(html)) {
      status.textContent = 'Choose the original December 18 Growth-Hunter-Demo.html file.';
      return;
    }
    if (signal.aborted || version !== revision) return;
    if (save) {
      try { storage().setItem(cacheKey,html); }
      catch { host.querySelector('button').textContent = 'Close report · browser storage unavailable'; }
    }
    frame.srcdoc = html;
    panel.hidden = true;
    frame.parentElement.hidden = false;
  }
  picker.onchange = async () => {
    const file = picker.files[0];
    if (!file) return;
    picker.value = '';
    try {
      if (file.size > 500000) throw new Error();
      await open(await file.text(), remember.checked);
    } catch { status.textContent = 'Could not open the report. Choose the original demo file.'; }
  };
  host.querySelector('button').onclick = () => {
    revision++;
    frame.removeAttribute('srcdoc');
    frame.parentElement.hidden = true;
    panel.hidden = false;
    remember.checked = false;
    status.textContent = '';
    try { storage().removeItem(cacheKey); }
    catch { status.textContent = 'Browser storage is blocked. Clear site data to remove any saved copy.'; }
  };
  signal.addEventListener('abort', () => host.remove(), {once:true});
  let initialized = false;
  return active => {
    host.hidden = !active;
    if (active && !initialized) {
      initialized = true;
      try {
        const saved = storage().getItem(cacheKey);
        if (saved) open(saved,false).catch(() => { status.textContent = 'Please reopen the demo file.'; });
      } catch { /* Reading a file still works without persistent storage. */ }
    }
  };
}
