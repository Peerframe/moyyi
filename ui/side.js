'use strict'
/* 左侧：新对话、插件、插件带来的页面，下面是工作区和里面的对话 */
const MANY = 6, LONG = 30 // 一个工作区先露出最近几段；单列表不分组，多露一些
const tilde = (p) => p.replace(/^\/Users\/[^/]+/, '~')
/** 工作区叫什么：你起的名字；没起就是文件夹名，重名的带上上一层 */
function nm(p) { const own = S.set.names ?? {}; return own[p] ?? (S.set.ws.some((x) => x !== p && !own[x] && base(x) === base(p)) ? p.split('/').slice(-2).join('/') : base(p)) }
/** 列表怎么排：ws 按工作区，time 按时间排成一列 */
const VIEW = () => S.set.view ?? 'ws'
/** 上一层的工作区：同样在列表里、又包着它的那个，最近的一个 */
const upOf = (p) => S.set.ws.filter((x) => x !== p && p.startsWith(x + '/')).sort((x, y) => y.length - x.length)[0]
/** 一组一组的对话。置顶的在最上面，收起工作区也看得到；工作区按你拖的先后排，文件夹在另一个工作区里的自动放到它下面；在做的、等你的、正看着的一直在。归档的收在最下面一组，没有就不出现 */
function groups() {
  const all = [...S.chats.values()].filter((c) => !c.plug && !c.auto).sort((a, b) => b.at - a.at), pins = all.filter((c) => c.pin && !c.arc), on = all.filter((c) => !c.arc && !c.pin), off = all.filter((c) => c.arc), rest = on.filter((c) => !S.set.ws.includes(c.ws)), now = (c) => S.v === 'talk' && c.id === S.cur
  const fold = (g) => { const most = g.flat ? LONG : MANY; return { kids: [], ...g, most, shut: g.flat ? false : g.arc ? !S.arcOn : S.shut.includes(g.k), here: g.l.some(now) || !!g.kids?.some((x) => x.here), on: S.more[g.k] || g.l.length <= most + 1 ? g.l : g.l.filter((c, i) => i < most || c.run || c.wait || c.later || S.new.has(c.id) || now(c)) } }
  const one = (p, d) => fold({ k: p, ws: p, d, t: nm(p), l: on.filter((c) => c.ws === p), kids: S.set.ws.filter((x) => upOf(x) === p).map((x) => one(x, d + 1)) })
  const top = VIEW() === 'time' ? on.length ? [fold({ k: 'all', flat: 1, l: on, t: '' })] : [] : [...S.set.ws.filter((p) => !upOf(p)).map((p) => one(p, 0)), ...(rest.length ? [fold({ k: '', t: T('未分组'), l: rest })] : [])]
  return [...(pins.length ? [fold({ k: 'pin', flat: 1, l: pins, t: '' })] : []), ...top, ...(off.length ? [fold({ k: 'arc', arc: 1, t: T('已归档'), l: off })] : [])]
}
/** 左侧看到的，从上到下排成一列 */
const seen1 = (l) => l.flatMap((g) => g.shut ? [] : [...g.on, ...seen1(g.kids)]), deep1 = (g) => [...g.l, ...g.kids.flatMap(deep1)]
/** 排列方式。只有一个工作区时两种排法一样，不显示 */
const viewMenu = () => h('div', { key: 'vm', class: 'pm', role: 'menu', style: `top:${S.at.top}px;left:${S.at.left}px` }, [['ws', 'folder', T('按工作区')], ['time', 'time', T('按时间')]].map(([k, i, t]) => h('button', { type: 'button', class: 'mi', role: 'menuitemradio', 'aria-checked': String(VIEW() === k), onclick: () => { S.set.view = k; post({ c: 'set', view: k }); S.menu = null; draw() } }, ic(i, 16), h('span', null, t), VIEW() === k ? ic('check', 16) : null)))
/** 归档、移除之后，下面出现一条可以恢复 */
const canBack = (t, f) => toast1(t, T('恢复'), f)
/** 按时间排时，这一段属于哪一天 */
const whenIn = (at) => { const d = days(at); return d >= 0 ? T('今天') : d === -1 ? T('昨天') : d > -7 ? T('过去 7 天') : T('更早') }
const arc = (c, on) => { c.arc = on; post({ c: 'arc', id: c.id, on }); if (on) canBack(T`已归档“${c.t}”`, () => arc(c, false)); draw() }
/** 菜单里的一项：图标、名称。k 是 dg 时是会丢东西的，用红色 */
const act = (i, t, f, k = '', x) => h('button', { type: 'button', class: 'mi' + (k && ' ' + k), role: 'menuitem', disabled: !f, title: f ? undefined : x, onclick: f }, ic(i, 16), h('span', null, t, f && x ? h('small', null, x) : null))
const pin1 = (c) => { c.pin = !c.pin; post({ c: 'pin', id: c.id, on: c.pin }); draw() }
/** 归档。还在运行的先问一句，停下来再归档 */
const arc1 = (c) => { if (c.arc) return arc(c, false); if (c.run) { S.dlg = { k: 'arcrun', id: c.id }; return draw() } arc(c, true) }
/** 一段对话能做的几件事。左侧的“更多”、右键和对话顶上的名称，打开的是同一份。
    现在做不了的留着，变灰：菜单开着时对话可能刚好跑完，多一行少一行，下面的就挪到鼠标底下，会点错 */
function chatActs(c, side) {
  const go = (f) => () => { S.menu = null; S.sure = false; f(); draw() }, own = !c.plug && !c.auto, un = S.new.has(c.id)
  return [own && !c.arc ? act(c.pin ? 'unpin' : 'pin', c.pin ? T('取消置顶') : T('置顶'), go(() => pin1(c))) : null, act('pen', T('重命名'), go(() => { S.name = { id: c.id, t: c.t, side }; focus('nm') })),
    own && !c.arc ? act(un ? 'check' : 'unread', un ? T('标为已读') : T('标为未读'), c.run ? null : go(() => { un ? S.new.delete(c.id) : S.new.add(c.id); post({ c: 'seen', id: c.id, on: un }) }), '', c.run ? T('本轮结束后可以标记') : '') : null, own ? act('fork', T('分叉对话'), c.run || c.tree?.br ? null : go(() => post({ c: 'fork', id: c.id })), '', c.run ? T('本轮结束后可以分叉') : c.tree?.br ? T('工作树中的对话不能分叉') : '') : null, own && !c.arc ? act('time', T('定期运行…'), go(() => post({ c: 'auto', do: 'from', id: c.id }))) : null,
    h('div', { class: 'hr' }), own ? act(c.arc ? 'unarc' : 'arc', c.arc ? T('取消归档') : T('归档'), go(() => arc1(c))) : null,
    act('bin', S.sure ? T('再次点击确认删除') : c.plug ? T('删除插件') : T('删除对话'), c.run ? null : () => { if (!S.sure) { S.sure = true; return draw() } S.menu = null; post({ c: 'del', id: c.id }) }, 'dg1', c.run ? T('运行中，请先停止') : S.sure ? c.plug ? T('插件和它保存的数据会移到废纸篓') : c.tree?.n ? T`${c.tree.n} 个文件未合并，工作树会保留，可在设置中删除` : T('无法恢复，不影响已修改的文件') : '')]
}
/** 指针停一会儿出现：完整的名称，圆点是什么意思，什么时候。按时间排时再写上在哪个工作区 */
const chatCard = (c) => h('div', { key: 'cc', class: 'pm ccd', role: 'tooltip', style: `left:${S.cat.x}px;top:${S.cat.y}px` }, h('b', null, c.t), h('p', null, [(VIEW() === 'time' || c.pin || c.arc) && nm(c.ws), stateOf(c), past(c.at)].filter(Boolean).join(T('，'))))
let near1 = 0, seenAt = 0
const cardOff = () => { clearTimeout(near1); if (S.card) { S.card = null; seenAt = Date.now(); draw() } }
/** 停一会儿再出现；刚看过一张，换到下一段就马上出现 */
const cardOn = (c) => (e) => { if (e.pointerType === 'touch' || e.buttons || S.menu || S.mv) return; clearTimeout(near1); const row = e.currentTarget; near1 = setTimeout(() => { if (S.menu || S.mv || !row.isConnected) return; const b = row.getBoundingClientRect(); S.cat = { x: Math.round(row.closest('.sb').getBoundingClientRect().right + 6), y: Math.round(Math.min(b.top, innerHeight - 80)) }; S.card = c.id; draw() }, Date.now() - seenAt < 400 ? 60 : 650) }
/** 多久以前 */
const past = (at) => { const m = (Date.now() - at) / 6e4, d = m / 1440; return m < 1 ? T('刚刚') : m < 60 ? T`${Math.floor(m)} 分钟前` : d < 1 ? T`${Math.floor(m / 60)} 小时前` : days(at) === -1 ? T('昨天') : d < 30 ? T`${Math.max(2, Math.floor(d))} 天前` : d < 365 ? T`${Math.floor(d / 30)} 个月前` : T`${Math.floor(d / 365)} 年前` }
/** 这段对话在等什么。列表里只放图标，这句话在停留时显示，读屏软件也会念 */
const stateOf = (c) => c.wait ? needs(c) : c.run ? T`${whoIs(c.a, c)} 运行中` : c.later ? T`${clock(c.later)} 自动继续` : S.new.has(c.id) ? T('有新回复') : ''
/** 名字前面的图标：要你处理的黄点、运行中的转圈、等额度的钟、有新回复的绿点 */
const slot = (c) => { const t = stateOf(c); return h('i', { class: 'sl0' }, c.wait ? dot(t) : c.run ? spin(t) : c.later ? h('i', { class: 'lt1', role: 'img', 'aria-label': t }, ic('time', 16)) : t ? dot(t, 'g') : c.pin && !c.arc ? ic('pin', 16) : null) }
/** 收起来的工作区和“插件”那一行，右边放里面最要紧的那个圆点 */
const sign = (l) => { const w = l.find((c) => c.wait); return w ? dot(needs(w)) : l.some((c) => c.run) ? spin(T('运行中')) : l.some((c) => S.new.has(c.id)) ? dot(T('有新回复'), 'g') : null }
/** 在原来的列表里搜索：对话、空间里的内容、能直接去做的事。没写字时是最近的几段对话 */
function sideFind() {
  const f = S.find, q = f.q.trim(), w = q.toLowerCase().split(/\s+/)[0], l = findList(), none = q && !l.length && f.done?.trim(), at = Math.min(f.i, l.length - 1) // 还在找的时候，先留着上一次的那句，不闪一下空白
  const mark = (x) => { const k = w ? x.toLowerCase().indexOf(w) : -1; return k < 0 ? x : [x.slice(0, k), h('mark', null, x.slice(k, k + w.length)), x.slice(k + w.length)] }, sub = (x) => x.x ? mark(x.x) : x.c ? [x.c.plug ? T('插件') : nm(x.c.ws), T('，'), x.c.arc ? T('已归档') : ago(x.c.at)] : x.s && !/⌘/.test(x.s) ? x.s.replace('　', T('，')) : null
  return h('nav', { key: 'fr', class: 'gp fnr', 'aria-label': T('搜索结果') }, none ? h('p', { class: 'nog', role: 'status' }, T`没有找到“${none.length > 20 ? none.slice(0, 20) + '…' : none}”`) : null,
    l.map((x, i) => [x.g !== l[i - 1]?.g ? h('h3', { key: 'g' + x.g, class: 'fh' }, x.g) : null, h('button', { key: x.g + x.k, type: 'button', class: 'nv fn1' + (sub(x) ? '' : ' s1') + ((q || f.by) && i === at ? ' on' : ''), onpointermove: () => { if (f.i !== i || !f.by) { f.i = i; f.by = 1; draw() } }, onclick: () => findGo(x) }, x.c ? slot(x.c) : h('i', { class: 'sl0' }, ic(x.i, 16)), h('span', null, h('b', null, mark(x.c ? x.c.t : x.t)), sub(x) ? h('small', null, sub(x)) : null))]))
}
/** 搜索结果里的一条，打开它 */
const findGo = (x) => { if (!x) return; if (x.c) { S.find = null; open(x.c.id) } else x.go() }
const findList = () => finds().filter((x) => S.find.q.trim() || !x.c.arc && !x.c.auto)
function findKey(e) {
  if (e.isComposing || e.keyCode === 229) return; const f = S.find, l = findList(), at = Math.min(f.i, l.length - 1), n = { ArrowDown: 1, ArrowUp: -1 }[e.key]
  if (n && l.length) { e.preventDefault(); f.i = (at + n + l.length) % l.length; f.by = 1; paint(); document.querySelector('.fn1.on')?.scrollIntoView({ block: 'nearest' }) }
  if (e.key === 'Enter') { e.preventDefault(); if (!f.q.trim() ? f.by : f.done === f.q) findGo(l[at]) }
}
/** 列表里的上下键换一行，左右键收起、展开工作区，Option 加上下键移动工作区 */
function walk1(e) {
  const b = e.target.closest('.fo1,.st1,.mo'); if (!b || e.metaKey || e.ctrlKey) return; const ws = b.closest('.fo')?.dataset.ws, n = { ArrowDown: 1, ArrowUp: -1 }[e.key]
  if (n && e.altKey) { e.preventDefault(); if (!ws) return; const l = S.set.ws.filter((p) => upOf(p) === upOf(ws)), to = l[l.indexOf(ws) + n]; if (to) shift1(ws, to, n > 0); return }
  if (n) { e.preventDefault(); const l = [...e.currentTarget.querySelectorAll('.fo1,.st1,.mo')]; l[l.indexOf(b) + n]?.focus() }
  if (/^Arrow(Left|Right)$/.test(e.key) && b.classList.contains('fo1') && (b.getAttribute('aria-expanded') === 'true') === (e.key === 'ArrowLeft')) { e.preventDefault(); b.click() }
}
/** 把工作区放到另一个的前面或后面 */
function shift1(k, to, after) { if (k === to) return; const l = S.set.ws.filter((p) => p !== k); l.splice(l.indexOf(to) + (after ? 1 : 0), 0, k); if (l.join() === S.set.ws.join()) return; S.set.ws = l; post({ c: 'set', ws: l }); draw() }
/** 拖动工作区换位置，只在同一层里换。落在哪里用一条线表示，按 Esc 不换 */
function grab(ws) {
  return (e) => {
    if (e.button || e.pointerType === 'touch' || e.target.closest('.ac,.pm')) return; cardOff(); const y0 = e.clientY, box = e.currentTarget.closest('.gp'), l = S.set.ws.filter((p) => upOf(p) === upOf(ws)); if (l.length < 2) return
    const move = (e) => {
      if (!S.mv && Math.abs(e.clientY - y0) < 5) return; S.menu = null; const b = box.getBoundingClientRect(); if (e.clientY < b.top + 24) box.scrollTop -= 8; if (e.clientY > b.bottom - 24) box.scrollTop += 8
      const secs = l.map((k) => [k, box.querySelector(`[data-g="${CSS.escape(k)}"]`)?.getBoundingClientRect()]).filter(([, r]) => r), to = secs.find(([, r]) => e.clientY < r.top + r.height / 2); S.mv = { k: ws, at: to ? to[0] : secs.at(-1)[0], end: !to }; draw()
    }
    const stop = (go) => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', no); removeEventListener('keydown', esc, true); const m = S.mv; S.mv = null; if (m) { S.held1 = Date.now(); draw(); if (go) shift1(ws, m.at, m.end) } }, up = () => stop(true), no = () => stop(), esc = (e) => { if (e.key === 'Escape' && S.mv) { e.stopPropagation(); e.preventDefault(); stop() } }
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', no); addEventListener('keydown', esc, true)
  }
}
/** 改完名字，光标回到那一行 */
const toRow = (id) => requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector(`[data-f="c:${id}"] .nv`)?.focus()))
const nofind = () => { S.find = null; draw(); focus() }
function side() {
  if (S.v === 'set') return setSide()
  const G = groups(), P = [...S.chats.values()].filter((c) => c.plug), nv = (k, n, t, on, f, x) => h('button', { key: k, class: 'nv' + (k === '+' ? ' nx' : '') + (on ? ' on' : ''), 'aria-current': on ? 'page' : undefined, onclick: f }, typeof n === 'string' ? ic(n) : n, h('span', null, t), x)
  const row = (c) => {
    const on = S.v === 'talk' && c.id === S.cur, t = stateOf(c), k = 'ch:' + c.id, op = S.menu === k, keep = () => { const x = S.name?.t.trim(); if (S.name && x && x !== c.t) { c.t = x; post({ c: 'name', id: c.id, t: x }) } S.name = null; draw() }
    if (S.name?.id === c.id && S.name.side) return h('div', { key: c.id, class: 'fo ch1' }, slot(c), h('input', { class: 'nm', id: 'nm', 'aria-label': T('对话名称'), maxlength: 60, value: S.name.t, oninput: (e) => { S.name.t = e.target.value }, onblur: blurOut(keep), onkeydown: (e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter') { e.preventDefault(); keep(); toRow(c.id) } if (e.key === 'Escape') { e.stopPropagation(); S.name = null; draw(); toRow(c.id) } } }))
    const quick = c.arc ? T('取消归档') : T('归档'), at = (x, y) => { S.menu = op ? null : k; S.sure = false; S.at = { left: Math.round(Math.min(x, innerWidth - 244)), ...(y > innerHeight - 270 ? { bottom: Math.round(innerHeight - y + 34) } : { top: Math.round(y + 4) }) }; draw() }
    return h('div', { key: c.id, class: 'fo ch1 pw' + (on ? ' sel' : '') + (op ? ' on' : '') + (c.arc ? ' arc' : ''), 'data-f': 'c:' + c.id, onpointerenter: cardOn(c), onpointerleave: cardOff, onpointerdown: cardOff, oncontextmenu: (e) => { e.preventDefault(); at(e.clientX, e.clientY) } },
      h('button', { class: 'nv in st1', 'aria-current': on ? 'page' : undefined, 'aria-label': [c.t, c.pin && !c.arc && T('已置顶'), t].filter(Boolean).join(T('，')), ondblclick: () => { S.name = { id: c.id, t: c.t, side: 1 }; aim++; paint(); const e = document.getElementById('nm'); e?.focus(); e?.select() }, onclick: () => open(c.id) }, slot(c), h('span', null, c.t)),
      h('div', { class: 'ac' }, h('button', { class: 'ib', 'aria-label': T`${c.t}，更多`, title: T('更多'), 'aria-haspopup': 'menu', 'aria-expanded': String(op), onclick: (e) => { const b = e.currentTarget.getBoundingClientRect(); at(b.left, b.bottom) } }, ic('dots', 16)), c.arc ? null : h('button', { class: 'ib', 'aria-label': `${c.pin ? T('取消置顶') : T('置顶')} ${c.t}`, title: c.pin ? T('取消置顶') : T('置顶'), onclick: () => pin1(c) }, ic(c.pin ? 'unpin' : 'pin', 16)), h('button', { class: 'ib', 'aria-label': `${quick} ${c.t}`, title: quick, onclick: () => arc1(c) }, ic(c.arc ? 'unarc' : 'arc', 16))),
      op ? h('div', { class: 'pm', role: 'menu', style: Object.entries(S.at).map(([a, v]) => `${a}:${v}px`).join(';') }, chatActs(c, 1)) : S.card === c.id && S.cat ? chatCard(c) : null)
  }
  const grp = (g) => h('section', { key: g.k, class: S.mv?.at === g.k ? 'drop' + (S.mv.end ? ' end' : '') : undefined, 'data-g': g.k, style: g.d ? `--d:${g.d}` : undefined }, g.flat ? null : folder(g), g.shut ? null : [g.l.length || g.kids.length || !g.ws || [...S.chats.values()].some((c) => c.pin && !c.arc && c.ws === g.ws) ? null : h('p', { class: 'nog in' }, T('还没有对话')), g.k === 'all' ? g.on.map((c, i) => { const t = whenIn(c.at); return [i && whenIn(g.on[i - 1].at) === t ? null : h('h3', { key: 'd' + t, class: 'fh' }, t), row(c)] }) : g.on.map(row), g.l.length > g.most + 1 ? h('button', { key: T('更多'), class: 'nv in mo', onclick: () => { S.more[g.k] = !S.more[g.k]; draw() } }, h('span', null, S.more[g.k] ? T('收起') : T`展开其余 ${g.l.length - g.on.length} 项`)) : null, g.kids.map(grp)])
  const F = S.find
  return h('aside', { key: 'sb', class: 'sb' }, h('div', { class: 'tb', onmousedown: drag }, h('button', { class: 'ib', 'aria-label': T('收起侧边栏'), title: T('收起侧边栏'), onclick: () => { S.side = false; draw() } }, ic('side'))),
    nv('+', 'new', T('新对话'), S.v === 'new', () => fresh()), nv('space', 'stack', T('空间'), S.v === 'space', space), nv('ext', 'ext', T('插件'), S.v === 'plugs' || !!chat()?.plug, () => exts(), sign(P) ?? wireSign()), nv('auto', 'time', T('自动化任务'), S.v === 'auto' || !!chat()?.auto, () => autos(), autoSign()), S.plugs.filter((p) => p.on && p.pg).map((p) => { const on = S.v === 'page' && S.pg === p.id; return h('div', { key: 'p:' + p.id, class: 'pe' }, nv('p', mark(p), C(p.pg), on && !p.side?.l.some((r) => r.id === S.row), () => page(p.id)), p.side ? [p.side.t ? h('h3', null, C(p.side.t)) : null, p.side.l.map((r) => h('button', { key: r.id, class: 'nv in' + (on && S.row === r.id ? ' on' : ''), 'aria-current': on && S.row === r.id ? 'page' : undefined, onclick: () => page(p.id, r.id) }, h('span', null, r.t)))] : null) }),
    F ? h('label', { key: 'wf', class: 'xs wf' }, ic('find', 16), h('input', { key: 'fq', id: 'fq', autocomplete: 'off', spellcheck: 'false', 'aria-label': T('搜索'), placeholder: T('搜索对话、空间和操作'), value: F.q, oninput: (e) => { F.q = e.target.value; F.i = 0; post({ c: 'find', q: F.q }); draw() }, onkeydown: findKey }), h('button', { type: 'button', class: 'ib', 'aria-label': T('关闭搜索'), title: T('关闭搜索 Esc'), onclick: nofind }, ic('x', 16)))
      : h('div', { key: 'wh', class: 'sh' }, h('h2', null, VIEW() === 'time' ? T('对话') : T('工作区')), h('button', { class: 'ib', 'aria-label': T('搜索'), title: T('搜索 ⌘K'), onclick: search }, ic('find')), S.set.ws.length < 2 && VIEW() === 'ws' ? null : h('button', { class: 'ib', 'aria-label': T('排列方式'), title: T('排列方式'), 'aria-haspopup': 'menu', 'aria-expanded': String(S.menu === 'view'), onclick: (e) => { const b = e.currentTarget.getBoundingClientRect(); S.at = { left: Math.round(b.left), top: Math.round(b.bottom + 4) }; S.menu = S.menu === 'view' ? null : 'view'; draw() } }, ic('tune')), h('button', { class: 'ib', 'aria-label': T('添加工作区'), title: T('添加工作区 ⌘O'), onclick: () => post({ c: 'pick' }) }, ic('addf')), S.menu === 'view' ? viewMenu() : null),
    F ? sideFind() : h('nav', { key: 'gp', class: 'gp', 'aria-label': T('工作区和对话'), onkeydown: walk1, onscroll: () => { cardOff(); if (/^(ws|ch):/.test(S.menu ?? '')) { S.menu = null; draw() } } }, S.set.ws.length || G.length ? null : nv('add', 'folder', T('选择文件夹'), false, () => post({ c: 'pick' })),
      G.map(grp)),
    S.disk ? h('p', { key: 'dk', class: 'dk1', role: 'alert' }, T('对话暂未保存，正在重试。') + S.disk) : null,
    nv('set', 'gear', T('设置'), false, settings))
}
/** 打开设置时，侧边栏换成设置的分类，点左上角或按 Esc 回到原来的地方 */
const setSide = () => h('aside', { key: 'ss', class: 'sb sst' }, h('div', { class: 'tb', onmousedown: drag }, h('button', { class: 'ib', 'aria-label': T('收起侧边栏'), title: T('收起侧边栏'), onclick: () => { S.side = false; draw() } }, ic('side'))),
  h('button', { class: 'nv bk2', 'aria-label': T('从设置返回'), title: T('返回，Esc'), onclick: unset }, ic('left'), h('span', null, T('设置'))),
  h('nav', { class: 'gp', 'aria-label': T('设置分类') }, PARTS.map(([k, t, i]) => { const on = k === (S.part ?? 'look'); return h('button', { key: k, type: 'button', class: 'nv' + (on ? ' on' : ''), 'aria-current': on ? 'page' : undefined, onclick: () => turnTo(k) }, ic(i), h('span', null, t)) })), h('small', { class: 'ver' }, 'Moyyi ' + (S.ver ?? '')))
/** 工作区这一行：点一下收起、展开；鼠标停上去有“更多”和“新对话”，右键也能打开“更多” */
function folder(g) {
  const k = 'ws:' + g.k, on = S.menu === k, lost = S.miss.includes(g.k), at = (x, y) => { S.menu = k; S.at = { left: Math.min(x, innerWidth - 244), ...(y > innerHeight - 220 ? { bottom: innerHeight - y + 34 } : { top: y + 4 }) }; draw() }
  const more = (e) => { if (on) { S.menu = null; return draw() } const b = e.currentTarget.getBoundingClientRect(); at(b.left, b.bottom) }, mi = (i, t, f) => act(i, t, () => { S.menu = null; f(); draw() })
  const put1 = () => { const l = g.l.filter((c) => !c.run && !c.wait && !c.later); const ids = l.map((c) => c.id); post({ c: 'arc', ids, on: true }); canBack(T`已归档 ${l.length} 个对话`, () => post({ c: 'arc', ids, on: false })) }
  const off = () => { const was = [...S.set.ws]; post({ c: 'forget', path: g.ws }); canBack(T`已移除“${g.t}”`, () => { S.set.ws = was; post({ c: 'keep', path: g.ws }) }) }
  return h('div', { key: T('行'), 'data-ws': g.ws, 'data-f': g.ws && 'w:' + g.ws, onpointerdown: g.ws ? grab(g.ws) : undefined, class: 'fo pw' + (S.mv?.k === g.k ? ' drag' : '') + (on ? ' on' : '') + (g.shut ? '' : ' op') + (g.here ? ' me1' : ''), oncontextmenu: g.ws ? (e) => { e.preventDefault(); at(e.clientX, e.clientY) } : undefined },
    h('button', { class: 'fo1', 'aria-expanded': String(!g.shut), title: lost ? T`找不到这个文件夹：${tilde(g.ws)}` : g.ws ? tilde(g.ws) : g.arc ? undefined : T('所属工作区已从列表移除'), onclick: () => { if (Date.now() - (S.held1 ?? 0) < 200) return; if (g.arc) S.arcOn = !S.arcOn; else S.shut = g.shut ? S.shut.filter((x) => x !== g.k) : [...S.shut, g.k]; S.menu = null; draw() } }, h('i', { class: 'fi1' }, ic(g.arc ? 'arc' : g.shut ? 'folder' : 'open'), h('i', { class: 'cv' + (g.shut ? '' : ' o') }, ic('chev', 14))), h('span', null, g.t), lost ? h('i', { class: 'lt1 w', role: 'img', 'aria-label': T('找不到这个文件夹') }, ic('warn', 16)) : g.shut ? sign(deep1(g)) : null),
    g.ws ? h('div', { class: 'ac' }, h('button', { class: 'ib', 'aria-label': T`${g.t}，更多`, title: T('更多'), 'aria-expanded': String(on), onclick: more }, ic('dots')), h('button', { class: 'ib', 'aria-label': T`在 ${g.t} 中新建对话`, title: T('新建对话'), onclick: () => fresh(g.ws) }, ic('plus'))) : null,
    on ? h('div', { class: 'pm', role: 'menu', style: Object.entries(S.at).map(([a, v]) => `${a}:${Math.round(v)}px`).join(';') }, mi('pen', T('编辑…'), () => edit(g.ws)), lost ? null : mi('open', T('在访达中显示'), () => post({ c: 'show', path: g.ws })), g.l.some((c) => !c.run && !c.wait && !c.later) ? mi('arc', T('归档全部对话'), put1) : null, h('div', { class: 'hr' }), mi('x', T('从列表移除'), off)) : null)
}

/** 改工作区的名字，换它的文件夹 */
function edit(ws) { S.edit = { ws, t: S.set.names?.[ws] ?? base(ws), to: ws }; S.menu = null; draw(); focus('en') }
const unedit = () => { S.edit = null; draw(); focus() }
/** 选好了新的文件夹。名字没有另外起过，就跟着文件夹走 */
function picked(path) { const e = S.edit, own = S.set.names ?? {}; if (!e) return; if (!e.t.trim() || e.t === base(e.to) && !own[e.to]) e.t = own[path] ?? base(path); e.to = path }
function editor() {
  const e = S.edit, l = [...S.chats.values()].filter((c) => c.ws === e.ws && !c.plug), new1 = e.to !== e.ws, lost = !new1 && (S.miss.includes(e.ws) || !S.set.ws.includes(e.ws)), busy = l.some((c) => c.run)
  const say = busy ? T('有对话正在运行，停止后才能更换文件夹。') : lost ? T('找不到此文件夹，可能已移动或重命名。请选择新的位置，对话会一并转移。') : !new1 ? '' : S.set.ws.includes(e.to) ? T('此文件夹已在列表中，保存后会合并两边的对话。') : l.length ? T`${l.length} 个对话会一并转移，从下一条消息起使用新文件夹。` : ''
  return h('div', { key: 'fd', class: 'fd', onpointerdown: (x) => { if (x.target === x.currentTarget) unedit() } }, h('form', { class: 'fb ed', role: 'dialog', 'aria-modal': 'true', 'aria-label': T('编辑工作区'), onsubmit: (x) => { x.preventDefault(); post({ c: 'ws', path: e.ws, t: e.t, to: e.to }); unedit() } }, h('h2', null, T('编辑工作区')),
    h('label', null, h('span', null, T('名称')), h('input', { id: 'en', autocomplete: 'off', spellcheck: 'false', maxlength: 40, value: e.t, placeholder: base(e.to), oninput: (x) => { e.t = x.target.value; draw() }, onkeydown: (x) => { if (x.key === 'Enter' && (x.isComposing || x.keyCode === 229)) x.preventDefault() } })),
    h('div', { class: 'ef' }, h('span', null, T('文件夹')), h('div', null, ic(lost ? 'folder' : 'open'), h('b', { title: e.to }, tilde(e.to)), h('button', { type: 'button', class: 'bt', disabled: busy, onclick: () => post({ c: 'pick', to: 'edit', from: e.to }) }, T('更换…')))),
    say ? h('p', { class: lost ? 'w' : '' }, say) : null, h('div', { class: 'bs' }, h('button', { type: 'button', class: 'bt', onclick: unedit }, T('取消')), h('button', { class: 'bt pr' }, T('保存')))))
}
