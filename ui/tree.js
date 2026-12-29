'use strict'
/* 工作树：新对话时选在哪里做，做完后的合并、冲突、PR，设置里的清理 */
Object.assign(I, { tree: '<circle cx="5" cy="4.300" r="1.800"/><circle cx="5" cy="13.700" r="1.800"/><circle cx="13" cy="6.300" r="1.800"/><path d="M5 6.100v5.800M13 8.100c0 2.700-3 2.400-6.600 4.300"/>', talk: '<path d="M3 4.500h12v8H8l-3 2.500v-2.500H3z"/>' })

/** 新对话在哪里做：当前文件夹，或者新建工作树。S.tree 记的是给哪个工作区选的，换了工作区就不算 */
function treePick() {
  const ws = S.ws; if (!ws || S.miss.includes(ws)) return null
  const open = S.menu === 'tree' || S.menu === 'from', l = S.looks.get(ws); if (!l || (open && l.at && Date.now() - l.at > 1e4)) { S.looks.set(ws, { ...l, at: 0 }); post({ c: 'tree', do: 'look', ws }) }
  const on = S.tree === ws, from = on ? S.from : l?.head, use = (b) => { S.tree = ws; S.from = b }, label = [ic(on ? 'tree' : 'folder', 16), on ? T('新建工作树') : T('当前文件夹'), on && from !== l?.head ? h('small', null, from) : null]
  if (S.menu === 'from' && l?.ok) return menu('from', label, T('运行位置'), l.list.map((b) => [b, b === l.head ? T('当前分支') : '', b === from, () => use(b)]))
  const busy = [...S.chats.values()].find((c) => c.run && c.ws === ws && !c.tree && c.perm !== 'view'), tip = (...x) => h('div', { class: 'tip1' }, ic('warn', 16), h('span', null, x))
  return menu('tree', label, T('运行位置'), [[T('当前文件夹'), T('直接修改工作区里的文件'), !on, () => { S.tree = null }], [T('新建工作树'), C(l?.no) ?? T('在独立的副本中修改，确认后再合并'), on, () => use(from), !l?.ok]], '', false,
    l?.ok ? [h('div', { class: 'hr1' }), h('button', { type: 'button', class: 'mi fr1', onclick: () => { S.menu = 'from'; draw() } }, h('span', null, T('起始分支')), h('b', null, from), ic('chev', 14)), busy ? tip(T`“${busy.t}”正在使用当前文件夹。使用工作树可以避免互相覆盖。`) : null, on && l.dirty ? tip(T`当前文件夹中有 ${l.dirty} 个文件未提交，不会带入工作树。`) : null] : null)
}

/** 做完以后：合并、冲突、PR。都不用时返回空，照平常的显示 */
function treeDock(c, z) {
  const t = c.tree, p = t.pr?.st === 'OPEN' && t.pr, end = z.k === 'end' && !z.ok, who = WHO[items(c).findLast((x) => x.k === 'ag')?.a ?? 'claude'], act = (d) => () => post({ c: 'tree', do: d, id: c.id }), bt = (x, f, pr) => h('button', { class: 'bt' + (pr ? ' pr' : ''), onclick: f }, x)
  const row = (icon, b, g, ...bs) => h('div', { class: 'dr' }, icon, h('b', null, b), h('span', { class: 'g', title: g }, g), bs.some(Boolean) ? h('div', { class: 'bs' }, bs) : null), li = (k, icon, b, x, f) => h('li', { key: k }, icon, f ? h('button', { onclick: f, title: T('在 GitHub 中打开') }, b) : h('b', null, b), h('span', { title: x }, x)), warn = h('i', { class: 'wt1' }, ic('warn', 17)), done = h('i', { class: 'ck' }, ic('check', 11))
  const merge = T`合并到 ${t.from.length > 16 ? t.from.slice(0, 15) + '…' : t.from}`, no = end ? h('button', { class: 'bt', 'aria-expanded': String(S.no === z.id), onclick: () => wrong(z) }, T('需要修改')) : null
  if (t.do) return dockBox('', row(h('i', { class: 'sp' }), C(t.do), ''))
  if (t.clash) return dockBox(' tr2', row(warn, T('无法自动合并'), T`${t.clash.length} 个文件有冲突，尚未合并`, bt(T('暂不合并'), act('stay')), bt(T`由 ${who} 解决`, act('fix'), 1)), h('ul', { class: 'ls1' }, t.clash.map((f) => li(f.p, ic('file', 15), base(f.p), f.by ? T`${t.from} 上的“${f.by}”也修改了此文件` : T`${t.from} 上也修改了此文件`))))
  if (t.bad) return dockBox(' tr2', row(warn, C(t.bad.x), '', bt(T('取消'), act('stay')), t.bad.fix ? bt(T`由 ${who} 修复`, act('fix')) : null, t.bad.do ? bt(T('重试'), act(t.bad.do), 1) : null), h('div', { class: 'wr' }, h('p', { class: 'pre' }, C(t.bad.more))))
  if (p && !t.push && !end) {
    const bad = p.runs?.some((r) => r.ok < 0) || p.notes?.length, l = [...(p.runs ?? []).map((r) => li('r' + r.t, r.ok ? h('i', { class: r.ok > 0 ? 'ok1' : 'no1' }, ic(r.ok > 0 ? 'check' : 'x', 15)) : h('i', { class: 'sp' }), r.t, r.ok > 0 ? T`通过${r.ms ? T`，${time(r.ms)}` : ''}` : r.ok ? T`未通过${r.x ? T`，${r.x}` : ''}` : T('进行中'), r.url && (() => link(r.url)))), ...(p.notes ?? []).map((n, i) => li('n' + i, ic('talk', 15), T('评审意见'), T`${n.p}${n.l ? T` 第 ${n.l} 行` : ''}：${n.x.replace(/\s+/g, ' ')}`))], all = S.ex['pr:' + c.id]
    return dockBox(' tr2', row(ic('tree', 17), `PR #${p.n}`, C(p.x), bt(T('在 GitHub 中打开'), () => link(p.url)), bad ? bt(T`由 ${who} 修复`, act('fix'), 1) : null), l.length ? h('ul', { class: 'ls1' }, all ? l : l.slice(0, 5), !all && l.length > 5 ? h('li', { key: T('更多') }, h('button', { onclick: () => { S.ex['pr:' + c.id] = true; draw() } }, T`还有 ${l.length - 5} 项`)) : null) : null)
  }
  if (!end && !t.n && !(p && t.push)) return null
  return dockBox(' en tr2', row(end ? done : ic('tree', 16), end ? T('已完成，请确认') : t.n ? T`${t.n} 个文件未合并` : T('有新的提交'), p ? T`推送后更新 PR #${p.n}` : T`合并前不影响 ${t.from}`, no, p ? bt(T('推送更新'), act('pr'), 1) : [t.hub ? bt(T('创建 PR'), act('pr')) : null, bt(merge, act('merge'), 1)]), end ? wrongBox(c, z) : null)
}

/** 设置里的清理。没合并的要再点一次 */
function treeRows(r) {
  if (!r?.trees?.length) return null
  return [h('h2', null, T('工作树')), h('p', null, T('已合并的可以直接删除。还有未合并的改动时，删除前会询问。')), h('div', { class: 'gc' }, r.trees.map((t) => {
    const k = 'tree:' + t.dir, sure = S.sure === k, left = t.n !== 0
    return h('div', { key: t.dir, class: 'rw tw1' }, h('div', null, t.t, h('small', { class: sure ? 'no1' : '' }, sure ? T('未合并的改动会一并删除，无法恢复') : T`${nm(t.ws)}，${left ? T`${t.br}，${t.n === undefined ? T('无法确认是否已合并') : T`${t.n} 个文件未合并`}` : T`已合并到 ${t.from}`}`)), h('span', { class: 'sz' }, big1(t.size)), left ? h('button', { class: 'bt', onclick: () => post({ c: 'show', path: t.dir }) }, T('在访达中显示')) : null,
      h('button', { class: 'bt' + (sure ? ' dg2' : ''), disabled: !!t.run, title: t.run ? T('运行中，请先停止') : undefined, onclick: () => { if (left && !sure) { S.sure = k; return draw() } S.sure = false; post({ c: 'tree', do: 'wipe', dir: t.dir, sure }); draw() } }, sure ? T('确认删除') : T('删除')))
  }))]
}
