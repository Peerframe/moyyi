'use strict'
/* 设置里的连接器：两家各自接了什么，在这里看、加、开关、移除 */
const wireLook = () => { S.wires = { ...S.wires, busy: true }; post({ c: 'wire', do: 'look' }) }
const wireLogin = (l) => { S.wireBack = true; post({ c: 'login', l }) }
/** 出错的原因，常见的说成人话，原话在“查看”里 */
const wireWhy = (x) => x.kind === 'cmd' ? /not found|no such file|enoent/i.test(x.why ?? '') ? T`无法启动：找不到 ${x.at}` : T('无法启动') : T`无法连接 ${x.at}`
/** 一行的状态：先说出错的，再说要登录的 */
function wireState(r) {
  const has = FREE.filter((a) => r[a]), who = (l) => l.length === has.length ? '' : l.map((a) => WHO[a]).join(T('、')) + ' ', of = (st) => has.filter((a) => r[a].st === st), bad = of('bad'), login = of('login'), ok = of('ok')
  const from = has.length === 1 && FREE.every((a) => S.agents[a]?.found) ? T`来自 ${WHO[has[0]]} 的设置` : ''
  if (bad.length) return { x: cap(who(bad) + wireWhy(r[bad[0]])), bad: 1 }
  if (login.length) return { x: cap(who(login) + T('需要登录')), login: r.ok ? login : [] }
  return { x: [ok.length ? T`已连接，${Math.max(...ok.map((a) => r[a].tools))} 个工具` : T('已关闭'), from].filter(Boolean).join(T('，')) }
}
/** 认得的几家用自己的图标和名称 */
const WIRE = { github: 'GitHub', figma: 'Figma', notion: 'Notion' }, wireBy = (r) => { const at = FREE.map((a) => r[a]?.at).find(Boolean) ?? ''; return Object.keys(WIRE).find((k) => r.n.toLowerCase() === k || new RegExp(`(^|\\.)${k}(copilot)?\\.com$`).test(at)) }
const wireName = (r) => WIRE[r.n.toLowerCase()] ?? r.n, wireLogo = (r) => { const k = wireBy(r); return k ? logo(k, 18) : ic(FREE.some((a) => r[a]?.kind === 'cmd') ? 'term' : 'link1') }
function wireRow(r) {
  const s = wireState(r), busy = S.wireOn?.startsWith(r.n + ':'), see = () => { S.dlg = { k: 'wire', n: r.n }; draw() }
  return h('div', { key: 'w' + r.n, class: 'lk' }, h('div', { class: 'lnm' }, tile(wireLogo(r)), h('div', null, h('button', { type: 'button', class: 'lkn', onclick: see }, wireName(r)), h('small', { class: s.bad ? 'bad' : '' }, s.x))),
    s.bad ? btn(T('查看'), see) : s.login?.length ? btn(T('登录'), () => wireLogin(s.login.map((a) => [a, r.n]))) : h('span'),
    FREE.map((a) => {
      const x = r[a], no = !S.agents[a]?.found || busy || (x ? a === 'codex' && !x.own : !r.copy), on = S.wireOn === `${r.n}:${a}` ? !(x && x.st !== 'off') : !!x && x.st !== 'off'
      const b = flip(T`${WHO[a]} 使用 ${wireName(r)}`, on, (v) => { S.wireOn = `${r.n}:${a}`; S.wireBad = null; post({ c: 'wire', do: 'turn', n: r.n, a, on: v }); draw() }); if (no) b.props.disabled = true
      return h('span', { class: 'tw2' }, h('em', null, WHO[a]), b)
    }))
}
const addWire = () => { S.dlg = { k: 'wadd', x: '', to: FREE.filter((a) => S.agents[a]?.found) }; draw(); focus('wx') }
function wirePage() {
  const w = S.wires ?? {}, l = w.l, bad = [S.wireBad && C(S.wireBad), w.lost?.length ? T`无法读取 ${w.lost.map((a) => WHO[a]).join(T('、'))} 的连接器` : null].filter(Boolean)
  return [pgHead(T('连接器'), T('让 Agent 使用其他软件和服务'), {}, w.busy && l ? spin(T('正在读取')) : null, l?.length ? btn(T('添加连接器'), addWire) : null), bad.length ? h('p', { class: 'ero', role: 'alert' }, bad.join(T('。'))) : null,
    !l ? h('p', { class: 'nil' }, spin(T('正在读取')), T('正在读取')) : !l.length ? vacant(ic('link1', 22), T('还没有连接器'), [T('例如 GitHub、Notion 或数据库。'), T('添加一次，Claude Code 和 Codex 都可以使用。')], btn(T('添加连接器'), addWire, 'pr'))
      : [h('div', { class: 'lkh' }, h('span'), h('span'), FREE.map((a) => h('span', { title: WHO[a] }, logo(a, 16)))), h('div', { class: 'gc' }, l.map(wireRow)), h('p', { class: 'fo0' }, T('在这里添加或移除连接器，也会修改 Claude Code 和 Codex 自己的设置。登录信息由它们保存，Moyyi 不会读取。Claude Code 的开关只在 Moyyi 中有效。仅可查看的对话不使用连接器。'))]]
}
/** 选给谁用：带图标的按钮，能选几个 */
const whoPick = (name, on, no, f) => h('div', { class: 'ef' }, h('span', null, name), h('div', { class: 'chs', role: 'group', 'aria-label': name }, FREE.map((a) => h('button', { type: 'button', 'aria-pressed': String(on(a)), disabled: no(a), onclick: () => f(a) }, logo(a, 16), WHO[a]))))
/** 添加：一个网址或一条命令，名称由后台取 */
function wireAdd(box, d) {
  const set = (o) => { Object.assign(d, o, { bad: null }); draw() }, can = d.x.trim() && d.to.length && !d.busy
  return box(T('添加连接器'), () => { if (!can) return; d.busy = true; d.bad = null; post({ c: 'wire', do: 'add', x: d.x.trim(), to: d.to }); draw() },
    h('div', { class: 'ef' }, h('label', { for: 'wx' }, h('span', null, T('网址或命令'))), h('input', { id: 'wx', autocomplete: 'off', spellcheck: 'false', value: d.x, placeholder: 'https://example.com/mcp', 'aria-invalid': d.bad ? 'true' : undefined, oninput: (e) => set({ x: e.target.value }) }), d.bad ? h('p', { class: 'ero', role: 'alert' }, C(d.bad)) : null),
    whoPick(T('用于'), (a) => d.to.includes(a), (a) => !S.agents[a]?.found, (a) => set({ to: d.to.includes(a) ? d.to.filter((x) => x !== a) : [...d.to, a] })),
    h('p', { class: 'xk' }, ic('info', 16), h('span', null, T('连接器能看到 Agent 发给它的内容，请只添加你信任的。'))), h('button', { class: 'bt pr bz', disabled: !can }, d.busy ? h('i', { class: 'sp' }) : null, d.busy ? T('正在添加') : T('添加')))
}
/** 一个连接器的详情，和移除 */
function wireInfo(box, d, shut) {
  const r = S.wires?.l?.find((x) => x.n === d.n); if (!r) return null
  const has = FREE.filter((a) => r[a]), own = has.filter((a) => r[a].own), x = r[has[0]], ST = { ok: (y) => T`已连接，${y.tools} 个工具`, login: () => T('需要登录'), off: () => T('已关闭'), bad: (y) => wireWhy(y) }
  return box(wireName(r), () => { if (!d.sure) { d.sure = true; return draw() } shut(); S.wireBad = null; S.wires = { ...S.wires, busy: true }; post({ c: 'wire', do: 'drop', n: r.n }); draw() },
    h('dl', { class: 'kv lkd' }, x.at ? [h('dt', null, x.kind === 'url' ? T('地址') : T('命令')), h('dd', null, x.at)] : null, has.map((a) => [h('dt', null, WHO[a]), h('dd', null, cap(ST[r[a].st](r[a])), r[a].st === 'bad' && r[a].why ? h('pre', null, r[a].why) : null)])),
    d.sure ? h('p', null, T`将从 ${own.map((a) => WHO[a]).join(T('和 '))} 的设置中移除。`) : null,
    h('div', { class: 'bs' }, own.length ? h('button', { class: 'bt ' + (d.sure ? 'dg3' : 'dg2') }, d.sure ? T('确认移除') : T('移除')) : h('span', { class: 'sz' }, T('由插件或账号提供，请在 Agent 中移除'))))
}
/** 后台回话了 */
function wired(m) {
  if (m.e === 'links') { S.wires = { l: m.l ?? S.wires?.l, lost: m.lost, busy: m.busy }; if (!m.busy) S.wireOn = null; return }
  if (m.do !== 'add') { S.wireBad = m.bad ?? null; S.wireOn = null; return }
  const d = S.dlg?.k === 'wadd' && S.dlg; if (m.bad) { if (d) Object.assign(d, { bad: m.bad, busy: false }); else S.wireBad = m.bad; return }
  if (d) S.dlg = null; const r = S.wires?.l?.find((x) => x.n === m.n), l = r ? FREE.filter((a) => r[a]?.st === 'login').map((a) => [a, r.n]) : []; if (d && l.length) wireLogin(l)
}
