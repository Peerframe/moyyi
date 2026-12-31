'use strict'
/* 插件页：左边列着，右边是点开的那个。后半截是插件自己带的那一页 */
const WHEN = tt(() => ({ before: T('Agent 修改文件或运行命令之前'), after: T('每轮对话结束后'), minute: T('每分钟检查一次'), page: T('打开插件页面时'), tools: T('对话中由 Agent 调用') }))
const EX = tt(() => [[T('推送代码之前先向我确认'), 'before'], [T('等待我超过 10 分钟时发送提醒'), 'minute'], [T('用一个页面列出每次修改的文件'), 'page']]), LOTS = 6 // 多到这个数才有搜索
/** 打开插件页。给了 id 就点开那个，'+' 是要加一个 */
function plugs(id) { S.v = 'plugs'; if (id) S.kind = 'plug'; if (S.kind === 'skill') askSkills(); if (!id && narrow()) S.skl = null; if (id && id !== '+') S.pl = id; else if (!id && narrow()) S.pl = null; if (S.plugs.some((p) => p.id === S.pl)) post({ c: 'plug', do: 'see', p: S.pl }); leave(); if (id === '+') { S.dlg = { k: 'add' }; draw(); focus('pi') } }
const paged = (id = S.pg) => S.plugs.find((p) => p.id === id && p.on && p.pg)
/** 左侧和标题里的单色图标：自己带了就用自己的 */
const mark = (p, w) => p.ic ? h('svg', { width: w ?? 18, height: w ?? 18, viewBox: '0 0 18 18', 'aria-hidden': 'true' }, h('path', { d: p.ic })) : ic(p.pg ? 'page' : 'ext', w)
/* 插件页里的彩色图标，看它做什么来挑：f 是实的，t 是淡的，l 是上面的细线 */
const GL = {
  before: { f: ['M9 1.9l5.6 2.1v4.3c0 3.5-2.3 6.2-5.6 7.7-3.3-1.5-5.6-4.2-5.6-7.7V4z'], l: ['M6.4 8.9l1.9 1.9 3.5-3.7'] },
  minute: { f: ['M9 2a7 7 0 1 1 0 14A7 7 0 0 1 9 2z'], l: ['M9 5.4V9l2.4 1.6'] },
  after: { t: ['M6.2 2h7.3A2.5 2.5 0 0 1 16 4.5v7.3a2.5 2.5 0 0 1-1.8 2.4V6.3a2.5 2.5 0 0 0-2.5-2.5H3.8A2.5 2.5 0 0 1 6.2 2z'], f: ['M4.3 5.1h6.4a2.3 2.3 0 0 1 2.3 2.3v6.3a2.3 2.3 0 0 1-2.3 2.3H4.3A2.3 2.3 0 0 1 2 13.7V7.4a2.3 2.3 0 0 1 2.3-2.3z'], l: ['M5 10.7l1.8 1.8 3.2-3.4'] },
  page: { t: ['M4.5 2.5h9A2.5 2.5 0 0 1 16 5v1.3H2V5a2.5 2.5 0 0 1 2.5-2.5z'], f: ['M2 7.5h4.6v8H4.5A2.5 2.5 0 0 1 2 13zM7.8 7.5H16V13a2.5 2.5 0 0 1-2.5 2.5H7.8z'] },
  ext: { t: ['M3.7 2h3A1.7 1.7 0 0 1 8.4 3.7v3a1.7 1.7 0 0 1-1.7 1.7h-3A1.7 1.7 0 0 1 2 6.7v-3A1.7 1.7 0 0 1 3.7 2zM11.3 9.6h3a1.7 1.7 0 0 1 1.7 1.7v3a1.7 1.7 0 0 1-1.7 1.7h-3a1.7 1.7 0 0 1-1.7-1.7v-3a1.7 1.7 0 0 1 1.7-1.7z'], f: ['M3.7 9.6h3a1.7 1.7 0 0 1 1.7 1.7v3A1.7 1.7 0 0 1 6.7 16h-3A1.7 1.7 0 0 1 2 14.3v-3a1.7 1.7 0 0 1 1.7-1.7zM12.8 1.3l3.5 3.5a.6.6 0 0 1 0 .8l-3.5 3.5a.6.6 0 0 1-.8 0L8.5 5.6a.6.6 0 0 1 0-.8L12 1.3a.6.6 0 0 1 .8 0z'] },
}
const glyph = (p, w = 18) => { const g = p.ic ? {} : GL[['before', 'minute', 'page', 'after'].find((k) => k === 'page' ? p.pg : p.hooks?.includes(k))] ?? GL.ext; return h('svg', { class: 'gl', width: w, height: w, viewBox: '0 0 18 18', 'aria-hidden': 'true' }, p.ic ? h('path', { d: p.ic, stroke: 'url(#gd)', 'stroke-width': 1.7 }) : [g.t?.map((d) => h('path', { d, fill: 'url(#gd)', stroke: 'none', opacity: .5 })), g.f.map((d) => h('path', { d, fill: 'url(#gd)', stroke: 'none' })), g.l?.map((d) => h('path', { d, class: 'gw' }))]) }
/** 上面用的渐变色，整个界面放一份 */
const tint = () => h('svg', { key: 'gd', class: 'gd0', width: 0, height: 0, 'aria-hidden': 'true' }, h('linearGradient', { id: 'gd', gradientUnits: 'userSpaceOnUse', x1: 3, y1: 2, x2: 14, y2: 16 }, h('stop', { offset: 0, class: 'g1' }), h('stop', { offset: 1, class: 'g2' })))
const size = (b) => b < 1e6 ? `${Math.max(1, Math.round(b / 1e3))} KB` : `${(b / 1e6).toFixed(1)} MB`

/** 它现在怎么样：t 是说明，x 是出错的原文，n 是标签，w 是 'bad' 或 'wait'，run 在忙，b 是接下来能点的 */
function how(p) {
  const c = S.chats.get(p.chat), z = c?.wait, see = [z ? T('前往确认') : T('查看进度'), () => open(c.id)], fix = (t) => c && [t, () => { post({ c: 'plug', do: 'fix', p: p.id }); open(c.id) }], used = p.on || p.live
  if (c?.run) return z ? { t: T('编写已暂停，等待确认'), n: T('待确认'), w: 'wait', b: see } : { t: T`${WHO[c.a]} 正在${used ? T('修改，当前版本不受影响') : T('编写，完成后自动测试')}`, n: T('编写中'), run: 1, b: see }
  if (p.st === 'try') return { t: T('正在测试'), n: T('测试中'), run: 1 }
  if (p.bad) return { t: T('插件运行出错'), x: C(p.bad.x), n: T('异常'), w: 'bad', b: fix(T('修复')) }
  if (p.up) return { t: T('新版本已通过测试'), n: T('可更新'), new: 1, b: [T('更新'), () => post({ c: 'plug', do: 'on', p: p.id })], pr: 1 }
  if (p.st === 'bad') return { t: used ? T('新版本未通过测试，仍在使用当前版本') : T('插件未通过测试，暂时无法启用'), x: C(p.why), n: T('未通过测试'), w: 'bad', b: fix(T('继续修改')) }
  if (z && p.st !== 'ok') return { t: T('编写已暂停，等待确认'), n: T('待确认'), w: 'wait', b: see }
  if (p.st === 'cut') return { t: T('编写已中断'), n: T('未完成'), w: 'wait', b: c && [T('继续编写'), see[1]] }
  if (p.st === 'make') return { t: T('正在准备'), n: T('编写中'), run: 1 }
  return p.on ? {} : { n: used ? T('已停用') : T('未启用') }
}
function plugView() {
  const all = [...S.plugs, ...S.goods], q = (S.pq ?? '').trim().toLowerCase(), hit = (l) => all.length < LOTS || !q ? l : l.filter((x) => `${x.t}\n${x.x ?? ''}`.toLowerCase().includes(q)), mine = hit(S.plugs), more = hit(S.goods), p = S.plugs.find((x) => x.id === S.pl), good = S.goods.find((x) => x.k === S.pl), thin = narrow()
  const row = (x, id, cur, off, ...end) => h('button', { key: id, class: 'nv' + (cur ? ' on' : '') + (off ? ' of' : ''), 'aria-current': cur ? 'page' : undefined, onclick: () => plugs(id) }, h('i', { class: 'gi' }, glyph(x)), h('span', null, C(x.t)), end)
  return h('div', { key: 'plugs', class: 'xp' }, thin && (p || good) ? null : h('nav', { key: 'xl', class: 'xl', 'aria-label': T('插件') }, kinds(),
    all.length < LOTS ? null : h('label', { key: 'xs', class: 'xs' }, ic('find', 15), h('input', { id: 'xq', autocomplete: 'off', spellcheck: 'false', 'aria-label': T('搜索插件'), placeholder: T('搜索插件'), value: S.pq ?? '', oninput: (e) => { S.pq = e.target.value; draw() }, onkeydown: (e) => { if (e.key === 'Escape' && S.pq && !e.isComposing) { e.stopPropagation(); S.pq = ''; draw() } } })),
    mine.length ? h('h2', { key: T('已添加') }, T('已添加')) : null, mine.map((x) => { const s = how(x); return row(x, x.id, x === p, !x.on, s.run ? h('i', { class: 'sp', role: 'img', 'aria-label': s.n }) : s.new ? h('i', { class: 'un', role: 'img', 'aria-label': s.n }) : s.w ? h('em', { class: s.w }, s.w === 'bad' ? T('异常') : s.n) : null) }),
    more.length ? h('h2', { key: T('内置') }, T('内置')) : null, more.map((x) => row({ ...x, pg: 1 }, x.k, x === good, true, h('small', null, T('未安装')))), q && all.length >= LOTS && !mine.length && !more.length ? h('p', { key: T('无') }, T('没有匹配的插件')) : null),
    p || good ? h('div', { key: 'xr' + (p?.id ?? good.k), class: 'xr' }, h('div', null, thin ? h('button', { class: 'bk1', onclick: () => { S.pl = null; draw() } }, ic('back', 16), T('返回插件列表')) : null, p ? detail(p) : offer(good))) : thin && all.length ? null : blank(all.length))
}
/** 右边还没点开东西的时候 */
const blank = (n) => h('div', { key: 'x0', class: 'x0' }, h('div', { class: 'xf', 'aria-hidden': 'true' }, ['minute', 'page', 'before'].map((k) => h('i', null, glyph({ hooks: [k], pg: k === 'page' }, 26)))), h('h2', null, n ? T('管理插件') : T('还没有插件')), h('p', null, n ? T('在左侧选择插件，查看状态和运行条件') : T('描述需要的功能，由 Agent 编写并测试')), n ? null : h('button', { class: 'bt pr i1', onclick: () => plugs('+') }, ic('plus', 15), T('添加插件')))
const tag = (t, k = '') => h('b', { class: 'tg ' + k }, t), info = (...l) => h('section', { class: 'cd1' }, h('h3', null, T('插件信息')), h('dl', null, l.filter(Boolean).map(([t, ...x]) => h('div', null, h('dt', null, t), h('dd', null, x)))))
const top1 = (p, ...t) => [h('div', { class: 'xi' }, glyph(p, 24)), h('div', { class: 'xh' }, h('h2', null, C(p.t)), t)]
/** 内置的，还没装 */
const offer = (g) => [top1({ ...g, pg: 1 }, tag(T('未安装'))), g.x ? h('p', { class: 'xx' }, C(g.x)) : null, h('div', { class: 'bs' }, h('button', { class: 'bt pr', disabled: S.take === g.k, onclick: () => { S.take = g.k; post({ c: 'plug', do: 'take', k: g.k }); draw() } }, S.take === g.k ? T('正在安装') : T('安装插件'))), info([T('来源'), T('随 Moyyi 提供')], [T('数据'), T('仅保存在这台电脑上')])]
function detail(p) {
  const s = how(p), c = S.chats.get(p.chat), k = S.held[p.id], can = p.on || p.live || p.st === 'ok', lk = (t, f) => h('button', { class: 'tb1', onclick: f }, t), fix = s.b && h('button', { class: 'bt' + (s.pr ? ' pr' : ''), onclick: s.b[1] }, s.b[0])
  return [top1(p, s.n ? tag(s.n, s.w ?? (s.new ? 'new' : '')) : null), p.x ? h('p', { class: 'xx' }, C(p.x)) : null,
    s.t ? h('section', { class: 'xn ' + (s.w ?? ''), role: s.w ? 'alert' : 'status' }, s.run ? h('i', { class: 'sp' }) : s.w ? ic('warn', 17) : ic('info', 17), h('p', null, s.t, s.x ? h('small', null, s.x) : null), fix) : null,
    h('div', { class: 'bs' }, h('button', { class: 'bt' + (p.on || s.pr ? '' : ' pr'), disabled: !can, onclick: () => post({ c: 'plug', do: p.on ? 'off' : 'on', p: p.id }) }, p.on ? T('停用插件') : T('启用插件')), h('button', { class: 'bt', onclick: () => c ? open(c.id) : post({ c: 'plug', do: 'edit', p: p.id }) }, T('修改')), h('button', { class: 'bt dg2', disabled: !!c?.run, title: c?.run ? T('编写中，请先停止') : undefined, onclick: () => { S.dlg = { k: 'del', p: p.id }; draw(); focus('no') } }, T('删除'))),
    info(p.hooks && [T('运行条件'), p.hooks.map((x) => h('span', null, WHEN[x]))], p.hooks && [T('网络访问'), p.net ? T('允许') : T('不允许')], p.pg && p.on && [T('页面'), lk(C(p.pg), () => page(p.id))],
      k && [T('数据'), k.n ? T`${k.n} 个文件，${size(k.b)}` : k.s ? T('仅有插件状态') : T('无'), k.n || k.s ? lk(T('在访达中显示'), () => post({ c: 'show', path: k.dir })) : null], c && [T('编写者'), T`${WHO[c.to]}，${date(p.at)}`, lk(T('查看对话'), () => open(c.id))])]
}
/** 盖在上面的小窗：添加，或者确认删除 */
function dialog() {
  const d = S.dlg, p = S.plugs.find((x) => x.id === d.p), shut = () => { S.dlg = null; draw() }; if (d.k === 'del' && !p) return null
  const box = (t, f, ...x) => h('div', { key: 'dl', class: 'fd', onpointerdown: (e) => { if (e.target === e.currentTarget) shut() } }, h('form', { class: 'fb ed xd', role: 'dialog', 'aria-modal': 'true', 'aria-label': t, onsubmit: (e) => { e.preventDefault(); f() } }, h('div', { class: 'xt' }, h('h2', null, t), h('button', { type: 'button', class: 'ib', 'aria-label': T('关闭'), onclick: shut }, ic('x'))), x))
  if (d.k === 'wadd') return wireAdd(box, d); if (d.k === 'wire') return wireInfo(box, d, shut)
  if (d.k === 'del') return box(T`删除“${C(p.t)}”？`, () => { shut(); S.pl = null; post({ c: 'plug', do: 'del', p: p.id }) }, h('p', null, T`插件和它保存的数据会移到废纸篓${S.chats.has(p.chat) ? T('，编写它的对话也会删除') : ''}。`), h('div', { class: 'bs' }, h('button', { type: 'button', id: 'no', class: 'bt', onclick: shut }, T('取消')), h('button', { class: 'bt dg3' }, T('删除'))))
  const by = S.by ?? (spare(S.set.to) && !ready(S.set.to) ? spare(S.set.to) : S.set.to), t = (S.want ?? '').trim()
  return box(T('添加插件'), () => { const t = (S.want ?? '').trim(); if (!t) return focus('pi'); S.want = ''; S.dlg = null; post({ c: 'plug', do: 'make', t, to: by }); draw() }, h('p', null, T('描述需要的功能，Agent 会编写插件并自动测试，由你决定是否启用。')),
    h('label', { class: 'vh', for: 'pi' }, T('需要的功能')), h('textarea', { id: 'pi', rows: 2, maxlength: 400, value: S.want ?? '', placeholder: T('例如：推送代码之前先向我确认'), oninput: (e) => { S.want = e.target.value; draw() }, onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!e.isComposing && e.keyCode !== 229) e.target.form.requestSubmit() } } }),
    h('div', { class: 'xe' }, EX.map(([x, k]) => h('button', { type: 'button', onclick: () => { S.want = x; draw(); focus('pi') } }, glyph({ hooks: [k], pg: k === 'page' }, 16), h('span', null, x)))),
    h('div', { class: 'xb' }, h('span', null, T('编写者')), h('div', { class: 'sg', role: 'group', 'aria-label': T('编写者') }, FREE.map((a) => h('button', { type: 'button', class: 'mc' + (a === by ? ' on' : ''), 'aria-pressed': String(a === by), disabled: !ready(a) && a !== by, onclick: () => { S.by = a; draw() } }, WHO[a])))),
    h('p', { class: 'xk' }, ic('info', 16), h('span', null, T('插件独立运行，只能写入自己的文件夹，默认不能访问网络。'))), h('button', { class: 'bt pr', disabled: !t }, T('开始编写')))
}

/* 插件自己带的那一页。它在 frame.html 里面显示，碰不到这边，只能用消息说话 */
const VARS = ['bg', 'sd', 'up', 'tx', 'md', 'sf', 'ln', 'ed', 'hv', 'sl', 'pr', 'pt', 'wt', 'ok', 'rd', 'fc', 'pop', 'sh'], ASK = new Set()
const vars = () => { const s = getComputedStyle(document.querySelector('.ap')); return { '--cs': S.dk ? 'dark' : 'light', ...Object.fromEntries(VARS.map((k) => ['--' + k, s.getPropertyValue('--' + k).trim()])) } }
/** 真正的页面在里面那一层。还没载入时拿不到 */
const inner = () => { try { return document.querySelector('.fm')?.contentWindow[0] } catch {} }
const tell = (m) => inner()?.postMessage(m, '*')
/** 打开它那一页。row 是左侧它自己放的那几行里的哪一行，没有就是点的入口 */
function page(id, row = null) { const same = S.v === 'page' && S.pg === id; S.v = 'page'; S.pg = id; S.row = row; if (same) tell({ open: row }); else { S.oops = null; ASK.clear() } leave() }
const pageView = (p) => h('div', { key: `page:${p.id}:${p.v}`, class: 'pgv' }, S.oops ? h('div', { key: 'oops', class: 'oo', role: 'alert' }, h('p', null, T`页面出错：${C(S.oops)}`), h('button', { class: 'bt', onclick: () => { post({ c: 'plug', do: 'fix', p: p.id, why: `它自己的那一页（page.html）出错了：${S.oops}` }); if (S.chats.has(p.chat)) open(p.chat) } }, T('修复')), h('button', { class: 'ib', 'aria-label': T('忽略'), onclick: () => { S.oops = null; draw() } }, ic('x', 16))) : null,
  h('iframe', { key: 'fm', class: 'fm', title: p.pg, sandbox: 'allow-scripts allow-forms', src: 'frame.html' }))
/** 后台给这一页的：页面本身、要的东西、插件刚动过 */
function heard(m) {
  if (S.v !== 'page' || m.p !== S.pg) return
  if (m.e === 'page') { tell({ html: m.html, vars: vars(), lang: Lang.on }); if (S.row) tell({ open: S.row }) } else if (m.e === 'did') tell({ turn: 1 }); else { ASK.delete(m.n); tell({ n: m.n, v: m.v, bad: m.bad }) }
}
addEventListener('message', (e) => {
  const w = inner(), m = e.data; if (!w || e.source !== w || !m || S.v !== 'page') return
  if (m.up) return post({ c: 'page', p: S.pg })
  if (m.here) return document.querySelector('.fm').classList.add('ok')
  if (m.n) { let no = ASK.size > 50 ? '一次要的太多了' : ''; if (!no) try { if (JSON.stringify(m.ask).length > 5e6) no = '一次给的太多了，要在 5 MB 以内'; else { ASK.add(m.n); post({ c: 'page', p: S.pg, n: m.n, ask: m.ask }) } } catch { no = '只能给能变成 JSON 的东西' } return no && tell({ n: m.n, bad: no }) }
  // 只有真的在它里面点了才开网页，点一下最多开一个，页面不能自己往外跳
  if (m.link) { if (/^https?:\/\//i.test(m.link) && document.activeElement?.className.startsWith('fm') && navigator.userActivation?.isActive !== false && Date.now() - (S.went ?? 0) > 800) { S.went = Date.now(); link(String(m.link)) } return }
  if (m.nth) return nth(m.nth - 1)
  if ('at' in m) { S.row = m.at === null ? null : String(m.at); return draw() } // 它自己换了一处，左侧跟着亮
  if (m.bad && !S.oops) { S.oops = String(m.bad).slice(0, 300); draw() }
})
