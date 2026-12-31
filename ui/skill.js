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
const agentPics = (l) => { const t = l.map((a) => WHO[a]).join(T('、')); return h('i', { class: 'who', role: 'img', 'aria-label': t, title: t }, l.map((a) => logo(a, 16))) }
const skillAt = () => { const l = S.sk?.l ?? []; return l.find((x) => skillKey(x) === S.skl) ?? (narrow() ? undefined : l.find((x) => !x.ws) ?? l[0]) }
function skillView() {
  const all = S.sk?.l ?? [], q = (S.skq ?? '').trim().toLowerCase(), l = all.length < LOTS || !q ? all : all.filter((r) => `${r.n}\n${r.x}`.toLowerCase().includes(q)), r = skillAt(), thin = narrow(), lost = S.sk?.lost ?? [], helper = ready(S.set.to) ? S.set.to : FREE.find(ready), again = btn(T('重试'), () => { askSkills(); draw() }, '', { disabled: !!S.skb })
  const row = (x) => { const ok = usable(x), bad = FREE.some((a) => x.by[a]?.bad); return oneOf(skillKey(x), x === r, 't' + (ok.length || bad ? '' : ' of'), () => { S.skl = skillKey(x); draw() }, h('span', { title: x.n }, x.n), bad ? dot(T('无法读取'), 'r') : ok.length ? agentPics(ok) : h('small', null, T('已停用'))) }
  const part = (t, k) => k.length ? [h('h2', { key: 'h' + t }, t), k.map(row)] : null, none = S.sk && !all.length && vacant(ic('book', 22), lost.length ? T('无法读取技能') : T('还没有技能'), lost.length ? T`无法读取 ${lost.map((a) => WHO[a]).join(T('、'))} 的技能。` : [T('技能是写好的做法和要求，Agent 会在需要时使用。'), T('放在 ~/.claude/skills 或 ~/.codex/skills 中的技能会显示在这里。')], lost.length ? again : helper ? btn(T`让 ${WHO[helper]} 编写`, () => writeSkill(helper)) : null)
  return [thin && r ? null : lists(T('技能'), [pgHead(T('插件')), kinds(), all.length < LOTS ? null : sift('xq', T('搜索技能'), S.skq, (v) => { S.skq = v })],
    part(T('所有工作区'), l.filter((x) => !x.ws)), [...new Set(l.map((x) => x.ws).filter(Boolean))].map((w) => part(T`仅“${nm(w)}”`, l.filter((x) => x.ws === w))),
    !S.sk ? h('p', { key: 'wait', class: 'nil', role: 'status' }, h('i', { class: 'sp' }), T('正在读取')) : all.length && !l.length ? h('p', { key: 'none', class: 'nil' }, T('没有匹配的技能')) : null, all.length && lost.length ? h('p', { key: 'lost', class: 'nil' }, T`无法读取 ${lost.map((a) => WHO[a]).join(T('、'))} 的技能。`, h('button', { type: 'button', class: 'tb1', disabled: !!S.skb, onclick: () => { askSkills(); draw() } }, T('重试'))) : null, thin ? none : null),
    r ? sheet('sk:' + skillKey(r), skillInfo(r)) : thin ? null : sheet('sk:', none || null)]
}
/** 还没有技能时，把要写的事放进输入框，内容和发不发由你 */
function writeSkill(a) { fresh(); S.pin.new = [a]; S.draft.new = T('编写一个技能，用于：'); draw() }
const folderOf = (p) => p.split('/').slice(0, -1).join('/'), shortOf = (r, p) => r.ws && p.startsWith(r.ws + '/') ? folderOf(p).slice(r.ws.length + 1) : tilde(folderOf(p))
function skillInfo(r) {
  const ok = usable(r), bad = FREE.filter((a) => r.by[a]?.bad), has = FREE.filter((a) => r.by[a]), helper = ready(S.set.to) ? S.set.to : FREE.find(ready), why = bad.map((a) => ok.length ? T`${WHO[a]} 无法读取：${C(r.by[a].bad)}` : T`无法读取：${C(r.by[a].bad)}`).join(T('。'))
  const at = (a) => { const { path: p, off } = r.by[a]; return h('div', { class: 'rw' }, logo(a, 18), h('div', null, WHO[a], h('small', { class: off ? '' : 'mo1', title: p }, off ? T('已停用') : p ? shortOf(r, p) : '')), p ? icb('folder', T('在访达中显示'), () => post({ c: 'show', path: p })) : null) }
  return [pgHead(r.n, why || (r.ws ? T`仅用于“${nm(r.ws)}”` : T('适用于所有工作区')), { i: ic('book', 22), g: 1, k: why ? 'bad' : undefined }, bad.length && helper ? btn(T`让 ${WHO[helper]} 修复`, () => mendSkill(r, bad[0], helper)) : null, ok.length ? btn(T('在新对话中使用'), () => useSkill(r), 'pr') : null),
    r.x ? h('p', { class: 'des' }, r.x) : null, h('h2', null, ok.length ? T('可用于') : T('位置')), h('div', { class: 'gc' }, has.map(at)), r.two ? h('p', { class: 'fo0' }, T('两份内容不同，Claude Code 和 Codex 各用自己的那一份。')) : null]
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
