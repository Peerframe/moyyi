'use strict'
/* 输入框上方固定一处：要你点头、确认、额度用完、接力做到第几步。下面还有做完后的结果卡片，和新对话页上的待处理 */
Object.assign(I, { net: '<circle cx="9" cy="9" r="6.200"/><path d="M2.800 9h12.400M9 2.800c4 4 4 8.400 0 12.400M9 2.800c-4 4-4 8.400 0 12.400"/>', bin: '<path d="M3.500 5h11M7 5V3.300h4V5M5 5l.6 9.200a1 1 0 0 0 1 .9h4.800a1 1 0 0 0 1-.9L13 5"/>', out: '<path d="M9 11.500V3.500M6 6.300l3-3 3 3M3.500 10.500v3a1.500 1.500 0 0 0 1.500 1.500h8a1.500 1.500 0 0 0 1.500-1.500v-3"/>', web: '<path d="M8 4H5.500A1.500 1.500 0 0 0 4 5.500v7A1.500 1.500 0 0 0 5.500 14h7a1.500 1.500 0 0 0 1.500-1.500V10M10.500 3.500h4v4M14.200 3.800L8.500 9.500"/>', hand: '<path d="M3 6h9.500M9.700 3.200L12.500 6 9.700 8.800M15 12H5.500M8.300 9.200L5.500 12l2.800 2.800"/>' })
const TAG = { net: 'net', out: 'out', del: 'bin', root: 'shield' }

const items = (c) => S.items.get(c?.id) ?? []
/** 最近这件事里做过的几段 */
const turns = (c) => { const l = items(c), i = l.findLastIndex((x) => x.k === 'me'); return l.slice(i + 1).filter((x) => x.k === 'ag' || x.k === 'ho') }
const spent = (l) => l.reduce((n, z) => n + (z.ms ?? 0) + (z.live && z.since ? Date.now() - z.since : 0), 0)
const dockBox = (cls, ...k) => h('section', { key: 'dock', class: 'dock' + cls }, k)

function dock(c) {
  const z = items(c).at(-1); if (!z) return null
  if (z.asks?.length) return z.asks[0].qs ? pickDock(c, z.asks[0]) : askDock(c, z)
  const t = c.tree && !c.run && !(z.err && !z.err.gone) && treeDock(c, z); if (t) return t
  if (z.k === 'end' && !z.ok) return endDock(c, z)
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
  const a = z.asks[0], own = a.id.startsWith('plug'), say = (m) => () => post({ c: 'answer', id: c.id, ask: a.id, ...m })
  return dockBox(' w nt', h('div', { class: 'dq' }, h('h2', null, C(a.t), z.asks.length > 1 ? h('small', null, `1 / ${z.asks.length}`) : null), a.why ? h('p', null, C(a.why)) : null, a.note ? h('p', null, own ? C(a.note) : T`${by(z)} 的说明：${a.note}`) : null,
    a.risk ? h('div', { class: 'tgs' }, a.risk.l.map(([k, t]) => h('span', { class: 'tg' + (k === 'net' ? '' : ' r') }, ic(TAG[k], 14), C(t)))) : null, h('pre', { tabindex: 0 }, hot(a.risk ? a.code : a.code.split('\n').map((x) => C(x)).join('\n'), a.risk?.hot)),
    h('div', { class: 'bs' }, a.may ? h('button', { class: 'bt q', onclick: say({ ok: true, all: true }) }, T`本次对话始终允许 ${a.may.join(T('、'))}`) : null, h('i', { class: 'gap' }), h('button', { class: 'bt', onclick: say({ ok: false }) }, T('拒绝')), h('button', { class: 'bt pr', onclick: say({ ok: true }) }, T('允许一次')))))
}
/** Agent 给了几个选项让你选。一次一题，输入框里直接打字也算回答 */
const picking = (c) => { const a = items(c).at(-1)?.asks?.[0]; if (!a?.qs) return; if (S.pk?.id !== a.id) S.pk = { id: a.id, i: 0, a: a.qs.map(() => []) }; return { a, k: S.pk, q: a.qs[S.pk.i] } }
/** 这一题定了，到下一题；最后一题就一起送过去。l 是空的就是跳过 */
function picked1(c, l) { const { a, k } = picking(c); k.a[k.i] = l; if (++k.i >= a.qs.length) { post({ c: 'answer', id: c.id, ask: a.id, ok: true, picks: k.a }); k.i = a.qs.length - 1; k.sent = 1 } draw(); focus() }
function choose(c, t) { const { q, k } = picking(c), l = k.a[k.i]; k.a[k.i] = !q.many ? [t] : l.includes(t) ? l.filter((x) => x !== t) : [...l, t]; draw() }
const BEST = /\s*[（(](?:recommended|推荐)[)）]\s*$/i, HUE = /\s*#[\da-f]{6}\b/gi, hues = (o) => [...new Set(`${o.t} ${o.x ?? ''} ${o.v ?? ''}`.match(/#[\da-f]{6}\b/gi) ?? [])].slice(0, 5)
function pickDock(c, a) {
  const { k, q } = picking(c), now = k.a[k.i], end = k.i === a.qs.length - 1, see = q.l.find((o) => o.v && now.includes(o.t))
  return dockBox(' w nt', h('div', { class: 'dq', key: a.id + k.i }, h('h2', { id: 'pq' }, q.q, a.qs.length > 1 ? h('small', null, `${k.i + 1} / ${a.qs.length}`) : null),
    q.l.length ? h('div', { class: 'op1', role: q.many ? 'group' : 'radiogroup', 'aria-labelledby': 'pq' }, q.l.map((o, i) => { const on = now.includes(o.t), hs = hues(o); return h('button', { type: 'button', role: q.many ? 'checkbox' : 'radio', 'aria-checked': String(on), title: hs.length ? hs.join(' ') : undefined, onclick: () => choose(c, o.t), onkeydown: q.many ? undefined : turnRadio }, h('kbd', { 'aria-hidden': 'true' }, i + 1), h('span', null, h('b', null, o.t.replace(BEST, ''), BEST.test(o.t) ? h('em', null, T('推荐')) : null), hs.length ? o.x?.replace(HUE, '').trim() : o.x), hs.length ? h('i', { class: 'sw', 'aria-hidden': 'true' }, hs.map((x) => h('i', { style: `background:${x}` }))) : null) })) : null,
    see ? h('pre', { tabindex: 0 }, see.v) : null,
    h('div', { class: 'bs' }, q.many ? h('small', null, T('可多选')) : null, h('i', { class: 'gap' }), k.i ? h('button', { class: 'bt', onclick: () => { k.i--; draw() } }, T('上一题')) : null, h('button', { class: 'bt', disabled: !!k.sent, onclick: () => picked1(c, []) }, T('跳过')), h('button', { class: 'bt pr', disabled: !now.length || !!k.sent, onclick: () => picked1(c, now) }, end ? T('提交') : T('下一题')))))
}
function endDock(c, z) {
  const no = S.no === z.id, l = turns(c).filter((x) => x.k === 'ag')
  return dockBox(' en', h('div', { class: 'dr' }, h('i', { class: 'ck' }, ic('check', 11)), h('b', null, z.plug ? T('插件已通过测试') : T('已完成，请确认改动')), h('span', { class: 'g' }, l.length ? T`用时 ${time(spent(l))}` : ''),
    h('div', { class: 'bs' }, h('button', { class: 'bt', onclick: () => { S.span = 'job'; reveal('diff') } }, T('查看改动')), h('button', { class: 'bt', 'aria-expanded': String(no), onclick: () => wrong(z) }, T('需要修改')), h('button', { class: 'bt pr', onclick: () => post({ c: 'fine', id: c.id }) }, z.plug === 1 ? T('启用') : z.plug ? T('更新') : T('确认')))), wrongBox(c, z))
}
/** 点了“需要修改”：说哪里不对，或者放回去 */
function wrongBox(c, z) {
  const b = latest(c); return S.no === z.id ? h('div', { class: 'wr' }, h('p', null, T('请在下方说明需要修改的地方。'), b ? T('也可以撤销这次改动。') : null, b?.by ? h('small', null, T`其中 ${b.by} 个文件在运行命令期间发生变化，也可能是你自己修改的。`) : null), b ? h('div', { class: 'bs' }, undo(c)) : null) : null
}
/** 接力做到第几步、接下来是谁。只有一个 Agent 时，对话里已经写着，不重复 */
function stepDock(c) {
  const l = turns(c), ag = l.filter((x) => x.k === 'ag'), now = ag.at(-1); if (!now?.live || (ag.length < 2 && !(c.team?.length > 1))) return null
  const next = (c.team ?? []).filter((a) => !ag.some((z) => z.a === a)), op = !!S.ex['steps:' + c.id], ask = (z) => { const p = l[l.indexOf(z) - 1]; return p?.k === 'ho' && p.ask ? C(p.ask) : '' }, on = now.parts.findLast((p) => p.on && p.kind !== 'quiet'), tick = (z) => h('time', { 'data-t': z.live && z.since ? z.since - z.ms : undefined }, time(spent([z]))), what = (z) => ask(z) || summary(z) || T('开始处理')
  return dockBox('', h('button', { class: 'dr', 'aria-expanded': String(op), onclick: () => { S.ex['steps:' + c.id] = !op; draw() } }, h('i', { class: 'sp' }), h('b', null, T`第 ${ag.length} 步，${by(now)}`), h('span', { class: 'g' }, on ? doing(on) : T`接下来${next.length ? T`由 ${whoIs(next[0], c)} 处理` : T('可能继续交接，或由你确认')}`), tick(now), h('i', { class: 'cv' + (op ? ' o' : '') }, ic('chev', 14))),
    op ? h('ol', { class: 'sts' }, ag.map((z) => h('li', { key: z.id }, z === now ? h('i', { class: 'sp' }) : h('i', { class: 'ck' }, ic('check', 11)), h('span', { class: 'nm1' }, h('i', { class: 'd d-' + z.a }), by(z)), h('span', { title: what(z) }, what(z)), tick(z))), next.map((a) => h('li', { key: a, class: 'off' }, h('i', { class: 'rg' }), h('span', { class: 'nm1' }, h('i', { class: 'd d-' + a }), whoIs(a, c)), h('span', null, T('等待交接')))), h('li', { key: T('你'), class: 'off' }, h('i', { class: 'rg' }), h('span', { class: 'nm1' }, T('你')), h('span', null, T('确认改动')))) : null)
}
/** 没做成：额度、登录、文件夹、插件 */
function trouble(c, z) {
  const e = { ...z.err, x: C(z.err.x), more: C(z.err.more) }, at = e.at ? clock(e.at) : '', bt = (t, m, pr) => h('button', { class: 'bt' + (pr ? ' pr' : ''), onclick: () => post({ id: c.id, ...m }) }, t), again = bt(T('重试'), { c: 'again' })
  const card = (t, x, tags, ...b) => dockBox(' w nt', h('div', { class: 'dq' }, h('h2', null, t), x ? h('p', null, x) : null, tags, h('div', { class: 'bs' }, latest(c) && z.job === c.back?.job ? [undo(c), h('i', { class: 'gap' })] : h('i', { class: 'gap' }), b)))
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
I.time = '<circle cx="9" cy="9" r="6.300"/><path d="M9 5.500V9l2.300 1.600"/>'

/* 做完以后：先看样子，再看文件 */
/** 一件事改过的文件，同一个合在一起，放回去的也留着，只是点不了 */
function changed(c, job) { const out = new Map(); for (const z of items(c)) if (z.k === 'ag' && z.job === job) for (const f of z.files) { const o = out.get(f.p), off = !!z.off?.includes(f.p); if (o) { o.add += f.add; o.del += f.del; o.gone = f.gone; o.off = o.off && off } else out.set(f.p, { ...f, off }) } return [...out.values()] }
/** 结果卡片跟着最近这件事的最后一段。还在做的时候没有 */
const holds = (c, z) => !c.run && z === items(c).findLast((x) => x.k === 'ag') && changed(c, z.job).some((f) => !f.off)
function result(c, z) {
  const l = changed(c, z.job), all = S.ex['files:' + z.id], few = all || l.length <= 7 ? l : l.slice(0, 6), see = c.plug ? [] : previews(c, z.job), p = see[0], was = p && look1(c, z.job, p, true), old = S.old === z.id && has(was), v = p && look1(c, z.job, p, old)
  return h('section', { key: 'rs', class: 'rs' }, p && (has(v) || !v) ? h('button', { class: 'fg', 'aria-label': T`预览 ${p}`, title: T('查看预览'), onclick: () => { S.vp = p; S.was = old; reveal('view') } }, v ? stage(v, `${p}${old}`) : null) : null,
    p ? h('div', { class: 'cap' }, h('b', { title: p }, base(p)), has(v) || has(was) ? null : h('span', null, v?.blank ? T('需要运行脚本，无法在此预览') : ''), has(was) ? seg(T('对比'), [[false, T('修改后')], [true, T('修改前')]], old, (k) => { S.old = k ? z.id : null; draw() }) : null, h('div', { class: 'r' }, has(v) ? h('button', { class: 'bt', onclick: () => { S.vp = p; S.was = old; reveal('view') } }, T('预览')) : null, h('button', { class: 'ib', 'aria-label': T`打开 ${base(p)}`, title: T('用默认程序打开'), onclick: () => post({ c: 'view', do: 'open', id: c.id, job: z.job, p }) }, ic('web', 16)))) : null,
    few.map((f) => row1(z, f)), l.length > few.length ? h('button', { key: T('更多'), class: 'fl mr2', onclick: () => { S.ex['files:' + z.id] = true; draw() } }, T`还有 ${l.length - few.length} 个文件`) : null)
}
const row1 = (z, f) => h('button', { key: f.p, class: 'fl', title: f.off ? f.p + T('\n已撤销') : f.p, disabled: f.off, onclick: () => show(z, f.p) }, ic('file', 15), h('span', { class: f.gone ? 'gn' : '' }, base(f.p)), stat(f))

/* 新对话页：在等你的、正在做的 */
const NEED = tt(() => ({ ask: T('待批准'), pick: T('待选择'), end: T('待确认'), err: T('已中断') })), needs = (c) => c.plug && c.need === 'err' ? T('待处理') : NEED[c.need] ?? T('待处理')
function pending() {
  const l = [...S.chats.values()].sort((a, b) => b.at - a.at), w = l.filter((c) => c.wait), r = l.filter((c) => c.run && !c.wait), at = (c) => c.plug ? T('插件') : nm(c.ws)
  const row = (c, icon, x, end) => h('button', { key: c.id, class: 'ti', onclick: () => open(c.id) }, h('i', { class: 'sl0' }, icon), h('span', null, h('b', null, c.t), h('small', null, x)), end), few = (t, l, f) => l.length ? h('section', { key: t, class: 'td' }, h('h2', null, t), l.slice(0, 4).map(f)) : null
  return [few(T('待处理'), w, (c) => row(c, h('i', { class: 'dt' }), T`${at(c)}，${C(c.say) ?? ''}`, h('em', null, needs(c)))), few(T('运行中'), r, (c) => row(c, h('i', { class: 'sp' }), T`${at(c)}，${whoIs(c.a, c)}`, c.began ? h('time', { 'data-t': c.began }, time(Date.now() - c.began)) : null))]
}
