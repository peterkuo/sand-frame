'use strict';

const el = id => document.getElementById(id);
const LANG_KEY = 'sand-frame.language';
const SETTINGS_KEY = 'sand-frame.settings';
const SCHEMA_VERSION = 1;
const BETA_LABEL = ' · Beta';
const SPEED_PRESETS = { slow: 1, normal: 2, fast: 3 };
const DEFAULT_SETTINGS = Object.freeze({
  schemaVersion: SCHEMA_VERSION,
  palette: 0,
  speed: 'normal',
  motion: false
});

function loadLanguageChoice() {
  let lang = matchLanguage(new URLSearchParams(location.search).get('lang'));
  try { lang ||= matchLanguage(localStorage.getItem(LANG_KEY)); } catch {}
  return lang;
}

function loadUrlOverrides() {
  const params = new URLSearchParams(location.search);
  const pRaw = params.get('p');
  const sRaw = params.get('s');
  const palette = pRaw !== null && /^[0-9]+$/.test(pRaw) && Number(pRaw) < SandEngine.PALETTES.length
    ? Number(pRaw) : null;
  const seed = sRaw !== null && /^[0-9]+$/.test(sRaw)
    ? (Number(sRaw) >>> 0) : null;
  return { palette, seed };
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_SETTINGS };
    const palette = Number.isInteger(parsed.palette) && parsed.palette >= 0 && parsed.palette < SandEngine.PALETTES.length
      ? parsed.palette : 0;
    const speed = Object.hasOwn(SPEED_PRESETS, parsed.speed) ? parsed.speed : 'normal';
    const motion = Boolean(parsed.motion);
    return { schemaVersion: SCHEMA_VERSION, palette, speed, motion };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      schemaVersion: SCHEMA_VERSION,
      palette: settings.palette,
      speed: settings.speed,
      motion: settings.motion
    }));
  } catch {}
}

// Global error escape hatch so unexpected exceptions never leave a dead white screen.
const errorBanner = el('errorBanner');
function showErrorEscape() {
  if (errorBanner) errorBanner.hidden = false;
}
window.addEventListener('error', showErrorEscape);
window.addEventListener('unhandledrejection', showErrorEscape);
el('errorRecover').onclick = () => {
  try {
    localStorage.removeItem(SETTINGS_KEY);
    localStorage.removeItem(LANG_KEY);
  } catch {}
  settings = { ...DEFAULT_SETTINGS };
  choice = undefined;
  if (errorBanner) errorBanner.hidden = true;
  applyPaletteTheme(settings.palette);
  speedSelect.value = settings.speed;
  sim.seedLandscape();
  translate();
  drawFrame();
  updateStatusUI(true);
  stopLoop();
};

const language = el('language');
const dialog = document.getElementById('helpDialog') || document.querySelector('dialog[aria-labelledby="guide"]');
const canvas = el('sandCanvas');
const ctx = canvas.getContext('2d');
const frameShell = el('frameShell');
const frameStage = el('frameStage') || frameShell;
const statusText = el('statusText');
const speedSelect = el('speedSelect');
const motionToggle = el('motionToggle');
const toastEl = el('toast');
const flipBtn = el('flipBtn');
const saveShotBtn = el('saveShot');
const shareAppBtn = el('shareApp');
const resetSandBtn = el('resetSand');
const swatchButtons = [el('palette0'), el('palette1'), el('palette2')];

let choice = loadLanguageChoice();
const urlOverrides = loadUrlOverrides();
let settings = loadSettings();
if (urlOverrides.palette !== null) {
  settings.palette = urlOverrides.palette;
}
let toastTimer = null;
let rafId = null;
let isAnimatingFlip = false;
let lastFrameTime = 0;
let frameAccum = 0;
let lastRenderedSettled = null;
let motionActive = false;
let hasGravityReading = false;
let lastTiltSide = null;
let lastAutoFlipAt = 0;
let pendingOrientation = null;
let resizeObserver = null;

// Set version badge (RELEASE stays exact e.g. 'v001'; Beta is visual-only).
el('version').textContent = RELEASE + BETA_LABEL;

// Build language selector
language.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) {
  language.add(new Option(text.name, code));
}

function currentLang() {
  return choice || detectLanguage(navigator.languages, navigator.language);
}

// Render R034 short paragraphs with bold emphasis only on key actions.
function setRichParagraph(node, raw) {
  if (!node) return;
  const parts = String(raw).split(/(\*\*[^*]+\*\*)/g);
  node.replaceChildren();
  for (const part of parts) {
    if (part.startsWith('**') && part.endsWith('**')) {
      const b = document.createElement('strong');
      b.textContent = part.slice(2, -2);
      node.append(b);
    } else if (part) {
      node.append(document.createTextNode(part));
    }
  }
}

function hideToastImmediate() {
  if (!toastEl) return;
  if (typeof toastEl.hidePopover === 'function') {
    try { toastEl.hidePopover(); } catch {}
  }
  toastEl.hidden = true;
}

function showToast(text) {
  if (!toastEl) return;
  toastEl.textContent = text;
  toastEl.hidden = false;
  if (typeof toastEl.showPopover === 'function') {
    // Re-open popover so it always stacks above an already-open modal <dialog> in the Top Layer.
    try { toastEl.hidePopover(); } catch {}
    try { toastEl.showPopover(); } catch {}
  }
  toastEl.style.opacity = '1';
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.style.opacity = '0';
    toastTimer = setTimeout(hideToastImmediate, 260);
  }, 1800);
}

function translate() {
  const code = currentLang();
  const t = messages[code];
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  document.title = t.appTitle;
  language.options[0].textContent = t.auto;
  language.value = choice || 'auto';

  for (const id of ['language', 'help', 'close']) {
    el(id).setAttribute('aria-label', t[id]);
  }
  for (const node of document.querySelectorAll('[data-text]')) {
    const key = node.dataset.text;
    if (t[key] !== undefined) node.textContent = t[key];
  }

  swatchButtons.forEach((btn, idx) => {
    const labelKey = ['paletteOcean', 'paletteMoss', 'paletteBasalt'][idx];
    btn.setAttribute('aria-label', t[labelKey]);
    btn.title = t[labelKey];
  });
  saveShotBtn.setAttribute('aria-label', t.saveLabel);
  canvas.setAttribute('aria-label', t.canvasLabel);
  flipBtn.setAttribute('aria-label', t.flip);

  setRichParagraph(el('guideFlip'), t.guideFlip);
  setRichParagraph(el('guideNudge'), t.guideNudge);
  setRichParagraph(el('guidePalette'), t.guidePalette);
  setRichParagraph(el('guideSave'), t.guideSave);
  setRichParagraph(el('guideSensor'), t.guideSensor);
  setRichParagraph(el('guideBackdrop'), t.guideBackdrop);

  const fb = el('feedback');
  if (fb) {
    const ver = typeof RELEASE === 'string' ? RELEASE : '';
    const params = new URLSearchParams({ app: 'sand-frame', v: ver, lang: code });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }

  updateMotionUI();
  updateStatusUI(true);
}

function detectOrientation() {
  return window.innerWidth <= 720 && window.innerHeight > window.innerWidth ? 'portrait' : 'landscape';
}

const sim = new SandEngine.SandSimulation({
  orientation: detectOrientation(),
  seed: urlOverrides.seed !== null ? urlOverrides.seed : undefined
});

// Offscreen sand buffer sized strictly to simulation grid (zero GC during animation).
const bufferCanvas = document.createElement('canvas');
bufferCanvas.width = sim.width;
bufferCanvas.height = sim.height;
const bufferCtx = bufferCanvas.getContext('2d');
let imageData = bufferCtx.createImageData(sim.width, sim.height);
let rgba32 = new Uint32Array(imageData.data.buffer);

const backdrop = typeof createRealBackdrop === 'function' ? createRealBackdrop({
  slug: 'sand-frame',
  mode: 'dom',
  anchor: 'desk',
  domContactShadow: false,
  dialog,
  stageEl: frameStage,
  showToast,
  onChange: () => drawFrame(),
  onEnterFraming: () => {
    hideToastImmediate();
    document.documentElement.classList.add('is-rb-framing');
  },
  onExitFraming: () => document.documentElement.classList.remove('is-rb-framing')
}) : null;

function syncOffscreenBuffer() {
  if (bufferCanvas.width !== sim.width || bufferCanvas.height !== sim.height) {
    bufferCanvas.width = sim.width;
    bufferCanvas.height = sim.height;
    imageData = bufferCtx.createImageData(sim.width, sim.height);
    rgba32 = new Uint32Array(imageData.data.buffer);
  }
}

function syncCanvasDisplaySize() {
  const host = canvas.parentElement;
  const cssW = host.clientWidth || host.getBoundingClientRect().width;
  const cssH = host.clientHeight || host.getBoundingClientRect().height;
  if (!cssW || !cssH) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(120, Math.round(cssW * dpr));
  const h = Math.max(120, Math.round(cssH * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  drawFrame();
}

function applyPaletteTheme(paletteIndex) {
  const p = SandEngine.PALETTES[paletteIndex] || SandEngine.PALETTES[0];
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--bg', p.bg);
  rootStyle.setProperty('--surface', p.surface);
  rootStyle.setProperty('--accent', p.accent);
  rootStyle.setProperty('--frame-outer', p.frameOuter);
  rootStyle.setProperty('--frame-inner', p.frameInner);
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) themeMeta.setAttribute('content', p.bg);
  swatchButtons.forEach((btn, idx) => {
    btn.setAttribute('aria-pressed', String(idx === paletteIndex));
  });
}

function drawBubbles(targetCtx, targetW, targetH, palette) {
  const scaleX = targetW / sim.width;
  const scaleY = targetH / sim.height;
  const avgScale = (scaleX + scaleY) * 0.5;
  const bubbles = sim.bubbles;

  targetCtx.save();
  for (let i = 0; i < bubbles.length; i++) {
    const b = bubbles[i];
    const cx = b.x * scaleX;
    const cy = b.y * scaleY;
    const r = Math.max(1.2, b.r * avgScale);

    // Translucent soft pearlescent body
    targetCtx.beginPath();
    targetCtx.arc(cx, cy, r, 0, Math.PI * 2);
    if (r >= 3.2 && typeof targetCtx.createRadialGradient === 'function') {
      const grad = targetCtx.createRadialGradient(
        cx - r * 0.32, cy - r * 0.32, r * 0.1,
        cx, cy, r
      );
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.62)');
      grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.16)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0.34)');
      targetCtx.fillStyle = grad;
    } else {
      targetCtx.fillStyle = 'rgba(255, 255, 255, 0.30)';
    }
    targetCtx.fill();

    // Very delicate refractive edge
    targetCtx.lineWidth = Math.max(0.65, avgScale * 0.24);
    targetCtx.strokeStyle = palette.bubbleRim;
    targetCtx.stroke();

    // Tiny crisp upper-left highlight
    if (r >= 2.2) {
      targetCtx.beginPath();
      targetCtx.arc(cx - r * 0.30, cy - r * 0.30, Math.max(0.55, r * 0.22), 0, Math.PI * 2);
      targetCtx.fillStyle = palette.bubbleStroke;
      targetCtx.fill();
    }
  }
  targetCtx.restore();
}

function drawFrame() {
  syncOffscreenBuffer();
  const palette = SandEngine.PALETTES[settings.palette] || SandEngine.PALETTES[0];
  const clearGlass = Boolean(backdrop && backdrop.isActive());
  sim.renderToUint32(rgba32, settings.palette, clearGlass ? 42 : 255);
  bufferCtx.putImageData(imageData, 0, 0);

  const cw = canvas.width;
  const ch = canvas.height;
  ctx.clearRect(0, 0, cw, ch);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bufferCanvas, 0, 0, cw, ch);

  drawBubbles(ctx, cw, ch, palette);
}

function updateStatusUI(force = false) {
  const t = messages[currentLang()];
  const settled = sim.settled;
  if (!force && settled === lastRenderedSettled) return;
  lastRenderedSettled = settled;
  const key = settled ? (sim.tick === 0 ? 'statusReady' : 'statusSettled') : 'statusFlowing';
  statusText.textContent = t[key];
}

function stopLoop() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}

function startLoop() {
  if (rafId !== null || document.hidden) return;
  lastFrameTime = performance.now();
  frameAccum = 0;
  rafId = requestAnimationFrame(loop);
}

function loop(now) {
  rafId = null;
  if (document.hidden) return;

  const dt = Math.min(64, Math.max(0, now - lastFrameTime));
  lastFrameTime = now;
  const pace = SPEED_PRESETS[settings.speed] || 2;
  // Target ~30 simulation ticks/sec scaled cleanly by pace while rendering smoothly at 60fps.
  frameAccum += dt;
  const stepMs = 30;
  let didStep = false;
  while (frameAccum >= stepMs) {
    sim.step(pace);
    frameAccum -= stepMs;
    didStep = true;
    if (sim.settled) break;
  }

  if (didStep || !sim.settled) {
    drawFrame();
    updateStatusUI();
  }

  if (!sim.settled) {
    rafId = requestAnimationFrame(loop);
  } else if (pendingOrientation && pendingOrientation !== sim.orientation) {
    const nextOri = pendingOrientation;
    pendingOrientation = null;
    if (sim.resizeOrientation(nextOri)) {
      syncOffscreenBuffer();
      drawFrame();
      updateStatusUI(true);
    }
  }
}

function isFrameSettled() {
  return sim.settled && !(backdrop && backdrop.isFraming());
}
window.isFrameSettled = isFrameSettled;
globalThis.webAppCanReload = isFrameSettled;

function triggerFlip() {
  if (isAnimatingFlip) return;
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  isAnimatingFlip = true;
  if (!reduced) {
    frameShell.classList.add('flipping');
  }
  const delay = reduced ? 30 : 340;
  setTimeout(() => {
    sim.flip();
    drawFrame();
    updateStatusUI(true);
    startLoop();
  }, delay);
  setTimeout(() => {
    frameShell.classList.remove('flipping');
    isAnimatingFlip = false;
  }, reduced ? 80 : 700);
}

function triggerNudge(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const nx = (clientX - rect.left) / rect.width;
  const ny = (clientY - rect.top) / rect.height;
  sim.nudge(nx, ny);
  frameShell.classList.add('nudge-pulse');
  setTimeout(() => frameShell.classList.remove('nudge-pulse'), 180);
  drawFrame();
  updateStatusUI(true);
  startLoop();
}

function selectPalette(index) {
  const next = Math.max(0, Math.min(SandEngine.PALETTES.length - 1, index | 0));
  if (settings.palette === next) return;
  settings.palette = next;
  saveSettings();
  applyPaletteTheme(next);
  drawFrame();
}

function saveSnapshot() {
  const palette = SandEngine.PALETTES[settings.palette] || SandEngine.PALETTES[0];
  const pad = Math.round(Math.min(canvas.width, canvas.height) * 0.045);
  const out = document.createElement('canvas');
  out.width = canvas.width + pad * 2;
  out.height = canvas.height + pad * 2;
  const octx = out.getContext('2d');

  // Minimal matte frame border around the mountain landscape
  const grad = octx.createLinearGradient(0, 0, out.width, out.height);
  grad.addColorStop(0, palette.frameOuter);
  grad.addColorStop(1, palette.frameInner);
  octx.fillStyle = grad;
  octx.fillRect(0, 0, out.width, out.height);

  // Inner glass artwork (ensure solid natural liquid backing even when clear desk backdrop is active)
  const liq = octx.createLinearGradient(0, pad, 0, pad + canvas.height);
  liq.addColorStop(0, palette.liquidTop);
  liq.addColorStop(1, palette.liquidBottom);
  octx.fillStyle = liq;
  octx.fillRect(pad, pad, canvas.width, canvas.height);
  octx.drawImage(canvas, pad, pad);

  const stamp = new Date().toISOString().slice(0, 19).replaceAll(':', '-').replace('T', '_');
  const filename = `sand-frame-${palette.id}-${stamp}.png`;
  const t = messages[currentLang()];
  const finishToast = () => showToast(t.savedToast);
  const isTouchDevice = Boolean(
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
    /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '')
  );

  function triggerDownload(blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    finishToast();
  }

  if (out.toBlob) {
    out.toBlob(async blob => {
      if (!blob) {
        fallbackDataUrl();
        return;
      }
      if (isTouchDevice && typeof File !== 'undefined' && navigator.share && navigator.canShare) {
        try {
          const file = new File([blob], filename, { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: t.appTitle,
              text: t.shareText
            });
            return;
          }
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }
      triggerDownload(blob);
    }, 'image/png');
  } else {
    fallbackDataUrl();
  }

  function fallbackDataUrl() {
    const a = document.createElement('a');
    a.setAttribute('href', out.toDataURL('image/png'));
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    finishToast();
  }
}

function buildShareUrl() {
  const base = location.protocol === 'file:'
    ? 'https://peterkuo.github.io/sand-frame/'
    : location.href.split('#')[0];
  try {
    const url = new URL(base);
    url.searchParams.set('p', String(settings.palette));
    url.searchParams.set('s', String(sim.seed));
    return url.toString();
  } catch {
    return base;
  }
}

async function shareApp() {
  const t = messages[currentLang()];
  const shareUrl = buildShareUrl();
  try {
    if (navigator.share) {
      await navigator.share({ title: t.appTitle, text: t.shareText, url: shareUrl });
      return;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
  }
  try {
    await copyWithFallback(shareUrl);
    showToast(t.copiedToast);
  } catch {
    showToast(shareUrl);
  }
}

function applyTiltSide(side) {
  if (!side) return;
  if (lastTiltSide && lastTiltSide !== side) {
    const now = Date.now();
    if (now - lastAutoFlipAt > 2400) {
      lastAutoFlipAt = now;
      triggerFlip();
    }
  }
  lastTiltSide = side;
}

function handleDeviceMotion(event) {
  if (!settings.motion) return;
  const g = event.accelerationIncludingGravity;
  if (!g || typeof g.y !== 'number' || Number.isNaN(g.y)) return;
  hasGravityReading = true;
  // Detect natural 180-degree inversion along the device's vertical gravity axis
  const side = g.y > 5.5 ? 'positive' : g.y < -5.5 ? 'negative' : null;
  applyTiltSide(side);
}

function handleDeviceOrientation(event) {
  if (!settings.motion || hasGravityReading) return;
  const beta = event.beta;
  if (typeof beta !== 'number' || Number.isNaN(beta)) return;
  // Fallback when gravity acceleration is unavailable: upright (+35..+145) vs inverted (-35..-145)
  const side = beta < -35 ? 'inverted' : beta > 35 ? 'upright' : null;
  applyTiltSide(side);
}

function attachMotionListeners() {
  if (motionActive) return;
  window.addEventListener('devicemotion', handleDeviceMotion, { passive: true });
  window.addEventListener('deviceorientation', handleDeviceOrientation, { passive: true });
  motionActive = true;
}

window.addEventListener('pagehide', () => { detachMotionListeners(); });
  function detachMotionListeners() {
  if (!motionActive) return;
  window.removeEventListener('devicemotion', handleDeviceMotion);
  window.removeEventListener('deviceorientation', handleDeviceOrientation);
  motionActive = false;
  hasGravityReading = false;
}

function updateMotionUI() {
  const t = messages[currentLang()];
  motionToggle.setAttribute('aria-pressed', String(settings.motion));
  motionToggle.textContent = settings.motion ? t.motionOn : t.motionOff;
}

async function toggleMotionSensor() {
  const t = messages[currentLang()];
  if (settings.motion) {
    settings.motion = false;
    detachMotionListeners();
    saveSettings();
    updateMotionUI();
    return;
  }

  const hasMotionApi = typeof window.DeviceMotionEvent !== 'undefined' ||
    typeof window.DeviceOrientationEvent !== 'undefined';
  if (!window.isSecureContext || !hasMotionApi) {
    showToast(t.motionUnavailable);
    return;
  }

  try {
    if (typeof window.DeviceMotionEvent !== 'undefined' &&
        typeof window.DeviceMotionEvent.requestPermission === 'function') {
      const state = await window.DeviceMotionEvent.requestPermission();
      if (state !== 'granted') {
        showToast(t.motionDenied);
        return;
      }
    } else if (typeof window.DeviceOrientationEvent !== 'undefined' &&
        typeof window.DeviceOrientationEvent.requestPermission === 'function') {
      const state = await window.DeviceOrientationEvent.requestPermission();
      if (state !== 'granted') {
        showToast(t.motionDenied);
        return;
      }
    }
    settings.motion = true;
    lastTiltSide = null;
    hasGravityReading = false;
    attachMotionListeners();
    saveSettings();
    updateMotionUI();
    showToast(t.motionEnabledToast);
  } catch {
    showToast(t.motionUnavailable);
  }
}

// Event wiring
language.onchange = () => {
  choice = matchLanguage(language.value);
  try {
    if (choice) localStorage.setItem(LANG_KEY, choice);
    else localStorage.removeItem(LANG_KEY);
  } catch {}
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  translate();
};

window.addEventListener('languagechange', () => {
  if (!choice) translate();
});

el('help').onclick = () => dialog.showModal();
flipBtn.onclick = triggerFlip;
saveShotBtn.onclick = saveSnapshot;
shareAppBtn.onclick = shareApp;
motionToggle.onclick = toggleMotionSensor;

resetSandBtn.onclick = () => {
  pendingOrientation = null;
  sim.seedLandscape();
  drawFrame();
  updateStatusUI(true);
  stopLoop();
  if (dialog.open) dialog.close();
  showToast(messages[currentLang()].reseedToast);
};

speedSelect.value = settings.speed;
speedSelect.onchange = () => {
  const val = speedSelect.value;
  if (Object.hasOwn(SPEED_PRESETS, val)) {
    settings.speed = val;
    saveSettings();
  }
};

swatchButtons.forEach((btn, idx) => {
  btn.onclick = () => selectPalette(idx);
});

canvas.addEventListener('click', event => {
  if (sim.settled) {
    triggerFlip();
  } else {
    triggerNudge(event.clientX, event.clientY);
  }
});

document.addEventListener('keydown', event => {
  if (event.defaultPrevented || (backdrop && backdrop.isFraming())) return;
  const tag = event.target && event.target.tagName;
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  if (event.key === '?' && !typing) {
    event.preventDefault();
    if (!dialog.open) dialog.showModal();
    return;
  }
  if (dialog.open || typing) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;

  const k = event.key.toLowerCase();
  if (k === 'f' || event.code === 'Space') {
    event.preventDefault();
    triggerFlip();
  } else if (k === '1' || k === '2' || k === '3') {
    selectPalette(Number(k) - 1);
  } else if (k === 'r') {
    pendingOrientation = null;
    sim.seedLandscape();
    drawFrame();
    updateStatusUI(true);
    stopLoop();
    showToast(messages[currentLang()].reseedToast);
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopLoop();
  } else if (!sim.settled) {
    startLoop();
  }
});

// Safe orientation resize: defer grid reset while sand is actively flowing
window.addEventListener('resize', () => {
  const nextOri = detectOrientation();
  if (nextOri !== sim.orientation) {
    if (sim.settled) {
      pendingOrientation = null;
      if (sim.resizeOrientation(nextOri)) {
        syncOffscreenBuffer();
        updateStatusUI(true);
        stopLoop();
      }
    } else {
      pendingOrientation = nextOri;
    }
  } else {
    pendingOrientation = null;
  }
  syncCanvasDisplaySize();
});

if (typeof ResizeObserver !== 'undefined') {
  resizeObserver = new ResizeObserver(() => syncCanvasDisplaySize());
  resizeObserver.observe(canvas.parentElement);
}

// Re-attach orientation listener only if device doesn't need interactive permission gate.
if (settings.motion &&
    (typeof window.DeviceMotionEvent !== 'undefined' || typeof window.DeviceOrientationEvent !== 'undefined') &&
    typeof (window.DeviceMotionEvent && window.DeviceMotionEvent.requestPermission) !== 'function' &&
    typeof (window.DeviceOrientationEvent && window.DeviceOrientationEvent.requestPermission) !== 'function') {
  attachMotionListeners();
}

// Initial boot
applyPaletteTheme(settings.palette);
translate();
syncCanvasDisplaySize();
drawFrame();
updateStatusUI(true);

async function copyWithFallback(text) {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    const previous = document.activeElement;
    const field = document.createElement('textarea');
    field.readOnly = true;
    field.value = text;
    field.style.cssText = 'position:fixed;inset:0 auto auto 0;width:1px;height:1px;opacity:0';
    (document.querySelector('dialog:modal') || document.body).appendChild(field);
    try {
      field.select();
      if (!document.execCommand('copy')) throw Error('Copy unavailable');
    } finally {
      field.remove();
      previous?.focus({preventScroll:true});
    }
  }
}
