'use strict'
/* 模型和强度：选 Agent 的菜单里、设置里用的是同一份。有哪些可选由 Agent 自己说，Moyyi 不写死 */
const EFFORT = tt(() => ({ minimal: T('极低'), low: T('低'), medium: T('中'), high: T('高'), xhigh: T('很高'), max: T('最高'), ultra: T('超高') }))
const effortName = (e) => EFFORT[e] ?? e
/** 这段对话里选的，新对话就看默认的 */
const modOf = (a, c) => ({ m: '', e: '', ...(c?.mod ?? S.set.mod)?.[a] })
const modName = (x) => nice(x.id) || x.t
/** 现在用的是哪个，一句话。没选过的，用过才知道是哪个 */
function modLabel(a, c) {
  const { m, e } = modOf(a, c), l = S.agents[a]?.mods, x = l?.find((y) => m ? y.v === m : y.v === '' || y.def), n = m ? x ? modName(x) : m : nice(S.model.get(c?.id)?.[a]) || (x ? modName(x) : '')
  return [n || T('默认'), e && (!x || x.e.includes(e)) ? effortName(e) : ''].filter(Boolean).join(T('，'))
}
const askMods = (l) => { for (const a of l) if (FREE.includes(a)) { if (S.noMods) delete S.noMods[a]; post({ c: 'mods', a }) } }
/** 能选的模型，下面是强度。选了马上生效，菜单不收起来，好接着选强度 */
function modList(a, c) {
  const l = S.agents[a]?.mods, now = modOf(a, c), set = (o) => { const at = c ?? S.set, was = at.mod ?? S.set.mod ?? {}; at.mod = { ...was, [a]: { ...was[a], ...o } }; post({ c: 'mod', id: c?.id, a, ...o }); draw() }
  if (!l) return h('p', { class: 'po0 md0' }, S.noMods?.[a] ? [T('无法读取模型列表。'), h('button', { type: 'button', class: 'tb1', onclick: () => { askMods([a]); draw() } }, T('重试'))] : [h('i', { class: 'sp' }), T('正在读取模型列表')])
  const first = l.some((x) => x.v === '') ? l : [{ v: '', id: l.find((x) => x.def)?.id, t: '', e: l.find((x) => x.def)?.e ?? [] }, ...l], x = first.find((y) => y.v === now.m) ?? first[0]
  return [h('div', { role: 'radiogroup', 'aria-label': T('模型') }, first.map((y) => h('button', { key: 'm' + y.v, type: 'button', class: 'mi', role: 'radio', 'aria-checked': String(y === x), onclick: () => set({ m: y.v }), onkeydown: turnRadio }, h('span', null, y.v ? modName(y) : T('默认')), !y.v && y.id ? h('small', null, modName(y)) : null, h('i', { class: 'ks' }, y === x ? ic('check', 16) : null)))),
    x.e.length ? h('div', { class: 'ef0' }, h('h3', null, T('强度')), h('div', { role: 'group', 'aria-label': T('强度') }, ['', ...x.e].map((k) => h('button', { type: 'button', class: 'mc' + (k === now.e || (!k && !x.e.includes(now.e)) ? ' on' : ''), 'aria-pressed': String(k === now.e || (!k && !x.e.includes(now.e))), onclick: () => set({ e: k }) }, k ? effortName(k) : T('默认'))))) : null]
}
/** 选 Agent 菜单里的第二层。几个一起接力时，先选看哪一个 */
function modMenu(c, list) {
  const l = list.filter((a) => FREE.includes(a)), a = l.includes(S.modA) ? S.modA : l[0]
  return [backRow(T('模型和强度')), l.length > 1 ? h('div', { class: 'ef0' }, seg('Agent', l.map((x) => [x, WHO[x]]), a, (k) => { S.modA = k; draw() })) : null, modList(a, c)]
}
const backRow = (t) => h('button', { type: 'button', class: 'mi bk0', 'aria-label': T`返回，${t}`, onclick: () => { S.menu = 'who'; draw() } }, ic('back', 16), h('b', null, t))
const limitMenu = () => [backRow(T('额度用完时')), ...LIMIT.map(([k, t, x]) => h('button', { type: 'button', class: 'mi', onclick: () => { pickSet('limit', k); S.menu = 'who'; draw() } }, h('span', null, t, h('small', null, x)), h('i', { class: 'ks' }, (S.set.limit ?? 'ask') === k ? ic('check', 16) : null)))]
/** 菜单底下的两行，点开是第二层 */
function whoMore(c, list) {
  const l = list.filter((a) => FREE.includes(a)), row = (k, t, x) => h('button', { type: 'button', class: 'mi fr1', onclick: () => { S.menu = k; draw() } }, h('span', null, t), h('b', { title: x }, x), ic('chev', 14))
  return [h('div', { class: 'hr1' }), row('limit', T('额度用完时'), LIMIT.find(([k]) => k === (S.set.limit ?? 'ask'))[1]), l.length ? row('mod', T('模型和强度'), modLabel(l.includes(S.modA) ? S.modA : l[0], c)) : null]
}
/** 设置里的一行，点开是同一份 */
const modRow = (a) => { const k = 'mod:' + a, on = S.menu === k; return h('div', { class: 'pw ms0' }, h('button', { type: 'button', class: 'ob', 'aria-expanded': String(on), 'aria-label': T`${WHO[a]} 的模型和强度`, onclick: () => { S.menu = on ? null : k; if (!on) askMods([a]); draw() } }, modLabel(a), h('i', { class: 'ch' }, ic('down', 14))), on ? h('div', { class: 'po' }, modList(a)) : null) }
