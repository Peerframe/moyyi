'use strict'
/* 各页共用的几样：标题行、图标格子、圆点、搜索框、没有内容时的样子。设置、插件、技能和空间用的是同一份 */
Object.assign(I, {
  left: '<path d="M14.500 9H4M8 4.800L3.800 9 8 13.200"/>', again: '<path d="M14.200 9a5.200 5.200 0 1 1-1.600-3.750M14.400 2.900v2.700h-2.700"/>', run: '<path d="M3 5.700h5.200M12 5.700h3M3 12.300h3M9.800 12.300H15"/><circle cx="10.100" cy="5.700" r="1.900"/><circle cx="7.900" cy="12.300" r="1.900"/>',
  srv: '<rect x="2.800" y="3.300" width="12.400" height="4.800" rx="1.400"/><rect x="2.800" y="9.900" width="12.400" height="4.800" rx="1.400"/><path d="M5.700 5.700h.01M5.700 12.300h.01"/>', term: '<rect x="2.500" y="3.200" width="13" height="11.600" rx="2.200"/><path d="M5.500 7l2 2-2 2M9.300 11.200h3"/>', link1: '<path d="M7.700 10.300l2.600-2.600M8 5.500l1.300-1.300a3.100 3.100 0 0 1 4.500 4.500L12.500 10M10 12.500l-1.300 1.300a3.100 3.100 0 0 1-4.500-4.500L5.500 8"/>',
  chat: '<path d="M3 4.500A1.500 1.500 0 0 1 4.500 3h9A1.500 1.500 0 0 1 15 4.500v6a1.500 1.500 0 0 1-1.500 1.500H8.800L5.500 14.800V12h-1A1.500 1.500 0 0 1 3 10.500z"/>', hide: '<path d="M7.200 4.300A7.200 7.200 0 0 1 9 4.100c3.800 0 6 3.200 6.700 4.900a8.800 8.800 0 0 1-1.900 2.700M11.100 11.200A3 3 0 0 1 6.900 6.900M5.200 5.300A8.600 8.600 0 0 0 2.300 9c.7 1.700 2.900 4.900 6.700 4.900a7 7 0 0 0 3.600-1M3 3l12 12"/>', prev: '<path d="M10.800 4.800L6.600 9l4.200 4.200"/>', next: '<path d="M7.200 4.800L11.400 9l-4.200 4.200"/>', play: '<path d="M6.500 4.500v9l7.500-4.500z"/>',
  guard: '<path d="M9 2.800l5 1.900v3.900c0 3-2 5.400-5 6.600-3-1.200-5-3.600-5-6.600V4.700zM6.700 8.900l1.700 1.700 3-3.200"/>',
})
/** 状态圆点：不写 k 是需要你处理（黄），g 有新内容（绿），r 出错（红）。停留时说明是什么 */
const dot = (t, k = '') => h('i', { class: 'dt' + (k && ' ' + k), role: 'img', 'aria-label': t, title: t }), spin = (t) => h('i', { class: 'sp', role: 'img', 'aria-label': t, title: t })
const tile = (x, k = '') => h('i', { class: 'til' + (k && ' ' + k), 'aria-hidden': 'true' }, x)
/** 只有图标的按钮，名称写在停留时的提示里 */
const icb = (i, t, f, more) => h('button', { type: 'button', class: 'kyb', 'aria-label': t, title: t, onclick: f, ...more }, ic(i, 16))
/** 标题行：图标、名称、一句状态，右边放按钮。k 是状态的颜色（bad、wait），run 在前面转圈 */
const pgHead = (t, x, { i, g, k, run } = {}, ...end) => h('div', { class: 'pgt' + (x && (k || run) ? ' st' : '') }, i ? tile(i, g ? 'b g' : 'b') : null, h('div', null, h('h1', null, t), x ? h('small', { class: k, role: k === 'bad' ? 'alert' : run || k ? 'status' : undefined }, run ? h('i', { class: 'sp', 'aria-hidden': 'true' }) : null, x) : null), end)
/** 还没有内容，或者没法显示：一个图标、一句标题、一两句说明、最多一个按钮 */
const vacant = (i, t, x, b) => h('div', { class: 'emp' }, i ? tile(i, 'b') : null, h('h2', null, t), [x ?? []].flat().map((y) => h('p', null, y)), b)
/** 列表上面的搜索框。写了字再按 Esc 是清空 */
const sift = (id, t, v, f, cls = '') => h('label', { key: id, class: 'xs' + cls }, ic('find', 16), h('input', { id, autocomplete: 'off', spellcheck: 'false', 'aria-label': t, placeholder: t, value: v ?? '', oninput: (e) => { f(e.target.value); draw() }, onkeydown: (e) => { if (e.key === 'Escape' && e.target.value && !e.isComposing) { e.stopPropagation(); f(''); draw() } } }))
/** 右边那一栏内容，自己滚动 */
const sheet = (key, x, cls = '') => h('div', { key, class: 'pgx' + cls }, h('div', null, x))
/** 左边那一列清单：标题和切换固定在上面，下面的滚动 */
const lists = (name, top, ...l) => h('section', { key: 'lst', class: 'lst', 'aria-label': name }, top, h('div', { key: 'zr', class: 'fad' }, h('div', null, l)))
const oneOf = (key, on, x, f, ...k) => h('button', { key, type: 'button', class: 'one' + (on ? ' on' : '') + (x ? ' ' + x : ''), 'aria-current': on ? 'page' : undefined, onclick: f }, k)
