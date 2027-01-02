'use strict'
/* 右侧：预览、改动、过程。改动的某一行、预览里的某一处，都能写一条意见，写完附在输入框里一起发 */
const TABS = tt(() => [['view', T('预览')], ['diff', T('改动')], ['trace', T('过程')]])
/** 打开右侧。job 是看哪件事的，空的是最近一件；z 是过程里翻到哪一段 */
const reveal = (tab, job = S.job, z) => { S.tab = tab; S.job = job; S.span = 'job'; S.goto = z; S.file = true; S.note = S.hit = null; if (narrow()) S.side = false; draw() }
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
/** 画出来。页面放在一个不能运行脚本的框里，按电脑或手机的宽度排好，再整个缩放到放得下。
    卡片里的扁一些：页面也按那个高度排，垂直居中的内容才会在中间，不会只看到上面一片空白 */
function stage(v, key, phone, on) {
  if (v.url) return h('span', { key, class: 'vi' }, h('img', { src: v.url, alt: '' }), on)
  if (v.x) return h('span', { key, class: 'vd' }, h('div', { class: 'md' }, md(v.x, () => {})))
  return h('span', { key: key + !!phone, class: 'vf' + (phone ? ' ph1' : ''), 'data-w': phone ? 390 : 1280, 'data-h': phone ? 844 : 960 }, h('iframe', { sandbox: 'allow-same-origin', tabindex: -1, 'aria-hidden': 'true', srcdoc: v.html, scrolling: 'no' }), on)
}
const FIT = new ResizeObserver(() => fitViews())
function fitViews(root = document) { for (const e of root.querySelectorAll('.vf')) { if (!e.seen) { e.seen = 1; FIT.observe(e) } const w = +e.dataset.w, H = +e.dataset.h, k = e.clientWidth / w, f = e.firstChild, box = e.closest('.fg') && e.clientHeight, s = `${k}/${box}`; if (!k || e.s === s) continue; e.s = s; e.k = k; f.style.width = w + 'px'; f.style.height = (box ? Math.round(box / k) : H) + 'px'; f.style.transform = `scale(${k})`; if (!box) e.style.height = Math.round(H * k) + 'px' } }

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
const noteList = (l, drop) => h('div', { key: 'ctx', class: 'ctx' }, l.map((n, i) => h('span', { title: n.x }, h('b', null, base(n.p)), spot(n), h('i', null, n.x), drop ? h('button', { type: 'button', 'aria-label': T`移除意见：${n.x}`, onclick: () => drop(i) }, ic('x', 13)) : null)))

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
function diffBody(c, J, job) {
  const one = S.span === 'job', all = files(one ? job : undefined), l = [...all.filter((f) => !f.by), ...all.filter((f) => f.by)], cut = (p) => { const i = p.lastIndexOf('/') + 1; return [p.slice(0, i), p.slice(i)] }
  const row = (f, x) => { if (x.m === '@') return h('div', { class: 'dl g' }, h('i'), h('u'), h('span', null, C(x.t) || '⋯')); const old = x.m === '-', on = same1(S.note, f.p, x.l, old) && S.note.q === x.t.trim().slice(0, 300)
    return [h('div', { class: 'dl' + (x.m === '+' ? ' a' : old ? ' r' : '') + (on ? ' on' : '') }, h('button', { type: 'button', class: 'ln0', tabindex: -1, 'aria-label': T`对${x.l ? T`第 ${x.l} 行` : T('这一行')}提意见`, title: T('提意见'), onclick: () => noteOn({ p: f.p, l: x.l, old, q: x.t.trim().slice(0, 300) }) }, x.l ?? '', ic('plus', 13)), h('u', null, old ? '−' : x.m), h('span', null, cutAt(x.t, x.w))), on ? noteBox() : null] }
  return [J.length > 1 ? h('div', { key: 'sp', class: 'pbar' }, h('div', { class: 'sg', role: 'group', 'aria-label': T('改动范围') }, [['job', T('本次')], ['all', T('整个对话')]].map(([k, t]) => h('button', { class: 'mc' + (S.span === k ? ' on' : ''), 'aria-pressed': String(S.span === k), onclick: () => { S.span = k; draw() } }, t)))) : null,
    h('div', { class: 'pb', key: 'pb' + c.id + (one ? job : '') }, l.map((f, i) => { const op = !(S.fold[f.p] ?? l.length > 5), [d, n] = cut(f.p); return h('section', { key: f.p, class: 'dg', 'data-p': f.p }, f.by && !l[i - 1]?.by ? h('p', { class: 'by' }, T('以下文件在运行命令期间变化')) : null,
      h('h3', null, h('button', { class: 'dh', 'aria-expanded': String(op), title: f.was ? `${f.was} → ${f.p}` : f.p, onclick: () => { S.fold[f.p] = op; draw() } }, h('i', { class: 'cv' + (op ? ' o' : '') }, ic('chev', 14)), h('span', { class: 'fn' + (f.gone ? ' gn' : '') }, d ? h('small', null, d) : null, h('span', null, n)), f.gone ? [f.del ? h('b', { class: 'm' }, '−' + f.del) : null, stat(f)] : stat(f)), f.gone ? null : h('button', { class: 'ib', 'aria-label': T('在访达中显示 ') + n, title: T('在访达中显示'), onclick: () => post({ c: 'show', path: f.p[0] === '/' ? f.p : `${c.ws}/${f.p}` }) }, ic('folder', 16))),
      !op ? null : !f.h.length ? h('p', null, f.bin ? shot(c, f) ?? T('非文本文件，无法逐行显示') : f.was ? T`仅重命名，原名为 ${f.was}` : T('空文件')) : h('div', { class: 'df' }, numbered(f).map((x) => row(f, x)))) }), l.length ? null : h('p', { class: 'nov1' }, T('没有改动')))]
}

/* 预览 */
function viewBody(c, l) {
  const job = lastJob(c), p = l.includes(S.vp) ? S.vp : l[0]; if (!p) return h('div', { key: 'vb', class: 'pb' }, h('p', { class: 'nov1' }, T('这次改动没有可预览的页面或图片')))
  const was = look1(c, job, p, true), old = !!S.was && has(was), v = look1(c, job, p, old), html = !!v?.html, phone = html && S.phone, pick = !old && (html || v?.url), n = S.note?.at === 'view' && S.note.p === p ? S.note : null
  const go = (e) => { const f = e.currentTarget.closest('.vf')?.querySelector('iframe'); if (f) { const y = f.contentWindow.scrollY; f.contentWindow.scrollBy(0, e.deltaY / (f.parentNode.k || 1)); if (f.contentWindow.scrollY !== y) { e.preventDefault(); if (S.hit || n) { S.hit = null; if (n) S.note = null; draw() } } } }
  const over = h('span', { class: 'vo' + (pick ? ' pk' : ''), onwheel: html ? go : undefined, onpointermove: pick && html ? (e) => { const o = under1(e); if (o?.s !== S.hit?.s) { S.hit = o; draw() } } : undefined, onpointerleave: () => { if (S.hit) { S.hit = null; draw() } }, onclick: pick ? (e) => { const o = html ? under1(e) : { e: T('图片'), n: T('图片') }; if (o) noteOn({ at: 'view', p, e: o.e, s: o.s, n: o.n, r: o.r }) } : undefined }, pick && html && S.hit && S.hit.s !== n?.s ? ring1(S.hit) : null, n?.r ? ring1(n, 1) : null)
  return [l.length > 1 ? h('div', { key: 'vl', class: 'pbar fls' }, l.map((x) => h('button', { class: 'mc' + (x === p ? ' on' : ''), title: x, 'aria-pressed': String(x === p), onclick: () => { S.vp = x; S.note = S.hit = null; draw() } }, base(x)))) : null,
    h('div', { key: 'vt', class: 'pbar' }, has(was) ? seg(T('对比'), [[false, T('修改后')], [true, T('修改前')]], old, (k) => { S.was = k; S.note = S.hit = null; draw() }) : h('b', null, base(p)), html ? h('div', { class: 'sg', role: 'group', 'aria-label': T('宽度') }, [[false, 'pc', T('电脑')], [true, 'tel', T('手机')]].map(([k, i, t]) => h('button', { type: 'button', class: 'mc i1' + (k === !!S.phone ? ' on' : ''), 'aria-label': t, title: t, 'aria-pressed': String(k === !!S.phone), onclick: () => { S.phone = k; S.note = S.hit = null; draw() } }, ic(i, 16)))) : null, h('div', { class: 'r' }, opens(c, job, p))),
    h('div', { key: 'vb', class: 'pb vb' }, has(v) ? stage(v, `${p}${old}`, phone, v.x ? null : over) : v ? h('p', { class: 'nov1' }, v.blank ? T('此页面需要运行脚本，无法在此预览。可以打开查看。') : T('无法预览')) : null, n ? noteBox() : null, html ? h('p', { class: 'nov2' }, pick ? T('点击页面中的元素，写下修改意见。预览不联网，也不运行脚本。') : T('预览不联网，也不运行脚本。')) : v?.url && !old && !n ? h('p', { class: 'nov2' }, T('点击图片，写下修改意见。')) : null)]
}

/* 过程：按谁做的分段 */
const KIND1 = { draw: 'file', run: 'cmd', read: 'file', edit: 'pen', find: 'find', web: 'net', help: 'bot', note: 'pen', app: 'ext', other: 'ext' }
const worked = (z) => z.parts.filter((p) => p.kind && p.kind !== 'quiet'), short1 = (ms) => ms === undefined ? '' : ms < 1000 ? T('不到 1 秒') : time(ms), first1 = (x) => x.split('\n')[0]
/** 除了最后那段回复，它还做了什么、说了什么 */
const steps1 = (z) => { const m = mainText(z); return z.parts.filter((p) => p !== m && p.kind !== 'quiet' && (p.kind || p.x.trim())) }
const markOf = (p) => p.said === 3 ? T`被“${p.by}”拦截` : p.said === 2 ? T('已拒绝') : p.bad ? T('失败') : p.said === 4 ? T('自动允许') : p.said === 5 ? T('自动批准') : p.said ? T('已允许') : ''
/** 一步一行，有输出的点开看 */
function step(z, p, i) {
  if (!p.kind) return h('p', { class: 'ts0' }, p.x.trim())
  if (p.kind === 'ask' && !p.on) return (p.qa ?? [[p.x, '']]).map(([q, a]) => h('div', { class: 'tr' }, ic('info', 15), h('span', { title: q }, q), h('time', null, a || T('已跳过'))))
  const k = z.id + ':' + i, op = !!S.ex[k] && !!p.out, b = p.said === 2 || p.said === 3 || p.bad
  return [h(p.out ? 'button' : 'div', { class: 'tr', ...(p.out && { 'aria-expanded': String(op), onclick: () => { S.ex[k] = !op; draw() } }) }, p.on ? h('i', { class: 'sp' }) : p.kind === 'link' ? h('i', { class: 'slg' }, wireLogo(wireOf(p.n), 15)) : ic(KIND1[p.kind], 15), h('span', { title: p.x }, p.kind === 'link' ? [wireLine(p), p.q ? h('code', null, ' ' + p.q) : null] : [VERB[p.kind] + ' ', h('code', null, first1(saidOf(p)))]), p.out ? h('i', { class: 'cv' + (op ? ' o' : '') }, ic('chev', 14)) : null, h('time', { class: b ? 'b' : '' }, [markOf(p), short1(p.ms)].filter(Boolean).join(T('，')))), op ? h('pre', { class: 'to0' }, p.out) : null]
}
function traceBody(c, job) {
  const l = turns(c, job), ag = l.filter((z) => z.k === 'ag'), text = () => l.map((x) => x.k === 'ho' ? T`交给 ${by({ a: x.b, n: x.n })}：${x.x}` : [T`${by(x)}，${time(spent([x]))}`, ...worked(x).map((p) => `- ${VERB[p.kind]} ${first1(p.x)}${p.ms === undefined ? '' : T`（${short1(p.ms)}）`}${p.said === 2 ? T('，已拒绝') : p.said === 3 ? T('，已拦截') : p.bad ? T('，失败') : ''}`)].join('\n')).join('\n\n')
  return [h('div', { key: 'tb' + job, class: 'pb' }, h('div', { class: 'tl0' }, ag.map((x) => { const p = l[l.indexOf(x) - 1]; return h('section', { key: x.id, 'data-z': x.id }, h('h3', null, h('i', { class: 'd d-' + x.a }), by(x), h('time', { 'data-t': x.live && x.since ? x.since - x.ms : undefined }, time(spent([x])))), p?.k === 'ho' ? h('div', { class: 'tr' }, ic('hand', 15), h('span', { title: p.ask ?? p.x }, p.ask ? T`收到任务：${C(p.ask)}` : T`收到${CL(p.x)}`)) : null, steps1(x).map((s, i) => step(x, s, i)), worked(x).length ? null : h('div', { class: 'tr' }, ic('info', 15), h('span', null, T('仅回复，没有使用工具')))) }))),
    h('div', { key: 'tf', class: 'pf' }, h('span', null, T`共 ${time(spent(ag))}`), h('button', { class: 'ib cy1', 'aria-label': T('拷贝过程'), title: T('拷贝过程'), onclick: (e) => { const b = e.currentTarget; post({ c: 'copy', x: text() }); b.classList.add('ok'); setTimeout(() => b.classList.remove('ok'), 1400) } }, ic('copy', 16), ic('check', 16)))]
}

function panel() {
  const c = chat(), J = jobs(), last = lastJob(c), job = S.job && turns(c, S.job).length ? S.job : last, l = c.plug || job !== last ? [] : previews(c, job), dj = J.includes(job) ? job : J.at(-1), tabs = TABS.filter(([k]) => k === 'diff' ? J.length : k === 'view' ? l.length : turns(c, job).some((z) => z.k === 'ag' && worked(z).length)), at = tabs.some(([k]) => k === S.tab) ? S.tab : tabs[0]?.[0] ?? 'diff'
  return h('aside', { key: 'pn', class: 'pn' + (S.W < 1080 ? ' ov' : ''), 'aria-label': TABS.find(([k]) => k === at)[1] }, h('div', { class: 'ph' }, h('div', { class: 'tbs', role: 'tablist' }, tabs.map(([k, t]) => h('button', { role: 'tab', 'aria-selected': String(k === at), class: k === at ? 'on' : '', onclick: () => { S.tab = k; S.note = S.hit = null; draw() } }, t))), h('button', { class: 'ib', 'aria-label': T('隐藏右侧'), title: T('隐藏右侧'), 'aria-expanded': 'true', onclick: () => { S.file = false; S.note = S.hit = null; draw() } }, ic('sider'))),
    at === 'view' ? viewBody(c, l) : at === 'trace' ? traceBody(c, job) : diffBody(c, J, dj))
}
