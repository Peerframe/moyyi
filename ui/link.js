'use strict'
/* 设置里的连接器：两家各自接了什么，在这里看、加、开关、移除 */
Object.assign(I, { plugin1: '<path d="M7 2.800v3M11 2.800v3M5 5.800h8v3a4 4 0 0 1-8 0zM9 12.800v2.700"/>' })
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
  return { x: [ok.length ? T`已连接，${Math.max(...ok.map((a) => r[a].tools))} 个工具` : T('已关闭'), from].filter(Boolean).join(T('。')) }
}
function wireRow(r) {
  const s = wireState(r), busy = S.wireOn?.startsWith(r.n + ':')
  return h('div', { key: 'w' + r.n, class: 'lk' }, h('div', null, h('button', { type: 'button', class: 'lkn', onclick: () => { S.dlg = { k: 'wire', n: r.n }; draw() } }, r.n), h('small', { class: s.bad ? 'bad' : '' }, s.x)),
    s.bad ? h('button', { type: 'button', class: 'bt', onclick: () => { S.dlg = { k: 'wire', n: r.n }; draw() } }, T('查看')) : s.login?.length ? h('button', { type: 'button', class: 'bt', onclick: () => wireLogin(s.login.map((a) => [a, r.n])) }, T('登录')) : h('span'),
    FREE.map((a) => {
      const x = r[a], no = !S.agents[a]?.found || busy || (x ? a === 'codex' && !x.own : !r.copy), on = S.wireOn === `${r.n}:${a}` ? !(x && x.st !== 'off') : !!x && x.st !== 'off'
      const b = flip(T`${WHO[a]} 使用 ${r.n}`, on, (v) => { S.wireOn = `${r.n}:${a}`; S.wireBad = null; post({ c: 'wire', do: 'turn', n: r.n, a, on: v }); draw() }); if (no) b.props.disabled = true
      return h('span', { class: 'tw2' }, h('em', null, WHO[a]), b)
    }))
}
function wirePage() {
  const w = S.wires ?? {}, l = w.l, bad = [S.wireBad, w.lost?.length ? T`无法读取 ${w.lost.map((a) => WHO[a]).join(T('、'))} 的连接器` : null].filter(Boolean)
  return [h('h2', { class: 'lkt' }, T('连接器'), w.busy && l ? h('i', { class: 'sp' }) : null, h('button', { type: 'button', class: 'bt', disabled: !l, onclick: () => { S.dlg = { k: 'wadd', n: '', x: '', by: 'url', to: FREE.filter((a) => S.agents[a]?.found) }; draw(); focus('wn') } }, T('添加连接器'))), h('p', null, T('让 Agent 使用其他软件和服务。添加一次，Claude Code 和 Codex 都可以使用。')),
    bad.length ? h('p', { class: 'lkb', role: 'alert' }, bad.join(T('。'))) : null,
    l?.length ? h('div', { class: 'lkh', 'aria-hidden': 'true' }, h('span'), h('span'), FREE.map((a) => h('span', null, WHO[a]))) : null,
    h('div', { class: 'gc' }, !l ? h('div', { class: 'rw' }, h('i', { class: 'sp' }), h('div', null, T('正在读取'))) : l.length ? l.map(wireRow) : line(T('尚未添加连接器'))),
    h('p', { class: 'fo0' }, T('连接器来自两个 Agent 各自的设置，添加和移除会写回去。Claude Code 的开关只在 Moyyi 中生效。登录信息由它们保存，Moyyi 不读取。仅可查看时不使用连接器。'))]
}
/** 添加：名称、网址或命令、给谁用 */
function wireAdd(box, d) {
  const url = d.by === 'url', set = (o) => { Object.assign(d, o, { bad: null }); draw() }, can = d.n.trim() && d.x.trim() && d.to.length && !d.busy
  return box(T('添加连接器'), () => { if (!can) return; d.busy = true; d.bad = null; post({ c: 'wire', do: 'add', n: d.n.trim(), [url ? 'url' : 'cmd']: d.x.trim(), to: d.to }); draw() },
    h('label', null, h('span', null, T('名称')), h('input', { id: 'wn', maxlength: 64, autocomplete: 'off', spellcheck: 'false', value: d.n, placeholder: 'github', oninput: (e) => set({ n: e.target.value }) })),
    h('div', { class: 'ef' }, h('span', null, T('连接方式')), seg(T('连接方式'), [['url', T('网址')], ['cmd', T('本机命令')]], d.by, (by) => set({ by, x: '' }))),
    h('label', null, h('span', null, url ? T('地址') : T('命令')), h('input', { id: 'wx', autocomplete: 'off', spellcheck: 'false', value: d.x, placeholder: url ? 'https://example.com/mcp' : 'npx -y example-mcp', oninput: (e) => set({ x: e.target.value }) })),
    h('div', { class: 'ef' }, h('span', null, T('用于')), h('div', { class: 'ckl' }, FREE.map((a) => h('label', { class: 'ck1' }, h('input', { type: 'checkbox', checked: d.to.includes(a), disabled: !S.agents[a]?.found, onchange: () => set({ to: d.to.includes(a) ? d.to.filter((x) => x !== a) : [...d.to, a] }) }), h('span', null, WHO[a]))))),
    d.bad ? h('p', { class: 'w', role: 'alert' }, C(d.bad)) : null,
    h('p', { class: 'xk' }, ic('info', 16), h('span', null, T('连接器可以读取你发给它的内容。请只添加信任的服务。'))), h('button', { class: 'bt pr', disabled: !can }, d.busy ? T('正在添加') : url ? T('添加并登录') : T('添加')))
}
/** 一个连接器的详情，和移除 */
function wireInfo(box, d, shut) {
  const r = S.wires?.l?.find((x) => x.n === d.n); if (!r) return null
  const has = FREE.filter((a) => r[a]), own = has.filter((a) => r[a].own), x = r[has[0]], ST = { ok: (y) => T`已连接，${y.tools} 个工具`, login: () => T('需要登录'), off: () => T('已关闭'), bad: (y) => wireWhy(y) }
  return box(r.n, () => { if (!d.sure) { d.sure = true; return draw() } shut(); S.wireBad = null; S.wires = { ...S.wires, busy: true }; post({ c: 'wire', do: 'drop', n: r.n }); draw() },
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
