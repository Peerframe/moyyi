'use strict'
/* 设置：左边分类，右边内容。改了马上生效 */
Object.assign(I, { bot: '<rect x="3.5" y="5.5" width="11" height="8.5" rx="2.5"/><path d="M9 5.5V3M7 9.3v1M11 9.3v1"/>', bell: '<path d="M9 2.8a4.200 4.200 0 0 0-4.200 4.200c0 3.600-1.500 4.700-1.500 5.300h11.400c0-.6-1.500-1.700-1.500-5.300A4.200 4.200 0 0 0 9 2.8zM7.500 14.800h3"/>', data: '<ellipse cx="9" cy="4.700" rx="5.500" ry="2.200"/><path d="M3.500 4.700v8.600c0 1.200 2.500 2.200 5.500 2.200s5.500-1 5.500-2.200V4.700M3.500 9c0 1.200 2.500 2.200 5.500 2.200s5.500-1 5.500-2.200"/>', keys: '<rect x="2" y="4.500" width="14" height="9" rx="2"/><path d="M5 7.500h.01M8 7.500h.01M11 7.500h.01M5.500 10.700h7"/>' })
const PARTS = [['look', '通用', 'gear'], ['agent', 'Agent', 'bot'], ['bell', '通知', 'bell'], ['data', '数据', 'data'], ['keys', '快捷键', 'keys']]
const LIMIT = [['ask', '询问我', '暂停运行，由你选择'], ['swap', '由另一个 Agent 继续', '从中断的地方继续，两个都用完时再询问'], ['later', '额度恢复后继续', '需要保持 moyyi 打开']]
const KEYS = [['对话', [['新对话', '⌘ N'], ['搜索', '⌘ K'], ['停止运行', '⌘ .'], ['打开第 1 到 9 个对话', '⌘ 1–9']]], ['显示', [['侧边栏', '⌘ B'], ['改动', '⌥ ⌘ B'], ['全屏', '⌃ ⌘ F']]], ['工作区和设置', [['添加工作区', '⌘ O'], ['设置', '⌘ ,'], ['关闭窗口', '⌘ W']]]]

const pickSet = (k, v) => { S.set[k] = v; post({ c: 'set', [k]: v }); draw() }
const line = (t, x, ...r) => h('div', { class: 'rw' }, h('div', null, t, x ? h('small', null, x) : null), r)
/** 几个里选一个，横着放 */
const seg = (name, l, now, f) => h('div', { class: 'sg', role: 'group', 'aria-label': name }, l.map(([k, t, x]) => h('button', { type: 'button', class: 'mc' + (k === now ? ' on' : ''), title: x, 'aria-pressed': String(k === now), onclick: () => f(k) }, t)))
/** 几个里选一个，每个都有一句说明的，竖着放 */
const radio = (name, l, now, f) => h('div', { class: 'gc', role: 'radiogroup', 'aria-label': name }, l.map(([k, t, x]) => h('button', { type: 'button', class: 'rd', role: 'radio', 'aria-checked': String(k === now), 'aria-label': t, onclick: () => f(k), onkeydown: turnRadio }, h('i'), h('span', null, t, h('small', null, x)))))
const turnRadio = (e) => { const n = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!n) return; e.preventDefault(); const l = [...e.currentTarget.parentNode.children], b = l[(l.indexOf(e.currentTarget) + n + l.length) % l.length]; b.focus(); b.click() }
const flip = (t, on, f) => h('button', { type: 'button', class: 'tw', role: 'switch', 'aria-checked': String(!!on), 'aria-label': t, onclick: () => f(!on) }, h('i'))
const mini = (k) => h('span', { class: 'mw0 ' + k }, h('s', null, h('i'), h('i'), h('i', { style: 'width:70%' }), h('i', { style: 'width:85%' })), h('b'))

/** 每种额度一条：几小时的、一周的 */
const quota = (a) => { const l = left(a); return l ? h('div', { class: 'qs' }, l.map((x) => h('div', { class: x.p < 20 ? 'lo' : '' }, h('span', null, x.m === 10080 ? '本周' : `${Math.round(x.m / 60)} 小时`), h('u', null, h('i', { style: `width:${Math.min(100, x.p)}%` })), h('span', null, `剩余 ${x.p}%，${clock(x.at)} 恢复`)))) : null }
/** 一个 Agent 一张卡：登录、额度、模型、版本 */
function agentCard(a) {
  const g = S.agents[a], bt = (t, f, pr) => h('button', { type: 'button', class: 'bt' + (pr ? ' pr' : ''), onclick: f }, t), login = (t, pr) => bt(t, () => post({ c: 'login', a }), pr), n = g?.n ? ` ${g.n} 个插件的` : '', u = g?.up, turn = (to) => () => post({ c: 'turn', a, to })
  const head = (x, ...b) => h('div', { class: 'ah' }, h('i', { class: 'd d-' + a }), h('span', null, x), b), card = (...k) => [h('h2', null, WHO[a]), h('div', { class: 'gc' }, k)]
  if (!g) return card(head('正在检测')); if (!g.found) return card(head('未安装，安装后请重新打开 moyyi'))
  if (g.how === 'paid') return card(head(g.login ? '已设置，按量计费' : '尚未设置模型，请按 moyyi-harness 的说明设置'), g.login ? [line('启用', '使用 API 密钥，会产生费用。仅在选择它或输入 @Harness 时使用', flip('启用 Harness', S.set.paid === 'on', (v) => pickSet('paid', v ? 'on' : 'off'))), line('模型', null, h('span', { class: 'sz' }, g.model ?? '未知')), line('每轮上限', '达到后停止，由你决定是否继续', h('span', { class: 'sz' }, `${g.max} 次请求`))] : null)
  if (g.how === 'key' || g.login === false) return card(head(g.login === false ? '未登录' : '当前为按量计费的密钥，不可用', login('登录', 1)), line(`版本 ${g.version ?? '未知'}`))
  const v = g.busy ? [`发现新版本 ${g.busy}，正在进行${n}兼容测试，不影响使用`]
    : u?.bad ? [`新版本 ${u.v} 与插件“${u.bad.map((b) => b.t).join('”“')}”不兼容：${u.bad[0].why}`, bt('修复插件', () => mend(a))] : u?.why ? [`新版本 ${u.v} 暂不兼容：${u.why}`]
    : u ? [u.left ? `可以重新更新到 ${u.v}` : `新版本 ${u.v} 已通过${n}兼容测试`, bt('更新', turn('new'), 1)] : ['已是最新版本', g.prev ? bt(`退回 ${g.prev}`, turn('old')) : null]
  return card(head(`已登录${['claude.ai', 'member'].includes(g.how) ? '，会员' : ''}${!left(a) && g.out > Date.now() / 1000 ? `，额度 ${clock(g.out)} 恢复` : ''}`, login('重新登录')), quota(a), a === 'claude' ? line('模型', null, seg('模型', MODEL, S.set.model, (k) => pickSet('model', k))) : null, line(`版本 ${g.version ?? '未知'}`, ...v))
}

const big1 = (n) => n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${Math.round(n / 1e6)} MB` : n ? `${Math.max(1, Math.round(n / 1e3))} KB` : '无'
const PAGES = {
  look: () => [h('h2', null, '主题'), h('div', { class: 'thm', role: 'group', 'aria-label': '主题' }, LOOK.map(([k, t]) => h('button', { type: 'button', class: S.set.look === k ? 'on' : '', 'aria-pressed': String(S.set.look === k), onclick: () => pickSet('look', k) }, h('span', { class: 'pv0', 'aria-hidden': 'true' }, k === 'auto' ? [mini(''), mini('k half')] : mini(k === 'dark' ? 'k' : '')), t))),
    h('h2', null, '显示'), h('div', { class: 'gc' }, line('文字大小', '用于对话内容', seg('文字大小', [['s', '小'], ['m', '标准'], ['l', '大']], S.set.size ?? 'm', (k) => pickSet('size', k)))),
    h('h2', null, '新对话'), h('p', null, '新对话的默认设置，之后可以在对话中单独更改。'), radio('权限', PERM, S.set.perm, (k) => pickSet('perm', k)),
    h('h2', null, '输入'), h('div', { class: 'gc' }, line('发送消息', S.set.send === 'cmd' ? '按回车换行' : '按 Shift 加回车换行', seg('发送消息', [['enter', '回车'], ['cmd', '⌘ 回车']], S.set.send ?? 'enter', (k) => pickSet('send', k))))],
  agent: () => [[...FREE, ...PAID.filter((a) => S.agents[a]?.found)].map(agentCard), h('h2', null, '额度用完时'), radio('额度用完时', LIMIT, S.set.limit ?? 'ask', (k) => pickSet('limit', k)), h('p', { class: 'fo0' }, 'Claude Code 和 Codex 只使用会员额度，用完后不会改用按量计费的 Agent。新版本通过插件兼容测试后才能更新。')],
  bell: () => { const T = S.set.tell ?? {}, sw = (k, t, x) => line(t, x, flip(t, T[k], (v) => { S.set.tell = { ...T, [k]: v }; post({ c: 'set', tell: { [k]: v } }); draw() })), n = S.notif
    return [h('h2', null, '通知'), h('p', null, 'moyyi 不在前台时显示。'), h('div', { class: 'gc' }, sw('need', '需要处理', '请求批准、等待确认或已回复'), sw('bad', '运行失败', '出错或额度用完'), sw('plug', '插件提醒', '由已启用的插件发出'), sw('sound', '声音')), h('h2', null, 'Dock'), h('div', { class: 'gc' }, sw('dock', '角标', '显示待处理的数量')),
      h('h2', null, '系统权限'), h('div', { class: 'gc' }, line('macOS 通知', { on: '已允许', off: '未允许，请在系统设置中打开', ask: '尚未请求' }[n] ?? '正在检测', n === 'ask' ? h('button', { class: 'bt pr', onclick: () => post({ c: 'notif', do: 'ask' }) }, '允许通知') : h('button', { class: 'bt', onclick: () => post({ c: 'notif', do: 'open' }) }, '打开系统设置')))] },
  data: () => { const r = S.room, all = r ? r.prog + r.back + r.chat + r.plug : 0, L = r ? [['c2', 'Agent 程序', '正在使用和上一个版本，用于退回', r.prog], ['c1', '修改前的副本', S.sure === 'clear' ? '清除后，已有的改动无法撤销' : '用于撤销和比较', r.back, r.back > 0 ? h('button', { class: 'bt' + (S.sure === 'clear' ? ' dg2' : ''), onclick: () => { if (S.sure !== 'clear') { S.sure = 'clear'; return draw() } S.sure = false; post({ c: 'room', do: 'clear' }); draw() } }, S.sure === 'clear' ? '确认清除' : '清除') : null], ['c4', '对话', `${r.n.chat} 个对话，以及其中的图片`, r.chat], ['c6', '插件', `${r.n.plug} 个插件和它们的数据`, r.plug]] : []
    return [h('h2', null, '占用空间'), h('p', null, '所有内容仅保存在这台电脑上。'), h('div', { class: 'gc' }, r ? [h('div', { class: 'dbar', 'aria-hidden': 'true' }, L.filter((x) => x[3] > all / 400).map(([c, , , n]) => h('i', { style: `flex:${n};background:var(--${c})` }))), L.map(([c, t, x, n, b]) => h('div', { class: 'rw' }, h('i', { class: 'dk0', style: `background:var(--${c})` }), h('div', null, t, h('small', null, x)), h('span', { class: 'sz' }, big1(n)), b))] : line('正在计算')),
      h('h2', null, '文件夹'), h('div', { class: 'gc' }, line('数据文件夹', r ? tilde(r.dir) : '', h('button', { class: 'bt', disabled: !r, onclick: () => post({ c: 'show', path: r.dir }) }, '在访达中显示'))), h('p', { class: 'fo0' }, 'Agent 修改的文件保存在你的工作区中，不在这里。')] },
  keys: () => KEYS.map(([t, l]) => [h('h2', null, t), h('div', { class: 'gc kk' }, l.map(([x, k]) => line(x, null, h('span', { class: 'kbs' }, k.split(' ').map((y) => h('kbd', null, y))))))]),
}
/** 打开设置。at 是哪一类 */
function settings(at) { S.v = 'set'; if (typeof at === 'string') S.part = at; post({ c: 'look' }); enter(); leave() }
/** 这一类要用到的东西，每次进来都重新问 */
function enter() { if (S.part === 'data') post({ c: 'room' }); if (S.part === 'bell') post({ c: 'notif' }) }
function setView() {
  const at = S.part ??= 'look'
  return h('div', { key: 'set', class: 'se' }, h('nav', { 'aria-label': '设置分类' }, PARTS.map(([k, t, i]) => h('button', { type: 'button', class: 'nv' + (k === at ? ' on' : ''), 'aria-current': k === at ? 'page' : undefined, onclick: () => { S.part = k; S.sure = false; enter(); draw() } }, ic(i), h('span', null, t))), h('small', null, 'moyyi ' + (S.ver ?? ''))), h('div', { key: at, class: 'sc1' }, h('div', null, PAGES[at]())))
}
