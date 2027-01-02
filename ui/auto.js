'use strict'
/* 自动化任务：写一句话，到时间再做一次。中间是任务清单，右侧是新建，或者点开的那一个：上面是写的话，下面是一次一次的结果 */
const { nextAt, readWhen, taskOf, titleOf } = When // 认时间的那几个在 when.js，后台也用
const DAY7 = tt(() => [T('一'), T('二'), T('三'), T('四'), T('五'), T('六'), T('日')]), ALL7 = [1, 2, 3, 4, 5, 6, 7]
const same7 = (a, b) => a.join() === b.join()

/* 什么时候运行 */
/** 一句话写出来 */
const whenOf = (w) => w.k === 'gap' ? w.n === 1 ? T('每小时') : T`每 ${w.n} 小时` : w.k === 'month' ? T`每月 ${w.n} 日 ${w.h}` : `${same7(w.d, ALL7) ? T('每天') : same7(w.d, [1, 2, 3, 4, 5]) ? T('工作日') : same7(w.d, [6, 7]) ? T('周末') : T('每周##哪几天') + w.d.map((x) => DAY7[x - 1]).join(T('、'))} ${w.h}`
const dayOf = (at) => { const k = days(at); return k === 0 ? T('今天') : k === 1 ? T('明天') : k === -1 ? T('昨天') : k > 1 && k < 7 ? T`周${DAY7[(new Date(at).getDay() || 7) - 1]}` : date(at) }
const atOf = (at) => `${dayOf(at)} ${hour(at)}`

/* 页面 */
const autoOn = () => (S.autos ?? []).find((x) => x.id === S.au) ?? null
const ask0 = (o) => ({ id: 'new', asker: 1, x: '', w: null, ws: S.ws ?? S.set.ws[0], a: FREE.includes(S.set.to) ? S.set.to : FREE[0], mod: {}, perm: 'work', ...o })
const ad = () => S.ad ??= ask0(), needy = (x) => x.runs[0]?.st === 'ask', busy1 = (x) => x.runs[0]?.st === 'run', fell = (x) => x.on && x.runs[0]?.st === 'bad', auto1 = (d, x, o) => { const t = Date.now(); if (/^(run|yes|no|stop)$/.test(d)) { if (S.t1 && S.t1.id !== x.id && t - S.t1.t < 450) return; S.t1 = { id: x.id, t } } post({ c: 'auto', do: d, id: x.id, ...(/^(yes|no)$/.test(d) && { ask: x.runs[0]?.ask }), ...(d === 'set' && { x: { t: x.t, x: x.x, w: x.w, ws: x.ws, a: x.a, mod: x.mod, perm: x.perm } }), ...o }) } // 点完那一行会挪走，连点两下不能点到下一行
const auSide = () => S.v === 'auto' && (S.au === '+' || !!autoOn()), autoSide = () => S.au === '+' ? autoNew() : autoPanel(autoOn())
/** 打开这一页。'+' 是新建，写到一半的还在 */
function autos(id) { S.v = 'auto'; S.au = id ?? null; seen2(autoOn()); leave(); if (S.au === '+') focus('ax') }
/** 看过新结果了 */
const seen2 = (x) => { if (x?.nu) { x.nu = 0; auto1('seen', x) } }
/** 后台送来的任务。正在改的那句还留着；新建好的直接打开，在别的页面新建的说一声 */
function autosGot(l, made) {
  const was = new Map((S.autos ?? []).map((x) => [x.id, x.tx])); S.autos = l; for (const x of l) if (was.get(x.id) !== undefined) x.tx = was.get(x.id)
  if (made && S.v === 'auto' && S.au === '+') S.au = made; else if (made) { const y = l.find((x) => x.id === made); toast1(T`已新建，${atOf(y.next)} 运行`, T('查看'), () => autos(made)) } if (S.v === 'auto') seen2(autoOn())
}
/** 对话里做过一次，让它按时再做 */
function autoFrom(c, x) { const a = FREE.includes(c.a) ? c.a : FREE[0]; S.ad = ask0({ x: bare1(x, a), ws: S.set.ws.includes(c.ws) ? c.ws : S.set.ws[0], a, w: { k: 'day', d: ALL7, h: '09:00' }, hand: 1 }); autos('+'); S.menu = 'at:new'; draw() }
/** 侧边栏那一行右边的标记 */
const autoSign = () => { const l = S.autos ?? []; return l.some(needy) ? dot(T('待批准')) : l.some(fell) ? dot(T('运行失败'), 'r') : l.some(busy1) ? spin(T('运行中')) : l.some((x) => x.nu) ? dot(T('有新结果'), 'g') : null }

function autoView() {
  const all = S.autos ?? [], q = (S.aq ?? '').trim().toLowerCase(), l = q ? all.filter((x) => `${x.t}\n${x.x}\n${nm(x.ws)}`.toLowerCase().includes(q)) : all, n = l.filter((x) => needy(x) || fell(x)), on = l.filter((x) => !n.includes(x) && x.on).sort((a, b) => a.next - b.next), off = l.filter((x) => !n.includes(x) && !x.on), fold = off.length > 3 && !q && !S.more.auoff
  const part = (t, y, end) => y.length ? h('section', { key: t, class: 'aul' }, h('h2', null, t, end), y.map(taskRow)) : null
  return h('div', { key: 'au', class: 'pgx aus' }, h('div', null, pgHead(T('自动化任务'), '', {}, all.length > 8 ? sift('aq', T('搜索任务'), S.aq, (v) => { S.aq = v }) : null, h('button', { type: 'button', class: 'ib', 'aria-label': T('新建自动化任务'), title: T('新建自动化任务'), 'aria-expanded': String(S.au === '+'), onclick: () => autos(S.au === '+' ? undefined : '+') }, ic('plus'))),
    !all.length ? [vacant(ic('time', 22), T('还没有自动化任务'), T('写下要定期做的事，到时间由 Agent 完成。'), S.au === '+' ? null : btn(T('新建'), () => autos('+'), 'pr')), S.au === '+' ? null : ideas()] : !l.length ? h('p', { class: 'nil' }, T('没有匹配的任务'))
      : [part(T('待处理'), n), part(T('接下来'), on, h('span', null, T('下次运行'))), fold ? h('button', { key: 'off', type: 'button', class: 'sm off3', onclick: () => { S.more.auoff = true; draw() } }, T`已暂停 ${off.length} 个`, ic('chev', 14)) : part(T('已暂停'), off)]))
}
/** 新建：和对话一样的输入框，下面是可以直接用的建议 */
function autoNew() {
  return h('aside', { key: 'apn', class: 'pn aup' + (S.W < 1080 ? ' ov' : ''), 'aria-label': T('新建自动化任务') }, h('div', { class: 'ph' }, h('h2', { key: 'h' }, T('新建自动化任务')), h('button', { key: 'x', type: 'button', class: 'ib', 'aria-label': T('关闭'), title: T('关闭 Esc'), onclick: () => pick1(null) }, ic('x'))),
    h('div', { key: 'new', class: 'aub' }, asker(ad()), ad().x.trim() && !S.typ1 ? null : ideas()))
}
/** 建议：名称、什么时候、做什么。已经建过的不再出现 */
const IDEAS = tt(() => [[T('每日简报'), T('工作日早上 9 点'), T('看最近的改动和没做完的对话，列出今天可以先做的 3 件事')], [T('每周回顾'), T('每周五下午 5 点'), T('回顾这周做了什么，列出还没收尾的事')], [T('检查依赖更新'), T('每周一上午 10 点'), T('检查依赖有没有更新，列出版本和原因，不要直接修改')], [T('检查失效链接'), T('每月 1 号上午 10 点'), T('打开项目里的每个链接，列出打不开的')]])
/** “每日思路”插件找到的，最多三条，每条写明为什么 */
const mineIdeas = () => S.plugs.some((p) => p.from === 'ideas' && p.on) ? S.ideas ?? [] : []
function ideas() {
  const have = new Set((S.autos ?? []).map((x) => x.t)), one = ([n, w, x, why]) => h('button', { key: n, type: 'button', class: 'idr', onclick: () => { if (S.au !== '+') autos('+'); typeIn(`${Lang.on === 'en' && /[\u3400-\u9fff]/.test(w) ? whenOf(readWhen(w).w) : w}${T('，')}${x}`, n) } }, h('b', null, n), h('time', null, whenOf(readWhen(w).w)), h('small', null, why ?? x)), part = (t, l) => l.length ? h('section', { key: t, class: 'aul idl', 'data-in': '1' }, h('h2', null, t), l.map(one)) : null
  return [part(T('根据最近的对话'), mineIdeas().filter(([n]) => !have.has(n))), part(T('推荐'), IDEAS.filter(([n]) => !have.has(n)))]
}
/** 一个字一个字写进去，看得到时间是怎么认出来的 */
function typeIn(t, n) { clearInterval(S.typ); S.typ1 = true; let i = 0; const d = ad(), all = matchMedia('(prefers-reduced-motion:reduce)').matches; d.hand = 0; d.n = n; S.menu = null; document.getElementById('ax')?.focus(); const put = () => { i = all ? t.length : Math.min(t.length, i + 2); heard1(d, t.slice(0, i)); draw(); if (i >= t.length) { clearInterval(S.typ); S.typ1 = false; draw(); requestAnimationFrame(() => { const e = document.getElementById('ax'); e?.setSelectionRange(t.length, t.length) }) } }; S.typ = setInterval(put, 22); put() }
/** 写了什么。没有亲手选过时间，就跟着话里的走 */
function heard1(d, v) { d.x = v; if (!v.trim()) d.n = null; d.hit = readWhen(v); if (!d.hand) d.w = d.hit?.w ?? null }

const lineOf = (x) => { const r = x.runs.find((y) => y.st !== 'miss') ?? x.runs[0]; return !r ? T('还没有运行过') : r.st === 'run' ? stepOf(r) : r.st === 'miss' ? T('未运行，当时没有打开 Moyyi') : r.st === 'ask' ? r.sign ? C(r.say) : `${WHO[x.a]} ${C(r.say)}` : C(r.say) }
/** 正在做的这一步 */
const stepOf = (r) => { if (r.later) return T`额度用完，${clock(r.later)} 自动继续`; const p = r.steps?.at(-1); return p ? p.kind ? doing(p) : C(p.x) : T('正在准备') }
function taskRow(x) {
  const r = x.runs[0], ask = needy(x), run = busy1(x), k = 'au:' + x.id, op = S.menu === k, at = (a, b) => { S.menu = op ? null : k; S.sure = false; S.at = { left: Math.round(Math.min(a, innerWidth - 244)), top: Math.round(Math.min(b + 4, innerHeight - 190)) }; draw() }
  const b1 = (i, t, f) => h('button', { type: 'button', class: 'ib', 'aria-label': `${t}，${x.t}`, title: t, onclick: f }, ic(i, 16)), mark = run ? spin(T('运行中')) : ask ? dot(r.sign ? T('待登录') : T('待批准')) : r?.st === 'bad' ? dot(T('运行失败'), 'r') : x.nu ? dot(T('有新结果'), 'g') : null
  return h('div', { key: x.id, 'data-f': x.id, class: 'atr pw' + (x.id === S.au ? ' sel' : '') + (op ? ' on' : '') + (x.on ? '' : ' off'), onclick: (e) => { if (!e.target.closest('.atb,.pm')) pick1(x.id === S.au ? null : x.id) }, oncontextmenu: (e) => { e.preventDefault(); at(e.clientX, e.clientY) } },
    h('button', { type: 'button', class: 'ti', 'aria-current': x.id === S.au ? 'true' : undefined, onkeydown: rowKeys }, h('i', { class: 'sl0' }, mark), h('span', null, h('b', null, x.t), h('small', { key: 's' + (r?.id ?? '') + (r?.st ?? ''), class: r?.st === 'bad' ? 'bad' : x.nu ? 'new' : '', title: lineOf(x) }, lineOf(x)))),
    ask || fell(x) ? x.id === S.au ? null : h('div', { key: 'b', class: 'atb' }, fell(x) ? btn(T('重试'), () => auto1('run', x)) : x.runs[0].sign ? wireSignBtns(x.runs[0], () => auto1('no', x)) : [btn(T('拒绝'), () => auto1('no', x)), btn(T('允许一次'), () => auto1('yes', x), 'pr')])
      : [h('div', { class: 'atb hv0' }, run ? b1('stop', T('停止'), () => auto1('stop', x)) : b1('play', T('立即运行'), () => auto1('run', x)), b1('dots', T('更多'), (e) => { const b = e.currentTarget.getBoundingClientRect(); at(b.left, b.bottom) })),
        h('time', null, h('span', { 'data-pulse': x.on ? String(x.next) : '', 'data-t': run ? r.at : undefined }, run ? time(Date.now() - r.at) : !x.on ? whenOf(x.w) : atOf(x.next)))],
    op ? h('div', { class: 'pm', role: 'menu', style: `left:${S.at.left}px;top:${S.at.top}px` }, taskActs(x)) : null)
}
const pick1 = (id) => { S.au = id; S.menu = S.name = null; const x = autoOn(); if (x) { seen2(x); delete x.tx } draw() }
/** 上下键换一个，右侧开着就跟着换 */
function rowKeys(e) { const n = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!n) return; const l = [...document.querySelectorAll('.atr>.ti')], to = l[l.indexOf(e.currentTarget) + n]; if (!to) return; e.preventDefault(); to.focus(); if (S.au) to.click() }
/** pn 是右侧面板里的“更多”：面板上已经有的“立即运行”“继续”不再列一次 */
const taskActs = (x, pn) => { const go = (f) => () => { S.menu = null; f(); draw() }; return [pn ? null : act('play', T('立即运行'), needy(x) || busy1(x) ? null : go(() => auto1('run', x)), '', needy(x) ? x.runs[0].sign ? T('待登录') : T('待批准') : busy1(x) ? T('运行中') : ''), pn && !x.on ? null : act(x.on ? 'pause' : 'time', x.on ? T('暂停') : T('继续'), go(() => auto1('on', x, { on: !x.on }))), act('pen', T('重命名'), go(() => { S.au = x.id; S.name = { au: x.id, t: x.t }; focus('nm') })), h('div', { class: 'hr' }), act('bin', T('删除'), go(() => drop1(x)), 'dg1')] }
/** 删除不先问，删错了可以恢复 */
function drop1(x) { const i = S.autos.indexOf(x); S.autos = S.autos.filter((y) => y !== x); if (S.au === x.id) S.au = null; auto1('del', x); toast1(T`已删除“${x.t}”`, T('恢复'), () => { S.autos.splice(i, 0, x); S.autos = [...S.autos]; auto1('keep', x) }) }
/** 做完以后的一行提示，右边可以接着做一件事 */
function toast1(t, b, f) { const g = S.gone1 = { t, b, f }; setTimeout(() => { if (S.gone1 === g) { S.gone1 = null; draw() } }, 8000); draw() }
/** 提示条放在中间那一栏的正中。下面有输入框时放到它上面，不盖住里面的按钮 */
function seat1(root) { const g = S.gone1 && root.querySelector('.gn1'); if (!g) return; const m = root.querySelector('.mn').getBoundingClientRect(), w = root.querySelector('.mn .dwn') ?? root.querySelector('.mn .cw:not(.nw)'); g.style.left = `${m.left + m.width / 2}px`; g.style.bottom = `${w ? innerHeight - w.getBoundingClientRect().top + 6 : 24}px` }
const toaster = () => S.gone1 ? h('div', { key: 'gn', class: 'gn1', role: 'status', 'data-in': 'up' }, h('span', null, S.gone1.t), S.gone1.b ? h('button', { type: 'button', onclick: () => { const f = S.gone1.f; S.gone1 = null; f(); draw() } }, S.gone1.b) : null) : null

/* 输入框：新建和修改用同一个 */
function asker(d, ed) {
  const id = d.id, v = ed ? d.tx ?? d.x : d.x, hit = ed ? d.tx === undefined ? null : readWhen(v) : d.hand ? null : d.hit, set = (o) => { Object.assign(d, o); if (ed) { d.next = nextAt(d.w); auto1('set', d) } draw() }, perm = PERM.find((p) => p[0] === d.perm)
  // 改了那句话就存。话里的时间一起改；标题是自动取的才跟着变，自己起过名字的不动
  const keep = () => { if (d.tx === undefined) return; if (!d.tx.trim() || d.tx === d.x) { delete d.tx; return draw() } const p = readWhen(d.tx), x = taskOf(d.tx, p?.l); delete d.tx; set({ x: x || d.x, ...(x && d.t === titleOf(d.x) && { t: titleOf(x) }), ...(p && { w: p.w }) }); S.ok1 = id; clearTimeout(S.ok2); S.ok2 = setTimeout(() => { S.ok1 = null; draw() }, 1600); draw() }, make = () => { if (!d.x.trim()) return; if (!d.w) { d.w = { k: 'day', d: ALL7, h: '09:00' }; d.hand = 1; S.menu = 'at:new'; return draw() } const x = taskOf(d.x, d.hand ? [] : d.hit?.l) || d.x.trim(); S.menu = null; post({ c: 'auto', do: 'new', x: { x, t: d.n ?? titleOf(x), w: d.w, ws: d.ws, a: d.a, mod: d.mod, perm: d.perm } }); S.ad = ask0({ ws: d.ws, a: d.a, mod: d.mod, perm: d.perm }); draw() }
  const cut = () => { if (!hit) return v; let i = 0; const l = hit.l.reduce((o, [a, b]) => { const z = o.at(-1); if (z && !v.slice(z[1], a).trim()) z[1] = b; else o.push([a, b]); return o }, []); return [...l.flatMap(([a, b]) => { const o = [v.slice(i, a), h('mark', null, v.slice(a, b))]; i = b; return o }), v.slice(i)] }
  const where = menu('aw:' + id, [ic('folder', 16), nm(d.ws)], T('工作区'), S.set.ws.map((p) => [nm(p), tilde(p), p === d.ws, () => set({ ws: p })]))
  return h('div', { key: 'ask' + id, class: 'cw nw auc' + (ed ? ' edt' : ''), }, ed ? null : h('div', { class: 'wsrow' }, where),
    h('form', { class: 'cp', onsubmit: (e) => { e.preventDefault(); ed ? keep() : make() } }, h('label', { class: 'vh', for: 'ax' + (ed ? id : '') }, T('任务内容')),
      h('div', { class: 'hlb' }, h('div', { class: 'ta hl', 'aria-hidden': 'true' }, cut(), '\u200b'), h('textarea', { class: 'ta', id: 'ax' + (ed ? id : ''), rows: 1, maxlength: 4000, value: v, onblur: ed ? blurOut(keep) : undefined, placeholder: T('写下要定期做的事，例如：每天早上 9 点，汇总昨天的改动'), oninput: (e) => { clearInterval(S.typ); S.typ1 = false; ed ? d.tx = e.target.value : heard1(d, e.target.value); draw() }, onkeydown: (e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter' && !e.shiftKey && (S.set.send !== 'cmd' || e.metaKey)) { e.preventDefault(); ed ? e.target.blur() : make() } if (e.key === 'Escape' && ed && d.tx !== undefined) { e.stopPropagation(); delete d.tx; e.target.blur(); draw() } } })),
      h('div', { class: 'bar' }, whenBtn(d, set), ed ? where : null, menu('ap:' + id, [ic(perm[3], 16), h('span', { class: 'pmn' }, perm[1])], T`权限：${perm[1]}`, PERM.filter(([k]) => k !== 'free').map(([k, t, x, i]) => [t, x, k === d.perm, () => set({ perm: k }), false, i])),
        h('div', { class: 'gr' }, whoMenu(d, [d.a]), ed ? null : h('button', { type: 'submit', class: 'go' + (d.x.trim() ? '' : ' off'), 'aria-label': T('新建自动化任务'), title: T('新建自动化任务') }, ic('up'))))))
}
/** 时间：话里写了就跟着变，也可以点开自己选 */
function whenBtn(d, set) {
  const k = 'at:' + d.id, op = S.menu === k, t = d.w ? whenOf(d.w) : T('什么时候运行')
  return h('div', { class: 'pw' }, h('button', { type: 'button', class: 'ob ' + (d.w ? 'wh1' : 'no1'), 'aria-haspopup': 'dialog', 'aria-expanded': String(op), 'data-pulse': d.w ? t : '', onclick: () => { S.menu = op ? null : k; if (!op && !d.w) Object.assign(d, { w: { k: 'day', d: ALL7, h: '09:00' }, hand: 1 }); draw() } }, ic('time', 16), t, h('i', { class: 'ch' }, ic('down', 14))), op ? whenPop(d, (o) => set({ w: { ...d.w, ...o }, hand: 1 })) : null)
}
const WHENS = tt(() => [['all', T('每天')], ['work', T('工作日')], ['week', T('每周')], ['month', T('每月')], ['gap', T('间隔')]]), kindOf = (w) => S.wk ?? (w.k !== 'day' ? w.k : same7(w.d, ALL7) ? 'all' : same7(w.d, [1, 2, 3, 4, 5]) ? 'work' : 'week')
function whenPop(d, set) {
  const w = d.w, k = kindOf(w), hh = w.h ?? '09:00', to = (n) => { S.wk = n === 'week' ? n : null; set(n === 'gap' ? { k: 'gap', n: 2, h: hh } : n === 'month' ? { k: 'month', n: 1, h: hh } : { k: 'day', h: hh, d: n === 'all' ? ALL7 : n === 'work' ? [1, 2, 3, 4, 5] : [new Date().getDay() || 7] }) }
  const steps = (lo, hi, a, b) => h('div', { class: 'stp' }, a, h('button', { type: 'button', class: 'ib', 'aria-label': T('减少'), disabled: w.n <= lo, onclick: () => set({ n: w.n - 1 }) }, ic('minus', 14)), h('output', { 'data-pulse': String(w.n) }, String(w.n)), h('button', { type: 'button', class: 'ib', 'aria-label': T('增加'), disabled: w.n >= hi, onclick: () => set({ n: w.n + 1 }) }, ic('plus', 14)), b)
  return h('div', { class: 'po whp', role: 'dialog', 'aria-label': T('运行时间'), onkeydown: (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.blur(); S.menu = null; draw(); focus('ax' + (d.id === 'new' ? '' : d.id)) } } }, seg(T('重复'), WHENS, k, to),
    k === 'week' ? h('div', { key: 'wk', class: 'dys', role: 'group', 'aria-label': T('星期'), 'data-in': '1' }, DAY7.map((t, i) => { const on = w.d.includes(i + 1); return h('button', { type: 'button', 'aria-pressed': String(on), 'aria-label': T`星期${t}`, onclick: () => { const l = on ? w.d.filter((y) => y !== i + 1) : [...w.d, i + 1].sort(); if (l.length) set({ d: l }) } }, t) })) : null,
    h('div', { class: 'whr' }, k === 'gap' ? steps(1, 24, h('span', null, T('每')), h('span', null, T('小时'))) : [k === 'month' ? steps(1, 31, null, h('span', null, T('日'))) : null, clk(() => d.w.h ?? '09:00', (v) => set({ h: v }))], h('small', null, T`下次：${atOf(nextAt(w))}`)))
}
/** 几点几分：打字、上下键、滚轮都可以改 */
function clk(v, set) {
  const at = (i) => +v().split(':')[i], p2 = (n) => String(n).padStart(2, '0'), put = (x, y) => set(`${p2((x + 24) % 24)}:${p2((y + 60) % 60)}`)
  const one = (id, i, max, step, f, name) => { const move = (y) => { S.tp = null; f((Math.round(at(i) / step) + y) * step) }; return h('input', { id, inputmode: 'numeric', autocomplete: 'off', maxlength: 2, 'aria-label': name, value: S.tp?.id === id ? S.tp.v : p2(at(i)), onfocus: (e) => e.target.select(), onclick: (e) => e.target.select(), onwheel: (e) => { e.preventDefault(); if (Math.abs(e.deltaY) > 2) move(e.deltaY > 0 ? 1 : -1) }, onkeydown: (e) => { const y = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (y) { e.preventDefault(); move(y); requestAnimationFrame(() => requestAnimationFrame(() => e.target.select())) } if ((e.key === ':' || e.key === '：') && id === 'ch1') { e.preventDefault(); document.getElementById('cm1')?.focus() } }, oninput: (e) => { const t = e.target.value.replace(/\D/g, ''); if (e.target.value !== t) e.target.value = t; S.tp = { id, v: t }; if (t.length === 2 || +t * 10 > max) { S.tp = null; f(Math.min(max, +t)); if (id === 'ch1') document.getElementById('cm1')?.focus() } }, onblur: (e) => { const t = e.target.value.replace(/\D/g, ''); S.tp = null; f(t ? Math.min(max, +t) : at(i)) } }) }
  return h('div', { class: 'clk' }, one('ch1', 0, 23, 1, (x) => put(x, at(1)), T('小时')), ':', one('cm1', 1, 59, 5, (y) => put(at(0), y), T('分钟')))
}

/* 点开一个：上面是写的话，下面是一次一次的结果，新的在上 */
function autoPanel(x) {
  const op = S.menu === 'ax:' + x.id, nam = S.name?.au === x.id, keep = () => { const t = S.name?.t.trim(); if (S.name && t && t !== x.t) { x.t = t; auto1('set', x) } S.name = null; draw() }, live = needy(x) || busy1(x), all = S.more['au' + x.id] ? x.runs : x.runs.slice(0, 8)
  return h('aside', { key: 'apn', class: 'pn aup' + (S.W < 1080 ? ' ov' : ''), 'aria-label': x.t }, h('div', { class: 'ph' }, nam ? h('input', { key: 'nm', id: 'nm', class: 'nm', 'aria-label': T('任务名称'), maxlength: 40, value: S.name.t, oninput: (e) => { S.name.t = e.target.value }, onblur: blurOut(keep), onkeydown: (e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter') { e.preventDefault(); keep() } if (e.key === 'Escape') { e.stopPropagation(); S.name = null; draw() } } }) : h('h2', { key: 'h', title: T('双击可以重命名'), ondblclick: () => { S.name = { au: x.id, t: x.t }; draw(); focus('nm') } }, x.t), h('small', { class: 'okd' + (S.ok1 === x.id ? ' on' : ''), role: 'status' }, S.ok1 === x.id ? T('已保存') : ''),
    h('div', { class: 'pw ms0' }, h('button', { type: 'button', class: 'ib', 'aria-label': T('更多'), title: T('更多'), 'aria-haspopup': 'menu', 'aria-expanded': String(op), onclick: () => { S.menu = op ? null : 'ax:' + x.id; draw() } }, ic('dots')), op ? h('div', { class: 'po', role: 'menu' }, taskActs(x, 1)) : null), h('button', { type: 'button', class: 'ib', 'aria-label': T('关闭'), title: T('关闭 Esc'), onclick: () => pick1(null) }, ic('x'))),
    h('div', { key: 'b' + x.id, class: 'aub' }, asker(x, 1), h('div', { class: 'tml' }, h('section', { key: 'nx', 'data-f': 'nx', class: 'rni nx' }, h('i', { class: 'nd' }), h('div', { class: 'rnh' }, h('time', { 'data-pulse': x.on ? String(x.next) : '-' }, x.on ? atOf(x.next) : T('已暂停')), h('span', null, x.on ? T('下次运行') : ''), !x.on ? btn(T('继续'), () => auto1('on', x, { on: true })) : live || fell(x) ? null : btn(T('立即运行'), () => auto1('run', x), x.runs.length ? '' : 'pr'))),
      all.map((r, i) => runItem(x, r, i)), x.runs.length > all.length ? h('button', { key: 'mo', type: 'button', class: 'sm mo2', onclick: () => { S.more['au' + x.id] = true; draw() } }, T`更早的 ${x.runs.length - all.length} 次`) : x.runs.length ? null : h('p', { key: 'no', class: 'nog1' }, T('还没有运行过，可以先运行一次看看结果。')))))
}
function runItem(x, r, i) {
  const st = r.st, act1 = st === 'run' || st === 'ask', can = st !== 'miss', op = can && (act1 || (S.ex['r' + r.id] ?? i === 0)), b2 = (t, f, ic1) => h('button', { type: 'button', class: 'sm', onclick: f }, ic1 ? ic(ic1, 14) : null, t)
  const ends = () => r.lost ? null : h('div', { class: 'rna' }, b2(T('继续对话'), () => auto1('talk', x, { r: r.id }), 'bub'), r.redo ? b2(T('恢复改动'), () => auto1('redo', x), 'redo1') : r.undo ? b2(T('撤销改动'), () => auto1('undo', x), 'rev') : null)
  const say = r.st === 'miss' ? T('未运行，当时没有打开 Moyyi') : C(r.say)
  return h('section', { key: r.id, 'data-f': 'r' + r.id, class: `rni s-${st}${op ? ' op' : ''}` }, h('i', { class: 'nd' }, st === 'run' ? spin(T('运行中')) : null),
    h(can && !act1 ? 'button' : 'div', { key: 'h' + (can && !act1), type: can && !act1 ? 'button' : undefined, class: 'rnh', 'aria-expanded': can && !act1 ? String(op) : undefined, onclick: can && !act1 ? () => { S.ex['r' + r.id] = !op; draw() } : undefined }, h('time', null, atOf(r.at)), op ? h('span', null, st === 'run' ? h('span', { 'data-t': r.at }, time(Date.now() - r.at)) : st === 'ask' ? r.sign ? T('等待登录') : T('等待批准') : '') : h('span', { title: say }, say), can && !act1 ? h('i', { class: 'cv' + (op ? ' o' : '') }, ic('chev', 14)) : null, st === 'run' ? btn(T('停止'), () => auto1('stop', x)) : null),
    op ? h('div', { key: 'b', class: 'rnb', 'data-in': '1' }, st === 'run' ? h('ul', { class: 'stl' }, r.later || !r.steps?.length ? h('li', { class: 'now' }, stepOf(r)) : r.steps.map((p, k) => h('li', { key: (p.kind ?? '') + p.x, class: k === r.steps.length - 1 ? 'now' : '', 'data-in': '1' }, k === r.steps.length - 1 ? stepOf(r) : p.kind ? `${VERB[p.kind]} ${p.note || saidOf(p).split('\n')[0].slice(0, 80)}` : C(p.x)))) : null,
      st === 'ask' ? [h('p', null, C(r.x)), riskTags(r.risk), r.f?.length ? wireForm(r.f) : r.code ? h('pre', { class: 'cd1' }, hot(r.risk ? r.code : r.code.split('\n').map((y) => C(y)).join('\n'), r.risk?.hot)) : null, h('div', { class: 'bs' }, r.q ? btn(T('回答'), () => auto1('talk', x, { r: r.id }), 'pr') : r.sign ? wireSignBtns(r, () => auto1('no', x)) : [btn(T('拒绝'), () => auto1('no', x)), btn(T('允许一次'), () => auto1('yes', x), 'pr')])] : null,
      st === 'bad' ? [h('p', { class: 'bad' }, (r.x || r.say).split('\n').map((y) => C(y)).join('\n')), (r.f ?? []).map((f) => fileOne(x, r, f)), r.f?.length ? ends() : null, i === 0 ? h('div', { class: 'bs' }, btn(T('重试'), () => auto1('run', x))) : null] : null,
      st === 'ok' || st === 'none' ? [h('div', { class: 'md' }, md(C(r.x || r.say), link)), (r.f ?? []).map((f) => fileOne(x, r, f)), ends()] : null) : null)
}
/** 改过的文件，点开就地看改了哪几行。哪几行点开时才去拿 */
function fileOne(x, r, f) { const k = 'f' + r.id + f.p, op = S.ex[k] && !r.lost, got = S.ran?.[r.id]?.find((y) => y.p === f.p); return h('div', { key: f.p, class: 'fx1' + (r.off ? ' off' : '') }, h('button', { type: 'button', class: 'fl', 'aria-expanded': String(!!op), disabled: !!r.lost, onclick: () => { S.ex[k] = !op; if (!op && !got) auto1('see', x, { r: r.id }); draw() } }, ic('file', 15), h('span', null, f.p), r.off ? h('small', null, T('已撤销')) : stat(f)), op && got ? h('div', { class: 'dfx', 'data-in': '1' }, got.h.map(([m, t], i) => m === '@' ? i ? h('div', { class: 'g' }, C(t) || '⋯') : null : h('div', { class: m === '+' ? 'a' : m === '-' ? 'd' : '' }, h('i', null, m), t))) : null) }

/* 新对话页 */
/** 话里写了每天、每周这样的时间，给一个开关：打开后发送，就新建成自动化任务；不开就是普通的一次对话 */
const every = (q) => { const re = /每|工作日|every|daily|weekly|monthly|hourly|weekday/i, p = re.test(q) ? readWhen(q) : null; return p && re.test(p.l.map(([a, b]) => q.slice(a, b)).join('')) ? p : null }
const repChip = (q) => { const p = every(q); if (!p) { S.rep = false; return null } return h('button', { key: 'rep', type: 'button', class: 'ob rep' + (S.rep ? ' on' : ''), 'data-in': '1', 'aria-pressed': String(!!S.rep), title: S.rep ? T('发送后新建为自动化任务') : T('点一下，按这个时间定期运行'), onclick: () => { S.rep = !S.rep; draw(); focus() } }, ic(S.rep ? 'check' : 'time', 16), T`${whenOf(p.w)} 运行`) }
/** 开头点的名已经选成了 Agent，不留在任务内容里。点的是别人就不动 */
const bare1 = (x, a) => { const m = /^@(claude(?:\s*code)?|codex)(?![\w-])[\s，,、：:]*/i.exec(x); return m && m[1].toLowerCase().startsWith(a) && x.slice(m[0].length) || x }
/** 在这里选的模型、强度和权限都带过去；自动化任务不能用完全权限 */
function repSend(q) { const p = every(q), w = crew(null)[0], a = FREE.includes(w) ? w : FREE[0], x = bare1(taskOf(q, p.l), a) || q, o = S.set.mod?.[a], pm = S.perm ?? S.set.perm; post({ c: 'auto', do: 'new', x: { x, t: titleOf(x), w: p.w, ws: S.ws, a, mod: o ? { [a]: { ...o } } : {}, perm: pm === 'free' ? 'work' : pm } }); S.rep = false; S.perm = null; delete S.pin[key()]; S.draft[key()] = ''; focus(); draw() }
/** 输入框下面只有这一行，不管有多少件：几项待处理，点开再看。没有就不出现；运行中的看侧边栏 */
function waitLine(off) { // 开始打字就淡出，位置留着，输入框不会跳
  const L = [...S.chats.values()].sort((a, b) => b.at - a.at), A = S.autos ?? [], c1 = (c) => ({ k: c.id, t: c.t, x: C(c.say) ?? needs(c), go: () => open(c.id) }), a1 = (x) => ({ k: x.id, t: x.t, x: lineOf(x), go: () => autos(x.id) }), l = [...L.filter((c) => c.wait).map(c1), ...A.filter((x) => needy(x) || fell(x)).map(a1)], op = S.menu === 'wt'
  return !l.length ? null : h('div', { key: 'wtl', class: 'wtl' + (off ? ' off' : ''), inert: off }, h('div', { class: 'pw' }, h('button', { type: 'button', class: 'ob', 'aria-haspopup': 'menu', 'aria-expanded': String(op), onclick: () => { if (l.length === 1) return l[0].go(); S.menu = op ? null : 'wt'; draw() } }, h('i', { class: 'sl0' }, h('i', { class: 'dt' })), T`${l.length} 项待处理`),
    op ? h('div', { class: 'po', role: 'menu' }, l.map((x) => h('button', { key: x.k, type: 'button', class: 'mi', role: 'menuitem', onclick: x.go }, h('span', null, x.t, h('small', null, x.x))))) : null))
}

/* 位置变了就滑过去，新出现的淡入，值变了闪一下 */
const less0 = matchMedia('(prefers-reduced-motion:reduce)'), seen0 = new WeakSet(), last0 = new WeakMap(), EASE = 'cubic-bezier(.2,.8,.2,1)', top1 = { zIndex: 1, backgroundColor: 'var(--bg)' }, BOX1 = '.gp,.aus,.aub'
/** 动一下。窗口被盖住时系统会把动画停在开头，所以看不见时不动，到点了不管走没走完都直接放到位 */
const move1 = (e, k, o) => { if (document.hidden) return; const a = e.animate(k, { easing: EASE, ...o }); setTimeout(() => a.cancel(), o.duration + 120) }
/** 画之前记下：每一行在哪，有哪几列 */
/** 去哪里找会动的行。对话内容里没有，长对话有几万个节点，每次重画都不去翻 */
const parts1 = (root) => S.v !== 'talk' ? [root] : [...(root.firstElementChild?.children ?? [])].flatMap((x) => x.matches('.mn') ? [...x.children].filter((y) => !y.matches('.scr')) : x.matches('.pn') ? [] : [x]), seek1 = (l, q) => l.flatMap((z) => [...(z.matches(q) ? [z] : []), ...z.querySelectorAll(q)])
const spots = (root, l = parts1(root)) => less0.matches ? null : Object.assign(new Map(seek1(l, '[data-f]').map((e) => [e.dataset.f, e.getBoundingClientRect().top])), { box: new Set(seek1(l, BOX1)) })
function glide(root, was) {
  const still1 = !was || S.gl !== S.v || S.gw !== innerWidth, sift1 = S.gq !== S.aq; S.gl = S.v; S.gw = innerWidth; S.gq = S.aq; slide(root, still1); if (less0.matches) return; const l = parts1(root)
  const whole = (e) => { const b = e.closest(BOX1); return !!b && !was?.box.has(b) } // 整列都是刚出现的，直接显示。只有真正新加的、展开后露出来的才淡入
  for (const e of seek1(l, '[data-f]')) { if (still1 || whole(e)) continue; const a = was.get(e.dataset.f); if (a === undefined) { if (!sift1 || !e.closest('.aus')) move1(e, [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'none' }], { duration: 260 }); continue } for (const n of e.getAnimations()) if (n.id === 'gl') n.cancel(); const y = a - e.getBoundingClientRect().top, z = Math.abs(y) > 70 && top1; if (Math.abs(y) > 1) move1(e, [{ transform: `translateY(${y}px)`, ...z }, { transform: 'none', ...z }], { id: 'gl', duration: 260 }) }
  for (const e of seek1(l, '[data-in]')) { if (seen0.has(e)) continue; seen0.add(e); if (still1 || whole(e)) continue; const up = e.dataset.in === 'up'; move1(e, [{ opacity: 0, transform: up ? 'translate(-50%,12px)' : 'translateY(-5px)' }, { opacity: 1, transform: up ? 'translate(-50%,0)' : 'none' }], { duration: 200 }) }
  for (const e of seek1(l, '[data-pulse]')) { const v = e.dataset.pulse, o = last0.get(e); last0.set(e, v); if (o !== undefined && o !== v && v) move1(e, [{ backgroundColor: 'color-mix(in srgb,var(--fc) 20%,transparent)' }, { backgroundColor: 'transparent' }], { duration: 700, easing: 'ease-out' }) }
}

/* 右侧面板，对话和自动化任务用同一套：打开时从右边滑入，关闭时往右收回，数值在 PAN 里。
   一关左边就排好，只动这一次；收回的那一层盖在上面，点不到，也不挡下面。中途再点，从当时的位置接着走 */
const PAN = { in: 280, out: 180, x: 28 }
let pan0 = null // 上次画的面板 v，后面压暗的一层 sc，在哪一页 at
function sideOut(sc, pn) {
  const at = [S.v, S.v === 'talk' ? S.cur : '', innerWidth].join(); clearTimeout(pn || pan0?.at !== at ? pan0?.t : 0)
  if (pn) { pan0 = { v: pn, sc, at }; return [sc, pn] }
  if (pan0?.at !== at || less0.matches || document.hidden) { clearTimeout(pan0?.t); pan0 = null; return [sc, null] }
  if (!pan0.t) { const off = (v) => v && { ...v, props: { ...v.props, class: v.props.class + ' out', inert: true, 'aria-hidden': 'true', onclick: undefined } }; pan0.v = off(pan0.v); pan0.sc = off(pan0.sc); pan0.t = setTimeout(() => { pan0 = null; paint() }, PAN.out) } // 到点就拿走，不等动画
  return [sc ?? pan0.sc, pan0.v]
}
function slide(root, still1) {
  const e = root.querySelector(':scope>.ap>.pn'), sc = e && root.querySelector(':scope>.ap>.sc'), out = !!e?.classList.contains('out')
  for (const n of [e, sc]) { if (!n || n.out === out) continue; const first = n.out === undefined; n.out = out; if (less0.matches || document.hidden || first && (still1 || out)) continue
    const c = getComputedStyle(n), away = { opacity: 0, ...(n === e && { transform: `translateX(${PAN.x}px)` }) }, home = { opacity: 1, ...(n === e && { transform: 'none' }) }, from = first ? away : { opacity: c.opacity, ...(n === e && { transform: c.transform }) }
    for (const a of n.getAnimations()) if (a.id === 'pn') a.cancel(); const a = n.animate([from, out ? away : home], { id: 'pn', duration: out ? PAN.out : PAN.in, easing: EASE, fill: out ? 'forwards' : 'none' }); if (!out) setTimeout(() => a.cancel(), PAN.in + 120) }
}
