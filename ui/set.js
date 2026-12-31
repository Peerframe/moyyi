'use strict'
/* 设置：左边分类，右边内容。改了马上生效 */
Object.assign(I, { bot: '<rect x="3.5" y="5.5" width="11" height="8.5" rx="2.5"/><path d="M9 5.5V3M7 9.3v1M11 9.3v1"/>', bell: '<path d="M9 2.8a4.200 4.200 0 0 0-4.200 4.200c0 3.600-1.500 4.700-1.500 5.300h11.400c0-.6-1.500-1.700-1.500-5.300A4.200 4.200 0 0 0 9 2.8zM7.500 14.800h3"/>', data: '<ellipse cx="9" cy="4.700" rx="5.500" ry="2.200"/><path d="M3.500 4.700v8.600c0 1.200 2.500 2.200 5.500 2.200s5.500-1 5.500-2.200V4.700M3.500 9c0 1.200 2.500 2.200 5.500 2.200s5.500-1 5.500-2.200"/>', keys: '<rect x="2" y="4.500" width="14" height="9" rx="2"/><path d="M5 7.500h.01M8 7.500h.01M11 7.500h.01M5.500 10.700h7"/>' })
const PARTS = tt(() => [['look', T('通用'), 'gear'], ['agent', T('Agent'), 'bot'], ['link', T('连接器'), 'plugin1'], ['bell', T('通知'), 'bell'], ['data', T('数据'), 'data'], ['keys', T('快捷键'), 'keys']])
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
const mini = (k) => h('span', { class: 'mw0 ' + k }, h('s', null, h('i'), h('i'), h('i', { style: 'width:70%' }), h('i', { style: 'width:85%' })), h('b'))

/** 每种额度一条：几小时的、一周的 */
const quota = (a) => { const l = left(a); return l ? h('div', { class: 'qs' }, l.map((x) => h('div', { class: x.p < 20 ? 'lo' : '' }, h('span', null, x.m === 10080 ? T('本周') : T`${Math.round(x.m / 60)} 小时##额度`), h('u', null, h('i', { style: `width:${Math.min(100, x.p)}%` })), h('span', null, T`剩余 ${x.p}%，${clock(x.at)} 恢复`)))) : null }
/** 一个 Agent 一张卡：登录、额度、模型、版本 */
function agentCard(a) {
  const g = S.agents[a], bt = (t, f, pr) => h('button', { type: 'button', class: 'bt' + (pr ? ' pr' : ''), onclick: f }, t), login = (t, pr) => bt(t, () => post({ c: 'login', a }), pr), n = g?.n ? T` ${g.n} 个插件的` : '', u = g?.up, turn = (to) => () => post({ c: 'turn', a, to })
  const head = (x, ...b) => h('div', { class: 'ah' }, logo(a, 18), h('span', null, x), b), card = (...k) => [h('h2', null, WHO[a]), h('div', { class: 'gc' }, k)]
  if (!g) return card(head(T('正在检测'))); if (!g.found) return card(head(T('未安装，安装后请重新打开 Moyyi')))
  if (g.how === 'paid') return card(head(g.login ? T('已设置，按量计费') : T('尚未设置模型，请按 moyyi-harness 的说明设置')), g.login ? [line(T('启用'), T('使用 API 密钥，会产生费用。仅在选择它或输入 @Harness 时使用'), flip(T('启用 Harness'), S.set.paid === 'on', (v) => pickSet('paid', v ? 'on' : 'off'))), line(T('模型'), null, h('span', { class: 'sz' }, g.model ?? T('未知'))), line(T('每轮上限'), T('达到后停止，由你决定是否继续'), h('span', { class: 'sz' }, T`${g.max} 次请求`))] : null)
  if (g.how === 'key' || g.login === false) return card(head(g.login === false ? T('未登录') : T('当前为按量计费的密钥，不可用'), login(T('登录'), 1)), line(T`版本 ${g.version ?? T('未知')}`))
  const v = g.busy ? [T`发现新版本 ${g.busy}，正在进行${n}兼容测试，不影响使用`]
    : u?.bad ? [T`新版本 ${u.v} 与插件“${u.bad.map((b) => b.t).join(T('”“'))}”不兼容：${C(u.bad[0].why)}`, bt(T('修复插件'), () => mend(a))] : u?.why ? [T`新版本 ${u.v} 暂不兼容：${C(u.why)}`]
    : u ? [u.left ? T`可以重新更新到 ${u.v}` : T`新版本 ${u.v} 已通过${n}兼容测试`, bt(T('更新'), turn('new'), 1)] : [T('已是最新版本'), g.prev ? bt(T`退回 ${g.prev}`, turn('old')) : null]
  return card(head(T`已登录${['claude.ai', 'member'].includes(g.how) ? T('，会员') : ''}${!left(a) && g.out > Date.now() / 1000 ? T`，额度 ${clock(g.out)} 恢复` : ''}`, login(T('重新登录'))), quota(a), modSet(a), line(T`版本 ${g.version ?? T('未知')}`, ...v))
}

const big1 = (n) => n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${Math.round(n / 1e6)} MB` : n ? `${Math.max(1, Math.round(n / 1e3))} KB` : T('无')
const PAGES = {
  link: () => wirePage(),
  look: () => [h('h2', null, T('主题')), h('div', { class: 'thm', role: 'group', 'aria-label': T('主题') }, LOOK.map(([k, t]) => h('button', { type: 'button', class: S.set.look === k ? 'on' : '', 'aria-pressed': String(S.set.look === k), onclick: () => pickSet('look', k) }, h('span', { class: 'pv0', 'aria-hidden': 'true' }, k === 'auto' ? [mini(''), mini('k half')] : mini(k === 'dark' ? 'k' : '')), t))),
    h('h2', null, T('显示')), h('div', { class: 'gc' }, line(T('语言'), null, seg(T('语言'), [['auto', T('跟随系统')], ['zh', '华文'], ['en', 'English']], S.set.lang ?? 'auto', (k) => pickSet('lang', k))), line(T('文字大小'), T('用于对话内容'), seg(T('文字大小'), [['s', T('小')], ['m', T('标准')], ['l', T('大')]], S.set.size ?? 'm', (k) => pickSet('size', k)))),
    h('h2', null, T('新对话')), h('p', null, T('新对话的默认设置，之后可以在对话中单独更改。')), radio(T('权限'), PERM, S.set.perm, (k) => pickSet('perm', k)),
    h('h2', null, T('输入')), h('div', { class: 'gc' }, line(T('发送消息'), S.set.send === 'cmd' ? T('按回车换行') : T('按 Shift 加回车换行'), seg(T('发送消息'), [['enter', T('回车')], ['cmd', T('⌘ 回车')]], S.set.send ?? 'enter', (k) => pickSet('send', k))))],
  agent: () => [[...FREE, ...PAID.filter((a) => S.agents[a]?.found)].map(agentCard), h('h2', null, T('额度用完时')), radio(T('额度用完时'), LIMIT, S.set.limit ?? 'ask', (k) => pickSet('limit', k)), h('p', { class: 'fo0' }, T('Claude Code 和 Codex 只使用会员额度，用完后不会改用按量计费的 Agent。新版本通过插件兼容测试后才能更新。'))],
  bell: () => { const o = S.set.tell ?? {}, sw = (k, t, x) => line(t, x, flip(t, o[k], (v) => { S.set.tell = { ...o, [k]: v }; post({ c: 'set', tell: { [k]: v } }); draw() })), n = S.notif
    return [h('h2', null, T('通知')), h('p', null, T('Moyyi 不在前台时显示。')), h('div', { class: 'gc' }, sw('need', T('需要处理'), T('请求批准、等待确认或已回复')), sw('bad', T('运行失败'), T('出错或额度用完')), sw('plug', T('插件提醒'), T('由已启用的插件发出')), sw('sound', T('声音'))), h('h2', null, 'Dock'), h('div', { class: 'gc' }, sw('dock', T('角标'), T('显示待处理的数量'))),
      h('h2', null, T('系统权限')), h('div', { class: 'gc' }, line(T('macOS 通知'), { on: T('已允许'), off: T('未允许，请在系统设置中打开'), ask: T('尚未请求') }[n] ?? T('正在检测'), n === 'ask' ? h('button', { class: 'bt pr', onclick: () => post({ c: 'notif', do: 'ask' }) }, T('允许通知')) : h('button', { class: 'bt', onclick: () => post({ c: 'notif', do: 'open' }) }, T('打开系统设置'))))] },
  data: () => { const r = S.room, all = r ? r.prog + r.back + r.chat + r.plug : 0, L = r ? [['c2', T('Agent 程序'), T('正在使用和上一个版本，用于退回'), r.prog], ['c1', T('修改前的副本'), S.sure === 'clear' ? T('清除后，已有的改动无法撤销') : T('用于撤销和比较'), r.back, r.back > 0 ? h('button', { class: 'bt' + (S.sure === 'clear' ? ' dg2' : ''), onclick: () => { if (S.sure !== 'clear') { S.sure = 'clear'; return draw() } S.sure = false; post({ c: 'room', do: 'clear' }); draw() } }, S.sure === 'clear' ? T('确认清除') : T('清除')) : null], ['c4', T('对话'), T`${r.n.chat} 个对话，以及其中的图片`, r.chat], ['c6', T('插件'), T`${r.n.plug} 个插件和它们的数据`, r.plug]] : []
    return [h('h2', null, T('占用空间')), h('p', null, T('所有内容仅保存在这台电脑上。')), h('div', { class: 'gc' }, r ? [h('div', { class: 'dbar', 'aria-hidden': 'true' }, L.filter((x) => x[3] > all / 400).map(([c, , , n]) => h('i', { style: `flex:${n};background:var(--${c})` }))), L.map(([c, t, x, n, b]) => h('div', { class: 'rw' }, h('i', { class: 'dk0', style: `background:var(--${c})` }), h('div', null, t, h('small', null, x)), h('span', { class: 'sz' }, big1(n)), b))] : line(T('正在计算'))),
      treeRows(r), h('h2', null, T('文件夹')), h('div', { class: 'gc' }, line(T('数据文件夹'), r ? tilde(r.dir) : '', h('button', { class: 'bt', disabled: !r, onclick: () => post({ c: 'show', path: r.dir }) }, T('在访达中显示')))), h('p', { class: 'fo0' }, r?.trees?.length ? T('Agent 修改的文件保存在你的工作区和工作树中，不在这里。') : T('Agent 修改的文件保存在你的工作区中，不在这里。'))] },
  keys: () => KEYS.map(([t, l]) => [h('h2', null, t), h('div', { class: 'gc kk' }, l.map(([x, k]) => line(x, null, h('span', { class: 'kbs' }, k.split(' ').map((y) => h('kbd', null, y))))))]),
}
/** 打开设置。at 是哪一类 */
function settings(at) { S.v = 'set'; if (typeof at === 'string') S.part = at; post({ c: 'look' }); enter(); leave() }
/** 这一类要用到的东西，每次进来都重新问 */
function enter(back) { requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector('.se nav .on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }))); if (S.part === 'link' && (!back || S.wireBack)) { S.wireBack = false; wireLook() } if (S.part === 'agent') { askMods(FREE); if (S.mlist && !back) requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById('ml')?.scrollIntoView({ block: 'nearest' }))) } if (S.part === 'data') post({ c: 'room' }); if (S.part === 'bell') post({ c: 'notif' }) }
function setView() {
  const at = S.part ??= 'look'
  return h('div', { key: 'set', class: 'se' }, h('nav', { 'aria-label': T('设置分类') }, PARTS.map(([k, t, i]) => h('button', { type: 'button', class: 'nv' + (k === at ? ' on' : ''), 'aria-current': k === at ? 'page' : undefined, onclick: () => { S.part = k; S.sure = false; S.mlist = null; enter(); draw() } }, ic(i), h('span', null, t))), h('small', null, 'Moyyi ' + (S.ver ?? ''))), h('div', { key: at, class: 'sc1' }, h('div', null, PAGES[at]())))
}
