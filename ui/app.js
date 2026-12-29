'use strict'
/* 跟外面说话：窗口里走 WebKit，测试时走 window.moyyiSend */
const post = (m) => (window.webkit?.messageHandlers?.moyyi ? window.webkit.messageHandlers.moyyi.postMessage(JSON.stringify(m)) : window.moyyiSend?.(JSON.stringify(m)))

const S = { all: false, set: { ws: [], perm: 'work', to: 'claude', model: '', look: 'auto', size: 'm', send: 'enter', limit: 'ask', paid: 'off', tell: {} }, chats: new Map(), items: new Map(), model: new Map(), agents: {}, plugs: [], goods: [], tips: [], pin: {}, v: 'new', cur: null, ws: null, draft: {}, att: {}, pics: new Map(), name: null, sure: false, over: false, menu: null, side: true, file: false, span: 'job', fold: {}, more: {}, ex: {}, new: new Set(), no: null, find: null, big: null, W: innerWidth, miss: [], shut: [], at: {}, edit: null, dlg: null, perm: null, notes: {}, note: null, hit: null, tab: 'diff', pl: null, pg: null, row: null, oops: null, held: {} }
const PERM = [['view', '仅可查看', '只读取，不修改文件'], ['work', '工作区内修改', '超出工作区或删除文件前会询问'], ['free', '完全权限', '不再询问，直接执行']]
const MODEL = [['', '默认'], ['opus', 'Opus'], ['sonnet', 'Sonnet'], ['haiku', 'Haiku']]
const LOOK = [['auto', '跟随系统'], ['dark', '深色'], ['light', '浅色']]

const I = { side: '<rect x="2.5" y="3.5" width="13" height="11" rx="2.5"/><path d="M7 3.5v11"/>', sider: '<rect x="2.5" y="3.5" width="13" height="11" rx="2.5"/><path d="M11 3.5v11"/>', plus: '<path d="M9 3.5v11M3.5 9h11"/>', gear: '<circle cx="9" cy="9" r="2.3"/><path d="M9 2.5v2M9 13.5v2M2.5 9h2M13.5 9h2M4.4 4.4l1.4 1.4M12.2 12.2l1.4 1.4M4.4 13.6l1.4-1.4M12.2 5.8l1.4-1.4"/>', chev: '<path d="M7.5 5.5L11 9l-3.5 3.5"/>', down: '<path d="M5.5 7.5L9 11l3.5-3.5"/>', check: '<path d="M4 9.5l3.3 3.3L14 5.8"/>', shield: '<path d="M9 2.8l5 1.9v3.9c0 3-2 5.4-5 6.6-3-1.2-5-3.6-5-6.6V4.7z"/>', folder: '<path d="M2.5 5.5a1.5 1.5 0 0 1 1.5-1.5h2.8l1.6 1.8h5.6a1.5 1.5 0 0 1 1.5 1.5v5.2a1.5 1.5 0 0 1-1.5 1.5H4a1.5 1.5 0 0 1-1.5-1.5z"/>', x: '<path d="M5 5l8 8M13 5l-8 8"/>', file: '<path d="M5 2.8h5l3.500 3.500v8.900H5z"/><path d="M10 2.800v3.500h3.500"/>', up: '<path d="M9 14V4.500M4.800 8.500L9 4.300l4.200 4.200"/>', find: '<circle cx="8" cy="8" r="4.700"/><path d="M11.500 11.500l3.300 3.300"/>', copy: '<rect x="6.500" y="6.500" width="8.300" height="8.300" rx="2"/><path d="M11.500 3.300H5.300a2 2 0 0 0-2 2v6.200"/>',
  ext: '<rect x="3" y="3" width="5" height="5" rx="1.3"/><rect x="3" y="10" width="5" height="5" rx="1.3"/><rect x="10" y="10" width="5" height="5" rx="1.3"/><path d="M12.5 2.5l3 3-3 3-3-3z"/>', page: '<rect x="2.5" y="3.5" width="13" height="11" rx="2.5"/><path d="M2.5 7h13"/>', dots: '<path d="M4.5 9h.01M9 9h.01M13.5 9h.01" stroke-width="2.2"/>', new: '<circle cx="9" cy="9" r="6.3"/><path d="M9 6.3v5.4M6.3 9h5.4"/>', warn: '<circle cx="9" cy="9" r="6.3"/><path d="M9 5.7v3.8M9 12.1h.01"/>', info: '<circle cx="9" cy="9" r="6.3"/><path d="M9 8.5v3.8M9 5.9h.01"/>', back: '<path d="M10.5 5.5L7 9l3.5 3.5"/>',
  open: '<path d="M2.5 12.8V5.5A1.5 1.5 0 0 1 4 4h2.8l1.6 1.8H13a1.5 1.5 0 0 1 1.5 1.5v.9"/><path d="M2.7 14.2l1.9-5A1.5 1.5 0 0 1 6 8.2h9.1a.8.8 0 0 1 .75 1.08l-1.6 4.35a1.5 1.5 0 0 1-1.4 1H3.2a.5.5 0 0 1-.5-.43z"/>', addf: '<path d="M8.5 14.5H4A1.5 1.5 0 0 1 2.5 13V5.5A1.5 1.5 0 0 1 4 4h2.8l1.6 1.8H14a1.5 1.5 0 0 1 1.5 1.5v1.2"/><path d="M13.2 10.8v4.8M10.8 13.2h4.8"/>' }
const ic = (n, w = 18) => h('svg', { width: w, height: w, viewBox: '0 0 18 18', 'aria-hidden': 'true' }, [...I[n].matchAll(/<(\w+)([^>]*?)\/>/g)].map(([, t, a]) => h(t, Object.fromEntries([...a.matchAll(/([\w-]+)="([^"]*)"/g)].map((x) => [x[1], x[2]])))))

/** 离今天几天，昨天是 -1 */
const days = (ms) => { const n = (x) => new Date(x).setHours(0, 0, 0, 0); return Math.round((n(ms) - n(Date.now())) / 864e5) }
const hour = (ms) => new Date(ms).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }), date = (ms) => new Date(ms).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' })
/** 恢复的时间。今天只写几点，明天写“明天”，再远写日期 */
const clock = (at) => { const k = days(at * 1000), t = hour(at * 1000); return k < 1 ? t : `${k === 1 ? '明天' : date(at * 1000)} ${t}` }
const ago = (ms) => { const k = days(ms); return k === 0 ? hour(ms) : k === -1 ? '昨天' : date(ms) }
const base = (p) => p?.split('/').filter(Boolean).at(-1) ?? ''
const time = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return s >= 60 ? `${Math.floor(s / 60)} 分 ${s % 60} 秒` : `${s} 秒` }
const nice = (m) => { const g = /^gpt-([\d.]+)(?:-(\w+))?$/.exec(m ?? ''); if (g) return `GPT-${g[1]}${g[2] ? ' ' + g[2][0].toUpperCase() + g[2].slice(1) : ''}`; const x = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-|\[|$)/.exec(m ?? ''); return x ? `${x[1][0].toUpperCase()}${x[1].slice(1)} ${x[2]}${x[3] ? '.' + x[3] : ''}` : '' }
const chat = () => S.v === 'talk' ? S.chats.get(S.cur) : undefined
const key = () => S.v === 'talk' ? S.cur : 'new'
const atts = () => S.att[key()] ?? []
/** 这句话归谁做，排在前面的先来。看话里点的名；没点就看你选的，或者接着上次的接力 */
function crew(c = chat()) {
  const said = called(S.draft[key()] ?? '').filter(open1)
  if (c?.run) return [...new Set([c.a, ...c.team ?? [], ...said])]
  if (S.pin[key()]?.every(open1)) return S.pin[key()]
  if (said.length > 1) return said
  return c?.team?.every(open1) ? [...new Set([...said, ...c.team])] : [said[0] ?? (open1(c?.to) ? c?.to : undefined) ?? S.set.to]
}
/** 按量计费的要先在设置里启用，才会出现在能选的里面 */
const open1 = (a) => !PAID.includes(a) || S.set.paid === 'on', able = () => Object.keys(WHO).filter(open1)
/** 交接那一行是说给 moyyi 听的，边写边藏起来 */
const quiet = (x) => x.replace(/(?:^|\n)[ \t*`]*(?:>>>[ \t]*(?:交给|叫用户|$)[\s\S]*|>{1,2})$/, '')
const link = (url) => post({ c: 'link', url }), MD = new WeakMap()
/** 拷贝按钮。按过以后打一会儿勾 */
const copy = (x) => h('button', { type: 'button', class: 'ib cy', 'aria-label': '拷贝', title: '拷贝', onclick: (e) => { const b = e.currentTarget; post({ c: 'copy', x }); b.classList.add('ok'); setTimeout(() => b.classList.remove('ok'), 1400) } }, ic('copy', 16), ic('check', 16))
/** 说过的话只解析一次。v 是正文，c 是拷贝按钮，还在说的时候没有 */
const told = (p, live) => { const x = live ? quiet(p.x) : p.x; let m = MD.get(p); if (m?.x !== x || m.live !== live) MD.set(p, m = { x, live, v: h('div', { class: 'md' }, md(x, link, live ? null : copy)), c: live ? null : copy(x) }); return m }
const mainText = (z) => z.parts.filter((p) => !p.kind && p.x.trim()).at(-1)
const narrow = () => S.W < 760

/* 画 */
let queued = false
function draw() { if (!queued) { queued = true; requestAnimationFrame(paint) } }
function paint() {
  queued = false; const root = document.getElementById('app'), scr = root.querySelector('.scr'), stay = scr && scr.dataset.id === S.cur && S.up && !S.mine; S.mine = false
  const dark = S.set.look === 'dark' || (S.set.look === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
  patch(root, S.all ? [h('div', { class: `ap ${dark ? 'dk' : 'lt'} z-${S.set.size ?? 'm'}` }, tint(), scrim(), under([S.side ? side() : null, main(), S.file && chat() && hasPanel() ? panel() : null]), tips(), S.edit ? editor() : null, S.dlg ? dialog() : null, S.find ? finder() : null, S.big ? big() : null)] : []); if (S.dk !== dark) { S.dk = dark; tell({ vars: vars() }) }
  const now = root.querySelector('.scr'); if (now && !stay) now.scrollTop = now.scrollHeight
  // 从空间过来的，翻到做它的那一段
  if (now && S.seek && S.items.has(S.cur)) { const e = [...now.firstChild.childNodes].find((n) => n.key === S.seek); S.seek = null; if (e) { e.scrollIntoView({ block: 'center' }); S.up = now.scrollHeight - now.scrollTop - now.clientHeight > 40 } }
  fitViews(root)
  if (S.goto) { const e = [...root.querySelectorAll('.dg')].find((x) => x.dataset.p === S.goto); S.goto = null; e?.scrollIntoView({ block: 'start' }) }
  if (S.all) remember()
}
/** 开着哪段、话写到哪，交给后台记着，下次打开还在 */
function remember() { const m = { c: 'here', id: S.v === 'talk' ? S.cur : undefined, ws: S.ws, draft: S.draft, shut: S.shut }, k = JSON.stringify(m); if (k === S.kept) return; S.kept = k; clearTimeout(S.keep); S.keep = setTimeout(() => post(m), 300) }
const scrim = () => (narrow() && S.side) || (S.file && S.W < 1080 && chat() && hasPanel()) ? h('div', { key: 'sc', class: 'sc', onclick: () => { if (narrow()) S.side = false; S.file = false; draw() } }) : null

/** 上面盖着东西的时候，底下的按不到，也选不到 */
const under = (l) => { if (S.find || S.big || S.edit || S.dlg) for (const n of l) if (n) n.props.inert = true; return l }
function main() {
  const p = S.v === 'page' ? paged() : undefined, c = chat(), z = c && S.items.get(c.id)?.at(-1)
  const say = !c ? '' : z?.asks?.length ? '待批准' : c.later ? `${clock(c.later)} 自动继续` : z?.err && !z.err.gone ? '已中断' : z?.k === 'end' && !z.ok ? '待确认' : c.run ? `${WHO[c.a]} 运行中` : plugOf(c)?.st === 'try' ? '测试中' : ''
  return h('main', { key: 'mn', class: 'mn' }, h('header', { class: 'hd', onmousedown: drag }, S.side && !narrow() ? null : [h('div', { class: 'lg' }), h('button', { class: 'ib', 'aria-label': '展开侧边栏', onclick: () => { S.side = true; draw() } }, ic('side'))],
    c ? head(c) : S.v === 'space' ? spaceHead() : S.v === 'new' ? null : h('h1', null, p ? p.pg : S.v === 'set' ? '设置' : '插件'), c ? c.plug ? h('button', { class: 'w1', title: '查看插件', onclick: () => plugs(c.plug) }, '插件') : h('span', { class: 'w1', title: tilde(c.ws) }, nm(c.ws)) : null,
    c ? h('div', { class: 'r' }, h('span', { class: 'sy' + (c.wait ? ' w' : ''), role: 'status' }, say), hasPanel() ? h('button', { class: 'ib', 'aria-label': S.file ? '隐藏右侧' : files().length ? '查看改动' : '查看过程', title: S.file ? '隐藏右侧' : files().length ? '查看改动 ⌥⌘B' : '查看过程', 'aria-expanded': String(S.file), onclick: () => S.file ? (S.file = false, draw()) : reveal(files().length ? 'diff' : 'trace') }, ic('sider')) : null) : p ? h('div', { class: 'r' }, h('button', { class: 'ib', 'aria-label': '查看插件', title: `来自插件“${p.t}”`, onclick: () => plugs(p.id) }, ic('ext'))) : S.v === 'plugs' ? h('div', { class: 'r' }, h('button', { class: 'bt pr i1', onclick: () => plugs('+') }, ic('plus', 15), '添加插件')) : null),
  S.v === 'set' ? setView() : S.v === 'space' ? spaceView() : S.v === 'plugs' ? plugView() : p ? pageView(p) : [c ? h('div', { key: 'scr', class: 'scr', 'data-id': c.id, onscroll: (e) => { const t = e.currentTarget; const up = t.scrollHeight - t.scrollTop - t.clientHeight > 40; if (up !== !!S.up) { S.up = up; draw() } } }, h('div', { class: 'co' }, (S.items.get(c.id) ?? []).map((x) => item(c, x)))) : null, box(c)])
}

/** 标题，点开能改名、能删 */
function head(c) {
  const on = S.menu === 'chat', keep = () => { const t = S.name?.t.trim(); if (S.name && t && t !== c.t) post({ c: 'name', id: c.id, t }); S.name = null; draw() }
  if (S.name?.id === c.id) return h('input', { key: 'nm', class: 'nm', id: 'nm', 'aria-label': '对话名称', maxlength: 60, value: S.name.t, oninput: (e) => { S.name.t = e.target.value }, onblur: keep, onkeydown: (e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter') { e.preventDefault(); keep(); focus() } if (e.key === 'Escape') { e.stopPropagation(); S.name = null; draw(); focus() } } })
  return h('div', { key: 'tt', class: 'pw tt' }, h('button', { class: 'ob', 'aria-expanded': String(on), title: c.t, onclick: () => { S.menu = on ? null : 'chat'; S.sure = false; draw() } }, h('h1', null, c.t), h('i', { class: 'ch' }, ic('down', 14))), on ? h('div', { class: 'po' },
    h('button', { class: 'mi', onclick: () => { S.menu = null; S.name = { id: c.id, t: c.t }; draw(); focus('nm') } }, h('span', null, '重命名')),
    h('button', { class: 'mi' + (S.sure ? ' dg1' : ''), disabled: !!c.run, onclick: () => { if (!S.sure) { S.sure = true; return draw() } S.menu = null; post({ c: 'del', id: c.id }) } }, h('span', null, S.sure ? '再次点击确认删除' : c.plug ? '删除插件' : '删除对话', h('small', null, c.run ? '运行中，请先停止' : c.plug ? '插件和它保存的数据会移到废纸篓' : S.sure ? '无法恢复，不影响已修改的文件' : `不影响已修改的文件${c.back ? '，但之后无法撤销改动' : ''}`)))) : null)
}
/** 附的图片和文件。图片要看到时才跟后台要 */
function pics(c, z) {
  return h('div', { class: 'at' }, z.att.map((a) => { if (!a.f) return h('button', { class: 'fc', title: '在访达中显示\n' + a.path, onclick: () => post({ c: 'show', path: a.path }) }, ic('file', 16), h('span', null, a.n)); const k = c.id + a.f, u = S.pics.get(k); if (u === undefined) { S.pics.set(k, ''); post({ c: 'pic', id: c.id, f: a.f }) } return u ? h('button', { class: 'im', title: '查看大图', onclick: () => { S.big = { u, n: a.n }; draw() } }, h('img', { src: u, alt: a.n })) : h('span', { class: 'fc' }, a.n) }))
}
const big = () => h('div', { key: 'bg', class: 'bg', role: 'dialog', 'aria-modal': 'true', 'aria-label': S.big.n, onclick: () => { S.big = null; draw() } }, h('img', { src: S.big.u, alt: S.big.n }))
/** 打开改动，翻到这个文件 */
const show = (z, p) => { S.file = true; S.tab = 'diff'; S.note = null; S.span = z.job && z.job === jobs().at(-1) ? 'job' : 'all'; S.goto = p; delete S.fold[p]; draw() }
const chip = (z) => (f) => h('button', { key: f.p, class: 'fl', title: z.off?.includes(f.p) ? f.p + '\n已撤销' : f.p, disabled: !!z.off?.includes(f.p), onclick: () => show(z, f.p) }, h('span', { class: f.gone ? 'gn' : '' }, base(f.p)), stat(f))

/** 刚做完的这件事能不能放回去 */
const latest = (c) => c.back && c.back.job === S.items.get(c.id)?.findLast((x) => x.k === 'ag')?.job ? c.back : undefined

function item(c, z) {
  if (z.k === 'me') return h('div', { key: z.id, class: 'mw' }, z.att?.length ? pics(c, z) : null, z.notes ? noteList(z.notes) : null, z.x ? h('div', { class: 'me' }, z.x) : null)
  if (z.k === 'no') return h('div', { key: z.id, class: 'ps2' }, z.x)
  if (z.k === 'end') return !z.ok || z.ok === 2 ? null : h('div', { key: z.id, class: 'dn' }, ic('check', 16), z.plug === 1 ? '已启用' : z.plug ? '已更新' : '已确认')
  if (z.k === 'back') {
    const last = z === S.items.get(c.id)?.at(-1); return h('section', { key: z.id, class: 'en bk' }, h('b', null, z.old ? `已撤销“${z.old}”中 ${z.p.length} 个文件的改动` : `已撤销 ${z.p.length > 1 ? `${z.p.length} 个文件` : base(z.p[0]) + ' '}的改动`),
      last ? h('div', { class: 'bs' }, c.back ? undo(c, 'bt', true) : null, c.redo ? h('button', { class: 'bt', onclick: () => post({ c: 'redo', id: c.id }) }, '恢复改动') : null) : null,
      z.left.length || z.part ? h('div', { class: 'wr' }, h('p', null, z.left.length ? `未撤销：${z.left.map((f) => `${f.p}（${f.x}）`).join('、')}` : null, z.part ? h('small', null, '文件夹过大，由命令修改的文件可能未撤销。') : null)) : null)
  }
  if (z.k === 'ho') return pass(z)
  const said = mainText(z), steps = z.parts.filter((p) => p !== said && p.kind !== 'quiet' && (p.kind || p.x.trim())), on = z.parts.findLast((p) => p.on && p.kind !== 'quiet'), op = !!S.ex[z.id], sum = summary(z), t = said && told(said, !!z.live), card = holds(c, z)
  return h('article', { key: z.id, class: 'ag' }, h('div', { class: 'wh' }, h('i', { class: 'd d-' + (z.a ?? 'claude') }), WHO[z.a ?? 'claude'], z.live || z.ms < 1000 ? null : h('small', null, time(z.ms)), z.use ? h('small', { title: `按量计费，每轮最多 ${z.use.max} 次` }, `${z.use.n} 次请求`) : null, t?.c),
    t?.v,
    z.live && !z.asks.length ? h('div', { class: 'lv' }, h('i', { class: 'sp' }), h('span', null, on ? doing(on) : said ? '正在思考下一步' : '正在思考'), h('small', { 'data-t': z.since - z.ms }, time(z.ms + Date.now() - z.since))) : null,
    z.part ? h('div', { class: 'ps2' }, '文件夹过大，无法列出由命令修改的文件。') : null,
    sum || (z.files.length && !card) || z.go ? h('div', { class: 'ft' }, sum ? h('button', { class: 'sm', 'aria-expanded': String(op), onclick: () => { S.ex[z.id] = !op; draw() } }, sum, h('i', { class: 'cv' + (op ? ' o' : '') }, ic('chev', 14))) : null, card ? null : z.files.slice(0, 8).map(chip(z)), !card && z.files.length > 8 ? h('button', { key: '更多', class: 'fl', disabled: !still(z).length, onclick: () => show(z) }, `还有 ${z.files.length - 8} 个`) : null, z.go?.map(goes)) : null,
    op ? h('div', { class: 'sl' }, steps.map((p, i) => p.kind ? step(z, p, i) : h('p', null, p.x.trim()))) : null,
    card ? result(c, z) : null, z.cut ? h('div', { class: 'ps2' }, z.cut) : null, z.err && !z.err.gone && z !== items(c).at(-1) ? h('div', { class: 'ps2' }, z.err.x) : null,
    // 停下了或者没做完，改到一半的也能放回去
    z.cut && c.back?.job === z.job && z === S.items.get(c.id)?.at(-1) ? h('div', { class: 'ps2' }, `已修改 ${c.back.n} 个文件${!c.back.by ? '' : c.back.by === c.back.n ? '，均在运行命令期间变化' : `，其中 ${c.back.by} 个在运行命令期间变化`}。`, undo(c, 'tb1')) : null)
}
/** 插件里动了哪一处，点一下就到那里 */
const goes = (g) => { const p = paged(g.p); return h('button', { key: `go:${g.p}:${g.id}`, class: 'fl gx', disabled: !p, title: p ? `打开${p.pg}` : '插件未启用', onclick: () => page(g.p, g.id || null) }, p ? mark(p, 16) : ic('ext', 16), h('span', null, g.t), g.n > 0 ? h('b', { class: 'p' }, `+${g.n}`) : null) }
/** 交接条。条上写的就是真正带过去的 */
function pass(z) {
  const op = !!S.ex[z.id]
  return h('div', { key: z.id, class: 'ho' }, h('button', { class: 'hb', 'aria-expanded': String(op), onclick: () => { S.ex[z.id] = !op; draw() } }, h('span', { class: 'in1' }, ic('hand', 15), h('b', null, '交给 ' + WHO[z.b]), h('span', { class: 'tx' }, z.ask ? z.ask.replace(/\s+/g, ' ').slice(0, 80) : '附带内容：' + z.x), h('i', { class: 'cv' + (op ? ' o' : '') }, ic('chev', 14)))),
    op ? h('dl', { class: 'kv' }, z.l.map(([k, v]) => [h('dt', null, k), / 说$/.test(k) ? h('dd', { class: 'md' }, md(v, link)) : h('dd', null, v)])) : null)
}
const VERB = { draw: '绘图', run: '运行', read: '读取', edit: '修改', find: '搜索', web: '网页', help: '子任务', note: '笔记', app: '插件', other: '工具' }
const doing = (p) => p.kind === 'run' ? p.note || '正在运行 ' + p.x.split('\n')[0].slice(0, 60) : { draw: '正在绘图', read: '正在读取 ', edit: '正在修改 ', find: '正在搜索 ', web: '正在访问 ', help: '正在执行子任务：', note: '正在记录笔记 ', app: '正在', other: '正在使用 ' }[p.kind] + (p.kind === 'draw' ? '' : p.x.slice(0, 60))
function summary(z) {
  const n = (k) => z.parts.filter((p) => p.kind === k && !p.on), u = (k) => new Set(n(k).map((p) => p.x)).size, yes = z.parts.filter((p) => p.said < 3).length, held = z.parts.filter((p) => p.said === 3).length
  return [[u('read'), (x) => `读取 ${x} 个文件`], [n('find').length, (x) => `搜索 ${x} 次`], [u('edit'), (x) => `修改 ${x} 个文件`], [n('run').length, (x) => `运行 ${x} 条命令`], [n('draw').length, (x) => `生成 ${x} 张图片`], [n('web').length, (x) => `访问网页 ${x} 次`], [n('help').length, (x) => `执行 ${x} 个子任务`], [n('note').length, () => '更新笔记'], [n('app').length, (x) => `使用插件 ${x} 次`], [n('other').length, (x) => `使用工具 ${x} 次`], [yes, (x) => `请求确认 ${x} 次`], [held, (x) => `插件拦截 ${x} 次`]].filter(([x]) => x).map(([x, f]) => f(x)).join('，')
}
function step(z, p, i) {
  const k = z.id + ':' + i, op = S.ex[k], mark = p.said === 3 ? `被“${p.by}”拦截` : p.said === 2 ? '已拒绝' : p.bad ? '失败' : p.said === 4 ? '自动允许' : p.said ? '已允许' : ''
  return h('div', { class: 'sp1' }, h('button', { onclick: () => { S.ex[k] = !op; draw() }, disabled: !p.out }, h('i', null, VERB[p.kind]), h('span', null, p.x.split('\n')[0]), mark ? h('small', { class: p.said === 2 || p.said === 3 || p.bad ? 'b' : '' }, mark) : null), op && p.out ? h('pre', null, p.out) : null)
}
/** 能不能马上用：装好了、登录了、走会员 */
const ready = (a) => { const g = S.agents[a]; return !!g?.found && g.login !== false && g.how !== 'key' }
/** 额度用完时，还有谁能接着做 */
const spare = (a) => FREE.find((x) => x !== a && ready(x) && !(S.agents[x].out > Date.now() / 1000))
/** 插件弹的提醒，点一下就收起来 */
const tips = () => S.tips.length ? h('div', { key: 'tp', class: 'tp', role: 'status' }, S.tips.slice(-3).map((x) => h('button', { key: 't' + x.n, title: '点击关闭', onclick: () => { S.tips = S.tips.filter((y) => y !== x); draw() } }, h('b', null, x.x), h('small', null, x.t)))) : null
const plugOf = (c) => c?.plug && S.plugs.find((p) => p.id === c.plug)

/** 额度还剩多少，做事时顺带收到的。过了三小时，或者那一段已经过去，就不算数了 */
const left = (a) => { const q = S.agents[a]?.left, l = q && Date.now() - q.at < 108e5 ? q.l.filter((x) => !(x.at * 1000 < Date.now())) : []; return l.length ? l : undefined }
const state = (a) => { const g = S.agents[a]; return !g ? '' : !g.found ? '未安装' : g.how === 'paid' ? g.login ? '按量计费' : '尚未设置模型' : g.how === 'key' ? '按量计费，不可用' : g.login === false ? '未登录' : g.out > Date.now() / 1000 ? `${clock(g.out)} 恢复` : left(a) ? `剩余 ${Math.min(...left(a).map((x) => x.p))}%` : '会员' }
/** 选谁来做。Claude Code 还能选模型；点两个名字接力是在话里说的 */
function whoMenu(c, list) {
  const at = S.menu === 'at', on = at || (S.menu === 'who' && !c?.run), one = list.length === 1, a = list[0], mod = a === 'claude' && S.set.model ? MODEL.find((m) => m[0] === S.set.model)?.[1] : nice(S.model.get(c?.id)?.[a]), all = able()
  return h('div', { class: 'pw' }, h('button', { type: 'button', class: 'ob', 'aria-expanded': String(on), 'aria-label': '选择 Agent', disabled: !!c?.run, title: c?.run ? '本轮结束后可更改' : one ? undefined : '按此顺序接力', onclick: () => { S.menu = on ? null : 'who'; draw() } }, list.map((x, i) => [i ? h('span', { class: 'ar', 'aria-hidden': 'true' }, '→') : null, h('i', { class: 'd d-' + x }), h('span', null, WHO[x])]), one && mod ? h('small', { class: 'md2' }, mod) : null, h('i', { class: 'ch' }, ic('down', 14))),
    on ? h('div', { class: 'po' }, (at ? names(list) : all).map((x) => at ? h('button', { type: 'button', class: 'mi', onclick: () => mention(x) }, h('i', { class: 'd d-' + x }), h('span', null, WHO[x]), h('small', null, state(x))) : whoRow(x, list, c)), at ? null : h('p', { class: 'po0' }, one ? '点 + 可以安排接力' : '按数字顺序接力'),
      !at && one && a === 'claude' ? h('div', { class: 'mr', role: 'group', 'aria-label': '模型' }, MODEL.map(([k, t]) => h('button', { type: 'button', class: 'mc' + (k === S.set.model ? ' on' : ''), 'aria-pressed': String(k === S.set.model), onclick: () => { S.menu = null; post({ c: 'set', model: k }); draw() } }, t))) : null) : null)
}
/** 一行一个：点名字就只用它，点右边的圈排接力的顺序 */
function whoRow(x, list, c) {
  const i = list.indexOf(x), one = list.length === 1, l = left(x), p = l && Math.min(...l.map((y) => y.p)), low = l?.find((y) => y.p === p), set = (n) => { S.pin[key()] = n; if (!c && FREE.includes(n[0])) { S.set.to = n[0]; post({ c: 'set', to: n[0] }) } draw() }
  return h('div', { key: x, class: 'mi2' + (i >= 0 ? ' on' : '') }, h('button', { type: 'button', class: 'mi', onclick: () => pick(x, c) }, h('i', { class: 'd d-' + x }), h('span', null, WHO[x], l ? h('span', { class: 'qt' + (p < 20 ? ' lo' : '') }, h('u', { 'aria-hidden': 'true' }, h('i', { style: `width:${Math.min(100, p)}%` })), `剩余 ${p}%${p < 20 ? `，${clock(low.at)} 恢复` : ''}`) : h('small', null, state(x)))),
    h('button', { type: 'button', class: 'od' + (i < 0 ? ' n' : ''), disabled: one && i === 0, 'aria-label': i < 0 ? `${WHO[x]}，加入接力` : one ? `使用 ${WHO[x]}` : `${WHO[x]}，第 ${i + 1} 个，移出接力`, title: i < 0 ? '加入接力' : one ? undefined : '移出接力', onclick: () => set(i < 0 ? [...list, x] : list.filter((y) => y !== x)) }, i < 0 ? ic('plus', 12) : one ? ic('check', 12) : i + 1))
}
const names = (list) => able().sort((x, y) => (x === list[0]) - (y === list[0]))
function pick(a, c) { S.pin[key()] = [a]; if (!c && FREE.includes(a)) { S.set.to = a; post({ c: 'set', to: a }) } S.menu = a === 'claude' ? 'who' : null; draw(); if (a !== 'claude') focus() }
function mention(a) { S.draft[key()] = (S.draft[key()] ?? '').replace(/@$/, '') + `@${WHO[a]} `; S.menu = null; draw(); focus() }

/** 正在做的时候不能换：显示的一定是这一轮真正在用的 */
function menu(name, label, aria, rows, cls = '', off = false, more) {
  const on = S.menu === name && !off
  return h('div', { class: 'pw' }, h('button', { type: 'button', class: 'ob' + cls, 'aria-expanded': String(on), 'aria-label': aria, disabled: !!off, title: off ? chat()?.plug ? '编写插件时权限固定' : '本轮结束后可更改' : undefined, onclick: () => { S.menu = on ? null : name; draw() } }, label, h('i', { class: 'ch' }, ic('down', 14))),
    on ? h('div', { class: 'po' }, rows.map(([t, x, sel, f]) => h('button', { type: 'button', class: 'mi', onclick: () => { S.menu = null; f(); draw() } }, h('span', null, t, x ? h('small', null, x) : null), h('i', { class: 'ks' }, sel ? ic('check', 16) : null))), more) : null)
}
/** 新对话页：没选文件夹，或者要用的那个还不能用，就在这里说 */
function hints(c) { const bad = c ? [] : crew(c).filter((a) => S.agents[a] && !ready(a)), ws = c ? c.ws : S.ws; if (!c?.plug && S.miss.includes(ws)) return h('div', { key: 'hn', class: 'hn' }, h('div', { class: 'rw' }, h('div', null, h('p', { class: 'w' }, `找不到“${nm(ws)}”的文件夹，可能已移动或重命名。`)), h('button', { class: 'bt', onclick: () => edit(ws) }, '更换…'))); return bad.length ? h('div', { key: 'hn', class: 'hn' }, bad.map(agentRow)) : c || S.ws ? null : h('p', { key: 'hn', class: 'hn' }, '请先选择工作区，Agent 会在该文件夹中工作。') }
/** 放回去的按钮。有跑命令期间变的文件时分成两个，免得把你自己改的也换掉 */
function undo(c, cls = 'bt', more) { const b = c.back, bt = (t, own) => h('button', { type: 'button', class: cls, onclick: () => { S.no = null; post({ c: 'undo', id: c.id, own }) } }, t); return b.by && b.by < b.n ? [bt(more ? '继续撤销 Agent 的改动' : '仅撤销 Agent 的改动', true), bt(more ? '继续撤销全部' : '撤销全部')] : bt(more ? '继续撤销上一次' : '撤销改动') }
function box(c) {
  const q = S.draft[key()] ?? '', A = atts(), N = notes(), wait = !!S.items.get(c?.id)?.at(-1)?.asks?.length, stop = c?.run && !q.trim() && !A.length && !N.length, now = c?.plug ? 'work' : (c ? c.perm : S.perm) ?? S.set.perm, perm = PERM.find((p) => p[0] === now) ?? PERM[1], ready = (q.trim() || A.length || N.length) && (c || S.ws), end = S.items.get(c?.id)?.at(-1)
  return h('div', { key: 'box', class: 'cw' + (c ? '' : ' nw') }, c ? null : h('h1', null, '要做什么？'), c && S.up ? h('button', { key: 'dw', class: 'ib dwn', 'aria-label': '回到最新', title: '回到最新', onclick: () => { S.up = false; draw() } }, ic('down')) : null, c ? dock(c) : null, h('form', { class: 'cp' + (S.over ? ' ov' : ''), onsubmit: (e) => { e.preventDefault(); go() } }, N.length ? noteList(N, (i) => { S.notes[key()] = N.filter((_, k) => k !== i); draw(); focus() }) : null, A.length ? h('div', { class: 'at in' }, A.map((a, i) => h('span', { class: a.url ? 'pc' : 'fc', title: a.path ?? a.n }, a.url ? h('img', { src: a.url, alt: a.n }) : [ic('file', 16), h('span', null, a.n)], h('button', { type: 'button', 'aria-label': '移除 ' + a.n, onclick: () => { S.att[key()] = A.filter((_, k) => k !== i); draw(); focus() } }, ic('x', 14))))) : null, h('label', { class: 'vh', for: 'sa' }, '消息'),
    h('textarea', { class: 'ta', id: 'sa', rows: 1, value: q, placeholder: N.length ? '补充说明，或直接发送' : wait ? '也可以直接输入你的要求' : c?.run ? '补充说明' : end?.k === 'end' && !end.ok ? '回复“确认”，或说明需要修改的地方' : c ? '继续对话，输入 @ 切换 Agent' : '描述任务，也可以指定分工，例如“Claude Code 修改，Codex 检查”', oninput: (e) => { const v = S.draft[key()] = e.target.value; S.menu = /(^|[^\w])@$/.test(v) ? 'at' : S.menu === 'at' ? null : S.menu; draw() }, onkeydown: (e) => { if (e.key === 'Enter' && S.menu === 'at' && !e.isComposing) { e.preventDefault(); return mention(names(crew(c))[0]) } if (e.key === 'Enter' && !e.shiftKey && (S.set.send !== 'cmd' || e.metaKey) && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); if (e.target.value.trim() || A.length || N.length) go() } } }),
    h('div', { class: 'bar' }, c ? null : menu('ws', [ic('folder', 16), S.ws ? nm(S.ws) : '选择工作区'], '工作区', [...S.set.ws.map((p) => [nm(p), S.miss.includes(p) ? '找不到文件夹' : tilde(p), p === S.ws, () => { S.ws = p }]), ['选择其他文件夹…', '', false, () => post({ c: 'pick' })]], S.ws ? '' : ' w'),
      menu('perm', [ic('shield', 16), perm[1]], '权限', PERM.map(([k, t, x]) => [t, x, k === perm[0], () => c ? post({ c: 'perm', id: c.id, perm: k }) : S.perm = k]), perm[0] === 'free' ? ' w' : '', c?.plug || c?.run, c?.yes?.length ? h('div', { class: 'ys' }, h('small', null, '本次对话始终允许'), c.yes.map((k) => h('button', { type: 'button', class: 'fc', title: '点击移除，之后会重新询问', 'aria-label': `移除 ${k}`, onclick: () => post({ c: 'asks', id: c.id, k }) }, h('span', null, k), ic('x', 14)))) : null),
      h('div', { class: 'gr' }, whoMenu(c, crew(c)),
        h('button', { type: 'submit', class: 'go' + (stop || ready ? '' : ' off'), 'aria-label': stop ? '停止' : '发送' }, stop ? h('i', { class: 'sq' }) : ic('up'))))), hints(c), c ? null : pending())
}

/** 还在的改动，放回去的不算 */
const still = (z) => (z.files ?? []).filter((f) => !z.off?.includes(f.p))
/** 还有改动的那几件事，早的在前 */
const jobs = () => [...new Set((S.items.get(chat()?.id) ?? []).filter((z) => still(z).length).map((z) => z.job))]
/** 改过的文件，同一个合在一起。给了 job 就只看那件事的 */
const files = (job) => { const out = new Map(); for (const z of S.items.get(chat()?.id) ?? []) if (!job || z.job === job) for (const f of still(z)) { const o = out.get(f.p); if (o) { o.add += f.add; o.del += f.del; o.gone = f.gone; o.by = o.by && f.by; o.bin = f.bin; o.h = [...o.h, ['@', ''], ...f.h] } else out.set(f.p, { ...f }) } return [...out.values()].reverse() }

/** 还不能用的 Agent，在新对话页说一句 */
function agentRow(a) { const g = S.agents[a]; return h('div', { class: 'rw' }, h('div', { class: 'a' }, h('b', null, h('i', { class: 'd d-' + a }), WHO[a]), h('p', null, !g.found ? '未安装，安装后请重新打开 moyyi' : g.how === 'paid' ? '尚未设置模型' : g.login === false ? '未登录' : '当前为按量计费的密钥，不可用')), g.found && g.how !== 'paid' ? h('button', { class: 'bt', onclick: () => post({ c: 'login', a }) }, '登录') : null) }
/** 新版和插件合不来，去把插件改好 */
function mend(a) { const g = S.agents[a], u = g.up, p = u.bad[0], q = S.plugs.find((x) => x.id === p.id); post({ c: 'plug', do: 'fix', p: p.id, why: `${WHO[a]} 出了新版 ${u.v}，试的时候${p.why}。现在的 ${g.version} 里是好的，改完两个版本都要能用` }); if (q?.chat) open(q.chat) }

/* 做 */
const focus = (id = 'sa') => { if (id === 'sa') document.getElementById(id)?.focus(); requestAnimationFrame(() => requestAnimationFrame(() => { const e = document.getElementById(id); e?.focus(); if (id === 'nm') e?.select() })) }
/** 换到别的页面，盖在上面的都收起来 */
const leave = () => { S.note = S.hit = S.menu = S.name = S.find = S.big = S.edit = S.dlg = null; S.sure = false; S.file = false; if (narrow()) S.side = false; draw() }
function fresh(ws) { const w = ws ?? chat()?.ws; if (w && S.set.ws.includes(w)) S.ws = w; S.v = 'new'; S.perm = null; leave(); focus() }
/** 马上画出来、马上能打字，不等下一帧，免得头一个字落到后面的输入框里 */
function search() { S.find = { q: '', l: [], i: 0 }; post({ c: 'space' }); S.menu = S.big = S.edit = S.dlg = null; paint(); document.getElementById('fq')?.focus() }
/** 左侧看到的第几段 */
const nth = (n) => { const c = groups().flatMap((g) => g.shut ? [] : g.on)[n]; if (c) open(c.id) }
function open(id) { S.v = 'talk'; S.cur = id; S.pl = chat()?.plug ?? S.pl; S.up = false; S.no = S.old = null; S.was = false; S.vp = null; S.tab = 'diff'; S.span = 'job'; S.fold = {}; S.new.delete(id); post({ c: 'open', id }); leave(); focus() }
function wrong(z) { S.no = S.no === z.id ? null : z.id; if (S.W < 1080) S.file = false; draw(); focus() }
async function go() {
  if (S.busy) await S.busy
  const c = chat(), q = (S.draft[key()] ?? '').trim(), A = atts(), N = notes()
  if (!q && !A.length && !N.length) { if (c?.run) post({ c: 'stop', id: c.id }); return }
  if (!c && !S.ws) { S.menu = null; return post({ c: 'pick' }) }
  const list = crew(c); S.draft[key()] = ''; S.att[key()] = []; delete S.notes[key()]; S.note = null; delete S.pin[key()]; S.mine = true; post({ c: 'send', id: c?.id, ws: S.ws, text: q, notes: N.length ? N : undefined, perm: c ? undefined : S.perm ?? S.set.perm, to: list[0], team: list.length > 1 ? list : undefined, att: A.map((a) => a.path ? { path: a.path } : { n: a.n, type: a.url.slice(5, a.url.indexOf(';')), data: a.url.slice(a.url.indexOf(',') + 1) }) }); if (!c) S.perm = null; draw()
}
/** 顶上没有系统标题栏，空的地方可以拖动窗口 */
function drag(e) { if (e.button === 0 && !e.target.closest('button,input,.pw')) post({ c: e.detail === 2 ? 'zoom' : 'drag' }) }

/** 图片太大就缩小，认不得的格式转一下；不是图片返回空 */
async function shrink(file) {
  const url = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ok(); r.readAsDataURL(file) }), im = new Image(); im.src = url ?? ''
  try { await im.decode() } catch { return }
  const w = im.naturalWidth || 1200, t = im.naturalHeight || 900, k = Math.min(1, 2000 / Math.max(w, t)); if (k === 1 && file.size < 3e6 && /^image\/(png|jpeg|gif|webp)$/.test(file.type)) return url
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(t * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); const png = c.toDataURL('image/png'); if (png.length < 4e6) return png
  const g = c.getContext('2d'); g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .85)
}
const put = (k, l) => { S.att[k] = [...(S.att[k] ?? []), ...l].slice(0, 10); draw() }
const talks = () => S.v === 'new' || S.v === 'talk'
/** 贴进来或拖进来的。图片直接带上，别的只要位置，位置得问窗口外面 */
function take(list, from) {
  if (!talks() || !list.length) return
  const k = key(), job = Promise.all(list.map(async (f) => { const url = f.type.startsWith('image/') && await shrink(f); return url ? { n: f.name || '图片', url } : f.name })).then((l) => { put(k, l.filter((x) => x.url)); const names = l.filter((x) => typeof x === 'string'); if (names.length) post({ c: 'paths', from, names }) })
  S.busy = job.finally(() => { S.busy = null }); focus()
}

/* 听 */
window.moyyi = (m) => {
  switch (m.e) {
    case 'all': { const first = !S.all; S.all = true; S.ver = m.v; S.set = m.set; S.agents = m.agents; S.plugs = m.plugs ?? []; S.goods = m.goods ?? []; S.miss = m.miss ?? []; S.chats = new Map(m.chats.map((c) => [c.id, c])); if (!S.set.ws.includes(S.ws)) S.ws = (first && S.set.ws.includes(m.here?.ws) ? m.here.ws : S.set.ws[0]) ?? null
      if (first && m.here) { Object.assign(S.draft, m.here.draft); S.shut = m.here.shut ?? []; const id = S.go ?? m.here.id; if (S.chats.has(id)) open(id) } break }
    case 'agents': S.agents = m.agents; break
    case 'plugs': S.plugs = m.plugs; S.goods = m.goods ?? []; if (S.v === 'page' && !paged()) { S.v = 'plugs'; S.pl = S.pg } break
    // 刚加上的那个，右边就给你看它写到哪了
    case 'plug': S.take = S.dlg = null; if (S.v === 'plugs') { S.pl = m.p; post({ c: 'plug', do: 'see', p: m.p }) } break
    case 'kept': S.held[m.p] = m; break
    case 'page': case 'said': case 'did': return heard(m)
    case 'miss': S.miss = m.list; break
    case 'moved': if (S.ws === m.from) S.ws = m.to; S.shut = S.shut.map((p) => p === m.from ? m.to : p); if (S.v === 'space') post({ c: 'space' }); return
    case 'picked': picked(m.path); break
    case 'tip': S.tips.push({ t: m.t, x: m.x, n: S.tn = (S.tn ?? 0) + 1 }); break
    // 你在看别的时它做完了，左侧点一个小点
    case 'chat': if (S.v === 'space' && S.chats.get(m.chat.id)?.run && !m.chat.run) post({ c: 'space' }); if (S.chats.get(m.chat.id)?.run && !m.chat.run && !(S.v === 'talk' && S.cur === m.chat.id)) S.new.add(m.chat.id); S.chats.set(m.chat.id, m.chat); break
    case 'space': case 'peek': spaceGot(m); break
    case 'found': if (S.find?.q === m.q) { S.find.l = m.list; S.find.done = m.q } break
    case 'made': S.items.set(m.id, []); S.shut = S.shut.filter((p) => p !== S.ws); S.v = 'talk'; S.cur = m.id; S.up = false; focus(); break
    case 'open': S.items.set(m.id, m.items); S.model.set(m.id, m.model ?? {}); break
    case 'model': S.model.set(m.id, { ...S.model.get(m.id), [m.a]: m.model }); break
    case 'gone': { const was = S.chats.get(m.id)?.plug; S.chats.delete(m.id); S.items.delete(m.id); S.new.delete(m.id); delete S.draft[m.id]; if (was && S.pl === was) S.pl = null; if (S.cur === m.id && S.v === 'talk') return was ? plugs() : fresh(); break }
    case 'disk': S.disk = m.why; break
    case 'room': S.room = m; break
    case 'notif': S.notif = m.s; break
    case 'views': case 'view': viewGot(m); break
    case 'pic': S.pics.set(m.id + m.f, m.url); break
    case 'paths': put(key(), m.list); break
    case 'item': { const l = S.items.get(m.id); if (!l) return; const i = l.findIndex((z) => z.id === m.item.id); if (i < 0) l.push(m.item); else l[i] = m.item; break }
    case 'ws': S.ws = m.ws; S.shut = S.shut.filter((p) => p !== m.ws); S.v = 'new'; leave(); focus(); break
    case 'new': return fresh()
    case 'set': return settings()
    // 菜单栏和系统通知过来的
    case 'go': if (!S.all) S.go = m.id; else if (S.chats.has(m.id)) open(m.id); return // 点通知才把 moyyi 打开的，等对话都拿到了再翻过去
    case 'find': if (!S.find) return search(); S.find = null; focus(); break
    case 'side': S.side = !S.side; break
    case 'back': if (S.v === 'set') enter(); break
    case 'diff': if (S.file) S.file = false; else if (chat() && hasPanel()) return reveal('diff'); break
    case 'stop': if (chat()?.run) post({ c: 'stop', id: S.cur }); return
    default: return
  }
  draw()
}
addEventListener('resize', () => { const was = narrow(); S.W = innerWidth; if (was !== narrow()) S.side = !narrow(); draw() })
addEventListener('pointerdown', (e) => { if (S.menu && !e.target.closest('.pw')) { S.menu = null; draw() } })
addEventListener('keydown', (e) => {
  if (e.metaKey && !e.altKey && !e.ctrlKey && !e.shiftKey && /^[1-9]$/.test(e.key)) { e.preventDefault(); return nth(e.key - 1) }
  if (S.v === 'space' && SP.on && !S.find && !S.edit && !S.dlg && !S.menu && !e.metaKey && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); return step1(e.key === 'ArrowLeft' ? -1 : 1) }
  // 一次收一层：大图、找对话、编辑工作区、菜单、改动
  if (e.key !== 'Escape' || e.isComposing) return; if (S.big) S.big = null; else if (S.find) { S.find = null; focus() } else if (S.edit) return unedit(); else if (S.dlg) S.dlg = null; else if (S.menu) S.menu = null; else if (S.note) S.note = null; else if (S.file) S.file = false; else if (S.v === 'space' && SP.on) return look(); else return; draw()
})
addEventListener('paste', (e) => { const l = [...e.clipboardData.files]; if (l.length && !e.clipboardData.types.includes('text/html')) { e.preventDefault(); take(l, 'paste') } })
const over = (on) => { if (S.over !== on) { S.over = on; draw() } }
addEventListener('dragover', (e) => { e.preventDefault(); if (e.dataTransfer.types.includes('Files')) over(talks()) }); addEventListener('dragleave', (e) => { if (!e.relatedTarget) over(false) })
addEventListener('drop', (e) => { const l = [...e.dataTransfer.files]; over(false); if (l.length) { e.preventDefault(); take(l, 'drop') } })
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw)
setInterval(() => { for (const e of document.querySelectorAll('[data-t]')) { const t = time(Date.now() - e.dataset.t); if (e.textContent !== t) e.firstChild.data = t } }, 1000)
if (narrow()) S.side = false
// 等别的几个文件都读进来，再去要东西
addEventListener('DOMContentLoaded', () => { post({ c: 'hello' }); focus() })
