'use strict'
/* 各页共用的几样：标题行、图标格子、圆点、搜索框、没有内容时的样子。设置、插件、技能和空间用的是同一份 */
/** 状态圆点：不写 k 是需要你处理（黄），g 有新内容（绿），r 出错（红）。停留时说明是什么 */
const dot = (t, k = '') => h('i', { class: 'dt' + (k && ' ' + k), role: 'img', 'aria-label': t, title: t }), spin = (t) => h('i', { class: 'sp', role: 'img', 'aria-label': t, title: t })
const tile = (x, k = '') => h('i', { class: 'til' + (k && ' ' + k), 'aria-hidden': 'true' }, x)
/** 只有图标的按钮，名称写在停留时的提示里 */
const icb = (i, t, f, more) => h('button', { type: 'button', class: 'kyb', 'aria-label': t, title: t, onclick: f, ...more }, ic(i, 16))
/** 标题行：图标、名称、一句状态，右边放按钮。k 是状态的颜色（bad、wait），run 在前面转圈 */
const pgHead = (t, x, { i, g, k, run, tag } = {}, ...end) => h('div', { class: 'pgt' + (x && (k || run) ? ' st' : '') }, i ? tile(i, g ? 'b g' : 'b') : null, h('div', null, h('h1', null, t, tag ? h('em', null, tag) : null), x ? h('small', { class: k, role: k === 'bad' ? 'alert' : run || k ? 'status' : undefined }, run ? h('i', { class: 'sp', 'aria-hidden': 'true' }) : null, x) : null), end)
/** 还没有内容，或者没法显示：一个图标、一句标题、一两句说明、最多一个按钮 */
const vacant = (i, t, x, b) => h('div', { class: 'emp' }, i ? tile(i, 'b') : null, h('h2', null, t), [x ?? []].flat().map((y) => h('p', null, y)), b)
/** 列表上面的搜索框。写了字再按 Esc 是清空 */
const sift = (id, t, v, f, cls = '') => h('label', { key: id, class: 'xs' + cls }, ic('find', 16), h('input', { id, autocomplete: 'off', spellcheck: 'false', 'aria-label': t, placeholder: t, value: v ?? '', oninput: (e) => { f(e.target.value); draw() }, onkeydown: (e) => { if (e.key === 'Escape' && e.target.value && !e.isComposing) { e.stopPropagation(); f(''); draw() } } }))
/** 右边那一栏内容，自己滚动 */
const sheet = (key, x, cls = '') => h('div', { key, class: 'pgx' + cls }, h('div', null, x))
/** 左边那一列清单：标题和切换固定在上面，下面的滚动 */
const lists = (name, top, ...l) => h('section', { key: 'lst', class: 'lst', 'aria-label': name }, top, h('div', { key: 'zr', class: 'fad' }, h('div', null, l)))
const oneOf = (key, on, x, f, ...k) => h('button', { key, type: 'button', class: 'one' + (on ? ' on' : '') + (x ? ' ' + x : ''), 'aria-current': on ? 'page' : undefined, onclick: f }, k)
