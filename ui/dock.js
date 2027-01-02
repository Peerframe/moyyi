'use strict'
/* 输入框上方固定一处：要你点头、选一项、额度用完、接力做到第几步。下面还有做完后的结果卡片 */
const TAG = { net: 'net', out: 'out', del: 'bin', root: 'admin' }
/** 这条命令会做什么：连网、删除…… */
const riskTags = (r) => r ? h('div', { class: 'tgs' }, r.l.map(([k, t]) => h('span', { class: 'tg' + (k === 'net' ? '' : ' r') }, ic(TAG[k], 14), C(t)))) : null

const items = (c) => S.items.get(c?.id) ?? []
/** 最近这件事里做过的几段 */
const turns = (c, job) => { const l = items(c), is = (x) => x.k === 'ag' && x.job === job; return (job ? l.slice(l.findIndex(is), l.findLastIndex(is) + 1) : l.slice(l.findLastIndex((x) => x.k === 'me') + 1)).filter((x) => x.k === 'ag' || x.k === 'ho') }
const spent = (l) => l.reduce((n, z) => n + (z.ms ?? 0) + (z.live && z.since ? Date.now() - z.since : 0), 0)
const dockBox = (cls, ...k) => h('section', { key: 'dock', class: 'dock' + cls }, k)

function dock(c) {
  const z = items(c).at(-1); if (!z) return null
  if (z.asks?.length) return z.asks[0].qs ? pickDock(c, z.asks[0]) : askDock(c, z)
  const t = c.tree && !c.run && !(z.err && !z.err.gone) && treeDock(c); if (t) return t
  if (z.k === 'end' && z.plug && !z.ok) return endDock(c, z)
  if (z.k === 'ag' && z.err && !z.err.gone) return trouble(c, z)
  return c.run ? stepDock(c) : null
}

/** 命令里危险的那几个词标出来 */
function hot(code, words) {
  const out = []; let rest = code; const l = [...(words ?? [])].sort((a, b) => b.length - a.length)
  while (l.length && rest) { let at = -1, w; for (const x of l) { const i = rest.indexOf(x); if (i >= 0 && (at < 0 || i < at)) { at = i; w = x } } if (at < 0) break; out.push(rest.slice(0, at), h('u', null, w)); rest = rest.slice(at + w.length) }
  return [...out, rest]
}
function askDock(c, z) {
  const a = z.asks[0], own = a.id.startsWith('plug'), say = (m) => () => post({ c: 'answer', id: c.id, ask: a.id, ...m }); if (a.sign) return signDock(c, a, say)
  return dockBox(' w nt', h('div', { class: 'dq' }, h('h2', null, a.link ? tile(wireLogo(wireOf(a.link))) : null, C(a.t), z.asks.length > 1 ? h('small', null, `1 / ${z.asks.length}`) : null), a.why ? h('p', null, C(a.why)) : null, a.note ? h('p', null, own ? C(a.note) : T`${by(z)} 的说明：${a.note}`) : null,
    a.f?.length ? wireForm(a.f) : null, riskTags(a.risk), a.f?.length ? null : h('pre', { tabindex: 0 }, hot(a.risk ? a.code : a.code.split('\n').map((x) => C(x)).join('\n'), a.risk?.hot)),
    h('div', { class: 'bs' }, a.may ? h('button', { class: 'bt q', onclick: say({ ok: true, all: true }) }, a.link ? T`本次对话始终允许${a.may.map(mayOf).join(T('、'))}` : T`本次对话始终允许 ${a.may.join(T('、'))}`) : null, h('i', { class: 'gap' }), h('button', { class: 'bt', onclick: say({ ok: false }) }, T('拒绝')), h('button', { class: 'bt pr', onclick: say({ ok: true }) }, T('允许一次')))))
}
/** Agent 给了几个选项让你选。一次一题，输入框里直接打字也算回答 */
const picking = (c) => { const a = items(c).at(-1)?.asks?.[0]; if (!a?.qs) return; if (S.pk?.id !== a.id) S.pk = { id: a.id, i: 0, a: a.qs.map(() => []) }; return { a, k: S.pk, q: a.qs[S.pk.i] } }
/** 这一题定了，到下一题；最后一题就一起送过去。l 是空的就是跳过 */
function picked1(c, l, p = picking(c)) { const { a, k } = p; if (k.sent) return; k.a[k.i] = l; k.go = 0; if (k.i < a.qs.length - 1) k.i++; else { k.sent = 1; post({ c: 'answer', id: c.id, ask: a.id, ok: true, picks: k.a }) } draw(); if (chat()?.id === c.id) focus() }
function choose(c, t) { const { q, k } = picking(c), l = k.a[k.i]; if (k.go || k.sent) return; k.a[k.i] = !q.many ? [t] : l.includes(t) ? l.filter((x) => x !== t) : [...l, t]; draw() }
/** 单选、选项没有预览的，点一下就是答案，不用再按“提交” */
const quick = (q) => !q.many && !q.l.some((o) => o.v)
/** 点了答案：先显示选中，再往下走 */
function tap(c, t) { const p = picking(c), { k } = p, n = k.go = Date.now(); k.a[k.i] = [t]; draw(); setTimeout(() => { if (k.go === n && items(c).at(-1)?.asks?.[0]?.id === k.id) picked1(c, [t], p) }, 180) }
/** 记下点在哪里。紧接着在同一处的第二下不算，刚换上来的选项也先不能点，免得连点落到下一题或者底下的东西上。按点下去的时刻算，界面卡住时也不会漏 */
const mark1 = (e) => { S.hot = { at: e.timeStamp, x: e.clientX, y: e.clientY } }
addEventListener('click', (e) => { const p = S.hot; if (p && e.timeStamp - p.at < 500 && (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 8 || e.target.closest?.('.op1'))) { e.stopPropagation(); e.preventDefault() } }, true)
/** 键盘：方向键、数字键、空格只换选中的那一项，回车才算数 */
const pickKeys = (c) => (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === 'Enter') { if (e.repeat) e.preventDefault(); return }
  const l = [...e.currentTarget.parentNode.children], i = l.indexOf(e.currentTarget), n = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, ' ': 0 }[e.key], to = n === undefined ? /^[1-9]$/.test(e.key) ? e.key - 1 : -1 : (i + n + l.length) % l.length
  if (l[to]) { e.preventDefault(); l[to].focus(); choose(c, picking(c).q.l[to].t) }
}
const BEST = /\s*[（(](?:recommended|推荐)[)）]\s*$/i, HUE = /\s*#[\da-f]{6}\b/gi, hues = (o) => [...new Set(`${o.t} ${o.x ?? ''} ${o.v ?? ''}`.match(/#[\da-f]{6}\b/gi) ?? [])].slice(0, 5)
function pickDock(c, a) {
  const { k, q } = picking(c), now = k.a[k.i], end = k.i === a.qs.length - 1, see = q.l.find((o) => o.v && now.includes(o.t)), one = quick(q)
  return dockBox(' w nt', h('div', { class: 'dq', key: a.id + k.i }, h('h2', { id: 'pq' }, q.q, a.qs.length > 1 ? h('small', null, `${k.i + 1} / ${a.qs.length}`) : null),
    q.l.length ? h('div', { class: 'op1', role: q.many ? 'group' : 'radiogroup', 'aria-labelledby': 'pq' }, q.l.map((o, i) => { const on = now.includes(o.t), hs = hues(o); return h('button', { type: 'button', role: q.many ? 'checkbox' : 'radio', 'aria-checked': String(on), title: hs.length ? hs.join(' ') : undefined, onclick: one ? (e) => { mark1(e); tap(c, o.t) } : () => choose(c, o.t), onkeydown: q.many ? undefined : one ? pickKeys(c) : turnRadio }, h('kbd', { 'aria-hidden': 'true' }, i + 1), h('span', null, h('b', null, o.t.replace(BEST, ''), BEST.test(o.t) ? h('em', null, T('推荐')) : null), hs.length ? o.x?.replace(HUE, '').trim() : o.x), one ? h('i', { class: 'ent' + (on && !k.go && !k.sent ? ' on' : ''), 'aria-hidden': 'true' }, ic('ret', 16)) : null, hs.length ? h('i', { class: 'sw', 'aria-hidden': 'true' }, hs.map((x) => h('i', { style: `background:${x}` }))) : null) })) : null,
    see ? h('pre', { tabindex: 0 }, see.v) : null,
    h('div', { class: 'bs' }, q.many ? h('small', null, T('可多选')) : null, h('i', { class: 'gap' }), k.i ? h('button', { class: 'bt', onclick: () => { k.i--; k.go = 0; draw(); focus() } }, T('上一题')) : null, h('button', { class: 'bt', disabled: !!k.sent, onclick: (e) => { mark1(e); picked1(c, []) } }, T('跳过')), one ? null : h('button', { class: 'bt pr', disabled: !now.length || !!k.sent, onclick: () => picked1(c, now) }, end ? T('提交') : T('下一题')))))
}
/** 插件通过了测试，等你启用。普通对话做完没有这一栏 */
const endDock = (c, z) => dockBox(' en', h('div', { class: 'dr' }, h('i', { class: 'ck' }, ic('check', 11)), h('b', null, T('插件已通过测试')), h('i', { class: 'gap' }), h('button', { class: 'bt pr', onclick: () => post({ c: 'fine', id: c.id }) }, z.plug === 1 ? T('启用') : T('更新'))))
/** 接力做到第几步、接下来是谁。只有一个 Agent 时，对话里已经写着，不重复 */
function stepDock(c) {
  const l = turns(c), ag = l.filter((x) => x.k === 'ag'), now = ag.at(-1); if (!now?.live || (ag.length < 2 && !(c.team?.length > 1))) return null
  const next = (c.team ?? []).filter((a) => !ag.some((z) => z.a === a)), op = !!S.ex['steps:' + c.id], ask = (z) => { const p = l[l.indexOf(z) - 1]; return p?.k === 'ho' && p.ask ? C(p.ask) : '' }, on = now.parts.findLast((p) => p.on && p.kind !== 'quiet'), tick = (z) => h('time', { 'data-t': z.live && z.since ? z.since - z.ms : undefined }, time(spent([z]))), what = (z) => ask(z) || summary(z) || T('开始处理')
  return dockBox('', h('button', { class: 'dr', 'aria-expanded': String(op), onclick: () => { S.ex['steps:' + c.id] = !op; draw() } }, h('i', { class: 'sp' }), h('b', null, T`第 ${ag.length} 步，${by(now)}`), h('span', { class: 'g' }, on ? doing(on) : T`接下来${next.length ? T`由 ${whoIs(next[0], c)} 处理` : T('可能继续交接')}`), tick(now), h('i', { class: 'cv' + (op ? ' o' : '') }, ic('chev', 14))),
    op ? h('ol', { class: 'sts' }, ag.map((z) => h('li', { key: z.id }, z === now ? h('i', { class: 'sp' }) : h('i', { class: 'ck' }, ic('check', 11)), h('span', { class: 'nm1' }, h('i', { class: 'd d-' + z.a }), by(z)), h('span', { title: what(z) }, what(z)), tick(z))), next.map((a) => h('li', { key: a, class: 'off' }, h('i', { class: 'rg' }), h('span', { class: 'nm1' }, h('i', { class: 'd d-' + a }), whoIs(a, c)), h('span', null, T('等待交接'))))) : null)
}
/** 没做成：额度、登录、文件夹、插件 */
function trouble(c, z) {
  const e = { ...z.err, x: C(z.err.x), more: C(z.err.more) }, at = e.at ? clock(e.at) : '', bt = (t, m, pr) => h('button', { class: 'bt' + (pr ? ' pr' : ''), onclick: () => post({ id: c.id, ...m }) }, t), again = bt(T('重试'), { c: 'again' })
  const card = (t, x, tags, ...b) => dockBox(' w nt', h('div', { class: 'dq' }, h('h2', null, t), x ? h('p', null, x) : null, tags, h('div', { class: 'bs' }, h('i', { class: 'gap' }), b)))
  if (e.kind === 'login') return card(e.x, e.key ? T('Moyyi 仅使用会员额度，避免产生额外费用。请改用会员账号登录。') : T('点击“登录”，在终端中完成后返回这里重试。'), null, again, bt(T('登录'), { c: 'login', a: z.a }, 1))
  if (e.kind === 'ws') return card(e.x, e.more, null, again, h('button', { class: 'bt pr', onclick: () => edit(c.ws) }, T('更换文件夹…')))
  if (e.kind === 'plug') return card(e.x, e.more, null, bt(T('继续修改'), { c: 'plug', do: 'fix', p: c.plug, why: z.err.more }))
  if (e.kind === 'limit') {
    const to = spare(z.a), l = to && left(to); if (e.wait) return dockBox('', h('div', { class: 'dr' }, ic('time', 15), h('span', { class: 'g' }, T`将在 ${at} 自动继续。`), bt(T('取消'), { c: 'later', on: false })))
    return card(e.x, `${e.paid ? T('继续使用会产生额外费用，已暂停。') : ''}${at ? T`额度将在 ${at} 恢复。` : e.more && !e.paid ? e.more + '\n' : ''}${z.parts.length ? T('已完成的改动会保留') : T('对话会保留')}${to ? T('，可以由其他 Agent 继续。') : T('，恢复后可以继续。')}`,
      l ? h('div', { class: 'tgs' }, h('span', { class: 'tg' }, h('i', { class: 'd d-' + to }), T`${WHO[to]} 剩余 ${Math.min(...l.map((x) => x.p))}%`)) : null, at && e.at > Date.now() / 1000 ? bt(T`${at} 自动继续`, { c: 'later', on: true }) : again, to ? bt(T`由 ${WHO[to]} 继续`, { c: 'swap' }, 1) : null)
  }
  if (e.get) return card(e.x, e.more, null, again, bt(T('安装'), { c: 'install', a: z.a }, 1))
  const s = e.bad && svcOf(e.svc), pay = s && known(s.url)?.[5], to = !s ? null : e.bad === 'key' ? [T('更换密钥'), () => { S.dlg = { k: 'svc', id: s.id, w: 'key', key: '' }; draw(); focus('svkey') }] : e.bad === 'pay' && pay ? [T('前往充值'), () => link(pay)] : null
  return card(e.x, e.more, null, e.kind === 'none' ? null : again, to && h('button', { class: 'bt pr', onclick: to[1] }, to[0]))
}

/* 做完以后：上面是样子，点开是预览；下面一行是改了什么，点开是改动，右边是撤销 */
/** 一件事只在最后一段下面列一次。还在做的时候没有 */
const holds = (c, z) => !(c.run && z.job === lastJob(c)) && z === items(c).findLast((x) => x.k === 'ag' && x.job === z.job) && files(z.job).length > 0
/** 两个以内写全名，再多写第一个和一共几个 */
const listed = (l) => l.length > 2 ? T`${base(l[0].p)} 等 ${l.length} 个文件` : l.map((f) => base(f.p)).join(T('、'))
function result(c, z) {
  const p = z.job === lastJob(c) && !c.plug ? previews(c, z.job)[0] : undefined, v = p && look1(c, z.job, p), l = files(z.job).sort((a, b) => (b.p === p) - (a.p === p) || !!a.gone - !!b.gone), n = l.length, gone = l.filter((f) => f.gone).length, sum = (k) => l.reduce((x, f) => x + f[k], 0), one = n === 1 ? l[0] : { add: sum('add'), del: sum('del') }
  return h('section', { key: 'rs', class: 'rs' }, p && (!v || has(v)) ? h('button', { class: 'fg', 'aria-label': T`预览 ${p}`, title: T('查看预览'), onclick: () => { S.vp = p; S.was = false; reveal('view', z.job) } }, v ? stage(v, p) : null) : v?.blank ? h('div', { class: 'chg' }, h('p', null, T`${base(p)} 需要运行脚本，无法在此预览`), opens(c, z.job, p)) : null,
    h('div', { class: 'chg' }, h('button', { class: 'fl', title: l.map((f) => `${f.p}  ${f.gone ? T('已删除') : [f.add ? '+' + f.add : '', f.del ? '−' + f.del : ''].filter(Boolean).join(' ')}`).join('\n'), onclick: () => reveal('diff', z.job) }, h('span', null, n > 2 ? listed(l) + (gone ? T`，删除 ${gone} 个` : '') : l.map((f, i) => [i ? T('、') : null, h('span', { class: f.gone ? 'gn' : '' }, base(f.p))])), stat(one)), undo(c, z)))
}
/** 用默认程序打开 */
const opens = (c, job, p) => h('button', { class: 'ib', 'aria-label': T`打开 ${base(p)}`, title: T('用默认程序打开'), onclick: () => post({ c: 'view', do: 'open', id: c.id, job, p }) }, ic('web', 16))

/* 在等你什么 */
const NEED = tt(() => ({ ask: T('待批准'), pick: T('待选择'), sign: T('待登录'), err: T('已中断') })), needs = (c) => c.plug && c.need === 'err' ? T('待处理') : NEED[c.need] ?? T('待处理')
