function vectorize(px, w, h, K, minSize) {
  const n = w * h, samples = [];
  for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 6000))) samples.push([px[4*i], px[4*i+1], px[4*i+2]]);
  const lum = c => .299*c[0] + .587*c[1] + .114*c[2];
  samples.sort((a, b) => lum(a) - lum(b));
  // separuh warna dari sebaran terang-gelap, separuh dari warna yang paling berbeda (bibir, mata)
  const half = Math.ceil(K / 2);
  const C = Array.from({length: half}, (_, k) => samples[Math.floor((k + .5) * samples.length / half)].slice());
  const dist = (p, c) => (p[0]-c[0])**2 + (p[1]-c[1])**2 + (p[2]-c[2])**2;
  const md = samples.map(p => Math.min(...C.map(c => dist(p, c))));
  while (C.length < K) {
    let m = 0; md.forEach((d, i) => { if (d > md[m]) m = i; });
    const c = samples[m].slice(); C.push(c);
    samples.forEach((p, i) => { md[i] = Math.min(md[i], dist(p, c)); });
  }
  const near = (r, g, b) => { let best = 0, bd = 1e12; for (let k = 0; k < K; k++) { const c = C[k], d = (r-c[0])**2 + (g-c[1])**2 + (b-c[2])**2; if (d < bd) { bd = d; best = k; } } return best; };
  for (let it = 0; it < 10; it++) {
    const s = C.map(() => [0,0,0,0]);
    for (const p of samples) { const t = s[near(...p)]; t[0]+=p[0]; t[1]+=p[1]; t[2]+=p[2]; t[3]++; }
    s.forEach((t, k) => { if (t[3]) C[k] = [t[0]/t[3], t[1]/t[3], t[2]/t[3]]; });
  }
  const L = new Int16Array(n);
  for (let i = 0; i < n; i++) L[i] = near(px[4*i], px[4*i+1], px[4*i+2]);
  const seen = new Int32Array(n), queue = new Int32Array(n);
  function components(cb) {
    seen.fill(0); let id = 0;
    for (let s = 0; s < n; s++) {
      if (seen[s]) continue;
      id++; const col = L[s]; let head = 0, tail = 0; queue[tail++] = s; seen[s] = id;
      while (head < tail) {
        const i = queue[head++], x = i % w;
        for (const j of [x > 0 ? i-1 : -1, x < w-1 ? i+1 : -1, i-w, i+w])
          if (j >= 0 && j < n && !seen[j] && L[j] === col) { seen[j] = id; queue[tail++] = j; }
      }
      cb(id, col, s, tail);
    }
  }
  // gabungkan bintik kecil ke warna tetangganya
  components((id, col, s, size) => {
    if (size >= minSize) return;
    const x = s % w, nb = x > 0 ? s-1 : (s >= w ? s-w : -1);
    if (nb < 0) return;
    const c = L[nb]; for (let q = 0; q < size; q++) L[queue[q]] = c;
  });
  const DX = [1,0,-1,0], DY = [0,1,0,-1];
  const shapes = [];
  components((id, col, s) => {
    const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h && seen[y*w+x] === id;
    const sx = s % w, sy = (s / w) | 0;
    let x = sx, y = sy, d = 0; const pts = [];
    // telusuri tepi luar, daerah selalu di sisi kanan
    const right = (x, y, d) => d === 0 ? inside(x, y) : d === 1 ? inside(x-1, y) : d === 2 ? inside(x-1, y-1) : inside(x, y-1);
    const left = (x, y, d) => right(x, y, (d + 3) % 4);
    do {
      x += DX[d]; y += DY[d];
      let nd = d;
      if (!right(x, y, d)) nd = (d + 1) % 4; else if (left(x, y, d)) nd = (d + 3) % 4;
      if (nd !== d) pts.push([x, y]);
      d = nd;
    } while (!(x === sx && y === sy && d === 0));
    if (pts.length < 3) return;
    let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i+1) % pts.length]; a += p[0]*q[1] - q[0]*p[1]; }
    shapes.push({col, area: Math.abs(a)/2, pts: simplify(pts, 0.65)});
  });
  shapes.sort((a, b) => b.area - a.area);
  const hex = C.map(c => c.map(v => Math.round(v).toString(16).padStart(2, '0')).join(''));
  return {w, h, shapes, rgb: C, hex};
}
function simplify(p, eps) {
  if (p.length < 5) return p;
  const rdp = a => {
    const keep = new Uint8Array(a.length); keep[0] = keep[a.length-1] = 1;
    const st = [[0, a.length-1]];
    while (st.length) {
      const [i, j] = st.pop(); let m = 0, k = -1;
      const dx = a[j][0]-a[i][0], dy = a[j][1]-a[i][1], len = Math.hypot(dx, dy) || 1;
      for (let t = i+1; t < j; t++) { const d = Math.abs(dy*(a[t][0]-a[i][0]) - dx*(a[t][1]-a[i][1])) / len; if (d > m) { m = d; k = t; } }
      if (m > eps) { keep[k] = 1; st.push([i, k], [k, j]); }
    }
    return a.filter((_, i) => keep[i]);
  };
  let far = 0, fd = 0;
  p.forEach((q, i) => { const d = Math.hypot(q[0]-p[0][0], q[1]-p[0][1]); if (d > fd) { fd = d; far = i; } });
  const out = rdp(p.slice(0, far+1)).slice(0, -1).concat(rdp(p.slice(far).concat([p[0]])).slice(0, -1));
  return out.length >= 3 ? out : p;
}
const path = (pts, s, ox, oy) => 'M ' + pts.map(p => (p[0]*s-ox).toFixed(1) + ' ' + (p[1]*s-oy).toFixed(1)).join(' L ') + ' Z';
function toSVG(v) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${v.w} ${v.h}" width="${v.w}" height="${v.h}">` +
    v.shapes.map(q => `<path fill="#${v.hex[q.col]}" stroke="#${v.hex[q.col]}" stroke-width="0.7" d="${path(q.pts,1,0,0)}"/>`).join('') + '</svg>';
}
function toXML(v) {
  const W = 1080, s = W / v.w, H = Math.round(v.h * s);
  let id = 1000;
  const loc = `<transform><location value="${W/2},${H/2},0.000000"/></transform>`, T = 'startTime="0" endTime="5000"';
  const scene = (title, body, bg) => `<scene title="${title}" width="${W}" height="${H}" exportWidth="${W}" exportHeight="${H}" bgcolor="${bg}" totalTime="5000" fps="30" amver="1028425" ffver="105" am="com.alightcreative.motion" amplatform="android">\n${body}\n</scene>`;
  // lapisan per ukuran (besar di bawah), lalu dikelompokkan menurut ukuran
  const names = ['01 Dasar', '02 Bentuk Besar', '03 Bentuk Sedang', '04 Detail'];
  const total = v.w * v.h, limits = [total/50, total/600, total/5000];
  const groups = names.map(() => new Map());
  for (const q of v.shapes) {
    const t = q.area >= limits[0] ? 0 : q.area >= limits[1] ? 1 : q.area >= limits[2] ? 2 : 3;
    if (!groups[t].has(q.col)) groups[t].set(q.col, []);
    groups[t].get(q.col).push({d: path(q.pts, s, W/2, H/2), area: q.area});
  }
  const body = groups.map((g, t) => {
    if (!g.size) return '';
    const max = a => Math.max(...a.map(o => o.area));
    const layers = [...g].sort((a, b) => max(b[1]) - max(a[1])).map(([c, list]) =>
      `<shape id="${++id}" label="Warna ${v.hex[c]}" ${T} fillType="color" mediaFillMode="fill">${loc}<fillColor value="#ff${v.hex[c]}"/><path d="${list.map(o => o.d).join(' ')}"/></shape>`);
    return `<embedScene id="${++id}" label="${names[t]}" ${T}>${loc}\n${scene(names[t], layers.join('\n'), '#00000000')}\n</embedScene>`;
  }).join('\n');
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + scene('Vektor AM', body, '#ff000000');
}
if (typeof module !== 'undefined') module.exports = {vectorize, toSVG, toXML};
