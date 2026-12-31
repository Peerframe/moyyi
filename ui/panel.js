'use strict'
/* 右侧：预览、改动、过程。改动的某一行、预览里的某一处，都能写一条意见，写完附在输入框里一起发 */
const TABS = tt(() => [['view', T('预览')], ['diff', T('改动')], ['trace', T('过程')]])
const reveal = (tab) => { S.tab = tab; S.file = true; S.note = S.hit = null; if (narrow()) S.side = false; draw() }
const steps0 = (c) => turns(c).some((z) => z.k === 'ag' && z.parts.some((p) => p.kind && p.kind !== 'quiet'))
/** 右侧有没有东西可看 */
const hasPanel = () => !!files().length || steps0(chat())
const lastJob = (c) => items(c).findLast((x) => x.k === 'ag')?.job

/* 样子：从后台要来，记着。文件又变过就重新要 */
const stamp = (c, job) => { const z = items(c).findLast((x) => x.k === 'ag' && x.job === job); return `${z?.id}.${z?.at ?? 0}.${z?.off?.length ?? 0}` }
const VIEWS = new Map(), LOOKS = new Map()
function previews(c, job) { const k = `${c.id}|${job}`, s = stamp(c, job), v = VIEWS.get(k); if (v?.s !== s) { VIEWS.set(k, { s, l: v?.l ?? [] }); post({ c: 'views', id: c.id, job }) } return VIEWS.get(k).l }
function look1(c, job, p, was) { const s = stamp(c, job), k = `${c.id}|${job}|${p}|${!!was}`, v = LOOKS.get(k); if (v?.s !== s) { LOOKS.set(k, { s, v: v?.v }); post({ c: 'view', id: c.id, job, p, was: !!was, s }) } return LOOKS.get(k).v }
const has = (v) => !!(v && (v.html || v.url || v.x))
function viewGot(m) {
  if (m.e === 'views') { const v = VIEWS.get(`${m.id}|${m.job}`); if (v) v.l = m.l; return }
  for (const k of LOOKS.keys()) if (!k.startsWith(m.id + '|')) LOOKS.delete(k) // 别的对话的不占着内存
  const v = LOOKS.get(`${m.id}|${m.job}|${m.p}|${m.was}`); if (v && v.s === m.s) v.v = m
}
/** 画出来。页面放在一个不能运行脚本的框里，按电脑或手机的宽度排好，再整个缩放到放得下 */
function stage(v, key, phone, on) {
  if (v.url) return h('span', { key, class: 'vi' }, h('img', { src: v.url, alt: '' }), on)
  if (v.x) return h('span', { key, class: 'vd' }, h('div', { class: 'md' }, md(v.x, () => {})))
  return h('span', { key: key + !!phone, class: 'vf' + (phone ? ' ph1' : ''), 'data-w': phone ? 390 : 1280, 'data-h': phone ? 844 : 960 }, h('iframe', { sandbox: 'allow-same-origin', tabindex: -1, 'aria-hidden': 'true', srcdoc: v.html, scrolling: 'no' }), on)
}
const FIT = new ResizeObserver(() => fitViews())
function fitViews(root = document) { for (const e of root.querySelectorAll('.vf')) { if (!e.seen) { e.seen = 1; FIT.observe(e) } const w = +e.dataset.w, H = +e.dataset.h, k = e.clientWidth / w, f = e.firstChild; if (!k || e.k === k) continue; e.k = k; f.style.width = w + 'px'; f.style.height = H + 'px'; f.style.transform = `scale(${k})`; if (!e.closest('.fg')) e.style.height = Math.round(H * k) + 'px' } }

/* 选中页面里的一处 */
const NAME1 = tt(() => ({ a: T('链接'), button: T('按钮'), img: T('图片'), picture: T('图片'), svg: T('图标'), video: T('视频'), input: T('输入框'), textarea: T('输入框'), select: T('选项'), p: T('段落'), li: T('列表项'), ul: T('列表'), ol: T('列表'), nav: T('导航'), header: T('页头'), footer: T('页脚'), form: T('表单'), table: T('表格'), blockquote: T('引用'), label: T('标签') }))
function pathTo(e, d) {
  const esc = (x) => CSS.escape(x), one = (s) => { try { return d.querySelectorAll(s).length === 1 } catch { return false } }, parts = []
  for (let n = e; n && n !== d.documentElement && parts.length < 6; n = n.parentElement) {
    if (n.id && one('#' + esc(n.id))) { parts.unshift('#' + esc(n.id)); return parts.join(' > ') }
    const t = n.tagName.toLowerCase(), k = [...n.classList].slice(0, 2).map((x) => '.' + esc(x)).join(''), same = n.parentElement ? [...n.parentElement.children].filter((x) => x.tagName === n.tagName) : []; parts.unshift(t + k + (same.length > 1 ? `:nth-of-type(${same.indexOf(n) + 1})` : '')); if (one(parts.join(' > '))) return parts.join(' > ')
  }
  return parts.join(' > ')
}
function under1(e) {
  const box = e.currentTarget.closest('.vf'), f = box?.querySelector('iframe'), d = f?.contentDocument; if (!d) return
  const b = box.getBoundingClientRect(), k = box.clientWidth / +box.dataset.w; let n = d.elementFromPoint((e.clientX - b.left) / k, (e.clientY - b.top) / k); if (!n || n === d.documentElement) return
  n = n.closest('a,button,img,svg,video,input,textarea,select,h1,h2,h3,h4,h5,h6,p,li,label,blockquote') ?? n
  const r = n.getBoundingClientRect(), t = n.tagName.toLowerCase(), css = f.contentWindow.getComputedStyle(n), btn = t === 'a' && (/btn|button/i.test(n.className) || (css.display !== 'inline' && (css.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(css.borderTopWidth) > 0)))
  const name = btn ? T('按钮') : /^h\d$/.test(t) ? T('标题') : NAME1[t] ?? T('区域'), x = (n.getAttribute('alt') || n.innerText || n.textContent || '').replace(/\s+/g, ' ').trim()
  return { r: [r.left / +box.dataset.w * 100, r.top * k, r.width / +box.dataset.w * 100, r.height * k], e: name + (x && name !== T('区域') ? T`“${x.length > 24 ? x.slice(0, 24) + '…' : x}”` : ''), n: name, s: pathTo(n, d) }
}
const ring1 = (o, on) => h('i', { class: 'pick' + (on ? ' on' : ''), style: `left:${o.r[0]}%;top:${o.r[1]}px;width:${o.r[2]}%;height:${o.r[3]}px` }, h('em', { class: o.r[1] < 26 ? 'lo' : '' }, o.n))

/* 意见 */
const notes = () => S.notes[key()] ?? []
const same1 = (n, p, l, old) => n && n.p === p && n.l === l && !!n.old === !!old
function noteOn(n) { S.note = { ...n, x: '' }; draw(); focus('nt') }
function noteAdd() { const n = S.note; if (!n?.x.trim()) return; const { r, n: _, ...keep } = n; S.notes[key()] = [...notes(), { ...keep, x: n.x.trim() }]; S.note = S.hit = null; draw(); focus() }
const noteBox = () => h('div', { key: 'nb', class: 'nb' }, h('textarea', { id: 'nt', rows: 1, 'aria-label': T('意见'), placeholder: T('说明需要修改的地方'), value: S.note.x, oninput: (e) => { S.note.x = e.target.value; draw() }, onkeydown: (e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); noteAdd() } if (e.key === 'Escape') { e.stopPropagation(); S.note = null; draw() } } }), h('div', { class: 'bs' }, h('button', { class: 'bt', onclick: () => { S.note = null; draw() } }, T('取消')), h('button', { class: 'bt pr', disabled: !S.note.x.trim(), onclick: noteAdd }, T('添加意见'))))
/** 意见写在哪一处 */
const spot = (n) => n.e ?? (n.l ? T`${n.old ? T('修改前 ') : ''}第 ${n.l} 行` : '')
const noteList = (l, drop) => h('div', { class: 'ctx' }, l.map((n, i) => h('span', { title: n.x }, h('b', null, base(n.p)), spot(n), h('i', null, n.x), drop ? h('button', { type: 'button', 'aria-label': T`移除意见：${n.x}`, onclick: () => drop(i) }, ic('x', 13)) : null)))

/* 改动 */
/** 一删一加挨着的两行，只标出真正不一样的那一截 */
function apart(a, b) { let i = 0, j = 0; const n = Math.min(a.length, b.length); while (i < n && a[i] === b[i]) i++; while (j < n - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++; return i + j < 3 || (i + j) / Math.max(a.length, b.length) < .3 ? undefined : [i, j] }
const cutAt = (t, m) => { if (!m) return t; const [i, j] = m, e = t.length - j; return e > i ? [t.slice(0, i), h('mark', null, t.slice(i, e)), t.slice(e)] : t }
const LINES = new WeakMap()
/** 每一行的行号，还有要标的那一截。算一次就记着 */
function numbered(f) {
  if (LINES.has(f.h)) return LINES.get(f.h); let [o, n] = f.n ?? []; const out = f.h.map(([m, t, a, b]) => { if (m === '@') { o = a; n = b; return { m, t } } const r = { m, t, l: m === '-' ? o : n }; if (m !== '+' && o !== undefined) o++; if (m !== '-' && n !== undefined) n++; return r })
  for (let i = 0; i < out.length; i++) if (out[i].m === '-') { let a = i; while (out[i + 1]?.m === '-') i++; const d = i - a + 1; let k = 0; while (out[i + 1 + k]?.m === '+') k++; if (d === k) for (let x = 0; x < d; x++) { const w = apart(out[a + x].t, out[i + 1 + x].t); if (w) out[a + x].w = out[i + 1 + x].w = w } i += k }
  LINES.set(f.h, out); return out
}
const stat = (f) => f.gone ? h('b', { class: 'm' }, T('已删除')) : f.bin || (!f.add && !f.del) ? h('b', null, f.was ? T('重命名') : f.made ? T('新建') : T('已修改')) : [f.add ? h('b', { class: 'p' }, '+' + f.add) : null, f.del ? h('b', { class: 'm' }, '−' + f.del) : null]
function diffBody(c, J) {
  const one = J.length > 1 && S.span === 'job', all = files(one ? J.at(-1) : undefined), l = [...all.filter((f) => !f.by), ...all.filter((f) => f.by)], cut = (p) => { const i = p.lastIndexOf('/') + 1; return [p.slice(0, i), p.slice(i)] }
  const row = (f, x) => { if (x.m === '@') return h('div', { class: 'dl g' }, h('i'), h('u'), h('span', null, x.t || '⋯')); const old = x.m === '-', on = same1(S.note, f.p, x.l, old) && S.note.q === x.t.trim().slice(0, 300)
    return [h('div', { class: 'dl' + (x.m === '+' ? ' a' : old ? ' r' : '') + (on ? ' on' : '') }, h('button', { type: 'button', class: 'ln0', tabindex: -1, 'aria-label': T`对${x.l ? T`第 ${x.l} 行` : T('这一行')}提意见`, title: T('提意见'), onclick: () => noteOn({ p: f.p, l: x.l, old, q: x.t.trim().slice(0, 300) }) }, x.l ?? '', ic('plus', 13)), h('u', null, old ? '−' : x.m), h('span', null, cutAt(x.t, x.w))), on ? noteBox() : null] }
  return [J.length > 1 ? h('div', { key: 'sp', class: 'pbar' }, h('div', { class: 'sg', role: 'group', 'aria-label': T('改动范围') }, [['job', T('本次')], ['all', T('整个对话')]].map(([k, t]) => h('button', { class: 'mc' + (S.span === k ? ' on' : ''), 'aria-pressed': String(S.span === k), onclick: () => { S.span = k; draw() } }, t)))) : null,
    h('div', { class: 'pb', key: 'pb' + c.id + (one ? J.at(-1) : '') }, l.map((f, i) => { const op = !S.fold[f.p], [d, n] = cut(f.p); return h('section', { key: f.p, class: 'dg', 'data-p': f.p }, f.by && !l[i - 1]?.by ? h('p', { class: 'by' }, T('以下文件在运行命令期间变化')) : null,
      h('h3', null, h('button', { class: 'dh', 'aria-expanded': String(op), title: f.was ? `${f.was} → ${f.p}` : f.p, onclick: () => { S.fold[f.p] = op; draw() } }, h('i', { class: 'cv' + (op ? ' o' : '') }, ic('chev', 14)), h('span', { class: 'fn' + (f.gone ? ' gn' : '') }, d ? h('small', null, d) : null, h('span', null, n)), f.add ? h('b', { class: 'p' }, '+' + f.add) : null, f.del ? h('b', { class: 'm' }, '−' + f.del) : null, f.gone ? h('b', { class: 'm' }, T('已删除')) : null), f.gone ? null : h('button', { class: 'ib', 'aria-label': T('在访达中显示 ') + n, title: T('在访达中显示'), onclick: () => post({ c: 'show', path: f.p[0] === '/' ? f.p : `${c.ws}/${f.p}` }) }, ic('folder', 16))),
      !op ? null : !f.h.length ? h('p', null, f.bin ? shot(c, f) ?? T('非文本文件，无法逐行显示') : f.was ? T`仅重命名，原名为 ${f.was}` : T('空文件')) : h('div', { class: 'df' }, numbered(f).map((x) => row(f, x)))) }), l.length ? null : h('p', { class: 'nov1' }, T('没有改动'))),
    c.back && c.back.job === J.at(-1) ? h('div', { key: 'pf', class: 'pf' }, h('span', null, J.length > 1 ? T('最近一次改动') : T`${c.back.n} 个文件`), undo(c)) : null]
}

/* 预览 */
function viewBody(c, l) {
  const job = lastJob(c), p = l.includes(S.vp) ? S.vp : l[0]; if (!p) return h('div', { key: 'vb', class: 'pb' }, h('p', { class: 'nov1' }, T('这次改动没有可预览的页面或图片')))
  const was = look1(c, job, p, true), old = !!S.was && has(was), v = look1(c, job, p, old), html = !!v?.html, phone = html && S.phone, pick = !old && (html || v?.url) && S.pick !== false, n = S.note?.at === 'view' && S.note.p === p ? S.note : null
  const go = (e) => { const f = e.currentTarget.closest('.vf')?.querySelector('iframe'); if (f) { const y = f.contentWindow.scrollY; f.contentWindow.scrollBy(0, e.deltaY / (f.parentNode.k || 1)); if (f.contentWindow.scrollY !== y) { e.preventDefault(); if (S.hit || n) { S.hit = null; if (n) S.note = null; draw() } } } }
  const over = h('span', { class: 'vo' + (pick ? ' pk' : ''), onwheel: html ? go : undefined, onpointermove: pick && html ? (e) => { const o = under1(e); if (o?.s !== S.hit?.s) { S.hit = o; draw() } } : undefined, onpointerleave: () => { if (S.hit) { S.hit = null; draw() } }, onclick: pick ? (e) => { const o = html ? under1(e) : { e: T('图片'), n: T('图片') }; if (o) noteOn({ at: 'view', p, e: o.e, s: o.s, n: o.n, r: o.r }) } : undefined }, pick && html && S.hit && S.hit.s !== n?.s ? ring1(S.hit) : null, n?.r ? ring1(n, 1) : null)
  return [l.length > 1 ? h('div', { key: 'vl', class: 'pbar fls' }, l.map((x) => h('button', { class: 'mc' + (x === p ? ' on' : ''), title: x, 'aria-pressed': String(x === p), onclick: () => { S.vp = x; S.note = S.hit = null; draw() } }, base(x)))) : null,
    h('div', { key: 'vt', class: 'pbar' }, has(was) ? seg(T('对比'), [[false, T('修改后')], [true, T('修改前')]], old, (k) => { S.was = k; S.note = S.hit = null; draw() }) : h('b', null, base(p)), html ? seg(T('宽度'), [[false, T('电脑')], [true, T('手机')]], !!S.phone, (k) => { S.phone = k; S.note = S.hit = null; draw() }) : null, h('div', { class: 'r' }, html && !old ? h('button', { class: 'bt' + (pick ? ' on' : ''), 'aria-pressed': String(pick), onclick: () => { S.pick = !pick; S.hit = S.note = null; draw() } }, T('选择元素')) : null, h('button', { class: 'ib', 'aria-label': T`打开 ${base(p)}`, title: T('用默认程序打开'), onclick: () => post({ c: 'view', do: 'open', id: c.id, job, p }) }, ic('web', 16)))),
    h('div', { key: 'vb', class: 'pb vb' }, has(v) ? stage(v, `${p}${old}`, phone, v.x ? null : over) : v ? h('p', { class: 'nov1' }, v.blank ? T('此页面需要运行脚本，无法在此预览。可以打开查看。') : T('无法预览')) : null, n ? noteBox() : null, html ? h('p', { class: 'nov2' }, pick ? T('点击页面中的元素，写下修改意见。预览不联网，也不运行脚本。') : T('预览不联网，也不运行脚本。')) : v?.url && !old && !n ? h('p', { class: 'nov2' }, T('点击图片，写下修改意见。')) : null)]
}

/* 过程：按谁做的分段 */
const KIND1 = { draw: 'file', run: 'cmd', read: 'file', edit: 'pen', find: 'find', web: 'net', help: 'bot', note: 'pen', app: 'ext', other: 'ext' }
Object.assign(I, { cmd: '<path d="M4 5.500L7.500 9 4 12.500M9.500 12.500H14"/>', pen: '<path d="M3.500 14.500l.7-3L12 3.700l2.300 2.300-7.800 7.800z"/>' })
const worked = (z) => z.parts.filter((p) => p.kind && p.kind !== 'quiet'), short1 = (ms) => ms === undefined ? '' : ms < 1000 ? T('不到 1 秒') : time(ms), first1 = (x) => x.split('\n')[0]
function traceBody(c) {
  const l = turns(c), ag = l.filter((z) => z.k === 'ag'), z = items(c).at(-1), wait = z?.k === 'end' && !z.ok, text = () => l.map((x) => x.k === 'ho' ? T`交给 ${by({ a: x.b, n: x.n })}：${x.x}` : [T`${by(x)}，${time(spent([x]))}`, ...worked(x).map((p) => `- ${VERB[p.kind]} ${first1(p.x)}${p.ms === undefined ? '' : T`（${short1(p.ms)}）`}${p.said === 2 ? T('，已拒绝') : p.said === 3 ? T('，已拦截') : p.bad ? T('，失败') : ''}`)].join('\n')).join('\n\n')
  return [h('div', { key: 'tb', class: 'pb' }, h('div', { class: 'tl0' }, ag.map((x) => { const p = l[l.indexOf(x) - 1]; return h('section', { key: x.id }, h('h3', null, h('i', { class: 'd d-' + x.a }), by(x), h('time', { 'data-t': x.live && x.since ? x.since - x.ms : undefined }, time(spent([x])))), p?.k === 'ho' ? h('div', { class: 'tr' }, ic('hand', 15), h('span', { title: p.ask ?? p.x }, p.ask ? T`收到任务：${C(p.ask)}` : T`收到${CL(p.x)}`)) : null, worked(x).map((s) => h('div', { class: 'tr' }, s.on ? h('i', { class: 'sp' }) : ic(KIND1[s.kind], 15), h('span', { title: s.x }, VERB[s.kind] + ' ', h('code', null, first1(saidOf(s)))), h('time', { class: s.said === 2 || s.said === 3 || s.bad ? 'b' : '' }, s.said === 2 ? T('已拒绝') : s.said === 3 ? T('已拦截') : s.bad ? T('失败') : short1(s.ms)))), worked(x).length ? null : h('div', { class: 'tr' }, ic('info', 15), h('span', null, T('仅回复，没有使用工具')))) }),
    wait ? h('section', { key: T('你') }, h('h3', null, h('i', { class: 'd' }), T('你'), h('time', null, T('等待确认')))) : null)),
    h('div', { key: 'tf', class: 'pf' }, h('span', null, T`共 ${time(spent(ag))}`), h('button', { class: 'bt', onclick: (e) => { const b = e.currentTarget; post({ c: 'copy', x: text() }); b.classList.add('ok'); setTimeout(() => b.classList.remove('ok'), 1400) } }, T('拷贝过程')))]
}

function panel() {
  const c = chat(), J = jobs(), job = lastJob(c), l = c.plug ? [] : previews(c, job), tabs = TABS.filter(([k]) => k === 'diff' ? J.length : k === 'view' ? l.length : steps0(c)), at = tabs.some(([k]) => k === S.tab) ? S.tab : tabs[0]?.[0] ?? 'diff'
  return h('aside', { key: 'pn', class: 'pn' + (S.W < 1080 ? ' ov' : ''), 'aria-label': TABS.find(([k]) => k === at)[1] }, h('div', { class: 'ph' }, h('div', { class: 'tbs', role: 'tablist' }, tabs.map(([k, t]) => h('button', { role: 'tab', 'aria-selected': String(k === at), class: k === at ? 'on' : '', onclick: () => reveal(k) }, t))), h('button', { class: 'ib', 'aria-label': T('关闭'), title: T('关闭'), onclick: () => { S.file = false; S.note = S.hit = null; draw() } }, ic('x'))),
    at === 'view' ? viewBody(c, l) : at === 'trace' ? traceBody(c) : diffBody(c, J))
}
