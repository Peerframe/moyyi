'use strict'
/* 空间：各段对话做出来的图片、网页、文档，自动收在这里。东西都还在你的文件夹里 */
Object.assign(I, { stack: '<rect x="2.500" y="7.200" width="13" height="8" rx="2"/><path d="M4.300 4.700h9.400M6.300 2.300h5.400"/>', back: '<path d="M10.500 5L6.500 9l4 4"/>' })
const SP = { l: null, k: '', q: '', on: null, off: null, more: {}, n: 60, see: new Map() }
const KINDS = tt(() => ({ pic: T('图片##类型'), page: T('网页##类型'), doc: T('文档'), av: T('影音') })), FEW = 8 // 一件事做出一大堆时，先露出几个
const nameOf = (x) => x.n || base(x.p), seeing = () => SP.on && SP.l?.find((x) => x.p === SP.on)

/** 打开这一页，每次都重新看一遍有什么 */
function space() { S.v = 'space'; SP.on = SP.off = null; SP.n = 60; post({ c: 'space' }); leave() }
/** 照选的种类和写的字挑 */
function found() { const w = SP.q.trim().toLowerCase().split(/\s+/).filter(Boolean); return (SP.l ?? []).filter((x) => (!SP.k || x.k === SP.k) && w.every((q) => `${nameOf(x)}\n${x.p}\n${nm(x.ws)}\n${S.chats.get(x.id)?.t ?? x.t}\n${WHO[x.a]}`.toLowerCase().includes(q))) }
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
  return h('span', { class: `th ${x.k}${v?.x ? ' sptx' : ''}`, inert: true, 'aria-hidden': 'true' }, v?.url ? h('img', { src: v.url, alt: '', class: /\.svg$/i.test(x.p) ? 'c' : undefined, onload: x.k !== 'pic' || /\.svg$/i.test(x.p) ? undefined : fit }) : v?.x ? h('span', { class: 'spp' }, text(x, v)) : v ? [ic('file', 26), h('i', null, x.p.split('.').at(-1).toUpperCase())] : null)
}
const card = (x) => h('button', { key: x.p, class: 'cd' + (x.p === SP.was ? ' was' : ''), title: x.p, onclick: () => look(x) }, thumb(x), h('b', null, nameOf(x)), h('small', null, T`${nm(x.ws)}　${WHO[x.a]}`))

/** 按天分开，同一件事做的排在一起。[哪天, [东西，或者 { j, n } 还有几个]] */
function rows() {
  const out = new Map()
  for (const x of found().slice(0, SP.n)) { const k = days(x.at), d = k === 0 ? T('今天') : ago(x.at), j = `${x.id ?? x.t} ${x.j}`; if (!out.has(d)) out.set(d, new Map()); const m = out.get(d); m.has(j) ? m.get(j).push(x) : m.set(j, [x]) }
  return [...out].map(([d, m]) => [d, [...m].flatMap(([j, l]) => { l.sort((a, b) => !!a.by - !!b.by || b.at - a.at || a.p.localeCompare(b.p, 'zh', { numeric: true })); return SP.q || SP.more[d + j] || l.length <= FEW ? l : [...l.slice(0, FEW - 1), { j: d + j, n: l.length - FEW + 1 }] })])
}
function spaceView() {
  const has = Object.keys(KINDS).filter((k) => SP.l?.some((x) => x.k === k)), all = found(), on = seeing()
  const grid = h('div', { key: 'gd', class: 'set spc', inert: !!on }, h('div', null,
    SP.l?.length ? h('div', { class: 'sb1' }, has.length > 1 ? h('div', { class: 'sg', role: 'group', 'aria-label': T('类型') }, [['', T('全部')], ...has.map((k) => [k, KINDS[k]])].map(([k, t]) => h('button', { class: 'mc' + (SP.k === k ? ' on' : ''), 'aria-pressed': String(SP.k === k), onclick: () => { SP.k = k; draw() } }, t))) : null,
      h('label', { class: 'sq1' }, ic('find', 16), h('input', { id: 'pq', autocomplete: 'off', spellcheck: 'false', 'aria-label': T('在空间中搜索'), placeholder: T('搜索名称或对话'), value: SP.q, oninput: (e) => { SP.q = e.target.value; draw() }, onkeydown: (e) => { if (e.key === 'Escape' && SP.q && !e.isComposing) { e.stopPropagation(); SP.q = ''; draw() } } }))) : null,
    SP.off ? h('div', { class: 'ps2 spof', role: 'status' }, T`“${SP.off.n}”已移除，原文件不受影响。`, h('button', { class: 'tb1', onclick: () => { post({ c: 'space', do: 'on', p: SP.off.p }); SP.off = null; draw() } }, T('恢复'))) : null,
    rows().map(([d, l]) => h('section', { key: d }, h('h2', null, d), h('div', { class: 'gd' }, l.map((x) => x.p ? card(x) : h('button', { key: T('更多') + x.j, class: 'cd mr1', onclick: () => { SP.more[x.j] = true; draw() } }, h('span', { class: 'th' }, T`还有 ${x.n} 个`)))))),
    all.length > SP.n ? h('button', { class: 'bt', onclick: () => { SP.n += 60; draw() } }, T('加载更多')) : null,
    !SP.l ? null : !SP.l.length ? h('p', { class: 'hn' }, T('暂无内容。Agent 生成的图片、网页和文档会自动显示在这里。')) : !all.length ? h('p', { class: 'hn' }, T('没有匹配的内容')) : null))
  return h('div', { key: 'sp', class: 'sp0' }, grid, on ? opened(on) : null)
}
/** 点开看。网页和办公文档只画得出开头，完整的用你平时的程序打开 */
function opened(x) {
  const small = sample(x), v = sample(x, true), u = v?.url ?? small?.url, e = x.p.split('.').at(-1).toLowerCase(), k = days(x.at)
  const say = v && !v.url && !v.x ? T('无法预览，请打开查看。') : x.k === 'page' ? T('仅预览首屏，不运行脚本。打开后可在浏览器中查看完整页面。') : /^(pdf|docx?|pptx?|rtf)$/.test(e) ? T('仅预览第一页，打开后可查看全部。') : x.k === 'av' ? T('打开后播放。') : ''
  return h('section', { key: 'on', class: 'on1', 'aria-label': nameOf(x) }, h('div', { key: x.p, class: `vw ${x.k}` }, v?.x ? h('div', { class: 'tx1' }, text(x, v, true)) : u ? h('img', { src: u, alt: nameOf(x) }) : v ? h('span', { class: 'nov' }, ic('file', 40)) : null), say ? h('p', { class: 'say' }, say) : null,
    h('div', { class: 'pf' }, h('span', { title: x.p }, h('i', { class: 'd d-' + x.a }), h('span', null, T`${WHO[x.a]}，${k ? '' : T('今天 ')}${ago(x.at)}，${x.p.startsWith(x.ws + '/') ? nm(x.ws) + x.p.slice(x.ws.length) : tilde(x.p)}`)), h('button', { class: 'sm', onclick: () => { SP.off = { p: x.p, n: nameOf(x) }; post({ c: 'space', do: 'off', p: x.p }); look() } }, T('从空间移除'))))
}
function spaceHead() {
  const x = seeing(); if (!x) return h('h1', null, T('空间'))
  return [h('button', { key: 'bk', class: 'ib spbk', 'aria-label': T('返回空间'), title: T('返回空间'), onclick: () => look() }, ic('back')), h('h1', { title: x.p }, nameOf(x)), h('div', { class: 'r' }, h('button', { class: 'ib', 'aria-label': T('在访达中显示'), title: T('在访达中显示'), onclick: () => post({ c: 'show', path: x.p }) }, ic('folder')), S.chats.has(x.id) ? h('button', { class: 'bt', onclick: () => { open(x.id); S.seek = x.z } }, T('查看对话')) : null, h('button', { class: 'bt', onclick: () => post({ c: 'space', do: 'open', p: x.p }) }, T('打开')))]
}
/** 改动栏里，图片直接看得到，点一下看大图 */
function shot(c, f) { const x = { p: f.p[0] === '/' ? f.p : `${c.tree?.root || c.ws}/${f.p}`, m: `${f.p}${files().length}${S.items.get(c.id)?.length}` }, v = sample(x); return v?.url ? h('button', { class: 'spim', title: T('查看大图'), onclick: () => { S.big = { u: v.url, n: base(f.p) }; draw() } }, h('img', { src: v.url, alt: base(f.p) })) : null }
function spaceGot(m) { if (m.e === 'peek') SP.see.set(m.p + '\n' + m.m + (m.big ? '+' : ''), { url: m.url, x: m.x }); else SP.l = m.list }
