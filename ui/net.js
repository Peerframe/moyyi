'use strict'
/* 最终改了什么：一件事里好几段都改过同一个文件时，把几份改动接成一份，只剩动手前和最后的差别。
   用的是已经存着的逐行记录，不读文件，以前的对话也能用 */
/** 存着的一份改动 → 一段一段的 { o, n, l }，o、n 是两边从第几行开始。cut 是太长，后面的没有存 */
function hunks(f) {
  const out = []; let x = null, cut = null; if (!f.h.length) return { l: out }
  const open = (o, n) => out.push(x = { o: Math.max(1, o), n: Math.max(1, n), l: [] })
  if (f.h[0][0] !== '@') { if (!f.n) return; open(...f.n) }
  for (const [m, t, a, b] of f.h) if (m !== '@') x?.l.push([m, t]); else if (a !== undefined) open(a, b); else if (t) cut = t; else return
  return { l: out, cut }
}
/** 同一段里删了又原样加回来的，算没动。返回 [记号, 文字] */
function trim1(a, b) {
  let i = 0, j = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; while (j < a.length - i && j < b.length - i && a.at(-1 - j) === b.at(-1 - j)) j++
  const A = a.slice(i, a.length - j), B = b.slice(i, b.length - j), W = B.length + 1, same = (l) => l.map((t) => [' ', t]), mid = []
  if (A.length * B.length > 4e5) mid.push(...A.map((t) => ['-', t]), ...B.map((t) => ['+', t]))
  else {
    const L = new Uint16Array((A.length + 1) * W); for (let x = A.length - 1; x >= 0; x--) for (let y = B.length - 1; y >= 0; y--) L[x * W + y] = A[x] === B[y] ? L[(x + 1) * W + y + 1] + 1 : Math.max(L[(x + 1) * W + y], L[x * W + y + 1])
    let x = 0, y = 0; while (x < A.length || y < B.length) if (x < A.length && y < B.length && A[x] === B[y]) { mid.push([' ', A[x++]]); y++ } else if (y >= B.length || (x < A.length && L[(x + 1) * W + y] >= L[x * W + y + 1])) mid.push(['-', A[x++]]); else mid.push(['+', B[y++]])
  }
  return [...same(a.slice(0, i)), ...mid, ...same(a.slice(a.length - j))]
}
/** 两份接成一份。中间有人改过、对不上，或者没存全，返回空 */
function join2(p, q) {
  const P = hunks(p), Q = hunks(q); if (!P || !Q || P.cut || Q.cut) return
  const at = () => ({ gone: new Map(), new: new Map(), has: new Map() }), A = at(), B = at(), add = (m, k, v) => m.has(k) ? m.get(k).push(v) : m.set(k, [v])
  // 都按中间那一版的行号记：A 是前一份留下的，B 是后一份要动的
  for (const x of P.l) { let n = x.n; for (const [m, t] of x.l) if (m === '-') add(A.gone, n, t); else (m === '+' ? A.new : A.has).set(n++, t) }
  for (const x of Q.l) { let n = x.o; for (const [m, t] of x.l) if (m === '+') add(B.new, n, t); else (m === '-' ? B.gone : B.has).set(n++, t) }
  const keys = [...new Set([A.gone, A.new, A.has, B.gone, B.new, B.has].flatMap((m) => [...m.keys()]))].sort((x, y) => x - y), runs = []; let o = 1, n = 1, now = 1, r = null, a = [], b = []
  const flush = () => { if (a.length || b.length) r.l.push(...trim1(a, b)); a = []; b = [] }
  for (const k of keys) {
    if (k !== now || !r) { if (r) flush(); o += k - now; n += k - now; now = k; runs.push(r = { o, n, l: [] }) }
    for (const t of A.gone.get(k) ?? []) { a.push(t); o++ } for (const t of B.new.get(k) ?? []) { b.push(t); n++ }
    const mine = A.new.get(k), had = mine ?? A.has.get(k), cut = B.gone.get(k), see = cut ?? B.has.get(k); if (had !== undefined && see !== undefined && had !== see) return
    if (mine !== undefined) { if (cut === undefined) { b.push(mine); n++ } } else if (cut !== undefined) { a.push(cut); o++ } else if (had ?? see) { flush(); r.l.push([' ', had ?? see]); o++; n++ } else if ((had ?? see) === '') { flush(); r.l.push([' ', '']); o++; n++ } else continue
    now = k + 1
  }
  if (r) flush()
  // 前后各留三行，离得远的断开
  const h = []; let first; for (const x of runs) {
    const keep = new Set(); x.l.forEach(([m], i) => { if (m !== ' ') for (let y = i - 3; y <= i + 3; y++) keep.add(y) }); let i1 = x.o, i2 = x.n, on = false
    x.l.forEach((y, i) => { if (keep.has(i)) { if (!on) { if (first) h.push(['@', '', i1, i2]); else first = [i1, i2]; on = true } h.push(y) } else on = false; if (y[0] !== '+') i1++; if (y[0] !== '-') i2++ })
  }
  return { h, n: first }
}
/** 一件事里改过的文件，一个文件一条，只写最后和动手前的差别。l 是按先后的每一份记录 */
function net(l) {
  const out = new Map()
  for (const f of l) {
    const was = f.was && out.has(f.was) ? f.was : f.p, o = out.get(was); if (!o) { out.set(f.p, { ...f }); continue }
    if (o.made && f.gone) { out.delete(was); continue }
    const x = { ...o, p: f.p, gone: f.gone, by: o.by && f.by, bin: o.bin || f.bin, made: o.made, off: o.off && f.off }; if (o.gone && f.made) delete x.made; if (f.was && !o.made) x.was = o.was ?? f.was; if (x.was === x.p) delete x.was
    const j = x.bin ? { h: [] } : join2(o, f)
    if (j) { x.h = j.h; x.n = j.n; x.add = j.h.filter((y) => y[0] === '+').length; x.del = j.h.filter((y) => y[0] === '-').length } else { x.h = [...o.h, ['@', '', ...(f.n ?? [])], ...f.h]; x.add += f.add; x.del += f.del; x.apart = 1 }
    if (was !== f.p) out.delete(was); if (j && !j.h.length && !x.bin && !x.was && !x.made && !x.gone) out.delete(f.p); else out.set(f.p, x)
  }
  return [...out.values()]
}
