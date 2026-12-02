// Keep the screen on while Gitarista is open (phones/tablets sleep mid-lesson otherwise).
// 1) Screen Wake Lock API - but it exists ONLY in secure contexts (https:// or localhost). Over plain http://<ip>:3019 on a phone
//    navigator.wakeLock is undefined, which is why the first version did nothing there.
// 2) Fallback (NoSleep technique): a muted, playing <video> looping a tiny mp4. Browsers do not sleep the screen while
//    video plays. It must be started from a user gesture, so it starts on the first tap/key.
let lock = null; let wanted = false; let vid = null;

// A real looping mp4 (iOS/iPadOS Safari only counts file video, not canvas streams; it is also what NoSleep.js does).
function startVideo() {
  if (vid) return;
  try {
    vid = document.createElement('video');
    vid.muted = true; vid.setAttribute('muted', ''); vid.setAttribute('playsinline', ''); vid.setAttribute('webkit-playsinline', ''); vid.loop = true;
    Object.assign(vid.style, { position: 'fixed', width: '2px', height: '2px', opacity: '0.01', pointerEvents: 'none', left: 0, top: 0 });
    vid.src = new URL('assets/nosleep.mp4', document.baseURI).href;
    document.body.appendChild(vid);
    vid.play().catch(() => { stopVideo(); }); // blocked without a gesture: retried on the next tap
  } catch { stopVideo(); }
}
function stopVideo() { vid?.remove(); vid = null; }

// Chrome/Firefox on iPad/iPhone are Safari's engine (WKWebView): navigator.wakeLock is missing or does not hold there, so on iOS
// the video runs ALWAYS (alongside the lock when it exists). iPadOS 13+ reports itself as a Mac, hence the touch-points test.
const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

async function acquire() {
  if (!wanted || document.visibilityState !== 'visible') return;
  if (IOS) { if (!vid) startVideo(); else if (vid.paused) vid.play().catch(() => {}); }
  if (navigator.wakeLock) {
    if (lock) return;
    try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); return; }
    catch { lock = null; /* denied: fall through to the video trick */ }
  }
  if (IOS) return;
  if (!vid) startVideo(); else if (vid.paused) vid.play().catch(() => {});
}

export function keepAwake(on = true) {
  wanted = on;
  if (on) acquire(); else { lock?.release().catch(() => {}); lock = null; stopVideo(); }
}

export function initWakeLock() {
  keepAwake(true);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') acquire(); });
  ['pointerdown', 'touchend', 'click', 'keydown'].forEach((ev) => document.addEventListener(ev, acquire, { passive: true }));
}
