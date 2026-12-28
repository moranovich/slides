import * as T from '../lib/three.module.js';
import { SCENES, STOPS } from './story.js';

const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const step = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const mix = (a, b, f) => a + (b - a) * f;
const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(77);
const REST = 26, FOV = 40;
let TAN = Math.tan(FOV * Math.PI / 360), tall = false; // tall: מסך לאורך, כמו בטלפון
const FOCUS = { market: -4.4, stomach: -3.6, duo: 4.2, body: -4.4 };

/* ---------- מילים ---------- */
const beats = STOPS.map((s, n) => {
  const el = document.createElement('section');
  el.className = `beat ${s.side}${s.title ? ' title' : ''}`;
  let i = s.same ? -2 : 0;
  const words = (node, text) => { // מילה שלמה בכל span, כדי שמספרים יישארו בסדר הנכון
    text.split(' ').forEach((w, k) => {
      if (k) node.append(' ');
      const e = document.createElement('span'); e.className = 'w'; e.textContent = w; e.style.setProperty('--i', Math.max(0, i++)); node.append(e);
    });
    return node;
  };
  el.append(words(document.createElement(n ? 'h2' : 'h2'), s.h));
  for (const t of s.p || []) el.append(words(document.createElement('p'), t));
  if (s.ans) { const p = words(document.createElement('p'), s.ans); p.className = 'ans'; if (!s.open) p.style.visibility = 'hidden'; el.append(p); }
  if (s.watch) { const a = document.createElement('a'); a.href = s.watch[0]; a.target = '_blank'; a.rel = 'noopener'; a.className = 'watch w'; a.style.setProperty('--i', i++); a.textContent = s.watch[1]; el.append(a); }
  if (s.list) {
    const ul = document.createElement('ul');
    for (const [href, t, len] of s.list) {
      const li = document.createElement('li'), a = document.createElement('a'), b = document.createElement('span');
      a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.textContent = t; b.textContent = len; li.append(a, b); li.className = 'w'; li.style.cssText = `display:flex;--i:${i += 2}`; ul.append(li);
    }
    el.append(ul);
  }
  $('words').append(el);
  return el;
});
const tags = STOPS.flatMap((s, n) => (s.tags || []).map(([layer, u, v, side, text], i) => {
  const el = document.createElement('div'); el.className = 'tag ' + side; el.style.setProperty('--i', i);
  const b = document.createElement('b'); b.textContent = text; el.append(document.createElement('i'), b); $('tags').append(el);
  return { n, layer, u, v, el };
}));

/* ---------- טעינה ---------- */
const FILES = ['market', 'mouth', 'stomach', 'duo', 'valley', 'vessel', 'colon', 'pita', 'teeth', 'ring', 'acid', 'villi', 'cell', 'reef', 'bact', 'help', 'body'];
const DEPTH = ['market', 'mouth', 'stomach', 'duo', 'valley', 'vessel', 'colon'];
const tex = {};
let done = 0;
async function load(name, file) {
  const r = await fetch(`art/${file}`);
  if (!r.ok) throw Error(file);
  const bmp = await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'premultiply' });
  const t = new T.Texture(bmp);
  t.flipY = false; t.premultiplyAlpha = false; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true;
  tex[name] = t;
  document.querySelector('#veil i').style.width = 100 * ++done / (FILES.length + DEPTH.length) + '%';
}

/* ---------- במה ---------- */
T.ColorManagement.enabled = false;
let gl;
try { gl = new T.WebGLRenderer({ canvas: $('stage'), antialias: true, powerPreference: 'high-performance' }); }
catch { document.querySelector('#veil p').textContent = 'הדפדפן הזה לא מציג תלת־ממד. כדאי לפתוח בכרום או באדג׳.'; throw Error('no webgl'); }
gl.outputColorSpace = T.LinearSRGBColorSpace;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(FOV, 1, .1, 400);
cam.rotation.order = 'YXZ';
const blackPx = new T.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); blackPx.needsUpdate = true;

const VERT = `uniform sampler2D depth;uniform float amp,rest,sway,time,seed;varying vec2 vUv;varying float vNear;
void main(){vUv=uv;vec3 p=position;float d=texture2D(depth,uv).r-.45;float dz=d*amp;p.xy*=1.-dz/rest;
 p.x+=sin(time*.9+seed+p.x*.35)*sway*uv.y*uv.y;p.y+=cos(time*.7+seed+p.x*.5)*sway*.25*uv.y;
 vec4 w=modelMatrix*vec4(p,1.);w.z+=dz;vec4 m=viewMatrix*w;vNear=-m.z;gl_Position=projectionMatrix*m;}`;
const FRAG = `uniform sampler2D map;uniform float alpha,melt,time,fadeA,fadeB,cutA,cutB,edge;uniform vec3 tint,fog;uniform float haze;varying vec2 vUv;varying float vNear;
float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec4 c=texture2D(map,vUv);if(vUv.y<cutA||vUv.y>cutB)discard;
 if(melt>0.){float q=n(vUv*9.+time*.1)*.6+n(vUv*26.)*.4;float e=q-melt*1.05;if(e<0.)discard;c.rgb=mix(c.rgb,vec3(.95,1.,.35)*c.a,smoothstep(.1,0.,e));}
 c.rgb=mix(c.rgb*tint,fog*c.a,haze);gl_FragColor=c*alpha*smoothstep(fadeA,fadeB,vNear);if(edge>2.5)gl_FragColor*=smoothstep(0.,.1,vUv.x)*smoothstep(1.,.9,vUv.x)*smoothstep(0.,.3,vUv.y);else if(edge>1.5)gl_FragColor*=smoothstep(1.2,1.,length(vUv*2.-1.));else if(edge>.5)gl_FragColor*=smoothstep(0.,.16,vUv.y)*smoothstep(1.,.95,vUv.y);}`;

const layers = [], bloodEnd = STOPS.findLastIndex(s => s.scene === 'blood');
const planeGeo = new Map();
function plane(name, sc, o) {
  const img = tex[o.map || name].image, ar = img.width / img.height;
  const key = o.depth ? 'd' : o.sway ? 's' : 'p';
  if (!planeGeo.has(key)) planeGeo.set(key, key === 'd' ? new T.PlaneGeometry(1, 1, 192, 108) : key === 's' ? new T.PlaneGeometry(1, 1, 60, 12) : new T.PlaneGeometry(1, 1));
  const u = { map: { value: tex[o.map || name] }, depth: { value: o.depth ? tex['d_' + (o.map || name)] : blackPx }, amp: { value: o.depth || 0 }, rest: { value: REST }, sway: { value: 0 }, time: { value: 0 }, seed: { value: rnd() * 6 },
    alpha: { value: 1 }, melt: { value: 0 }, fadeA: { value: o.near?.[0] ?? 1.5 }, fadeB: { value: o.near?.[1] ?? 5 }, cutA: { value: o.cut?.[0] ?? -1 }, cutB: { value: o.cut?.[1] ?? 2 }, edge: { value: o.edge || (name === 'teeth' ? 2 : ['acid', 'villi', 'reef'].includes(name) ? 3 : 0) },
    tint: { value: new T.Vector3(...(o.tint || [1, 1, 1])) }, fog: { value: new T.Color(o.fog || SCENES[sc].void) }, haze: { value: 0 } };
  const m = new T.Mesh(planeGeo.get(key), new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }));
  m.frustumCulled = false;
  const L = { name: o.id || name, sc, m, u, ar, x: o.x || 0, y: o.y || 0, z: -SCENES[sc].z - (o.z ?? REST), w: o.w || 0, bg: !!o.bg, far: o.edge ? 52 : name === 'teeth' ? 32 : (o.z ?? 0) + 9, sway: o.sway || 0, r: o.r || 0, haze: o.haze || 0, live: o.live, a: 1, sx: 1 };
  // sway נמדד ביחידות עולם, והגיאומטריה ברוחב 1
  layers.push(L); scene.add(m); return L;
}

const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), q = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  q.addColorStop(0, '#fff'); q.addColorStop(.12, 'rgba(255,255,255,.75)'); q.addColorStop(.4, 'rgba(255,255,255,.16)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
function points(n, order) {
  const g = new T.BufferGeometry(), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
  g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('size', new T.BufferAttribute(size, 1));
  const p = new T.Points(g, new T.ShaderMaterial({ uniforms: { map: { value: glowTex }, px: { value: 500 } }, transparent: true, depthTest: false, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'attribute float size;attribute vec3 color;uniform float px;varying vec3 vC;void main(){vC=color;vec4 m=modelViewMatrix*vec4(position,1.);gl_PointSize=min(400.,size*px/max(.5,-m.z));gl_Position=projectionMatrix*m;}',
    fragmentShader: 'uniform sampler2D map;varying vec3 vC;void main(){float a=texture2D(map,gl_PointCoord).r*texture2D(map,gl_PointCoord).a;gl_FragColor=vec4(vC*a,1.);}' }));
  p.frustumCulled = false; p.renderOrder = order; scene.add(p);
  return { p, pos, col, size, n, up() { for (const k of ['position', 'color', 'size']) g.attributes[k].needsUpdate = true; } };
}

/* ---------- שכבות ---------- */
const weight = (t, key) => { let k = Math.floor(t), f = t - k; const v = i => STOPS[clamp(i, 0, STOPS.length - 1)][key] ? 1 : 0; return mix(v(k), v(k + 1), step(0, 1, f)); };
function build() {
  const bg = (n, sc, o = {}) => plane(n, sc, { bg: true, depth: 6, near: [5, 13], ...o });
  bg('market', 'market', { depth: 5 });
  plane('pita', 'market', { x: -4.6, y: -.7, z: 15, w: 10.5, live: (L, s) => { L.oy = Math.sin(s * .8) * .16; L.r = Math.sin(s * .5) * .035 - .05; } });

  bg('mouth', 'mouth');
  const bite = s => { const q = Math.sin(s * 3.1); return Math.max(0, q) ** 1.5; };
  plane('teeth', 'mouth', { id: 'upper', z: 13, w: 19.5, cut: [.5, 2], live: (L, s, t) => { L.oy = -bite(s) * .95 * weight(t, 'chew'); } });
  plane('teeth', 'mouth', { id: 'lower', z: 12.9, w: 19.4, cut: [-1, .505], live: (L, s, t) => { L.oy = bite(s) * 1.9 * weight(t, 'chew'); } });

  for (let i = 0; i < 15; i++) plane('ring', 'gullet', { id: 'ring' + i, z: -6 + i * 3.7, w: 25, r: i * 1.9, haze: .001, near: [.4, 3],
    live: (L, s) => { const wave = (s * 1.15 - i * .42) % 5; L.sx = 1 - .3 * Math.exp(-((wave - 1.2) ** 2) * 2.2); L.x = Math.sin(i * .5) * .5; L.y = Math.cos(i * .43) * .5; } });

  bg('stomach', 'stomach');
  plane('acid', 'stomach', { id: 'acidA', x: 1, y: -7.6, z: 20, w: 34, tint: [.72, .74, .7], live: (L, s) => { L.ox = Math.sin(s * .35) * 1.4; L.oy = Math.sin(s * .6) * .2; } });
  plane('pita', 'stomach', { id: 'raft', x: -4.4, y: -2.6, z: 16, w: 5.6, live: (L, s, t) => { L.oy = Math.sin(s * .9) * .28; L.r = .5 + Math.sin(s * .7) * .12; L.u.melt.value = calm ? .3 : .1 + weight(t, 'melt') * .38 + weight(t, 'germs') * .6; } });
  plane('acid', 'stomach', { id: 'acidB', y: -5.9, z: 14, w: 27, live: (L, s) => { L.ox = -Math.sin(s * .42 + 1) * 1.3; L.oy = Math.sin(s * .8 + 2) * .18; } });
  for (let i = 0; i < 7; i++) germ('stomach', i, [-9.5 + i * 1.35, -1 + (i * 2.3) % 4, 12 + i % 3 * 2.5], [1.25, 1.15, .6]);

  bg('duo', 'duo', { tint: [1.12, 1, .74] });
  plane('help', 'duo', { x: 4.6, y: .1, z: 16, w: 10.6, live: (L, s, t) => { L.a = step(.25, 1, weight(t, 'helpers')); L.oy = -(1 - L.a) * 3 + Math.sin(s * .7) * .1; } });

  bg('valley', 'villi', { tint: [.86, .84, .88] });
  plane('villi', 'villi', { id: 'villiC', x: 3, y: -5.6, z: 21, w: 34, sway: .5, haze: .3, fog: '#8a5560' });
  plane('villi', 'villi', { id: 'villiB', x: -4, y: -6.4, z: 17.5, w: 30, sway: .42, haze: .12, fog: '#7a4450' });
  plane('villi', 'villi', { id: 'villiA', x: 1.2, y: -6.3, z: 14.5, w: 25, sway: .24, fog: '#7a4450' });

  bg('vessel', 'blood');
  for (let i = 0; i < 34; i++) {
    const a = rnd() * 6.283, rad = 2.6 + rnd() * 4.6, sp = .5 + rnd() * .7, off = rnd() * 30, w = 1.1 + rnd() * 1.3, z0 = -SCENES.blood.z;
    plane('cell', 'blood', { id: 'cell' + i, w, near: [1.5, 6], live: (L, s, t) => { const q = (off + s * sp * 2.2) % 30; L.z = z0 - 2 - q; const k = 1 - q / 46; L.x = Math.cos(a + s * .05) * rad * 1.5 * k; L.y = Math.sin(a + s * .05) * rad * k; L.r = off + s * sp * .5; L.sy = .55 + .45 * Math.abs(Math.sin(s * sp * .6 + off)); L.u.haze.value = step(16, 30, q) * .5; L.a = step(30, 25, q) * (1 - step(bloodEnd + .1, bloodEnd + .45, t)); } });
  }

  bg('colon', 'colon', { tint: [.74, .74, 1.12] });
  plane('reef', 'colon', { id: 'reefB', x: 3, y: -4.6, z: 20, w: 32, sway: .3, haze: .35 });
  for (let i = 0; i < 12; i++) germ('colon', i, [-11 + rnd() * 11, -3 + rnd() * 7, 12 + rnd() * 8], i % 3 ? [1, 1, 1] : [1.5, .9, .7]);
  plane('reef', 'colon', { id: 'reefA', x: -1, y: -4.5, z: 14, w: 24, sway: .22 });

  plane('body', 'body', { x: -4.4, y: 0, z: 24, w: 9.5, edge: 1, live: (L, s) => { L.sx = 1 + Math.sin(s * 1.1) * .004; } });
}
function germ(sc, i, [x, y, z], tint) {
  const sp = .3 + rnd() * .4, w = .9 + rnd() * 1.3, ph = rnd() * 9;
  plane('bact', sc, { id: sc + 'germ' + i, x, y, z, w, tint, live: (L, s, t) => { L.a = weight(t, 'germs'); L.ox = Math.sin(s * sp + ph) * 1.5; L.oy = Math.cos(s * sp * 1.3 + ph) * .8; L.r = -.8 + ph + Math.sin(s * sp + ph) * .5; L.sy = 1 + Math.sin(s * 6 + ph) * .03; } });
}

/* ---------- הדרך בתוך הגוף ---------- */
const ROUTE = [[205, 178], [262, 176], [284, 235], [283, 330], [285, 420], [330, 490], [378, 540], [350, 588], [270, 600], [215, 606], [208, 650], [230, 702], [335, 712], [345, 742], [215, 752], [215, 786], [335, 792], [340, 826], [235, 838], [240, 866], [175, 850], [163, 760], [172, 655], [285, 682], [398, 652], [392, 770], [376, 868], [305, 893], [285, 925], [284, 965]].map(([x, y]) => new T.Vector3(x / 562.5, 1 - y / 1000, 0));
const curve = new T.CatmullRomCurve3(ROUTE, false, 'centripetal');

/* ---------- ניווט ---------- */
const N = STOPS.length, poses = STOPS.map(s => { const c = [...s.cam]; c[2] = -SCENES[s.scene].z - c[2]; return c; });
const st = { t: 0, at: 0, tween: null, idle: 0, wheel: 0, dir: 1 };
const jump = clamp((+location.hash.replace(/^#s/, '') || 1) - 1, 0, N - 1);
st.t = st.at = jump;
function go(n) {
  n = clamp(n, 0, N - 1); if (n === st.at && Math.abs(st.t - n) < .001) return;
  const far = Math.abs(n - st.t) > 1.6, a = STOPS[clamp(Math.floor(Math.min(n, st.t) + .001), 0, N - 1)], b = STOPS[Math.min(N - 1, Math.ceil(Math.max(n, st.t) - .001))];
  st.at = n; wake();
  try { history.replaceState(null, '', '#s' + (n + 1)); } catch {}
  if (calm || far && Math.abs(n - st.t) > 2.5) { st.tween = null; st.t = n; return; }
  const dur = b.same && a.h === b.h ? .8 : a.scene !== b.scene ? 4.2 : b.cam[2] - a.cam[2] > 15 ? 5 : 2.2;
  st.tween = { from: st.t, to: n, s: 0, dur: dur * clamp(Math.abs(n - st.t), .4, 1.4) };
}
const next = () => go(st.at + 1), prev = () => go(st.at - 1);
$('next').onclick = next; $('prev').onclick = prev;
const full = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {});
$('full').onclick = full;
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === 'KeyF') return void (e.repeat || full());
  if (e.code === 'Space' && e.target.closest?.('button,a')) return;
  const f = { ArrowRight: next, ArrowDown: next, PageDown: next, ArrowLeft: prev, ArrowUp: prev, PageUp: prev, Space: e.shiftKey ? prev : next, Home: () => go(0), End: () => go(N - 1) }[e.code];
  if (f) { e.preventDefault(); if (!e.repeat) f(); }
});
addEventListener('wheel', e => { // גלילה מזיזה את המצלמה ברצף, ואז היא נעצרת בתחנה הקרובה
  e.preventDefault(); if (e.ctrlKey || calm) return;
  const d = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? innerHeight : 1);
  st.tween = null; st.t = clamp(st.t + clamp(d, -160, 160) / 1100, 0, N - 1); st.wheel = .3; st.dir = Math.sign(d) || st.dir; wake();
}, { passive: false });
let touch = null;
$('stage').addEventListener('pointerdown', e => { touch = [e.clientX, e.clientY]; });
$('stage').addEventListener('pointerup', e => { if (!touch) return; const dx = e.clientX - touch[0], dy = e.clientY - touch[1]; touch = null; Math.max(Math.abs(dx), Math.abs(dy)) < 12 ? next() : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? next() : prev()) : (dy < 0 ? next() : prev()); });
const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener('pointermove', e => { mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = 1 - e.clientY / innerHeight * 2; if (Math.abs(e.movementX) + Math.abs(e.movementY) > 1) wake(); });
const wake = () => { st.idle = 0; document.body.classList.remove('idle'); };

/* ---------- ציור ---------- */
let sharp = 1, slow = 0, air, trail, road, W = 1, H = 1, S = 0, last = 0, shown = -1;
const dust = [], sparks = [], head = new T.Vector3(), v = new T.Vector3(), tip = new T.Vector3(), cA = new T.Color(), cB = new T.Color();
function size() { W = innerWidth; H = innerHeight; gl.setPixelRatio(Math.min(devicePixelRatio, 1.6) * sharp); gl.setSize(W, H, false); cam.aspect = W / H; tall = W < H; TAN = tall ? Math.min(.75, .34 / cam.aspect) : .36397; cam.fov = Math.atan(TAN) * 360 / Math.PI; tall ? cam.setViewOffset(W, H, 0, H * .14, W, H) : cam.clearViewOffset(); cam.updateProjectionMatrix(); }
addEventListener('resize', size);

function draw(dt) {
  S += dt;
  if (st.tween) { const q = st.tween; q.s = Math.min(1, q.s + dt / q.dur); st.t = mix(q.from, q.to, .5 - .5 * Math.cos(Math.PI * q.s)); if (q.s === 1) { st.t = q.to; st.tween = null; } }
  else if (st.wheel > 0 && (st.wheel -= dt) <= 0) { const n = st.dir > 0 ? Math.ceil(st.t - .05) : Math.floor(st.t + .05); st.at = -1; go(n); }
  const t = st.t, k = Math.min(N - 2, Math.floor(t)), f = t - k, A = poses[k], B = poses[k + 1], a = STOPS[k], b = STOPS[k + 1];
  mouse.x += (mouse.tx - mouse.x) * Math.min(1, dt * 2.5); mouse.y += (mouse.ty - mouse.y) * Math.min(1, dt * 2.5);
  const live = calm ? 0 : 1, turn = step(0, 1, f), fx = i => tall ? FOCUS[STOPS[i].scene] ?? poses[i][0] : poses[i][0];
  const px = mix(fx(k), fx(k + 1), turn);
  cam.position.set(px + (mouse.x * .7 + Math.sin(S * .23) * .28) * live, mix(A[1], B[1], turn) + (mouse.y * .4 + Math.sin(S * .31) * .18) * live, mix(A[2], B[2], f));
  const travel = a.scene !== b.scene ? Math.sin(Math.PI * f) : 0;
  cam.rotation.set(mix(A[3], B[3], turn) + mouse.y * .012 * live, mix(A[4], B[4], turn) - mouse.x * .018 * live, mix(A[5], B[5], turn) + travel * .06 * live);
  cam.updateMatrixWorld();

  cA.set(SCENES[a.scene].void).lerp(cB.set(SCENES[b.scene].void), f); gl.setClearColor(cA);
  const cover = Math.max(1, cam.aspect / (16 / 9)) * 2 * REST * TAN * (tall ? 1.5 : 1.2);
  for (const L of layers) {
    L.live?.(L, S * (live || .0001), t);
    const d = cam.position.z - L.z;
    const on = L.m.visible = d > -3 && d < 84 && L.a > .01; if (!on) continue;
    const u = L.u; u.time.value = S * live; u.alpha.value = L.a * (L.bg || L.name.startsWith('ring') ? 1 : 1 - step(L.far, L.far + 9, d));
    let h, w;
    if (L.bg) { h = cover * Math.max(1, d / REST); w = h * L.ar; L.m.position.set(cam.position.x * clamp((d - REST) / 20), cam.position.y * clamp((d - REST) / 20), L.z); u.haze.value = step(44, 74, d); }
    else { w = L.w * L.sx; h = L.w / L.ar * L.sx; L.m.position.set(L.x + (L.ox || 0), L.y + (L.oy || 0), L.z); if (!L.name.startsWith('cell')) u.haze.value = clamp(L.haze + step(16, 60, d) * (L.name.startsWith('ring') ? .97 : .6)); }
    L.m.scale.set(w, h * (L.sy || 1), 1); u.sway.value = L.sway * live / w; L.m.rotation.z = L.r;
    L.m.renderOrder = Math.round(1000 - d * 4);
  }

  // אבק, בועות וניצוצות סביב המצלמה
  cA.set(SCENES[a.scene].air).lerp(cB.set(SCENES[b.scene].air), f);
  const acid = 1 - clamp(Math.abs(cam.position.z + SCENES.stomach.z + 3) / 16);
  dust.forEach((p, i) => {
    p.y += dt * live * (p.s * (.25 + acid * 1.6)); const wrap = (x, c, r) => ((x - c + r) % (2 * r) + 2 * r) % (2 * r) + c - r;
    p.x = wrap(p.x + Math.sin(S * .4 + i) * dt * .2 * live, cam.position.x, 13); p.y = wrap(p.y, cam.position.y, 8); p.z = wrap(p.z, cam.position.z - 15, 14);
    const d = cam.position.z - p.z, q = step(1, 5, d) * step(29, 20, d) * (.35 + .3 * Math.sin(S * p.s * 2 + i));
    air.pos.set([p.x, p.y, p.z], i * 3); air.col.set([cA.r * q, cA.g * q, cA.b * q], i * 3); air.size[i] = .16 + p.s * .16;
  });
  air.p.material.uniforms.px.value = trail.p.material.uniforms.px.value = road.p.material.uniforms.px.value = H * gl.getPixelRatio() / (2 * TAN) * .9; air.up();

  // הפירור המוביל והשובל שלו
  const sx = mix(a.spark[0], b.spark[0], turn) + Math.sin(S * .9) * .025, sy = mix(a.spark[1], b.spark[1], turn) + Math.sin(S * 1.3) * .035, far = 10;
  v.set((sx * (1 - travel * .8)) * TAN * far * cam.aspect, (sy * (1 - travel * .8)) * TAN * far, -far).applyMatrix4(cam.matrixWorld);
  if (head.lengthSq() === 0 || v.distanceTo(head) > 30) head.copy(v); const bodyL = layers.at(-1), onRoute = step(.4, 1, weight(t, 'route'));
  if (onRoute > 0) { const q = road.path[Math.floor((S * .07 % 1) * (road.n - 1))]; tip.set(bodyL.x + (q.x - .5) * bodyL.w, bodyL.y + (q.y - .5) * bodyL.w / bodyL.ar, bodyL.z + .3); v.lerp(tip, onRoute); }
  if (v.distanceTo(head) > 7 && onRoute === 1) head.copy(v);
  head.lerp(v, Math.min(1, dt * 9));
  if (live) for (let i = 0; i < 2; i++) { const p = sparks.shift(); p.life = 1; p.x = head.x; p.y = head.y; p.z = head.z; p.vx = (Math.random() - .5) * 1.1; p.vy = (Math.random() - .5) * 1.1 - .2; p.vz = (Math.random() - .5); sparks.push(p); }
  sparks.forEach((p, i) => { p.life = Math.max(0, p.life - dt * .8); p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const q = p.life ** 2; trail.pos.set([p.x, p.y, p.z], i * 3); trail.col.set([q, q * .72, q * .3], i * 3); trail.size[i] = .1 + .3 * p.life; });
  const h0 = sparks.length, pulse = 1 + Math.sin(S * 5) * .08;
  trail.pos.set([head.x, head.y, head.z, head.x, head.y, head.z], h0 * 3); trail.col.set([1, .62, .22, 1, .95, .8], h0 * 3); trail.size[h0] = 2.4 * pulse; trail.size[h0 + 1] = .75; trail.up();

  // המסלול הזוהר בגוף, וחומרי המזון שנספגים בסיסים
  const body = bodyL, show = weight(t, 'route'), draw01 = step(0, 1, show) * 1.02, soak = weight(t, 'absorb'), va = layers.find(L => L.name === 'villiA');
  road.p.visible = show > .01 || soak > .01;
  if (road.p.visible) {
    for (let i = 0; i < road.n; i++) {
      if (show > .01) { const q = i / road.n, p = road.path[i], run = Math.exp(-(((q - S * .09) % 1 + 1) % 1) * 14); const on = q < draw01 ? show : 0, g = on * (.2 + run * .9);
        road.pos.set([body.x + (p.x - .5) * body.w, body.y + (p.y - .5) * body.w / body.ar, body.z + .05], i * 3); road.col.set([g, g * .72, g * .28], i * 3); road.size[i] = .28 + run * .5; }
      else { const q = (S * .16 + i * .618) % 1, col = i % 3 ? [1, .7, .35] : [1, .95, .4], y0 = 1.5 + (i * .37) % 3, tip = [-6.6, -.6, 3.1, 7.4][i % 4]; const g = soak * Math.sin(Math.PI * q) * (i < 160 ? 1 : 0);
        road.pos.set([va.x + tip * .62 - 1.5 + Math.sin(i * 7.7) * (1 - q) * 2.6, va.y + 6.6 - q * 6.5 + y0 * (1 - q), va.z + .05], i * 3); road.col.set(col.map(c => c * g), i * 3); road.size[i] = .42; }
    }
    road.up();
  }

  // טקסט ותוויות
  const n = Math.round(t), near = Math.abs(t - n) < .22 ? n : -1;
  if (near !== shown) { beats.forEach((e, i) => e.classList.toggle('on', i === near)); tags.forEach(g => g.el.classList.toggle('on', g.n === near)); shown = near; }
  for (const g of tags) if (Math.abs(g.n - t) < .5) { const L = layers.find(x => x.name === g.layer); v.set(g.u - .5, .5 - g.v, 0).applyMatrix4(L.m.matrixWorld).project(cam); if (tall) { const right = (v.x + 1) / 2 * W < W / 2; g.el.classList.toggle('r', right); g.el.classList.toggle('l', !right); } g.el.style.transform = `translate(${(v.x + 1) / 2 * W}px,${(1 - v.y) / 2 * H}px)`; }
  document.querySelector('#line i').style.width = 100 * t / (N - 1) + '%';
  if ((st.idle += dt) > 3.5) document.body.classList.add('idle');
  gl.render(scene, cam);
}

Promise.all([...FILES.map(n => load(n, n + '.webp')), ...DEPTH.map(n => load('d_' + n, 'depth-' + n + '.webp')), document.fonts?.load('40px "Suez One"', 'פ').catch(() => {})]).then(() => {
  build(); size();
  air = points(320, 1200); trail = points(262, 1300); road = points(620, 1100);
  for (let i = 0; i < air.n; i++) dust.push({ x: (rnd() - .5) * 26, y: (rnd() - .5) * 16, z: -rnd() * 28, s: .3 + rnd() });
  for (let i = 0; i < 260; i++) sparks.push({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 });
  road.path = curve.getSpacedPoints(road.n - 1);
  $('veil').classList.add('off');
  gl.setAnimationLoop(ms => { const dt = Math.min(.05, (ms - last) / 1000 || .016); const real = ms - last; last = ms; draw(dt);
    // מחשב איטי: מורידים רזולוציה בעדינות כדי שהתנועה תישאר חלקה
    if (real < 200) slow += real > 26 ? 1 : -1; slow = Math.max(-60, slow);
    if (slow > 45 && sharp > .5) { sharp *= .8; slow = -60; size(); } });
  self.film = { st, go, draw, layers }; // לבדיקות
}).catch(e => { console.error(e); document.querySelector('#veil p').textContent = 'משהו נתקע בטעינה. כדאי לרענן את הדף.'; });
