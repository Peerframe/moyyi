'use strict'
/* 设置：侧边栏换成分类，右边是内容，改了马上生效。“模型”那一页在 model.js */
Object.assign(I, { bell: '<path d="M9 2.8a4.200 4.200 0 0 0-4.200 4.200c0 3.600-1.500 4.700-1.500 5.300h11.400c0-.6-1.500-1.700-1.500-5.300A4.200 4.200 0 0 0 9 2.8zM7.500 14.800h3"/>', data: '<ellipse cx="9" cy="4.700" rx="5.500" ry="2.200"/><path d="M3.500 4.700v8.600c0 1.200 2.500 2.200 5.500 2.200s5.500-1 5.500-2.200V4.700M3.500 9c0 1.200 2.500 2.200 5.500 2.200s5.500-1 5.500-2.200"/>', keys: '<rect x="2" y="4.500" width="14" height="9" rx="2"/><path d="M5 7.500h.01M8 7.500h.01M11 7.500h.01M5.500 10.700h7"/>' })
const PARTS = tt(() => [['look', T('通用'), 'gear'], ['model', T('模型##设置'), 'cube'], ['run', T('运行##设置'), 'run'], ['link', T('连接器'), 'link1'], ['bell', T('通知'), 'bell'], ['data', T('数据'), 'data'], ['keys', T('快捷键'), 'keys']])
const LIMIT = tt(() => [['ask', T('询问我'), T('暂停运行，由你选择')], ['swap', T('由另一个 Agent 继续'), T('从中断的地方继续，两个都用完时再询问')], ['later', T('额度恢复后继续'), T('需要保持 Moyyi 打开')]])
const KEYS = tt(() => [[T('对话'), [[T('新对话'), '⌘ N'], [T('搜索'), '⌘ K'], [T('停止运行'), '⌘ .'], [T('打开第 1 到 9 个对话'), '⌘ 1–9']]], [T('显示'), [[T('侧边栏'), '⌘ B'], [T('改动'), '⌥ ⌘ B'], [T('全屏'), '⌃ ⌘ F']]], [T('工作区和设置'), [[T('添加工作区'), '⌘ O'], [T('设置'), '⌘ ,'], [T('关闭窗口'), '⌘ W']]]])

const pickSet = (k, v) => { S.set[k] = v; post({ c: 'set', [k]: v }); draw() }
const line = (t, x, ...r) => h('div', { class: 'rw' }, h('div', null, t, x ? h('small', null, x) : null), r)
/** 几个里选一个，横着放 */
const seg = (name, l, now, f) => h('div', { class: 'sg', role: 'group', 'aria-label': name }, l.map(([k, t, x]) => h('button', { type: 'button', class: 'mc' + (k === now ? ' on' : ''), title: x, 'aria-pressed': String(k === now), onclick: () => f(k) }, t)))
/** 几个里选一个，每个都有一句说明的，竖着放 */
const radio = (name, l, now, f) => h('div', { class: 'gc', role: 'radiogroup', 'aria-label': name }, l.map(([k, t, x]) => h('button', { type: 'button', class: 'rd', role: 'radio', 'aria-checked': String(k === now), 'aria-label': t, onclick: () => f(k), onkeydown: turnRadio }, h('i'), h('span', null, t, h('small', null, x)))))
const turnRadio = (e) => { const n = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!n) return; e.preventDefault(); const l = [...e.currentTarget.parentNode.children], b = l[(l.indexOf(e.currentTarget) + n + l.length) % l.length]; b.focus(); b.click() }
const flip = (t, on, f) => h('button', { type: 'button', class: 'tw', role: 'switch', 'aria-checked': String(!!on), 'aria-label': t, onclick: () => f(!on) }, h('i'))
/** 点开选一个。l 是 [值, 名称, 后面的小字] */
const picker = (k, name, now, l, on, f) => { const op = S.menu === k; return h('div', { class: 'pw ms0' }, h('button', { type: 'button', class: 'mbk', 'aria-haspopup': 'listbox', 'aria-expanded': String(op), 'aria-label': T`${name}：${now}`, onclick: () => { S.menu = op ? null : k; draw() } }, h('span', null, now), ic('down', 14)), op ? h('div', { class: 'po', role: 'radiogroup', 'aria-label': name }, l.map(([v, t, x]) => h('button', { key: 'm' + v, type: 'button', class: 'mbo', role: 'radio', 'aria-checked': String(v === on), onkeydown: turnRadio, onclick: () => { S.menu = null; f(v); draw() } }, h('span', null, t), x ? h('small', null, x) : null))) : null) }
const MOSTS = [5, 10, 20, 50, 100] // 按量计费的一轮最多请求几次
const mini = (k) => h('span', { class: 'mw0 ' + k }, h('s', null, h('i'), h('i'), h('i', { style: 'width:70%' }), h('i', { style: 'width:85%' })), h('b'))

/** 每种额度一条：几小时的、一周的 */
const quota = (a) => { const l = left(a); return l ? h('div', { class: 'qs' }, l.map((x) => h('div', { class: x.p < 20 ? 'lo' : '' }, h('span', null, x.m === 10080 ? T('本周') : T`${Math.round(x.m / 60)} 小时##额度`), h('u', null, h('i', { style: `width:${Math.min(100, x.p)}%` })), h('span', null, T`剩余 ${x.p}%，${clock(x.at)} 恢复`)))) : null }
const big1 = (n) => n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${Math.round(n / 1e6)} MB` : n ? `${Math.max(1, Math.round(n / 1e3))} KB` : T('无')
const PAGES = {
  link: () => wirePage(),
  look: () => [pgHead(T('通用')), h('h2', null, T('主题')), h('div', { class: 'thm', role: 'group', 'aria-label': T('主题') }, LOOK.map(([k, t]) => h('button', { type: 'button', class: S.set.look === k ? 'on' : '', 'aria-pressed': String(S.set.look === k), onclick: () => pickSet('look', k) }, h('span', { class: 'pv0', 'aria-hidden': 'true' }, k === 'auto' ? [mini(''), mini('k half')] : mini(k === 'dark' ? 'k' : '')), t))),
    h('h2', null, T('显示')), h('div', { class: 'gc' }, line(T('语言'), null, seg(T('语言'), [['auto', T('跟随系统')], ['zh', '华文'], ['en', 'English']], S.set.lang ?? 'auto', (k) => pickSet('lang', k))), line(T('文字大小'), T('用于对话内容'), seg(T('文字大小'), [['s', T('小')], ['m', T('标准')], ['l', T('大')]], S.set.size ?? 'm', (k) => pickSet('size', k)))),
    h('h2', null, T('输入')), h('div', { class: 'gc' }, line(T('发送消息'), S.set.send === 'cmd' ? T('按回车换行') : T('按 Shift 加回车换行'), seg(T('发送消息'), [['enter', T('回车')], ['cmd', T('⌘ 回车')]], S.set.send ?? 'enter', (k) => pickSet('send', k))))],
  run: () => { const g = S.agents.harness, at = S.set.most ?? 10, on = S.menu === 'most'
    return [pgHead(T('运行##设置')), h('h2', null, T('权限')), h('p', null, T('用于新对话，之后可以在对话中单独更改。')), radio(T('权限'), PERM, S.set.perm, (k) => pickSet('perm', k)), h('h2', null, T('额度用完时')), radio(T('额度用完时'), LIMIT, S.set.limit ?? 'ask', (k) => pickSet('limit', k)),
      g?.found || S.set.svcs?.length ? [h('h2', null, T('按量计费')), h('div', { class: 'gc' }, line(T('每轮上限'), T('达到后暂停，由你决定是否继续'), !(g?.found && g.proto < 2) ? picker('most', T('每轮上限'), T`${at} 次请求`, MOSTS.map((n) => [n, T`${n} 次请求`]), at, (n) => pickSet('most', n)) : h('span', { class: 'sz' }, T`${g.max ?? 0} 次请求`)), kitRow(g))] : null] },
  bell: () => { const o = S.set.tell ?? {}, sw = (k, t, x) => line(t, x, flip(t, o[k], (v) => { S.set.tell = { ...o, [k]: v }; post({ c: 'set', tell: { [k]: v } }); draw() })), n = S.notif
    return [pgHead(T('通知'), T('仅在 Moyyi 不在前台时显示')), h('div', { class: 'gc' }, sw('need', T('需要处理'), T('等待批准、等待确认或有新回复')), sw('bad', T('运行失败'), T('出错或额度用完')), sw('plug', T('插件提醒'), T('由已启用的插件发出'))), h('h2', null, T('提醒方式')), h('div', { class: 'gc' }, sw('sound', T('声音')), sw('dock', T('Dock 角标'), T('显示待处理的数量'))),
      h('h2', null, T('系统权限')), h('div', { class: 'gc' }, line(T('macOS 通知'), { on: T('已允许'), off: T('未允许，请在系统设置中打开'), ask: T('尚未请求') }[n] ?? T('正在检测'), n === 'ask' ? h('button', { class: 'bt pr', onclick: () => post({ c: 'notif', do: 'ask' }) }, T('允许通知')) : h('button', { class: 'bt', onclick: () => post({ c: 'notif', do: 'open' }) }, T('打开系统设置'))))] },
  data: () => { const r = S.room, all = r ? r.prog + r.back + r.chat + r.plug : 0, L = r ? [['c2', T('Agent 程序'), T('当前版本和上一个版本，可以退回'), r.prog], ['c1', T('修改前的副本'), S.sure === 'clear' ? T('清除后，已有的改动无法撤销') : T('用于撤销和比较'), r.back, r.back > 0 ? h('button', { class: 'bt' + (S.sure === 'clear' ? ' dg2' : ''), onclick: () => { if (S.sure !== 'clear') { S.sure = 'clear'; return draw() } S.sure = false; post({ c: 'room', do: 'clear' }); draw() } }, S.sure === 'clear' ? T('确认清除') : T('清除')) : null], ['c4', T('对话'), T`${r.n.chat} 个对话和其中的图片`, r.chat], ['c6', T('插件'), T`${r.n.plug} 个插件和它们的数据`, r.plug]] : []
    return [pgHead(T('数据'), T('所有内容仅保存在这台电脑上')), h('div', { class: 'gc' }, r ? [h('div', { class: 'dbar', 'aria-hidden': 'true' }, L.filter((x) => x[3] > all / 400).map(([c, , , n]) => h('i', { style: `flex:${n};background:var(--${c})` }))), L.map(([c, t, x, n, b]) => h('div', { class: 'rw' }, h('i', { class: 'dk0', style: `background:var(--${c})` }), h('div', null, t, h('small', null, x)), h('span', { class: 'sz' }, big1(n)), b))] : line(T('正在计算'))),
      treeRows(r), h('h2', null, T('保存位置')), h('div', { class: 'gc' }, line(T('数据文件夹'), r ? tilde(r.dir) : '', icb('folder', T('在访达中显示'), () => post({ c: 'show', path: r.dir }), { disabled: !r }))), h('p', { class: 'fo0' }, r?.trees?.length ? T('Agent 修改的文件在你的工作区和工作树中，不在这里。') : T('Agent 修改的文件在你的工作区中，不在这里。'))] },
  keys: () => [pgHead(T('快捷键')), KEYS.map(([t, l]) => [h('h2', null, t), h('div', { class: 'gc kk' }, l.map(([x, k]) => line(x, null, h('span', { class: 'kbs' }, k.split(' ').map((y) => h('kbd', null, y))))))])],
}
/** 打开设置。at 是哪一类，src 是模型页里点开哪一个。先记下从哪里来的，好回去 */
function settings(at, src) { if (S.v !== 'set') S.back = { v: S.v, cur: S.cur, pg: S.pg, row: S.row }; S.v = 'set'; if (typeof at === 'string') S.part = at; if (src || narrow()) S.src = src ?? null; post({ c: 'look' }); enter(); leave() }
/** 从设置回到原来的地方 */
function unset() { const b = S.back ?? {}; S.back = null; if (b.v === 'talk' && S.chats.has(b.cur)) return open(b.cur); if (b.v === 'page' && paged(b.pg)) return page(b.pg, b.row); if (b.v === 'space') return space(); S.v = b.v === 'plugs' ? 'plugs' : 'new'; leave(); if (S.v === 'new') focus() }
/** 换到另一类 */
function turnTo(k) { S.part = k; S.sure = false; if (narrow()) { S.side = false; S.src = null } enter(); draw() }
/** 这一类要用到的东西，每次进来都重新问 */
function enter(back) { if (S.part === 'link' && (!back || S.wireBack)) { S.wireBack = false; wireLook() } if (S.part === 'model') askMods(FREE); if (S.part === 'data') post({ c: 'room' }); if (S.part === 'bell') post({ c: 'notif' }) }
const setView = () => { const at = S.part ??= 'look'; return at === 'model' ? modelView() : sheet('set:' + at, (PAGES[at] ?? PAGES.look)()) }
