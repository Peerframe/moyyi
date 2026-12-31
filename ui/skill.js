'use strict'
/* 技能：插件页里的另一半，和输入框里按 / 选的那张单子。内容都在两个 Agent 自己的文件夹里，这里只列出来 */
Object.assign(I, { book: '<path d="M9 5.200C7.600 4.200 5.600 3.800 2.800 3.800v9.700c2.800 0 4.800.4 6.200 1.400 1.400-1 3.400-1.400 6.200-1.400V3.800c-2.800 0-4.800.4-6.200 1.400z"/><path d="M9 5.200v9.700"/>' })
const askSkills = () => { if (!S.skb) { S.skb = true; post({ c: 'skills' }) } }
const skillKey = (r) => `${r.ws ?? ''}\n${r.n}`
/** 真的能用的那几个 Agent */
const usable = (r) => FREE.filter((a) => r.by[a] && !r.by[a].bad && !r.by[a].off)
/** 在这个工作区、交给这个 Agent 时能用哪些。同名的，工作区自己的那份在前 */
function skillsFor(a, ws) { const l = (S.sk?.l ?? []).filter((r) => (!r.ws || r.ws === ws) && usable(r).includes(a)), own = new Set(l.filter((r) => r.ws).map((r) => r.n)); return [...l.filter((r) => r.ws), ...l.filter((r) => !r.ws && !own.has(r.n))] }
const hasSkill = (n, c = chat()) => { const a = crew(c)[0]; return FREE.includes(a) && skillsFor(a, c ? c.ws : S.ws).some((r) => r.n === n) }
/** 已经选好的那个。换成没有它的 Agent 时先不带，换回来还在 */
const skillOn = (c = chat()) => { const n = S.skc[key()]; return n && !c?.run && (!S.sk || hasSkill(n, c)) ? n : undefined }

/* 插件页左上角的切换 */
const kinds = () => seg(T('显示'), [['plug', T('插件')], ['skill', T('技能')]], S.kind, (k) => { S.kind = k; S.pq = S.skq = ''; if (k === 'skill') askSkills(); draw() })
const agentDots = (l) => { const t = l.map((a) => WHO[a]).join(T('、')); return h('i', { class: 'ds', role: 'img', 'aria-label': t, title: t }, l.map((a) => h('i', { class: 'd d-' + a }))) }
function skillView() {
  const all = S.sk?.l ?? [], q = (S.skq ?? '').trim().toLowerCase(), l = all.length < LOTS || !q ? all : all.filter((r) => `${r.n}\n${r.x}`.toLowerCase().includes(q)), r = all.find((x) => skillKey(x) === S.skl), thin = narrow(), lost = S.sk?.lost ?? []
  const row = (x) => { const ok = usable(x), bad = FREE.some((a) => x.by[a]?.bad); return h('button', { key: skillKey(x), class: 'nv' + (x === r ? ' on' : '') + (ok.length || bad ? '' : ' of'), 'aria-current': x === r ? 'page' : undefined, onclick: () => { S.skl = skillKey(x); draw() } }, h('span', { title: x.n }, x.n), bad ? h('em', { class: 'bad' }, T('异常')) : ok.length ? agentDots(ok) : h('small', null, T('已停用'))) }
  const part = (t, k) => k.length ? [h('h2', { key: 'h' + t }, t), k.map(row)] : null, find = (v) => { S.skq = v; draw() }
  return h('div', { key: 'skills', class: 'xp' }, thin && r ? null : h('nav', { key: 'xl', class: 'xl', 'aria-label': T('技能') }, kinds(),
    all.length < LOTS ? null : h('label', { key: 'xs', class: 'xs' }, ic('find', 15), h('input', { id: 'xq', autocomplete: 'off', spellcheck: 'false', 'aria-label': T('搜索技能'), placeholder: T('搜索技能'), value: S.skq ?? '', oninput: (e) => find(e.target.value), onkeydown: (e) => { if (e.key === 'Escape' && S.skq && !e.isComposing) { e.stopPropagation(); find('') } } })),
    part(T('所有工作区'), l.filter((x) => !x.ws)), [...new Set(l.map((x) => x.ws).filter(Boolean))].map((w) => part(T`仅“${nm(w)}”`, l.filter((x) => x.ws === w))),
    !S.sk ? h('p', { key: 'wait', class: 'skw' }, h('i', { class: 'sp' }), T('正在读取')) : all.length ? l.length ? null : h('p', { key: 'none' }, T('没有匹配的技能')) : lost.length ? null : h('p', { key: 'none' }, T('还没有技能')),
    lost.length ? h('p', { key: 'lost' }, T`无法读取 ${lost.map((a) => WHO[a]).join(T('、'))} 的技能。`, h('button', { class: 'tb1', disabled: !!S.skb, onclick: () => { askSkills(); draw() } }, T('重试'))) : null),
  r ? h('div', { key: 'sr' + skillKey(r), class: 'xr' }, h('div', null, thin ? h('button', { class: 'bk1', onclick: () => { S.skl = null; draw() } }, ic('back', 16), T('返回技能列表')) : null, skillInfo(r))) : thin ? null : h('div', { key: 's0', class: 'x0' }, h('div', { class: 'xi' }, ic('book', 24)), h('h2', null, T('技能')), h('p', null, T('写好的做法和要求，Agent 会在需要时使用。在输入框中输入 / 也可以指定。'))))
}
const folderOf = (p) => p.split('/').slice(0, -1).join('/'), shortOf = (r, p) => r.ws && p.startsWith(r.ws + '/') ? folderOf(p).slice(r.ws.length + 1) : tilde(folderOf(p))
function skillInfo(r) {
  const ok = usable(r), bad = FREE.filter((a) => r.by[a]?.bad), has = FREE.filter((a) => r.by[a]), helper = ready(S.set.to) ? S.set.to : FREE.find(ready), why = bad.map((a) => ok.length ? T`${WHO[a]} 无法读取：${C(r.by[a].bad)}` : T`无法读取：${C(r.by[a].bad)}`).join('\n')
  const at = (a) => { const { path: p, off } = r.by[a]; return h('div', { class: 'pth' }, h('i', { class: 'd d-' + a }), h('span', null, WHO[a]), h('code', { title: p }, off ? T('已停用') : p ? shortOf(r, p) : ''), p ? h('button', { type: 'button', class: 'tb1', onclick: () => post({ c: 'show', path: p }) }, T('在访达中显示')) : null) }
  return [h('div', { class: 'xi' }, ic('book', 24)), h('div', { class: 'xh' }, h('h2', null, r.n)), r.x ? h('p', { class: 'xx' }, r.x) : null, why ? h('p', { class: 'xx er' }, why) : null,
    h('div', { class: 'bs' }, ok.length ? h('button', { class: 'bt pr', onclick: () => useSkill(r) }, T('在新对话中使用')) : null, bad.length && helper ? h('button', { class: 'bt', onclick: () => mendSkill(r, bad[0], helper) }, T`让 ${WHO[helper]} 修复`) : null),
    h('section', { class: 'cd1' }, h('h3', null, T('技能信息')), h('dl', null, [[T('适用范围'), r.ws ? T`仅“${nm(r.ws)}”` : T('所有工作区')], [ok.length ? T('可用于') : T('位置'), has.map(at), r.two ? h('div', { class: 'nt1' }, T('两份内容不同，Agent 使用各自的那一份。')) : null]].map(([t, ...x]) => h('div', null, h('dt', null, t), h('dd', null, x)))))]
}
/** 开一个新对话，技能已经选好。现在选的 Agent 没有它，就换成有的那个 */
function useSkill(r) { const l = usable(r); fresh(r.ws); if (!l.includes(crew()[0])) S.pin.new = [l.find(ready) ?? l[0]]; S.skc.new = r.n; draw() }
/** 只把要做的事写进输入框，发不发由你 */
function mendSkill(r, a, helper) { fresh(r.ws); S.pin.new = [helper]; delete S.skc.new; S.draft.new = T`修复技能“${r.n}”：${C(r.by[a].bad)}。文件位置：${tilde(r.by[a].path)}`; draw() }

/* 输入框里按 / */
const SLASH = /^\/([\p{L}\p{N}_.:-]*)$/u
/** 单子上现在有哪些：名字开头对得上的在前，再是名字里有的、说明里有的。还没读到是 undefined */
function slashList(c = chat()) {
  const m = SLASH.exec(S.draft[key()] ?? ''), a = crew(c)[0]; if (!m || c?.run || !FREE.includes(a)) return []; if (!S.sk) return
  const q = m[1].toLowerCase(), rank = (r) => { const n = r.n.toLowerCase(); return n.startsWith(q) ? 0 : n.includes(q) ? 1 : r.x.toLowerCase().includes(q) ? 2 : 3 }
  return skillsFor(a, c ? c.ws : S.ws).map((r) => [rank(r), r]).filter(([k]) => k < 3).sort((x, y) => x[0] - y[0]).map(([, r]) => r)
}
function slashed(v) { if (SLASH.test(v)) { if (S.menu !== 'skill') { S.menu = 'skill'; askSkills() } S.ski = 0 } else if (S.menu === 'skill') S.menu = null }
function takeSkill(r) { S.skc[key()] = r.n; S.draft[key()] = ''; S.menu = null; draw(); focus() }
function skillMenu(c) {
  const l = S.menu === 'skill' ? slashList(c) : []; if (l && !l.length) return null
  return h('div', { class: 'pw cxw' }, h('div', { class: 'po skp', id: 'skp', role: 'listbox', 'aria-label': T('技能') }, !l ? h('p', { class: 'po0 md0' }, h('i', { class: 'sp' }), T('正在读取')) : l.map((r, i) => { const on = i === Math.min(S.ski ?? 0, l.length - 1); return h('button', { key: skillKey(r), type: 'button', class: 'mi' + (on ? ' on' : ''), id: on ? 'sko' : undefined, role: 'option', 'aria-selected': String(on), onclick: () => takeSkill(r) }, ic('book', 16), h('b', null, r.n), h('span', { title: r.x }, r.x)) })))
}
/** 单子开着时的按键。用掉了就返回 true */
function slashKeys(e, c) {
  if (S.menu !== 'skill' || e.isComposing || e.keyCode === 229) return false; const l = slashList(c); if (l && !l.length) return false
  const n = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!n && !(e.key === 'Enter' && !e.shiftKey) && e.key !== 'Tab') return false
  e.preventDefault(); if (!l) return true; const i = Math.min(S.ski ?? 0, l.length - 1); if (!n) return takeSkill(l[i]), true
  S.ski = (i + n + l.length) % l.length; paint(); document.getElementById('sko')?.scrollIntoView({ block: 'nearest' }); return true
}
/** 直接写 /名字 再接着写要求，也算选了它 */
function spelled(q, c) { const m = /^\/(\S+)(?:\s+([\s\S]*))?$/.exec(q); return m && !c?.run && hasSkill(m[1], c) ? { n: m[1], x: (m[2] ?? '').trim() } : undefined }
const skillChip = (n, off) => h('span', { class: 'fc skc', title: T`技能：${n}` }, ic('book', 16), h('span', null, n), off ? h('button', { type: 'button', 'aria-label': T('移除 ') + n, onclick: off }, ic('x', 14)) : null)
