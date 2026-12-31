'use strict'
/* 空间：各段对话做出来的图片、网页、文档，自动收在这里。东西都还在你的文件夹里 */
Object.assign(I, { stack: '<rect x="2.500" y="7.200" width="13" height="8" rx="2"/><path d="M4.300 4.700h9.400M6.300 2.300h5.400"/>' })
const SP = { l: null, k: '', q: '', on: null, off: null, more: {}, n: 60, see: new Map() }
const KINDS = tt(() => ({ pic: T('图片##类型'), page: T('网页##类型'), doc: T('文档'), av: T('影音') })), FEW = 8 // 一件事做出一大堆时，先露出几个
const nameOf = (x) => x.n || base(x.p), seeing = () => SP.on && SP.l?.find((x) => x.p === SP.on)

/** 打开这一页，每次都重新看一遍有什么 */
function space() { S.v = 'space'; SP.on = SP.off = null; SP.n = 60; post({ c: 'space' }); leave() }
/** 照选的种类和写的字挑 */
function found() { const w = SP.q.trim().toLowerCase().split(/\s+/).filter(Boolean); return (SP.l ?? []).filter((x) => (!SP.k || x.k === SP.k) && w.every((q) => `${nameOf(x)}\n${x.p}\n${nm(x.ws)}\n${S.chats.get(x.id)?.t ?? x.t}\n${by({ a: x.a, n: x.who })}`.toLowerCase().includes(q))) }
const look = (x) => { SP.on = x?.p ?? null; for (const k of SP.see.keys()) if (k.endsWith('+')) SP.see.delete(k); draw(); if (!x) requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector('.cd.was')?.focus({ preventScroll: true }))); else SP.was = x.p }
/** 点开以后，左右键看前一个、后一个 */
const step1 = (n) => { const l = rows().flatMap(([, x]) => x).filter((x) => x.p), i = l.findIndex((x) => x.p === SP.on), y = l[i + n]; if (y) look(y) }

/** 要看到时才跟后台要样子。文件变过，m 就不一样，会重新要 */
function sample(x, big) { const k = x.p + '\n' + x.m + (big ? '+' : ''), v = SP.see.get(k); if (v === undefined) { SP.see.set(k, null); post({ c: 'space', do: 'peek', p: x.p, m: x.m, big: big || undefined }) } return v }
/** 一段文字排出来的样子，只排一次 */
const text = (x, v, big) => v.v ??= h('div', { class: 'md' }, /\.txt$/i.test(x.p) ? h('p', null, v.x) : md(v.x, big ? link : () => {}, big ? copy : undefined))
/** 小图标照原样放中间，方的和太扁的放全，别的铺满 */
const fit = (e) => { const i = e.currentTarget, w = i.naturalWidth, t = i.naturalHeight; i.className = w < 200 && t < 150 ? 's' : w / t > 2.4 || (w / t > .8 && w / t < 1.25) ? 'c' : '' }
function thumb(x) {
  const v = sample(x), doc = x.k === 'doc'
  return h('span', { class: `th ${x.k}${v?.x ? ' sptx' : ''}`, inert: true, 'aria-hidden': 'true' }, v?.url ? h('img', { src: v.url, alt: '', class: /\.svg$/i.test(x.p) ? 'c' : undefined, onload: x.k !== 'pic' || /\.svg$/i.test(x.p) ? undefined : fit }) : v?.x ? h('span', { class: 'spp' }, text(x, v)) : v ? [ic('file', 26), h('i', null, x.p.split('.').at(-1).toUpperCase())] : h('i', { class: 'sp' }), x.k === 'av' && v?.url ? h('i', { class: 'pyl' }, ic('play', 16)) : null)
}
const card = (x) => h('button', { key: x.p, class: 'cd' + (x.p === SP.was ? ' was' : ''), title: x.p, onclick: () => look(x) }, thumb(x), h('b', null, nameOf(x)), h('small', null, T`${nm(x.ws)}　${by({ a: x.a, n: x.who })}`))

/** 按天分开，同一件事做的排在一起。[哪天, [东西，或者 { j, n } 还有几个]] */
function rows() {
  const out = new Map()
  for (const x of found().slice(0, SP.n)) { const k = days(x.at), d = k === 0 ? T('今天') : ago(x.at), j = `${x.id ?? x.t} ${x.j}`; if (!out.has(d)) out.set(d, new Map()); const m = out.get(d); m.has(j) ? m.get(j).push(x) : m.set(j, [x]) }
  return [...out].map(([d, m]) => [d, [...m].flatMap(([j, l]) => { l.sort((a, b) => !!a.by - !!b.by || b.at - a.at || a.p.localeCompare(b.p, 'zh', { numeric: true })); return SP.q || SP.more[d + j] || l.length <= FEW ? l : [...l.slice(0, FEW - 1), { j: d + j, n: l.length - FEW + 1 }] })])
}
/** 从空间拿掉，原文件不动。可以马上放回来 */
const unlist = (x) => { SP.off = { p: x.p, n: nameOf(x) }; post({ c: 'space', do: 'off', p: x.p }); look() }
function spaceView() {
  const has = Object.keys(KINDS).filter((k) => SP.l?.some((x) => x.k === k)), all = found(), on = seeing()
  const grid = h('div', { key: 'gd', class: 'pgx w sph', inert: !!on }, h('div', null, pgHead(T('空间'), '', {}, has.length > 1 ? seg(T('类型'), [['', T('全部')], ...has.map((k) => [k, KINDS[k]])], SP.k, (k) => { SP.k = k; draw() }) : null, SP.l?.length ? sift('pq', T('搜索名称或对话'), SP.q, (v) => { SP.q = v }) : null),
    SP.off ? h('div', { class: 'ofr', role: 'status' }, h('span', null, T`已从空间移除“${SP.off.n}”，原文件不受影响。`), h('button', { type: 'button', class: 'ulk', onclick: () => { post({ c: 'space', do: 'on', p: SP.off.p }); SP.off = null; draw() } }, T('恢复'))) : null,
    rows().map(([d, l]) => h('section', { key: d }, h('h2', null, d), h('div', { class: 'gd' }, l.map((x) => x.p ? card(x) : h('button', { key: T('更多') + x.j, class: 'cd mr1', onclick: () => { SP.more[x.j] = true; draw() } }, h('span', { class: 'th' }, T`还有 ${x.n} 个`)))))),
    all.length > SP.n ? btn(T('加载更多'), () => { SP.n += 60; draw() }) : null,
    !SP.l ? h('p', { class: 'nil', role: 'status' }, h('i', { class: 'sp' }), T('正在读取')) : !SP.l.length ? vacant(ic('stack', 22), T('还没有内容'), [T('Agent 生成的图片、网页、文档和影音会自动显示在这里，'), T('文件仍在原来的文件夹中。')]) : !all.length ? h('p', { class: 'nil' }, T('没有匹配的内容')) : null))
  return [grid, on ? opened(on) : null]
}
/** 点开看。网页和办公文档只画得出开头，完整的用你平时的软件打开 */
function opened(x) {
  const small = sample(x), v = sample(x, true), u = v?.url ?? small?.url, e = x.p.split('.').at(-1).toLowerCase(), l = rows().flatMap(([, y]) => y).filter((y) => y.p), i = l.findIndex((y) => y.p === x.p), thin = narrow(), ib = (n, t, f, off) => h('button', { type: 'button', class: 'ib', 'aria-label': t, title: t, disabled: off, onclick: f }, ic(n))
  const say = !v || v.gone || (!v.url && !v.x) ? '' : x.k === 'page' ? T('这里只显示第一屏，不运行脚本。打开后可以在浏览器中查看完整网页。') : /^(pdf|docx?|pptx?|xlsx?|rtf|pages|key|numbers)$/.test(e) ? T('这里只显示第一页，打开后可以查看全部。') : x.k === 'av' ? T('打开后会在默认的播放器中播放。') : ''
  const nav = [ib('prev', T('上一个，←'), () => step1(-1), i < 1), ib('next', T('下一个，→'), () => step1(1), i < 0 || i === l.length - 1)], acts = [S.chats.has(x.id) ? ib('chat', T('查看对话'), () => { open(x.id); S.seek = x.z }) : null, v?.gone ? null : [ib('folder', T('在访达中显示'), () => post({ c: 'show', path: x.p })), ib('hide', T('从空间移除，原文件不受影响'), () => unlist(x))]]
  const pic = u && h('img', { src: u, alt: nameOf(x) }), body = v?.gone ? vacant(ic('file', 22), T('找不到这个文件'), T('可能已移动、重命名或删除。'), btn(T('从空间移除'), () => unlist(x))) : v?.x ? h('div', { class: 'tx1' }, text(x, v, true)) : pic ? x.k === 'av' ? h('div', { class: 'vfm' }, pic, h('i', { class: 'pyl', 'aria-hidden': 'true' }, ic('play', 26))) : pic : v ? vacant(ic('file', 22), T('无法预览这个文件'), T('打开后会使用默认的软件查看。')) : h('div', { class: 'emp', role: 'status' }, h('i', { class: 'sp' }), h('p', { style: 'margin-top:12px' }, T('正在生成预览')))
  return h('section', { key: 'on', class: 'vwp', 'aria-label': nameOf(x) }, h('header', { class: 'hd vhd', onmousedown: drag }, S.side && !thin ? null : h('div', { class: 'lg' }), ib('left', T('返回空间，Esc'), () => look()), h('div', null, h('h1', { title: x.p }, nameOf(x)), h('small', { title: tilde(x.p) }, T`${nm(x.ws)}，${by({ a: x.a, n: x.who })}，${when1(x.at)}`)), h('div', { class: 'r' }, thin ? null : [nav, h('i', { class: 'gp0' }), acts], v?.gone ? null : btn(T('打开'), () => post({ c: 'space', do: 'open', p: x.p }), 'pr'))),
    h('div', { key: x.p, class: `vw ${v?.gone || !(v?.x || u) ? 'no' : x.k}` }, body), say ? h('p', { class: 'say' }, say) : null, thin ? h('div', { class: 'vbr' }, nav, h('i'), acts) : null)
}
/** 改动栏里，图片直接看得到，点一下看大图 */
function shot(c, f) { const x = { p: f.p[0] === '/' ? f.p : `${c.tree?.root || c.ws}/${f.p}`, m: `${f.p}${files().length}${S.items.get(c.id)?.length}` }, v = sample(x); return v?.url ? h('button', { class: 'spim', title: T('查看大图'), onclick: () => { S.big = { u: v.url, n: base(f.p) }; draw() } }, h('img', { src: v.url, alt: base(f.p) })) : null }
function spaceGot(m) { if (m.e === 'peek') SP.see.set(m.p + '\n' + m.m + (m.big ? '+' : ''), { url: m.url, x: m.x, gone: m.gone }); else SP.l = m.list }
