const $ = id => document.getElementById(id), frames = [...document.querySelectorAll('.frame')], N = frames.length;
let at = -1;
const steps = f => [...f.querySelectorAll('.fragment')].map((e, i) => [+(e.dataset.fragmentIndex ?? 1e6 + i), e]).sort((a, b) => a[0] - b[0]);
function fit() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080), x = (innerWidth - 1920 * s) / 2, y = (innerHeight - 1080 * s) / 2;
  for (const f of frames) f.style.transform = `translate(${x}px,${y}px) scale(${s})`;
}
function show(n, all) {
  n = Math.max(0, Math.min(N - 1, n)); if (n === at) return;
  frames[at]?.classList.remove('on'); at = n;
  const f = frames[n]; f.classList.add('on');
  steps(f).forEach(([, e]) => e.classList.toggle('visible', !!all));
  for (const m of [n, n + 1]) frames[m]?.querySelectorAll('img[loading]').forEach(i => { i.loading = 'eager'; });
  $('count').textContent = `${n + 1} מתוך ${N}`;
  history.replaceState(null, '', '#' + (n + 1));
}
function next() {
  const left = steps(frames[at]).filter(([, e]) => !e.classList.contains('visible'));
  left.length ? left.filter(q => q[0] === left[0][0]).forEach(([, e]) => e.classList.add('visible')) : show(at + 1);
}
function prev() {
  const on = steps(frames[at]).filter(([, e]) => e.classList.contains('visible'));
  on.length ? on.filter(q => q[0] === on.at(-1)[0]).forEach(([, e]) => e.classList.remove('visible')) : show(at - 1, true);
}
const full = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {});
$('next').onclick = next; $('prev').onclick = prev; $('full').onclick = full;
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'KeyF') return void (e.repeat || full());
  if ((e.code === 'Space' || e.code === 'Enter') && e.target.closest?.('button,a')) return;
  const f = { ArrowRight: next, ArrowDown: next, PageDown: next, Enter: next, ArrowLeft: prev, ArrowUp: prev, PageUp: prev, Space: e.shiftKey ? prev : next, Home: () => show(0), End: () => show(N - 1) }[e.code];
  if (f) { e.preventDefault(); f(); }
});
let from = null;
$('deck').addEventListener('pointerdown', e => { from = e.button ? null : [e.clientX, e.clientY]; });
$('deck').addEventListener('pointerup', e => {
  if (!from) return; const dx = e.clientX - from[0], dy = e.clientY - from[1]; from = null;
  if (Math.hypot(dx, dy) < 12) { if (!e.target.closest('a')) next(); }
  else if (e.pointerType !== 'mouse' && Math.abs(dx) > Math.abs(dy)) dx > 0 ? next() : prev();
});
let timer; const wake = () => { document.body.classList.remove('idle'); clearTimeout(timer); timer = setTimeout(() => document.body.classList.add('idle'), 3000); };
addEventListener('pointermove', wake); addEventListener('pointerdown', wake); addEventListener('focusin', wake); wake();
addEventListener('resize', fit); fit();
addEventListener('hashchange', () => show((+location.hash.slice(1) || 1) - 1));
show((+location.hash.slice(1) || 1) - 1);
