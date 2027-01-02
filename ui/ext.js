'use strict'
/* 插件页：顶栏的标签各列各的，不混在一起。连接器这项功能自己也是一个插件，打开以后才有它的标签。左边是名单，只有图标和名称；右边是点开的那个。
   插件给 Moyyi 加功能；技能教 Agent 怎么做；连接器让 Agent 用到外面的服务。每样添加一次，所有 Agent 都能用 */
const PICK = { skill: 'skl', link: 'wn', plug: 'pl' }, hubOn = () => S.set.link === 'on', extKind = () => S.xtab === 'link' && !hubOn() ? 'plug' : S.xtab ?? 'plug'
/** 自带的“连接器”插件。设置里 link 没有是没装，off 是停用 */
const HUB = tt(() => ({ id: 'hub', t: T('连接器'), x: T('让 Agent 使用 Notion、Linear 等其他服务。启用后，顶栏会出现“连接器”标签。每个服务连接一次，所有 Agent 都能使用。') }))
const hubSet = (v) => { S.set.link = v ? 'on' : 'off'; post({ c: 'set', link: S.set.link }); if (v && !S.wires) wireLook(); draw() }
/** 重新读一遍：在 Moyyi 外面加的技能、改过的登录，不用离开这一页。至少转 400 毫秒，免得一闪而过 */
const extDone = () => { if (!S.xre) return; if (Date.now() - S.xre < 400 || S.skb || S.wires?.busy) return void setTimeout(extDone, 80); S.xre = 0; draw() }
function extAgain() { if (S.xre) return; S.xre = Date.now(); askSkills(); if (hubOn()) wireLook(); draw(); setTimeout(extDone, 420) }
/** 顶栏右边：刷新，和添加现在这个标签里的东西。两个一样大的图标，指到时有名称 */
function extActs() {
  const k = extKind(), a = ready(S.set.to) ? S.set.to : FREE.find(ready), add = k === 'plug' ? [T('添加插件'), () => plugs('+')] : k === 'link' ? [T('添加连接器'), addWire] : a && [T('添加技能'), () => writeSkill(a)], one = (i, t, f, o) => h('button', { type: 'button', class: 'ib', 'aria-label': t, title: t, onclick: f, ...o }, S.xre && i === 'again' ? h('i', { class: 'sp' }) : ic(i))
  return h('div', { key: 'xa', class: 'r xac' }, one('again', S.xre ? T('正在刷新') : T('刷新'), extAgain, { 'aria-busy': S.xre ? 'true' : undefined }), add ? one('plus', ...add) : null)
}
/** 打开这一页。给了 k 就到那个标签，没给就是上次看的；给了 id 就直接看那一个 */
const extClear = () => { if (narrow()) S.skl = S.wn = S.pl = null }
function exts(k, id) { if (k === 'link' && !hubOn()) { k = 'plug'; id = 'hub' } S.v = 'plugs'; if (k) S.xtab = k; if (id) extSet(k, id); else extClear(); S.xq = ''; S.kept0 = null; askSkills(); if (hubOn()) wireLook(); leave() }
const extSet = (k, id) => { if (k === 'link' && S.wno !== id) S.wno = null; S[PICK[k]] = id }, extGo = (k, id) => () => { extSet(k, id); draw() }
const wireMine = () => wireAll().filter((r) => r.on && !r.from), plugMine = () => [...S.plugs.filter((p) => !unfit(p)), ...(S.set.link ? [HUB] : [])], skillList = () => S.sk?.l ?? []
/** 还能连接的服务：Agent 自己带着、但别的 Agent 用不了的，也算 */
const wireMore = () => { const l = Object.keys(WIRE); return wireAll().filter(canJoin).sort((a, b) => (l.indexOf(a.k) + 1 || 99) - (l.indexOf(b.k) + 1 || 99)) }, wireOwn = () => wireAll().filter((r) => r.on && !canJoin(r) && r.from), goodsAll = () => [...(S.set.link ? [] : [HUB]), ...S.plugs.filter(unfit), ...S.goods]
/** 右边显示哪一个。没点过就是名单里的第一个；窄窗口里先看名单 */
function extOn() {
  const k = extKind(), id = k === 'skill' ? skillAt() && S.skl : k === 'link' ? wireBy(S.wn)?.n : plugOn(); if (id) return { k, id }; if (narrow()) return null
  const a = k === 'skill' ? skillList().find((r) => !r.ws) ?? skillList()[0] : k === 'link' ? wireMine()[0] : plugMine()[0]; if (!a) return null
  const to = k === 'skill' ? skillKey(a) : k === 'link' ? a.n : a.id; extSet(k, to); return { k, id: to }
}
/** 窄窗口里从详情回到名单 */
const extBack = () => { S.wno = null; S[PICK[extKind()]] = null; S.menu = null; draw() }
/** 顶栏里的标签，和右侧栏用的是同一种。找东西时三边一起找，后面写着各有几个；别的标签里有事要你处理，后面有点 */
function extTabs() {
  const n = extQ() && { plug: plugHits().flat().length, skill: skillHits().length, link: wireHits().flatMap(([, l]) => l).length }, at = extKind(), need = { plug: sign([...S.chats.values()].filter((c) => c.plug)), link: wireSign() }
  return h('div', { key: 'xt', class: 'tbs xtb', role: 'tablist', 'aria-label': T('插件、技能和连接器') }, [['plug', T('插件')], ['skill', T('技能')], hubOn() && ['link', T('连接器')]].filter(Boolean).map(([k, t]) => h('button', { key: k, type: 'button', role: 'tab', class: k === at ? 'on' : '', 'aria-selected': String(k === at), tabindex: k === at ? 0 : -1, onkeydown: turnRadio, onclick: () => { S.xtab = k; S.menu = null; extClear(); draw() } }, t, n ? h('small', null, n[k]) : k === at ? null : need[k])))
}
const extQ = () => (S.xq ?? '').trim().toLowerCase(), extHit = (...x) => x.join('\n').toLowerCase().includes(extQ())
const plugHits = () => [plugMine(), goodsAll()].map((l) => l.filter((p) => extHit(C(p.t), C(p.x ?? '')))), skillHits = () => skillList().filter((r) => extHit(r.n, r.x)), wireHits = () => [[T('已连接'), wireMine()], [T('可连接'), wireMore()], [T('Agent 自带'), wireOwn()]].map(([t, l]) => [t, l.filter((r) => extHit(r.t, wireIsA(r)))])
/** 上下键换一个，右边跟着换；在搜索框里按下或回车，到第一个 */
function extKeys(e) { const inp = e.target.id === 'xq', n = { ArrowDown: 1, ArrowUp: -1 }[e.key] ?? (inp && e.key === 'Enter' ? 1 : 0); if (!n || e.isComposing || (e.target.tagName === 'INPUT' ? !inp : e.target.className !== 'xin')) return; const l = [...document.querySelectorAll('.lst .xin')], i = l.indexOf(e.target), to = inp ? (n > 0 ? l[0] : null) : l[i + n]; if (!to) { if (i === 0 && n < 0) { e.preventDefault(); document.getElementById('xq')?.focus() } return } e.preventDefault(); to.focus(); if (!narrow() || e.key === 'Enter') to.click() }
/** 名单里的一行：图标、名称，出了问题才多一个点。还没添加的，指到时右边有加号 */
const extRow = (k, id, pic, t, { off, s, add, x } = {}) => { const o = extOn(), on = o?.k === k && o.id === id; return h('div', { key: k + id, class: 'xr' + (on ? ' on' : '') + (off ? ' of' : '') }, h('button', { type: 'button', class: 'xin', 'aria-current': on ? 'page' : undefined, title: x || t, onkeydown: extKeys, onclick: extGo(k, id) }, pic, h('span', null, t), s?.run ? spin(s.n) : s?.k ? dot(s.n, s.k === 'bad' ? 'r' : '') : null), add ? h('button', { type: 'button', class: 'ib', 'aria-label': add[0], title: add[0], onclick: add[1] }, ic('plus', 16)) : null) }
function wireRow(r) { const s = wireState(r), add = canJoin(r); return extRow('link', r.n, wireLogo(r), r.t, { x: wireIsA(r), off: r.off, s: { ...s, n: s.t }, add: add && !s.run ? [T`连接 ${r.t}`, () => { extSet('link', r.n); wireLink(r) }] : null }) }
function plugRow(p) {
  if (p.id === 'hub') return extRow('plug', 'hub', h('i', { class: 'xg' }, ic('link1', 18)), p.t, { x: p.x, off: S.set.link === 'off', add: S.set.link ? null : [T`安装 ${p.t}`, () => { extSet('plug', 'hub'); hubSet(true) }] })
  const id = p.id ?? p.k, pic = h('i', { class: 'xg' }, mark(p))
  if (!p.id || unfit(p)) { const g = p.id ? p.from : p.k, busy = S.take === g || p.st === 'try'; return extRow('plug', id, pic, C(p.t), { x: C(p.x ?? ''), s: busy ? { run: 1, n: T('正在自动测试') } : null, add: busy ? null : [T`安装 ${C(p.t)}`, () => { extSet('plug', id); S.take = g; post({ c: 'plug', do: 'take', k: g }); draw() }] }) }
  const s = how(p); return extRow('plug', id, pic, C(p.t), { x: C(p.x ?? ''), off: !p.on && !s.n, s: s.n ? { ...s, k: s.k ?? 'wait' } : null })
}
const skillRow = (r) => { const bad = FREE.some((a) => r.by[a]?.bad); return extRow('skill', skillKey(r), null, r.n, { x: r.x, off: !usable(r).length && !bad, s: bad ? { k: 'bad', n: T('无法读取') } : null }) }
/** 名单里的一组。fold 是平时收着的 */
const extPart = (t, l, { fold } = {}) => l.length ? h('section', { key: t }, fold ? h('button', { type: 'button', class: 'xh', 'aria-expanded': String(!!S.wall), onclick: () => { S.wall = !S.wall; draw() } }, t, ic('down', 14)) : h('h2', null, t), !fold || S.wall ? l : null) : null
/** 在哪个标签里搜，都是三边一起找 */
const extSift = (t) => h('div', { key: 'xs', class: 'xsr', onkeydown: extKeys }, sift('xq', t, S.xq, (v) => { S.xq = v }))
const extPage = (name, top, l, none, pane) => { const on = extOn(), thin = narrow(); return [thin && on ? null : lists(name, top, l, thin ? none : null), on ? sheet(on.k + ':' + on.id, pane(on.id)) : thin ? null : sheet('no', none)] }
function extView() {
  if (extKind() === 'plug') return plugView()
  const q = extQ(), helper = ready(S.set.to) ? S.set.to : FREE.find(ready), write = helper && [T('添加技能'), () => writeSkill(helper)]
  if (extKind() === 'skill') {
    const l = skillHits(), ws = [...new Set(l.map((r) => r.ws).filter(Boolean))], all = l.filter((r) => !r.ws), lost = S.sk?.lost ?? []
    return extPage(T('技能'), extSift(T('搜索技能')), [skillList().length ? extPart(T('所有工作区'), all.map(skillRow)) : null, ws.map((w) => extPart(nm(w), l.filter((r) => r.ws === w).map(skillRow))), lost.length ? h('p', { key: 'lost', class: 'nil' }, T`无法读取 ${lost.map((a) => WHO[a]).join(T('、'))} 的技能。`) : null, !S.sk ? h('p', { key: 'wait', class: 'nil', role: 'status' }, h('i', { class: 'sp' }), T('正在读取')) : q && !l.length ? h('p', { key: 'none', class: 'nil' }, T('没有匹配的技能')) : null],
      S.sk && !skillList().length ? vacant(ic('book', 22), T('还没有技能'), T('把常用的做法和要求写下来，所有 Agent 都能使用。'), write ? btn(write[0], write[1], 'pr') : null) : null, () => skillInfo(skillAt()))
  }
  const [mine, more, own] = wireHits()
  return extPage(T('连接器'), extSift(T('搜索连接器')), [extPart(mine[0], mine[1].map(wireRow)), extPart(more[0], more[1].map(wireRow)), extPart(own[0], own[1].map(wireRow), { fold: !q && wireBy(S.wn)?.from === undefined }), !S.wires ? h('p', { key: 'wait', class: 'nil', role: 'status' }, h('i', { class: 'sp' }), T('正在读取')) : q && !mine[1].length && !more[1].length && !own[1].length ? h('p', { key: 'none', class: 'nil' }, T('没有匹配的连接器')) : null],
    S.wires && !narrow() ? vacant(ic('link1', 22), T('还没有连接器'), T('连接一次，所有 Agent 都能使用这个服务。')) : null, (n) => wireInfo(wireBy(n)))
}
function plugView() {
  seePlug(); const q = extQ(), [a, b] = plugHits(), make = [T('添加插件'), () => plugs('+')]
  return extPage(T('插件'), extSift(T('搜索插件')), [extPart(T('已安装'), a.map(plugRow)), extPart(T('可安装'), b.map(plugRow)), q && !a.length && !b.length ? h('p', { key: 'none', class: 'nil' }, T('没有匹配的插件')) : null],
    narrow() ? null : vacant(ic('ext', 22), T('还没有插件'), T('插件给 Moyyi 加功能，例如推送代码之前先向你确认。'), btn(make[0], make[1], 'pr')), plugInfo)
}
/** “连接器”这个插件自己的详情 */
function hubInfo() {
  const v = S.set.link, n = wireMine().length
  return [pgHead(HUB.t, !v ? T('内置插件，未安装') : v === 'on' ? T('内置插件') : T('已停用'), { i: ic('link1', 22), g: 1 }, v ? flip(T`启用 ${HUB.t}`, v === 'on', hubSet) : btn(T('安装'), () => hubSet(true), 'pr')), h('p', { class: 'des' }, HUB.x),
    h('div', { class: 'gc' }, fact(T('运行时机'), WHEN.tools), fact(T('网络访问'), T('允许')), fact(T('登录信息'), T('仅在这台电脑的钥匙串中'))), v && n ? h('p', { class: 'fo0' }, v === 'on' ? T('停用后，已连接的服务和登录信息会保留。') : T`已连接的 ${n} 个服务和登录信息都保留着，启用后可以继续使用。`) : null]
}
const plugInfo = (id) => { if (id === 'hub') return hubInfo(); const p = S.plugs.find((x) => x.id === id); return p ? detail(p) : offer(S.goods.find((x) => x.k === id)) }
/** ⌘K 里也找得到 */
const extFind = (hit) => [skillList().filter((r) => hit(r.n)).map((r) => ({ k: 's:' + skillKey(r), g: T('技能'), i: 'book', t: r.n, s: r.ws ? nm(r.ws) : '', go: () => exts('skill', skillKey(r)) })), (hubOn() ? wireAll() : []).filter((r) => (!r.from || canJoin(r)) && hit(`${r.t} ${wireIsA(r)}`)).map((r) => ({ k: 'w:' + r.n, g: T('连接器'), i: 'link1', t: r.t, s: wireIsA(r), go: () => exts('link', r.n) })), plugMine().filter((p) => p !== HUB && hit(C(p.t))).map((p) => ({ k: 'p:' + p.id, g: T('插件'), i: 'ext', t: C(p.t), s: '', go: () => plugs(p.id) }))].flatMap((l) => l.slice(0, 5))
