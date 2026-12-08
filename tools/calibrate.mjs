// Solve probe parameters for every standard view from anatomical landmarks,
// then write them into the PRESETS block of index.html.
// usage: node tools/calibrate.mjs [--dry]
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const htmlPath = path.join(root, 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const core = html.match(/<script id="tee-core">([\s\S]*?)<\/script>/)[1];
const ctx = { module: { exports: {} }, Math, console };
vm.createContext(ctx); vm.runInContext(core, ctx);
const T = ctx.module.exports;
const { AN, H, add, sub, mul, dot, cross, norm, len, probePose, nA, nP, U, S, A, VIEWS } = T;

// Landmarks derived from the heart frame. mvW/mvP match the valve axes used in the shader.
const mv = (w, p, u = 0) => H(u, 0.76 * w - 0.65 * p, 0.65 * w + 0.76 * p);
const lvRing = (l, deg, r) => { const a = deg * Math.PI / 180; return H(l, -0.5 + r * Math.cos(a), 0.7 + r * Math.sin(a)); };
const avE1 = norm(sub([0, 0, 1], mul(nA, nA[2])));
const avE2 = cross(nA, avE1);
const avSax = (x, y) => add(add(AN.AV, mul(nA, 0.75)), add(mul(avE1, x), mul(avE2, y)));

// t: landmark, w: out-of-plane weight, lat/ax: wanted image position (cm), wp: weight of that.
const P = (p, w = 1, lat, ax, wp = 0.35) => ({ p, w, lat, ax, wp });
const Q = {
  ME5C:   { om: [0, 12], d: [28, 32], near: ['ME4C', .08, .002, .004, .004], pts: [P(AN.MV), P(AN.AV, 1.2), P(H(3, -1, 0.9), 1), P(AN.Apex, .3), P(H(3.4, -4.8, 0.8), .4, -3.5)] },
  ME4C:   { om: [10, 20], d: [30, 35], pts: [P(AN.MV, 1.5, 0), P(AN.Apex, 1.5), P(AN.TV, 1.2), P(AN.LA, .6)] },
  MEMC:   { om: [56, 70], d: [30, 34], near: ['ME4C', .5, .03, .03, .03], pts: [P(mv(1.75, 0), 1.5), P(mv(-1.75, 0), 1.5), P(AN.Apex, .6), P(AN.MV, 1, 0)] },
  ME2C:   { om: [80, 100], d: [30, 34], near: ['ME4C', .5, .03, .03, .03], pts: [P(AN.MV, 1.2, 0), P(AN.Apex, 1.2), P(lvRing(4, 90, 2.3), .6), P(lvRing(4, -90, 2.3), .6)] },
  MELAX:  { om: [120, 140], d: [30, 34], near: ['ME4C', .5, .03, .03, .03], pts: [P(AN.MV, 1.2), P(AN.AV, 1.4), P(AN.AoRoot, .8), P(lvRing(5, 140, 0), .8), P(lvRing(4, 130, 2.3), .5)] },
  MEAVLAX:{ om: [120, 140], d: [28, 32], pts: [P(AN.AV, 1.5, 0.9), P(AN.AoRoot, 1.5), P(sub(AN.AV, mul(nA, 2)), .8)] },
  MEAscLAX:{ om: [90, 110], d: [26, 30], pts: [P(AN.AscAo, 1.5, 0), P(AN.AoRoot, 1), P([-3.7, 7.2, 2.1], 1), P(AN.RPA, .5, 0)] },
  MEAscSAX:{ om: [0, 30], d: [26, 30], pts: [P(AN.AscAo, 1.4, -1.5), P([-5.8, 5.2, 0.2], .9), P(AN.RPA, 1), P(AN.MPA, .8)] },
  MERPV:  { om: [0, 10], d: [28, 33], pts: [P(AN.RUPV, 1.4), P(sub(AN.RUPV, [-1.4, -.3, 0]), 1), P(AN.AoRoot, .5), P([-5.9, 3.0, .7], .6)] },
  MEAVSAX:{ om: [25, 45], d: [28, 32], pts: [P(AN.AV, .2, 0), P(avSax(1, 0), 1.5), P(avSax(-.5, .87), 1.5), P(avSax(-.5, -.87), 1.5)] },
  MERVIO: { om: [50, 70], d: [29, 33], pts: [P(AN.TV, 1.3), P(AN.PV, 1.3), P(AN.AV, 1, 0), P(AN.RVOT, .8)] },
  MEMBTV: { om: [50, 70], d: [29, 33], ap: [-20, 5], pts: [P(AN.TV, 1.5, 0), P(AN.RA, .6), P(AN.LA, .3), P(AN.IVC, 1.3)] },
  MEBicaval:{ om: [90, 110], d: [29, 33], ap: [-16, 10], pts: [P([-5.8, 5.2, .2], 1.3), P(AN.IVC, 1.3), P(AN.RA, 1, 0), P(AN.LA, .5)] },
  MERLPV: { om: [90, 110], d: [28, 33], pts: [P(AN.RUPV, 1.5, 1.2), P(AN.RLPV, 1.5, -1.2)] },
  MELAA:  { om: [93, 110], d: [30, 33], ap: [-20, 15], pts: [P(AN.LAA, 1.5, 0.3), P(sub(AN.LUPV, [.6, .1, 0]), 1.4), P(add(AN.LA, [1.8, .4, .2]), .5)] },
  TGBasal:{ om: [0, 20], d: [38, 44], ap: [20, 100], near: ['TGMid', 0, .004, 0, .01], pts: [P(lvRing(1.25, 0, 1.6), 1.4), P(lvRing(1.25, 120, 1.6), 1.4), P(lvRing(1.25, 240, 1.6), 1.4), P(lvRing(1.25, 0, 0), .1, 0)] },
  TGMid:  { om: [0, 20], d: [39, 45], ap: [20, 100], pts: [P(lvRing(4.2, 0, 2), 1.4), P(lvRing(4.2, 120, 2), 1.4), P(lvRing(4.2, 240, 2), 1.4), P(lvRing(4.2, 0, 0), .1, 0, 6.5, .5)] },
  TGApical:{ om: [0, 20], d: [41, 47], ap: [10, 100], near: ['TGMid', 0, .004, 0, .01], pts: [P(lvRing(6.6, 0, 1.6), 1.4), P(lvRing(6.6, 120, 1.6), 1.4), P(lvRing(6.6, 240, 1.6), 1.4), P(lvRing(6.6, 0, 0), .1, 0)] },
  TGRVBasal:{ om: [0, 20], d: [38, 44], ap: [20, 100], pts: [P(H(1.2, -4.9, -.2), 1.4), P(H(1.2, -6.2, .8), 1), P(H(1.2, -3.8, 1.4), 1), P(AN.RVOT, .4)] },
  TGRVIO: { om: [0, 20], d: [38, 46], ap: [10, 100], lr: [32, 60], pts: [P(AN.TV, 1.3), P(AN.PV, 1.3), P(AN.RVOT, 1)] },
  DTG5C:  { om: [0, 17], d: [44, 52], ap: [40, 110], lr: [-40, 5], pts: [P(AN.AV, 1.4, 0), P(AN.AoRoot, 1.1), P(AN.Apex, .8), P(AN.MV, 1)] },
  TG2C:   { om: [90, 110], d: [39, 45], ap: [20, 100], near: ['TGMid', .4, .02, .02, .02], pts: [P(AN.Apex, 1.3), P(AN.MV, 1.3), P(lvRing(4, 90, 2), .8), P(lvRing(4, -90, 2), .8)] },
  TGRVIn: { om: [90, 110], d: [39, 45], ap: [20, 100], pts: [P(AN.TV, 1.3), P(AN.RVapex, 1.2), P(AN.RV, .8)] },
  TGLAX:  { om: [125, 140], d: [39, 46], ap: [20, 100], near: ['TGMid', .2, .004, .01, .01], pts: [P(AN.AV, 1.3), P(AN.AoRoot, 1), P(AN.MV, 1), P(AN.Apex, .6)] },
  DescSAX:{ om: [0, 10], d: [30, 36], rot: [-180, -70], pts: [P(AN.DescAo, 1.5, 0), P([1.5, 1, -7], 1, 0), P([2.7, 1, -8], 1)] },
  DescLAX:{ om: [90, 100], d: [30, 36], rot: [-180, -70], near: ['DescSAX', .3, .02, .02, .02], pts: [P(AN.DescAo, 1.5, 0), P([1.5, 4, -7.8], 1), P([1.5, -2, -8.1], 1)] },
  ArchLAX:{ om: [0, 10], d: [20, 26], pts: [P(AN.ArchMid, 1.5, 0), P([-2.6, 9.4, 1.5], 1), P([0.8, 9.4, -3.2], 1)] },
  ArchSAX:{ om: [70, 90], d: [20, 26], near: ['ArchLAX', .3, .02, .02, .02], pts: [P(AN.ArchMid, 1.5, 0), P(add(AN.ArchMid, [0, 0, 0]), .1), P(AN.MPA, .5)] },
};

const mid = ([a, b]) => (a + b) / 2;
function cost(v, q) {
  const [d, rot, ap, lr, om] = v;
  const pr = { d, rot, ap, lr, om };
  const P_ = probePose(pr);
  let c = 0;
  for (const t of q.pts) {
    const r = sub(t.p, P_.origin), lat = dot(r, P_.right), ax = dot(r, P_.beam), oop = dot(r, P_.normal);
    c += t.w * oop * oop;
    if (t.lat !== undefined) c += t.wp * (lat - t.lat) ** 2;
    if (t.ax !== undefined) c += t.wp * (ax - t.ax) ** 2;
    const ang = Math.atan2(Math.abs(lat), ax);
    if (ax < 0.5) c += 25 * (0.5 - ax) ** 2 + 8;
    if (ang > 0.72) c += 30 * (ang - 0.72) ** 2;
    if (Math.hypot(lat, ax) > 17) c += (Math.hypot(lat, ax) - 17) ** 2;
  }
  if (q.near) { const b = solved[q.near[0]]; if (b) { const [, kd, kr, ka, kl] = q.near; c += kd * (d - b.d) ** 2 + kr * (rot - b.rot) ** 2 + ka * (ap - b.ap) ** 2 + kl * (lr - b.lr) ** 2; } }
  const rng = (x, [a, b], k) => (x < a ? k * (a - x) ** 2 : x > b ? k * (x - b) ** 2 : 0);
  c += rng(om, q.om, .05) + .0004 * (om - mid(q.om)) ** 2;
  c += rng(d, q.d, .15);
  c += rng(ap, q.ap ?? [-30, 30], .004) + .00012 * ap * ap;
  c += rng(lr, q.lr ?? [-22, 22], .03) + .0002 * lr * lr;
  c += rng(rot, q.rot ?? [-70, 70], .002) + .00002 * rot * rot;
  return c;
}
function nelderMead(f, x0, step, iters = 1600) {
  const n = x0.length;
  let s = [x0, ...x0.map((_, i) => x0.map((v, j) => v + (i === j ? step[j] : 0)))].map(x => ({ x, f: f(x) }));
  for (let it = 0; it < iters; it++) {
    s.sort((a, b) => a.f - b.f);
    const c = s.slice(0, n).reduce((m, p) => m.map((v, i) => v + p.x[i] / n), new Array(n).fill(0));
    const w = s[n], at = k => c.map((v, i) => v + k * (w.x[i] - v));
    const r = at(-1), fr = f(r);
    if (fr < s[0].f) { const e = at(-2), fe = f(e); s[n] = fe < fr ? { x: e, f: fe } : { x: r, f: fr }; }
    else if (fr < s[n - 1].f) s[n] = { x: r, f: fr };
    else { const k = at(.5), fk = f(k);
      if (fk < w.f) s[n] = { x: k, f: fk };
      else s = s.map((p, i) => i ? (x => ({ x, f: f(x) }))(p.x.map((v, j) => s[0].x[j] + .5 * (v - s[0].x[j]))) : p); }
  }
  s.sort((a, b) => a.f - b.f); return s[0];
}
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const out = {}; const solved = out;
const ORDER = ['ME4C', 'TGMid', 'DescSAX', 'ArchLAX'];
const ordered = [...ORDER.map(k => VIEWS.find(v => v.k === k)), ...VIEWS.filter(v => !ORDER.includes(v.k))];
for (const v of ordered) {
  const q = Q[v.k];
  const [rl, rh] = q.rot ?? [-60, 60], [al, ah] = q.ap ?? [-30, 30];
  let best = null;
  for (let k = 0; k < 40; k++) {
    const x0 = [q.d[0] + rnd() * (q.d[1] - q.d[0]), rl + rnd() * (rh - rl), al + rnd() * (ah - al), (rnd() - .5) * 20, q.om[0] + rnd() * (q.om[1] - q.om[0])];
    const r = nelderMead(x => cost(x, q), x0, [1.5, 12, 10, 8, 8], 900);
    if (!best || r.f < best.f) best = r;
  }
  const [d, rot, ap, lr, om] = best.x;
  const pr = { d: +d.toFixed(1), rot: +rot.toFixed(1), ap: +ap.toFixed(1), lr: +lr.toFixed(1), om: Math.round(om) };
  out[v.k] = pr;
  const P_ = probePose(pr);
  const oops = q.pts.map(t => dot(sub(t.p, P_.origin), P_.normal).toFixed(1)).join(' ');
  console.log(v.k.padEnd(10), 'cost', best.f.toFixed(2).padStart(6), JSON.stringify(pr).padEnd(44), 'oop', oops);
}
if (!process.argv.includes('--dry')) {
  const sorted = Object.fromEntries(VIEWS.map(v => [v.k, out[v.k]]));
  const block = `/*PRESETS*/const PRESETS=${JSON.stringify(sorted)};/*END*/`;
  fs.writeFileSync(htmlPath, html.replace(/\/\*PRESETS\*\/[\s\S]*?\/\*END\*\//, block));
  console.log('wrote', Object.keys(out).length, 'presets');
}
