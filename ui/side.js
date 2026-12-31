'use strict'
/* 左侧：新对话、插件、插件带来的页面，下面是工作区和里面的对话 */
const MANY = 6 // 一个工作区先露出最近几段
const tilde = (p) => p.replace(/^\/Users\/[^/]+/, '~')
/** 工作区叫什么：你起的名字；没起就是文件夹名，重名的带上上一层 */
function nm(p) { const own = S.set.names ?? {}; return own[p] ?? (S.set.ws.some((x) => x !== p && !own[x] && base(x) === base(p)) ? p.split('/').slice(-2).join('/') : base(p)) }
/** 一组一组的对话。旧的先收起来，在做的、等你的、正看着的一直在。拿掉了的工作区，对话在“未分组”里 */
function groups() {
  const all = [...S.chats.values()].filter((c) => !c.plug).sort((a, b) => b.at - a.at), rest = all.filter((c) => !S.set.ws.includes(c.ws)), now = (c) => S.v === 'talk' && c.id === S.cur
  return [...S.set.ws.map((p) => ({ k: p, ws: p, t: nm(p), l: all.filter((c) => c.ws === p) })), ...(rest.length ? [{ k: '', t: T('未分组'), l: rest }] : [])].map((g) => ({ ...g, shut: S.shut.includes(g.k), here: g.l.some(now), on: S.more[g.k] || g.l.length <= MANY + 1 ? g.l : g.l.filter((c, i) => i < MANY || c.run || c.wait || c.later || S.new.has(c.id) || now(c)) }))
}
/** 多久以前 */
const past = (at) => { const m = (Date.now() - at) / 6e4, d = m / 1440; return m < 1 ? T('刚刚') : m < 60 ? T`${Math.floor(m)} 分钟前` : d < 1 ? T`${Math.floor(m / 60)} 小时前` : days(at) === -1 ? T('昨天') : d < 30 ? T`${Math.max(2, Math.floor(d))} 天前` : d < 365 ? T`${Math.floor(d / 30)} 个月前` : T`${Math.floor(d / 365)} 年前` }
/** 这段对话在等什么。列表里只放图标，这句话在停留时显示，读屏软件也会念 */
const stateOf = (c) => c.wait ? needs(c) : c.run ? T`${whoIs(c.a, c)} 运行中` : c.later ? T`${clock(c.later)} 自动继续` : S.new.has(c.id) ? T('有新回复') : ''
/** 名字前面的图标：要你处理的黄点、运行中的转圈、等额度的钟、有新回复的绿点 */
const slot = (c) => { const t = stateOf(c); return h('i', { class: 'sl0' }, c.wait ? dot(t) : c.run ? spin(t) : c.later ? h('i', { class: 'lt1', role: 'img', 'aria-label': t }, ic('time', 16)) : t ? dot(t, 'g') : null) }
/** 收起来的工作区和“插件”那一行，右边放里面最要紧的那个圆点 */
const sign = (l) => { const w = l.find((c) => c.wait); return w ? dot(needs(w)) : l.some((c) => c.run) ? spin(T('运行中')) : l.some((c) => S.new.has(c.id)) ? dot(T('有新回复'), 'g') : null }
function side() {
  if (S.v === 'set') return setSide()
  const G = groups(), P = [...S.chats.values()].filter((c) => c.plug), nv = (k, n, t, on, f, x) => h('button', { key: k, class: 'nv' + (k === '+' ? ' nx' : '') + (on ? ' on' : ''), 'aria-current': on ? 'page' : undefined, onclick: f }, typeof n === 'string' ? ic(n) : n, h('span', null, t), x)
  const row = (c) => { const on = S.v === 'talk' && c.id === S.cur, t = stateOf(c); return h('button', { key: c.id, class: 'nv in st1' + (on ? ' on' : ''), 'aria-current': on ? 'page' : undefined, title: [t, c.wait || !t || S.new.has(c.id) && !c.run && !c.later ? past(c.at) : '', S.set.ws.includes(c.ws) ? '' : tilde(c.ws)].filter(Boolean).join(T('，')), onclick: () => open(c.id) }, slot(c), h('span', null, c.t)) }
  return h('aside', { key: 'sb', class: 'sb' }, h('div', { class: 'tb', onmousedown: drag }, h('button', { class: 'ib', 'aria-label': T('搜索对话'), title: T('搜索对话 ⌘K'), onclick: search }, ic('find')), h('button', { class: 'ib', 'aria-label': T('收起侧边栏'), title: T('收起侧边栏'), onclick: () => { S.side = false; draw() } }, ic('side'))),
    nv('+', 'new', T('新对话'), S.v === 'new', () => fresh()), nv('space', 'stack', T('空间'), S.v === 'space', space), nv('ext', 'ext', T('插件'), S.v === 'plugs' || !!chat()?.plug, () => plugs(), sign(P)), S.plugs.filter((p) => p.on && p.pg).map((p) => { const on = S.v === 'page' && S.pg === p.id; return h('div', { key: 'p:' + p.id, class: 'pe' }, nv('p', mark(p), C(p.pg), on && !p.side?.l.some((r) => r.id === S.row), () => page(p.id)), p.side ? [p.side.t ? h('h3', null, C(p.side.t)) : null, p.side.l.map((r) => h('button', { key: r.id, class: 'nv in' + (on && S.row === r.id ? ' on' : ''), 'aria-current': on && S.row === r.id ? 'page' : undefined, onclick: () => page(p.id, r.id) }, h('span', null, r.t)))] : null) }),
    h('div', { key: 'wh', class: 'sh' }, h('h2', null, T('工作区')), h('button', { class: 'ib', 'aria-label': T('添加工作区'), title: T('添加工作区 ⌘O'), onclick: () => post({ c: 'pick' }) }, ic('addf'))),
    h('nav', { key: 'gp', class: 'gp', 'aria-label': T('工作区和对话'), onscroll: () => { if (S.menu?.startsWith('ws:')) { S.menu = null; draw() } } }, G.length ? null : nv('add', 'folder', T('选择文件夹'), false, () => post({ c: 'pick' })),
      G.map((g) => h('section', { key: g.k }, folder(g), g.shut ? null : [g.on.map(row), g.l.length > MANY + 1 ? h('button', { key: T('更多'), class: 'nv in mo', onclick: () => { S.more[g.k] = !S.more[g.k]; draw() } }, h('span', null, S.more[g.k] ? T('收起') : T`展开其余 ${g.l.length - g.on.length} 项`)) : null]))),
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
  const more = (e) => { if (on) { S.menu = null; return draw() } const b = e.currentTarget.getBoundingClientRect(); at(b.left, b.bottom) }, mi = (t, f, x) => h('button', { class: 'mi', onclick: () => { S.menu = null; f(); draw() } }, h('span', null, t, x ? h('small', null, x) : null))
  return h('div', { key: T('行'), class: 'fo pw' + (on ? ' on' : '') + (g.shut ? '' : ' op') + (g.here ? ' me1' : ''), oncontextmenu: g.ws ? (e) => { e.preventDefault(); at(e.clientX, e.clientY) } : undefined },
    h('button', { class: 'fo1', 'aria-expanded': String(!g.shut), title: lost ? T`找不到这个文件夹：${tilde(g.ws)}` : g.ws ? tilde(g.ws) : T('所属工作区已从列表移除'), onclick: () => { S.shut = g.shut ? S.shut.filter((x) => x !== g.k) : [...S.shut, g.k]; S.menu = null; draw() } }, h('i', { class: 'fi1' }, ic(g.shut ? 'folder' : 'open'), h('i', { class: 'cv' + (g.shut ? '' : ' o') }, ic('chev', 14))), h('span', null, g.t), lost ? h('i', { class: 'lt1 w', role: 'img', 'aria-label': T('找不到这个文件夹') }, ic('warn', 16)) : g.shut ? sign(g.l) : null),
    g.ws ? h('div', { class: 'ac' }, h('button', { class: 'ib', 'aria-label': T`${g.t}，更多`, title: T('更多'), 'aria-expanded': String(on), onclick: more }, ic('dots')), h('button', { class: 'ib', 'aria-label': T`在 ${g.t} 中新建对话`, title: T('新建对话'), onclick: () => fresh(g.ws) }, ic('plus'))) : null,
    on ? h('div', { class: 'pm', style: Object.entries(S.at).map(([a, v]) => `${a}:${Math.round(v)}px`).join(';') }, mi(T('编辑…'), () => edit(g.ws), T('更改名称或文件夹')), lost ? null : mi(T('在访达中显示'), () => post({ c: 'show', path: g.ws })), h('div', { class: 'hr' }), mi(T('从列表移除'), () => post({ c: 'forget', path: g.ws }), T('保留文件夹和对话'))) : null)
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
