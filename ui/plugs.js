'use strict'
/* 插件页：左边列着，右边是点开的那个。后半截是插件自己带的那一页 */
const WHEN = tt(() => ({ before: T('Agent 修改文件或运行命令之前'), after: T('每轮对话结束后'), minute: T('每分钟检查一次'), ideas: T('每天第一次打开 Moyyi 时'), page: T('打开插件页面时'), tools: T('对话中由 Agent 调用') }))
const EX = tt(() => [[T('推送代码之前先向我确认'), 'before'], [T('等待我超过 10 分钟时发送提醒'), 'minute'], [T('用一个页面列出每次修改的文件'), 'page']]), LOTS = 6 // 多到这个数才有搜索
/** 打开插件页。给了 id 就点开那个，'+' 是要加一个 */
function plugs(id) { S.v = 'plugs'; if (id) S.kind = 'plug'; if (S.kind === 'skill') askSkills(); if (!id && narrow()) S.skl = S.pl = null; if (id && id !== '+') S.pl = id; S.kept0 = null; leave(); if (id === '+') { S.dlg = { k: 'add' }; draw(); focus('pi') } }
const paged = (id = S.pg) => S.plugs.find((p) => p.id === id && p.on && p.pg)
/** 图标：自己带了就用自己的，没有就看它什么时候运行来挑 */
const FACE = { before: 'shield', minute: 'time', page: 'page' }, STOCK = { ideas: 'idea', apps: 'apps', secrets: 'key', prompts: 'mark' }, mark = (p, w = 18) => STOCK[p.from ?? p.k] ? ic(STOCK[p.from ?? p.k], w) : p.ic ? h('svg', { width: w, height: w, viewBox: '0 0 18 18', 'aria-hidden': 'true' }, h('path', { d: p.ic })) : ic(FACE[Object.keys(FACE).find((k) => k === 'page' ? p.pg : p.hooks?.includes(k))] ?? 'ext', w)
const size = (b) => b < 1e6 ? `${Math.max(1, Math.round(b / 1e3))} KB` : `${(b / 1e6).toFixed(1)} MB`

/** 几月几号，今天和昨天的带上几点 */
const when1 = (ms) => { const k = days(ms); return k === 0 ? T('今天 ') + hour(ms) : k === -1 ? `${T('昨天')} ${hour(ms)}` : date(ms) }
/** 让谁来改：写它的那个，没有就是现在用的 */
const fixer = (p) => { const a = S.chats.get(p.chat)?.to; return FREE.includes(a) ? a : FREE.includes(S.set.to) ? S.set.to : FREE[0] }
/** 它现在怎么样：t 是标题下面那一句，k 是颜色（bad、wait），run 在忙，n 是列表里圆点的说明，x 是出错的原文，y 是原文下面的说明，b 是接下来能点的，pr 是主要的，no 是这时不能改也不能删 */
function how(p) {
  const c = S.chats.get(p.chat), z = c?.wait && ['ask', 'pick'].includes(c.need) && c.need, go = () => open(c.id), a = WHO[fixer(p)], fix = (t) => [t, () => { post({ c: 'plug', do: 'fix', p: p.id }); if (c) go() }], used = p.on || p.live
  if (z && (c.run || p.st !== 'ok')) return z === 'pick' ? { t: used ? T('修改已暂停，等待你选择') : T('编写已暂停，等待你选择'), n: T('待选择'), k: 'wait', b: [T('前往选择'), go], pr: 1, no: 1 } : { t: used ? T('修改已暂停，等待你批准') : T('编写已暂停，等待你批准'), n: T('待批准'), k: 'wait', b: [T('前往批准'), go], pr: 1, no: 1 }
  if (c?.run) return { t: used ? T`${a} 正在修改，不影响当前版本` : T`${a} 正在编写，完成后会自动测试`, n: T('编写中'), run: 1, b: [T('查看进度'), go], no: 1, y: used ? '' : T('可以离开这个页面，完成后会通知你。') }
  if (p.st === 'try') return { t: T('正在自动测试'), n: T('测试中'), run: 1, no: 1 }
  if (p.st === 'make') return { t: T('正在准备'), n: T('编写中'), run: 1, no: 1 }
  if (p.bad) return { t: T('运行出错'), n: T('运行出错'), k: 'bad', x: C(p.bad.x), y: T('插件会按时再次运行，恢复正常后，这条提示会自动消失。'), b: fix(T`让 ${a} 修复`), pr: 1, no: 'edit' }
  if (p.up) return { t: T('新版本已通过测试'), n: T('有更新'), new: 1, b: [T('更新'), () => post({ c: 'plug', do: 'on', p: p.id })], pr: 1, no: 1 }
  if (p.st === 'bad' && used) return { t: T('新版本未通过测试，仍在使用当前版本'), n: T('未通过测试'), k: 'bad', x: C(p.why), b: fix(T('继续修改')), no: 1 }
  if (p.st === 'bad' && p.from && !c) return { t: T('未通过测试，无法安装'), n: T('未通过测试'), k: 'bad', x: C(p.why), b: [T('重试'), () => { S.take = p.from; post({ c: 'plug', do: 'take', k: p.from }); draw() }], no: 1 }
  if (p.st === 'bad') return { t: T('未通过测试，无法启用'), n: T('未通过测试'), k: 'bad', x: C(p.why), y: p.gave ? T`${a} 已经改了 2 次，仍未通过。继续修改时，可以在对话中补充要求。` : '', b: fix(T('继续修改')), pr: 1, no: 'edit' }
  if (p.st === 'cut') return { t: T('编写已中断'), n: T('编写已中断'), k: 'wait', b: c && [T('继续编写'), go], pr: 1, no: 'edit' }
  if (!used) return { t: T('已通过测试，尚未启用'), n: T('等待启用'), new: 1, b: [T('启用'), () => post({ c: 'plug', do: 'on', p: p.id })], pr: 1 }
  return { t: !p.on ? T('已停用') : p.from ? T('内置插件') : T('已启用') }
}
/** 列表里没装好的内置插件，还放在“可安装”里 */
const unfit = (p) => p.from && !p.live && !p.on && !p.chat
/** 右边显示哪一个。没点过就是第一个，窄窗口里先看列表。内置的装上以后换了编号，还是它 */
const plugOn = () => { const ok = (k) => S.plugs.some((p) => p.id === k) || S.goods.some((g) => g.k === k); return ok(S.pl) ? S.pl : (S.pl && S.plugs.find((p) => p.from === S.pl)?.id) ?? (narrow() ? null : S.plugs.find((p) => !unfit(p))?.id ?? S.goods[0]?.k ?? S.plugs[0]?.id ?? null) }
const seePlug = () => { const p = plugOn(); if (S.v === 'plugs' && S.kind === 'plug' && p !== S.kept0 && S.plugs.some((x) => x.id === p)) { S.kept0 = p; post({ c: 'plug', do: 'see', p }) } }
function plugView() {
  seePlug()
  const all = [...S.plugs, ...S.goods], q = (S.pq ?? '').trim().toLowerCase(), hit = (l) => all.length < LOTS || !q ? l : l.filter((x) => `${C(x.t)}\n${C(x.x ?? '')}`.toLowerCase().includes(q)), mine = hit(S.plugs.filter((p) => !unfit(p))), more = [...hit(S.plugs.filter(unfit)), ...hit(S.goods)], on = plugOn(), p = S.plugs.find((x) => x.id === on), good = S.goods.find((x) => x.k === on), thin = narrow()
  const row = (x) => { const id = x.id ?? x.k, s = x.id && how(x), t = C(x.t); return oneOf(id, id === on, x.id && (x.on || s.n) ? '' : 'of', () => plugs(id), tile(mark(x), 'g'), h('span', { title: t }, t), s?.run ? spin(s.n) : s?.n ? dot(s.n, s.k === 'bad' ? 'r' : '') : null) }
  return [thin && on ? null : lists(T('插件'), [pgHead(T('插件'), '', {}, h('button', { type: 'button', class: 'ib', 'aria-label': T('添加插件'), title: T('添加插件'), onclick: () => plugs('+') }, ic('plus'))), kinds(), all.length < LOTS ? null : sift('xq', T('搜索插件'), S.pq, (v) => { S.pq = v })],
    mine.length ? [h('h2', { key: 'h1' }, T('已添加')), mine.map(row)] : null, more.length ? [h('h2', { key: 'h2' }, T('可安装')), more.map(row)] : null, q && all.length >= LOTS && !mine.length && !more.length ? h('p', { key: 'none', class: 'nil' }, T('没有匹配的插件')) : null),
    p || good ? sheet('pl:' + on, p ? detail(p) : offer(good)) : thin ? null : sheet('pl:', vacant(ic('ext', 22), T('还没有插件'), T('描述想要的功能，由 Agent 编写并自动测试。'), btn(T('添加插件'), () => plugs('+'), 'pr')))]
}
const fact = (t, x, ...b) => line(t, null, h('span', { class: 'sz', title: typeof x === 'string' ? x : undefined }, x), b), hooked = (l) => l?.length ? [l.map((k) => WHEN[k]).join(T('，或'))] : []
/** 内置的，还没装 */
const offer = (g) => { const busy = S.take === g.k; return [pgHead(C(g.t), busy ? T('正在自动测试') : T('内置插件，未安装'), { i: mark(g, 22), g: 1, run: busy }, btn(T('安装'), () => { S.take = g.k; post({ c: 'plug', do: 'take', k: g.k }); draw() }, 'pr', { disabled: busy })), g.x ? h('p', { class: 'des' }, C(g.x)) : null, h('div', { class: 'gc' }, hooked(g.hooks).map((x) => fact(T('运行时机'), x)), fact(T('保存的数据'), T('仅在这台电脑上')))] }
function detail(p) {
  const s = how(p), c = S.chats.get(p.chat), k = S.held[p.id], used = p.on || p.live, first = p.hooks && (used || p.st === 'ok'), ask = p.ask && p.ask !== p.t ? p.ask : ''
  return [pgHead(C(p.t), s.t, { i: mark(p, 22), g: 1, k: s.k, run: s.run },
    s.no ? null : btn(T('修改'), () => c ? open(c.id) : post({ c: 'plug', do: 'edit', p: p.id })), s.no === 1 ? null : btn(T('删除'), () => { S.dlg = { k: 'del', p: p.id }; draw(); focus('no') }), s.b ? btn(s.b[0], s.b[1], s.pr ? 'pr' : '', { disabled: !!p.from && S.take === p.from }) : null, used ? flip(T`启用 ${C(p.t)}`, p.on, (v) => post({ c: 'plug', do: v ? 'on' : 'off', p: p.id })) : null),
    p.x || ask ? h('p', { class: 'des' }, p.x ? C(p.x) : ask) : null, s.x ? [h('h2', null, T('原因')), h('div', { class: 'why0' }, s.x)] : null, s.y ? h('p', { class: 'fo0' }, s.y) : null,
    first ? h('div', { class: 'gc' }, hooked(p.hooks).map((x) => fact(T('运行时机'), x)), fact(T('网络访问'), p.net ? T('允许') : T('不允许')), k ? fact(T('保存的数据'), k.n ? T`${k.n} 个文件，${size(k.b)}` : k.s ? T('仅有插件状态') : T('无'), k.n || k.s ? icb('folder', T('在访达中显示'), () => post({ c: 'show', path: k.dir })) : null) : null, c ? fact(T('编写者'), T`${WHO[fixer(p)]}，${when1(p.at)}`, icb('chat', T('查看对话'), () => open(c.id))) : null) : null]
}
/** 确认一下再做的小窗 */
const askBox = (box, t, x, yes, f, shut, k = 'dg3') => box(t, () => { shut(); f() }, h('p', null, x), h('div', { class: 'bs b2' }, h('button', { type: 'button', id: 'no', class: 'bt', onclick: shut }, T('取消')), h('button', { class: 'bt ' + k }, yes)))
/** 盖在上面的小窗：添加，或者确认删除 */
function dialog() {
  const d = S.dlg, p = S.plugs.find((x) => x.id === d.p), shut = () => { S.dlg = null; draw() }; if (d.k === 'del' && !p) return null
  const box = (t, f, ...x) => h('div', { key: 'dl', class: 'fd', onpointerdown: (e) => { if (e.target === e.currentTarget) shut() } }, h('form', { class: 'fb ed xd', role: 'dialog', 'aria-modal': 'true', 'aria-label': t, onsubmit: (e) => { e.preventDefault(); f() } }, h('div', { class: 'xt' }, h('h2', null, t), h('button', { type: 'button', class: 'ib', 'aria-label': T('关闭'), title: T('关闭'), onclick: shut }, ic('x'))), x))
  if (d.k === 'arcrun') { const c = S.chats.get(d.id); return askBox(box, T('停止并归档？'), T`“${c.t}”还在运行，归档前会先停止。已修改的文件会保留，取消归档后可以继续对话。`, T('停止并归档'), () => { post({ c: 'stop', id: c.id }); c.run = false; arc(c, true) }, shut, 'pr') }
  if (d.k === 'wadd') return wireAdd(box, d); if (d.k === 'wire') return wireInfo(box, d, shut); if (d.k === 'svc') return svcDlg(box, d); if (d.k === 'svdel') return svcDel(box, d, shut)
  if (d.k === 'del') return askBox(box, T`删除“${C(p.t)}”？`, S.chats.has(p.chat) ? T('插件和它保存的数据会移到废纸篓，编写它的对话会一起删除。') : T('插件和它保存的数据会移到废纸篓。'), T('删除'), () => { S.pl = null; post({ c: 'plug', do: 'del', p: p.id }) }, shut)
  const none = !FREE.some(ready), by = S.by ?? (!ready(S.set.to) ? FREE.find(ready) : S.set.to) ?? FREE[0], t = (S.want ?? '').trim()
  return box(T('添加插件'), () => { if (none) return settings('model'); const t = (S.want ?? '').trim(); if (!t) return focus('pi'); S.want = ''; S.dlg = null; post({ c: 'plug', do: 'make', t, to: by }); draw() },
    h('div', { class: 'ef' }, h('label', { for: 'pi' }, h('span', null, T('想要的功能'))), h('textarea', { id: 'pi', rows: 2, maxlength: 400, value: S.want ?? '', placeholder: T('描述插件要做什么，可以参考下面的例子'), oninput: (e) => { S.want = e.target.value; draw() }, onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!e.isComposing && e.keyCode !== 229) e.target.form.requestSubmit() } } })),
    t ? null : h('div', { class: 'xe' }, EX.map(([x, k]) => h('button', { type: 'button', onclick: () => { S.want = x; draw(); focus('pi') } }, mark({ hooks: [k], pg: k === 'page' }, 16), h('span', null, x)))),
    whoPick(T('由谁编写'), (a) => !none && a === by, (a) => !ready(a), (a) => { S.by = a; draw() }), none ? h('p', { class: 'ero', role: 'alert' }, T('Claude Code 和 Codex 都未登录，登录后才能编写插件。')) : h('p', { class: 'xk' }, ic('info', 16), h('span', null, T('写好后会自动测试，由你决定是否启用。插件只能修改自己文件夹里的内容，默认不能访问网络。'))),
    h('button', { class: 'bt pr bz', disabled: !none && !t }, none ? T('前往登录') : T('开始编写')))
}

/* 插件自己带的那一页。它在 frame.html 里面显示，碰不到这边，只能用消息说话 */
const VARS = ['bg', 'sd', 'up', 'tx', 'md', 'sf', 'ln', 'ed', 'hv', 'sl', 'pr', 'pt', 'wt', 'ok', 'rd', 'fc', 'pop', 'sh'], ASK = new Set()
const vars = () => { const s = getComputedStyle(document.querySelector('.ap')); return { '--cs': S.dk ? 'dark' : 'light', ...Object.fromEntries(VARS.map((k) => ['--' + k, s.getPropertyValue('--' + k).trim()])) } }
/** 真正的页面在里面那一层。还没载入时拿不到 */
const inner = () => { try { return document.querySelector('.fm')?.contentWindow[0] } catch {} }
const tell = (m) => inner()?.postMessage(m, '*')
/** 打开它那一页。row 是左侧它自己放的那几行里的哪一行，没有就是点的入口 */
function page(id, row = null) { const same = S.v === 'page' && S.pg === id; S.v = 'page'; S.pg = id; S.row = row; if (same) tell({ open: row }); else { S.oops = null; ASK.clear() } leave() }
const pageView = (p) => h('div', { key: `page:${p.id}:${p.v}`, class: 'pgv' }, S.oops ? h('div', { key: 'oops', class: 'bnr', role: 'alert' }, ic('warn'), h('div', null, T('这个页面出错了，部分内容可能不显示'), h('small', { title: S.oops }, C(S.oops))), btn(T`让 ${WHO[fixer(p)]} 修复`, () => { post({ c: 'plug', do: 'fix', p: p.id, why: `它自己的那一页（page.html）出错了：${S.oops}` }); if (S.chats.has(p.chat)) open(p.chat) }), h('button', { class: 'ib', 'aria-label': T('关闭提示'), title: T('关闭提示'), onclick: () => { S.oops = null; draw() } }, ic('x', 16))) : null,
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
