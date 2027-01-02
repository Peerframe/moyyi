'use strict'
/* 连接器：让 Agent 用到外面的服务。点一下就在浏览器里登录，Moyyi 登录一次，再交给所有 Agent 用 */
const wireLook = () => post({ c: 'wire', do: 'look' })
const links = (n) => exts('link', n)
/** 常用的服务：名称、是什么、可以怎么用。地址在后台的 wire.js 里 */
const WIRE = tt(() => ({
  notion: ['Notion', T('笔记和数据库'), [T('把这个项目的进展整理成一页，存到 Notion'), T('在 Notion 里找上周的会议记录，列出还没做的事')]],
  linear: ['Linear', T('任务和项目'), [T('看看 Linear 里分给我的任务，从最急的开始做'), T('把刚才发现的问题记成 Linear 任务')]],
  figma: ['Figma', T('设计稿'), [T('照着这份 Figma 设计稿做页面：'), T('检查页面和 Figma 设计稿哪里不一样')]],
  sentry: ['Sentry', T('错误记录'), [T('看看 Sentry 里出现最多的错误，找到原因并修好'), T('在 Sentry 里查昨天新出现的错误')]],
  canva: ['Canva', T('海报和演示文稿'), [T('用 Canva 做一张活动海报，标题是：'), T('把这篇文章做成 Canva 演示文稿')]],
  airtable: ['Airtable', T('表格和数据'), [T('把这份名单整理好，加进 Airtable'), T('看看 Airtable 里这个月的记录，做个小结')]],
  supabase: ['Supabase', T('应用的数据库'), [T('看看 Supabase 里有哪些表，写一份说明'), T('查一下 Supabase 里为什么读不到数据')]],
  vercel: ['Vercel', T('网站部署'), [T('看看 Vercel 上次部署为什么失败'), T('列出 Vercel 里的项目和最近一次部署')]],
  cloudflare: ['Cloudflare', T('网站和存储'), [T('列出 Cloudflare 里的存储空间，看看哪些没在用'), T('查一下 Cloudflare 上这个网站的设置')]],
}))
const wireAll = () => S.wires?.l ?? [], wireBy = (n) => wireAll().find((r) => r.n === n)
/** 图标：认得的用自己的，命令用终端，其余用通用的 */
const wireLogo = (r, w = 18) => LOGO[r.k] ? logo(r.k, w) : ic(r.kind === 'cmd' ? 'term' : 'link1', w)
const wireGo = (r) => S.wlog?.n === r.n ? S.wlog : null
/** 能不能连接：还没连接的，和只有一家能用、可以交给大家的 */
const canJoin = (r) => !r.on || !!(r.from && r.join)
/** 是什么：认得的写用途，其余写网址或命令 */
const wireIsA = (r) => WIRE[r.k]?.[1] ?? r.x ?? ''
/** 现在怎么样：t 是名称下面那一句，k 是颜色，run 在等 */
function wireState(r) {
  const g = wireGo(r); if (g) return { t: g.of > 1 ? T`请在浏览器中登录并同意，第 ${g.i} 次，共 ${g.of} 次` : T('请在浏览器中登录并同意'), run: 1 }
  if (S.wno === r.n) return { t: S.wnx ? C(S.wnx) : T('没有完成登录') }
  if (r.off) return { t: T('已停用') }
  if (r.st === 'bad') return { t: r.kind === 'cmd' ? T('无法启动') : T('无法连接'), k: 'bad' }
  if (r.st === 'login') return { t: T('需要重新登录'), k: 'wait' }
  return { t: r.on && r.from && r.from.k !== 'set' ? r.from.k === 'account' ? T`来自 ${{ claude: 'Claude', codex: 'ChatGPT' }[r.from.a]} 账号` : T`${WHO[r.from.a]} 自带` : wireIsA(r) }
}
/** 侧边栏上的标记：连接过的出了问题才有 */
const wireSign = () => { if (!hubOn()) return null; const l = wireMine().filter((r) => !wireGo(r)).map(wireState); return l.some((s) => s.k === 'bad') ? dot(T('连接器出错'), 'r') : l.some((s) => s.k === 'wait') ? dot(T('连接器需要登录')) : null }
/** 去浏览器里登录 */
const wireLink = (r) => { S.wno = S.wok = null; S.wlog = { n: r.n, i: 1, of: r.two ? 2 : 1, own: 1 }; post({ c: 'wire', do: 'link', n: r.n }); draw() }
const wireStop = () => { post({ c: 'wire', do: 'stop' }); S.wlog = null; draw() }
const wireAgain = (r) => { S.wtry = r.n; post({ c: 'wire', do: 'again', n: r.n }); draw() }
/** 拿一句话去新对话，写好等你改 */
const wireTry = (x) => { fresh(); S.draft[key()] = x; draw(); focus() }
function wireInfo(r) {
  const s = wireState(r), go = wireGo(r), ex = WIRE[r.k]?.[2] ?? [], mine = r.on && !r.from, live = r.on && r.st === 'ok' && !r.off && !go, join1 = canJoin(r)
  return [pgHead(r.t, s.t, { i: wireLogo(r, 22), k: s.k, run: s.run },
    go ? [btn(T('取消'), wireStop), btn(T('重新打开浏览器'), () => post({ c: 'wire', do: 'link', n: r.n, again: 1 }))] : join1 ? btn(T('连接'), () => wireLink(r), 'pr') : s.k === 'wait' ? btn(T('登录'), () => wireLink(r), 'pr') : s.k === 'bad' ? btn(T('重试'), () => wireAgain(r), 'pr', { disabled: S.wtry === r.n }) : null,
    r.on && !go && !r.fix && (mine || !join1) ? flip(T`启用 ${r.t}`, !r.off, (v) => { r.off = !v; post({ c: 'wire', do: 'turn', n: r.n, on: v }); draw() }) : null, (r.held || r.own?.length) && !go ? moreOf('wm', [['bin', T('移除'), () => dropWire(r), 'dg1']]) : null),
    s.k === 'bad' && r.why ? h('div', { class: 'why0' }, r.why) : null,
    r.from && r.on ? h('p', { class: 'des' }, join1 ? T`现在只有 ${WHO[r.from.a]} 能使用。连接后，所有 Agent 都能使用。` : T`只有 ${WHO[r.from.a]} 能使用。`) : null,
    !r.on ? h('p', { class: 'des' }, h('span', null, r.two ? T`${r.t} 只接受 Claude Code 和 Codex 登录，需要在浏览器中各同意一次。` : T`在浏览器中登录 ${r.t} 并同意，所有 Agent 就都能使用。`), h('span', null, r.two ? '' : T('登录信息只存在这台电脑的钥匙串中。'), T('读取内容不询问，更改之前会先问你。'))) : null,
    ex.length ? [h('h2', null, T('可以这样用')), h('div', { class: 'gc' }, ex.map((x) => h('button', { key: x, type: 'button', class: 'rw wex', title: T('写进新对话'), onclick: () => wireTry(x) }, h('div', null, x), ic('pen', 16))))] : null,
    live && r.held ? [h('h2', null, T('询问')), h('div', { class: 'gc' }, h('div', { class: 'rw' }, h('div', null, T('读取之前也先问我'), h('small', null, T('更改之前一直会先问'))), flip(T('读取之前也先问我'), !!r.ask, (v) => { r.ask = v; post({ c: 'wire', do: 'ask', n: r.n, on: v }); draw() }))), h('p', { class: 'fo0' }, T('完全权限的对话不询问，仅可查看的对话不能使用它。'))] : null]
}
/** 移除以后下面出现“恢复”，和别处一样。过了这段时间才真的移除 */
function dropWire(r) { post({ c: 'wire', do: 'drop', n: r.n }); S.wn = null; toast1(T`已移除“${r.t}”`, T('恢复'), () => { post({ c: 'wire', do: 'keep', n: r.n }); S.wn = r.n }); draw() }
const addWire = () => { S.dlg = { k: 'wadd', x: '' }; draw(); focus('wx') }
function wireAdd(box, d) {
  const cmd = /^\S*\s+\S|^\//.test(d.x.trim())
  return box(T('添加连接器'), () => { if (d.busy) return; if (!d.x.trim()) { d.bad = '请填写网址或命令'; draw(); return focus('wx') } d.busy = true; d.bad = null; post({ c: 'wire', do: 'add', x: d.x.trim() }); draw() },
    h('div', { class: 'ef' }, h('label', { for: 'wx' }, h('span', null, T('网址或命令'))), h('input', { id: 'wx', autocomplete: 'off', spellcheck: 'false', value: d.x, placeholder: 'https://example.com/mcp', 'aria-invalid': d.bad ? 'true' : undefined, oninput: (e) => { Object.assign(d, { x: e.target.value, bad: null }); draw() } }), d.bad ? h('p', { class: 'ero', role: 'alert' }, C(d.bad)) : h('p', { class: 'fo0' }, T('在这个服务的帮助里找“MCP”，通常会写着网址或命令。'))),
    h('p', { class: 'xk' }, ic('info', 16), h('span', null, T('它能看到 Agent 发过去的内容，请只添加你信任的。'))), h('button', { class: 'bt pr bz', disabled: !!d.busy }, d.busy ? h('i', { class: 'sp' }) : null, d.busy ? T('正在连接') : cmd ? T('添加') : T('连接')))
}
/** 后台回话了：名单，登录到第几步，登录完了，和添加的结果 */
function wired(m) {
  if (m.e === 'links') { S.wires = { l: m.l, busy: !!m.busy }; if (m.log || !S.wlog?.own) S.wlog = m.log ?? null; // own 是刚点的，后台还没说话，别被早一步的名单盖掉
    if (!m.busy) S.wtry = null; return }
  if (m.do === 'step') return void (S.wlog = { n: m.n, i: m.i, of: m.of })
  if (m.do === 'link') {
    if (S.wlog?.n === m.n) S.wlog = null; if (m.bad) { S.wno = m.n; S.wnx = m.bad } else if (m.ok) { S.wok = m.n; setTimeout(() => { if (S.wok === m.n) { S.wok = null; draw() } }, 4000) } return
  }
  const d = S.dlg?.k === 'wadd' && S.dlg; if (!d) return; if (m.bad) return void Object.assign(d, { bad: m.bad, busy: false })
  S.dlg = null; exts('link', m.n); const r = wireBy(m.n); if (r && !r.on) wireLink(r)
}

/* 对话里 */
/** 写到了一个还不能用的服务，就在输入框下面给“连接”。已经能用的、你自己停用的不打扰 */
function wireChip(q, c) {
  if (c?.run || !hubOn()) return null; const say = (r) => new RegExp(`(^|[^A-Za-z])${r.t.replace(/[^\w ]/g, '.')}($|[^A-Za-z])`, 'i').test(q), r = wireAll().find((x) => WIRE[x.k] && say(x)); if (!r || r.off) return null
  const ok = r.on && r.st === 'ok' && (!r.from || r.from.a === crew(c)[0]), cls = (x) => ({ key: 'wch', class: 'ob rep wch' + x })
  if (wireGo(r)) return h('span', { ...cls(' on'), role: 'status' }, h('i', { class: 'sp' }), T('请在浏览器中登录并同意'))
  if (ok) return S.wok === r.n ? h('span', { ...cls(' on'), role: 'status' }, ic('check', 16), T`${r.t} 已连接`) : null
  return h('button', { ...cls(''), type: 'button', title: T`连接后，Agent 才能使用 ${r.t}`, onclick: () => { wireLink(r); focus() } }, h('i', { class: 'slg' }, wireLogo(r, 16)), r.st === 'login' ? T`登录 ${r.t}` : T`连接 ${r.t}`)
}
const wireOf = (n) => wireBy(n) ?? { n, t: WIRE[n]?.[0] ?? n, k: n, by: {} }
/** 过程里的一步：在哪个服务里做什么。工具名认不得就照原样写。now 是正在做 */
function wireLine(p, now) { const t = p.t ?? wireOf(p.n).t, w = C(says(p.x, p.n)); return w ? now ? T`正在 ${t} 中${w}` : T`在 ${t} 中${w}` : now ? T`正在使用 ${t} 的 ${p.x}` : T`使用 ${t} 的 ${p.x}` }
/** “本次对话始终允许”里记着的：连接器的是一句话，换成现在的语言；命令照原样 */
const wireMay = /^(在 .+ 中.|使用 .+ 的 .)/
function mayOf(k) { const a = /^在 (.+) 中(.+)$/.exec(k), b = !a && /^使用 (.+) 的 (.+)$/.exec(k); return a ? T`在 ${a[1]} 中${C(a[2])}` : b ? T`使用 ${b[1]} 的 ${b[2]}` : k }
/** 要交给这个服务的内容，一项一项列出来 */
const wireForm = (l) => h('dl', { class: 'wf', tabindex: 0 }, l.map(([k, v], i) => [h('dt', { key: 't' + i }, C(k)), h('dd', { key: 'd' + i }, k === '…' ? C(v) : v)]))

/** 做到一半，用到的服务要登录：就在这里登录，登录好了自动接着做 */
function signDock(c, a, say) {
  const r = wireBy(a.sign), go = r && wireGo(r)
  return dockBox(' w nt', h('div', { class: 'dq' }, h('h2', null, r ? tile(wireLogo(r)) : null, go ? T('请在浏览器中登录并同意') : C(a.t)), h('p', { role: go ? 'status' : undefined }, go ? h('i', { class: 'sp', 'aria-hidden': 'true' }) : null, T('登录后会自动继续。')),
    h('div', { class: 'bs' }, h('i', { class: 'gap' }), wireSignBtns(a, say({ ok: false })))))
}
/** 登录的那几个按钮。已经打开浏览器的，换成取消和重新打开 */
function wireSignBtns(a, skip) { const r = wireBy(a.sign); return r && wireGo(r) ? [btn(T('取消'), wireStop), btn(T('重新打开浏览器'), () => post({ c: 'wire', do: 'link', n: r.n, again: 1 }))] : [btn(T('跳过'), skip), r ? btn(T('登录'), () => wireLink(r), 'pr') : null] }
