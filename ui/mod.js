'use strict'
/* 选谁来做、用哪个模型、几档强度：输入框的菜单和设置里用的是同一份。有哪些可选由 Agent 自己说，Moyyi 不写死 */
const LOGO = {
  claude: 'm4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z',
  codex: 'M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z',
}
/** Agent 的图标。没有自己图标的用方块 */
const logo = (a, w = 16) => LOGO[a] ? h('svg', { class: 'mbg', width: w, height: w, viewBox: [LOGO[a]].flat()[1] ?? '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d: [LOGO[a]].flat()[0], 'fill-rule': Array.isArray(LOGO[a]) ? 'evenodd' : undefined })) : ic('cube', w)
const EFFORT = tt(() => ({ minimal: T('极低'), low: T('低'), medium: T('中'), high: T('高'), xhigh: T('很高'), max: T('最高'), ultra: T('超高'), persistent: T('持续') }))
const effortName = (e) => EFFORT[e] ?? e
/** 一个模型有哪几档。Agent 没有说默认是哪一档的，第一档是“默认”，不然选过以后就回不去了 */
const levels = (x) => !x?.e?.length ? [] : x.d0 && x.e.includes(x.d0) ? x.e : ['', ...x.e]
/** 这段对话里选的，新对话就看默认的 */
const modOf = (a, c) => ({ m: '', e: '', ...(c?.mod ?? S.set.mod)?.[a] })
/** 每个模型自己的强度，存在设置里。空的是跟着程序的默认 */
const setEff = (v, e) => { const l = { ...S.set.eff }; if (e) l[v] = e; else delete l[v]; S.set.eff = l; post({ c: 'set', eff: l }); draw() }
const setMod = (a, c, o) => { if (!c && 'e' in o) { const x = modNow(a), e = o.e === x.d0 ? '' : o.e; if ((S.set.mod?.[a] ?? {}).e) S.set.mod = { ...S.set.mod, [a]: { ...S.set.mod[a], e: '' } }; return setEff(x.v, e) } if ('m' in o) o = { e: '', ...o }; const at = c ?? S.set, was = at.mod ?? S.set.mod ?? {}; at.mod = { ...was, [a]: { ...was[a], ...o } }; post({ c: 'mod', id: c?.id, a, ...o }); draw() }
const askMods = (l) => { for (const a of l) if (FREE.includes(a) && ready(a)) { if (S.noMods) delete S.noMods[a]; post({ c: 'mods', a }) } }

/** 能选的模型。程序默认的和它指的那一个并成一行，选它就是跟着默认走。名字重了写全 */
function modRows(a) {
  const l = S.agents[a]?.mods, seen = new Set(); if (!l) return null
  const d = l.find((x) => x.v === '') ?? l.find((x) => x.def), twin = d && l.find((x) => x !== d && x.id && x.id === d.id)
  return l.filter((x) => x !== twin).map((x) => { const none = x.v === '' && !nice(x.id); let t = none ? T('默认') : nice(x.id) || x.t; if (seen.has(t)) t = x.t || x.id; seen.add(t); return { v: x === d && twin ? twin.v : x.v, t, e: x.e, d: x.e?.includes(S.set.eff?.[x.v]) ? S.set.eff[x.v] : x.d, d0: x.d, id: x.id, def: x === d, none } })
}
const modNow = (a, c) => { const { m } = modOf(a, c), l = modRows(a); return l?.find((x) => m ? x.v === m : x.def) ?? l?.find((x) => x.def) ?? l?.[0] }
/** 没挑过显示哪些时，每个系列只列最新的一个 */
function newest(l) {
  const top = new Map(), less = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) < (b[i] ?? 0); return false }
  for (const x of l) { const m = /\d+(?:\.\d+)*/.exec(x.t), k = m ? x.t.replace(m[0], '') : x.t, n = m ? m[0].split('.').map(Number) : [], o = top.get(k); if (!o || less(o.n, n)) top.set(k, { n, x }) }
  const keep = new Set([...top.values()].map((o) => o.x)); return l.filter((x) => x.def || keep.has(x))
}
/** 在设置里勾选的 */
const modShown = (a) => { const l = modRows(a) ?? [], k = S.set.show?.[a] ?? [], on = l.filter((x) => k.includes(x.v)); return on.length ? on : newest(l) }
/** 菜单里列哪些：勾选的，加上正在用的 */
const modList = (a, c) => { const on = modShown(a), v = [...on.map((x) => x.v), modNow(a, c)?.v]; return modRows(a).filter((x) => v.includes(x.v)) }
/** 现在用的是哪个、几档。没选过的，用过才知道是哪个 */
function modSaid(a, c) {
  if (PAID.includes(a)) { const { v, x } = svcNow(c); return { t: x?.t?.replace(/^[^:]{1,30}: /, '') || x?.v?.split('/').pop() || v?.n || WHO[a], e: '' } }
  const { m, e } = modOf(a, c), x = modNow(a, c), lv = x?.e ?? [], k = !x ? e : lv.includes(e) ? e : lv.includes(x.d) ? x.d : ''
  return { t: (!m && nice(S.model.get(c?.id)?.[a])) || (x ? x.none ? '' : x.t : nice(m) || m) || WHO[a], e: k ? effortName(k) : '' }
}
/** 模型列表还没读到时说一句 */
const modWait = (a) => h('p', { class: 'mbm' }, S.noMods?.[a] ? [T('无法读取模型列表。'), h('button', { type: 'button', class: 'tb1', onclick: () => { askMods([a]); draw() } }, T('重试'))] : [h('i', { class: 'sp' }), T('正在读取模型列表')])
const modOne = (x, on, f, more) => h('button', { key: 'm' + x.v, type: 'button', class: 'mbo', role: 'radio', 'aria-checked': String(on), onclick: f, onkeydown: turnRadio }, h('span', null, x.t), more)

/** 强度：点一下或拖动，松手停在最近的一档；左右键也能调。停在默认那一档就是跟着默认走，存成空。
    Agent 没有说默认是哪一档的，最左边多一档“默认” */
function effort(a, c) {
  const x = modNow(a, c), lv = levels(x), n = lv.length - 1; if (n < 1) return null
  const k = a + (c?.id ?? ''), def = lv.indexOf((c ? x.d : x.d0) ?? ''), spot = () => { const { e } = modOf(a, c); return lv.indexOf(e && lv.includes(e) ? e : modNow(a, c).d ?? '') }, i = spot(), live = S.pull?.k === k ? S.pull.f : null, f = live ?? (i < 0 ? null : i / n), now = live === null ? i : Math.round(live * n), t = lv[now] ? effortName(lv[now]) : T('默认'), same = !!lv[now] && now === def
  const at = (y) => `calc(12px + (100% - 24px) * ${y})`, find = (e) => { const b = e.currentTarget.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - b.left - 12) / (b.width - 24))) }, to = (y) => { const z = Math.max(0, Math.min(n, y)); setMod(a, c, { e: z === def ? '' : lv[z] }) }
  return {
    name: h('span', { class: 'mbd' }, t, same ? h('small', null, T('默认')) : null),
    bar: h('div', { class: 'mbs' + (live === null ? '' : ' on'), role: 'slider', tabindex: 0, 'aria-label': T('强度'), 'aria-valuemin': 1, 'aria-valuemax': n + 1, 'aria-valuenow': Math.max(0, now) + 1, 'aria-valuetext': same ? t + T('，') + T('默认') : t,
      onpointerdown: (e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); S.pull = { k, f: find(e) }; draw() }, onpointermove: (e) => { if (S.pull?.k === k) { S.pull.f = find(e); draw() } }, onpointerup: () => { if (S.pull?.k !== k) return; const y = Math.round(S.pull.f * n); S.pull = null; to(y) }, onpointercancel: () => { S.pull = null; draw() },
      onkeydown: (e) => { const g = spot(), y = { ArrowLeft: g - 1, ArrowDown: g - 1, ArrowRight: g + 1, ArrowUp: g + 1, Home: 0, End: n }[e.key]; if (y === undefined) return; e.preventDefault(); to(y) } },
    f === null ? null : h('u', { style: `width:calc(${at(f)} + 12px)` }), lv.map((e, y) => h('i', { style: `left:${at(y / n)}`, class: f !== null && y / n <= f ? 'in' : '', title: e ? effortName(e) : T('默认') })), f === null ? null : h('b', { style: `left:${at(f)}` })),
  }
}

/** 换人，或者排接力的顺序。在新对话页换的，下次还用它 */
function pin(n, c) { if (c?.asker) { c.a = n.at(-1); return draw() } S.pin[key()] = n; if (!c && FREE.includes(n[0])) { S.set.to = n[0]; post({ c: 'set', to: n[0] }) } draw() }
/** 剩得最少的那一种额度 */
const least = (a) => { const l = left(a); return l?.find((x) => x.p === Math.min(...l.map((y) => y.p))) }
/** 图标后面写什么：额度，或者为什么不能用 */
function spentOf(a) { const out = S.agents[a]?.out > Date.now() / 1000, q = !out && least(a), s = state(a); return q ? { p: q.p, t: `${q.p}%`, x: T`剩余 ${q.p}%，${clock(q.at)} 恢复` } : { t: s === T('会员') ? '' : s, x: s } }

/** 菜单左边的一格。会员的各占一格；按量计费的，认得的服务各占一格，认不得的合成一格 */
const payTabs = () => { const l = payable(), odd = l.filter((s) => !s.host && !known(s.url)); return [...l.filter((s) => !odd.includes(s)).map((s) => ['s:' + s.id, [s]]), ...(odd.length ? [[odd.length > 1 ? 's:*' : 's:' + odd[0].id, odd]] : [])] }
const tabOf = (a, c) => { const v = PAID.includes(a) && svcNow(c).v; return v ? payTabs().find(([, l]) => l.some((s) => s.id === v.id))?.[0] ?? '' : a }
/** 图标：会员的用自己的，按量计费的用服务的 */
const logoOf = (a, c, w = 16) => PAID.includes(a) ? svcLogo(svcNow(c).v, w) : logo(a, w)

/** 输入框里的按钮：哪一家、哪个模型、几档，最右边是上下文用量。运行中只能看用量 */
function whoMenu(c, list) {
  const a = list[0], x = ctxOf(c, a), p = x && part1(x.n, x.max), run = !!c?.run, on = S.menu === 'who' && (!run || !!x) && (S.ask ?? '') === (c?.asker ? c.id : ''), { t, e } = modSaid(a, c), n = whoIs(a, c)
  const say = [list.map((y) => whoIs(y, c)).join(' → '), t !== n && t, e && T`强度${e}`, x && (x.max ? T`上下文已用 ${p}%` : T`上下文已用 ${kilo(x.n)}`), list.length > 1 && !run && T('按此顺序接力'), run && T('本轮结束后可更改')].filter(Boolean).join(T('，'))
  const show = () => { S.menu = on ? null : 'who'; S.ask = c?.asker ? c.id : ''; S.see = run ? 'ctx' : tabOf(a, c); if (!on && !run) askMods(FREE); draw(); if (!on) requestAnimationFrame(() => document.querySelectorAll('.mbp .fad [aria-selected=true],.mbp .fad [aria-checked=true]').forEach((y) => y.scrollIntoView({ block: 'nearest' }))) }
  return h('div', { class: 'pw mbw' }, h('button', { type: 'button', class: 'ob mbt', 'aria-haspopup': 'dialog', 'aria-expanded': String(on), 'aria-label': T`选择模型：${say}`, title: say, disabled: run && !x, onclick: show },
    logoOf(a, c), h('span', { class: 'mbn' }, t), e ? h('small', null, e) : null, p >= 80 ? h('small', { class: 'lo' }, `${p}%`) : null, x ? dial(p) : h('i', { class: 'ch' }, ic('down', 14))),
    S.menu === 'at' ? h('div', { key: 'at', class: 'po' }, names(list).map((y) => h('button', { type: 'button', class: 'mi', onclick: () => mention(y) }, logo(y), h('span', null, WHO[y]), h('small', null, state(y))))) : on ? whoPop(c, list, x) : null)
}
/** 左边一列分从哪里来，最下面是上下文用量；右边是它的模型和强度。点图标只是看，点了模型才换过去。图标多了，这一列自己滚动 */
function whoPop(c, list, x) {
  const pay = c?.asker ? [] : payTabs(), run = !!c?.run, own = tabOf(list[0], c), all = [...FREE, ...pay.map(([k]) => k)], v = x && (run || S.see === 'ctx') ? 'ctx' : all.includes(S.see) ? S.see : all.includes(own) ? own : all[0], p = x && part1(x.n, x.max), go = (k) => () => { S.see = k; draw() }
  const tab = (k, i, t, x, cls, more) => h('button', { key: k, type: 'button', role: 'tab', class: cls, 'aria-selected': String(v === k), 'aria-label': t, title: run ? T('本轮结束后可更改') : [t, x].filter(Boolean).join(T('，')), disabled: run, onclick: go(k) }, i, more)
  const use = x && (x.max ? T`上下文用量 ${p}%` : T`上下文用量 ${kilo(x.n)}`)
  return h('div', { key: 'who', class: 'mbp', role: 'dialog', 'aria-label': T('选择模型') }, h('div', { class: 'mbl' }, h('div', { key: 'tabs', class: 'fad' }, h('div', { role: 'tablist', 'aria-orientation': 'vertical', 'aria-label': T('模型来源') },
    FREE.map((a) => { const q = spentOf(a); return tab(a, logo(a, 20), WHO[a], q.x, q.p === undefined ? 'nq' : q.p < 20 ? 'lo' : '', q.p === undefined ? null : h('u', null, h('i', { style: `width:${Math.min(100, q.p)}%` }))) }),
    pay.map(([k, l]) => tab(k, svcLogo(l[0], 20), l.length > 1 ? T('其他服务') : l[0].n, T('按量计费'), 'nq')))),
    x ? h('button', { key: 'ctx', type: 'button', class: 'nq cxb', 'aria-pressed': String(v === 'ctx'), 'aria-label': use, title: use, onclick: go('ctx') }, dial(p, 18)) : null),
    v === 'ctx' ? ctxSide(c, list[0], x, p) : v.startsWith('s:') ? paySide(c, list, v, pay.find(([k]) => k === v)[1]) : whoSide(c, list, v))
}
const gearOf = (k) => h('button', { type: 'button', class: 'mbi', 'aria-label': T('管理模型'), title: T('管理模型'), onclick: () => settings('model', k) }, ic('gear', 16))
/** 按量计费的这一格：服务的名字和它的模型。合在一起的几个服务，用名字分开 */
function paySide(c, list, k, l) {
  const at = list.indexOf('harness'), now = svcNow(c), many = l.length > 1, t = many ? T('其他服务') : l[0].n, use = (s, x) => () => { setMod('harness', c, { s: s.id, m: x.v }); if (at < 0) pin(['harness'], c) }, bad = !many && l[0].bad && BAD1[l[0].bad]
  return h('div', { key: k, class: 'mbr l', role: 'tabpanel', 'aria-label': t }, h('div', { class: 'mbh' }, h('span', { title: t }, t), h('small', { class: bad ? 'lo' : '' }, bad ? bad[0] : T('按量计费')), h('i'), gearOf('s:' + (l.find((s) => s.id === now.v?.id) ?? l[0]).id)),
    h('div', { key: 'l', class: 'fad' }, h('div', { role: 'radiogroup', 'aria-label': T('模型') }, l.map((s) => [many ? h('h4', { key: 'h' + s.id }, s.n) : null, svcShown(s).map((x) => modOne({ v: s.id + ' ' + x.v, t: x.t || x.v || T('默认') }, at >= 0 && now.v?.id === s.id && now.x?.v === x.v, use(s, x)))]))))
}
function whoSide(c, list, a) {
  const i = list.indexOf(a), q = spentOf(a), g = S.agents[a], ok = ready(a), l = modRows(a), now = modNow(a, c), ef = ok && effort(a, c), use = (m) => () => { setMod(a, c, { m }); if (i < 0) pin([a], c) }, to = (t, k) => h('button', { type: 'button', class: 'bt', onclick: () => post({ c: k, a }) }, t)
  const say = (t, more) => h('p', { class: 'mbm' }, t, more), any = { v: '', t: T('默认') }
  return h('div', { key: a, class: 'mbr', role: 'tabpanel', 'aria-label': WHO[a] }, h('div', { class: 'mbh' }, h('span', null, WHO[a]), ok && q.t ? h('small', { class: q.p < 20 ? 'lo' : '', title: q.x }, q.t) : null, h('i'),
    ok && !c?.asker && (i < 0 || list.length > 1) ? h('button', { type: 'button', class: 'mbi' + (i < 0 ? '' : ' on'), 'aria-label': i < 0 ? T`${WHO[a]}，加入接力` : T`${WHO[a]}，第 ${i + 1} 个，移出接力`, title: i < 0 ? T('加入接力') : T('移出接力'), onclick: () => pin(i < 0 ? [...list, a] : list.filter((y) => y !== a), c) }, ic(i < 0 ? 'plus' : 'check', 16)) : null, gearOf(a)),
  !g ? say([h('i', { class: 'sp' }), T('正在检测')]) : !g.found ? say(T('未安装'), to(T('安装'), 'install'))
    : !ok ? say(g.login === false ? T('未登录') : T('当前为按量计费的密钥，不可用'), to(T('登录'), 'login'))
      : h('div', { key: 'l', class: 'fad' }, h('div', { role: 'radiogroup', 'aria-label': T('模型') }, l ? modList(a, c).map((x) => modOne(x, i >= 0 && x.v === now.v, use(x.def ? '' : x.v))) : [modOne(any, i >= 0, use('')), modWait(a)])),
  ef ? h('div', { class: 'mbe' }, h('div', null, h('span', null, T('强度')), ef.name), ef.bar) : null)
}
