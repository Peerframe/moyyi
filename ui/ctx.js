'use strict'
/* 上下文用量：输入框按钮上的圆环，在选择菜单里点开是总量、什么时候压缩和会员额度。压缩过的地方在对话里留一条线 */
const USES = tt(() => ({ talk: [T('对话内容'), 100], sys: [T('系统和工具'), 76], link: [T('连接器'), 58], doc: [T('项目说明'), 44], skill: [T('技能'), 32] }))
const kilo = (n) => n < 1000 ? `${n}` : n < 999500 ? `${Math.round(n / 1000)}K` : `${+(n / 1e6).toFixed(1)}M`
const part1 = (n, max) => Math.min(100, Math.round(n / max * 100))
const packNow = (c, a, stop) => { if (!stop) c.pack = 1; post({ c: 'pack', id: c.id, a, stop }); draw() }

/** 没用过的，和按量计费的，没有这个数，就不显示 */
const ctxOf = (c, a) => { const x = c && S.ctx.get(c.id)?.[a]; return x?.max > 0 ? x : null }
/** 圆环，八成以上变成橙色 */
const dial = (p, w = 14) => { const r = w / 2 - 1, n = 2 * Math.PI * r, o = { cx: w / 2, cy: w / 2, r }; return h('svg', { class: 'mbu' + (p >= 80 ? ' lo' : ''), width: w, height: w, viewBox: `0 0 ${w} ${w}`, 'aria-hidden': 'true' }, h('circle', o), h('circle', { ...o, class: 'in', 'stroke-dasharray': `${(Math.max(p, 3) / 100 * n).toFixed(2)} ${n.toFixed(2)}`, transform: `rotate(-90 ${w / 2} ${w / 2})` })) }
function ctxSide(c, a, x, p) {
  const l = (x.l ?? []).filter(([k]) => USES[k]), more = l.length > 0 && S.cxm, q = left(a), rest = x.at - x.n, name = T('上下文用量'), sum = h('span', null, `${kilo(x.n)} / ${kilo(x.max)} (${p}%)`)
  const next = x.at === undefined ? T('快满时会自动压缩') : !x.at ? T('自动压缩已关闭') : rest < x.max * .05 ? T('即将自动压缩') : T`再用 ${kilo(rest)} 会自动压缩`
  return h('div', { key: 'ctx', class: 'mbr cxp' + (p >= 80 ? ' lo' : ''), role: 'tabpanel', 'aria-label': name },
    l.length ? h('button', { type: 'button', class: 'cxh', 'aria-expanded': String(more), title: more ? T('收起明细') : T('查看明细'), onclick: () => { S.cxm = !more; draw() } }, h('b', null, name), ic('down', 14), sum) : h('div', { class: 'cxh' }, h('b', null, name), sum),
    h('div', { class: 'cxs', role: 'progressbar', 'aria-label': name, 'aria-valuenow': p, 'aria-valuemin': 0, 'aria-valuemax': 100 }, more ? l.map(([k, n]) => h('i', { style: `width:${n / x.max * 100}%;--k:${USES[k][1]}%` })) : h('i', { style: `width:${p}%` })),
    more ? h('ul', { class: 'cxl' }, l.map(([k, n]) => h('li', null, h('i', { style: `--k:${USES[k][1]}%` }), USES[k][0], h('span', null, kilo(n))))) : null,
    h('div', { class: 'nx1' }, c.pack ? [h('i', { class: 'sp' }), h('span', { role: 'status' }, T('正在压缩较早的内容'))] : h('span', null, h('b', null, next), x.cut ? T`上次压缩：${ago(x.cut)}` : null),
      c.pack ? h('button', { type: 'button', class: 'bt', onclick: () => packNow(c, a, true) }, T('停止')) : h('button', { type: 'button', class: 'bt', disabled: !!c.run || !ready(a), title: c.run ? T('本轮结束后可压缩') : T('压缩会使用会员额度'), onclick: () => packNow(c, a) }, T('立即压缩'))),
    q ? h('section', { class: 'cxq' }, h('h3', null, T('剩余额度')), q.map((y) => h('div', null, h('span', null, y.m === 10080 ? T('本周') : T`${Math.round(y.m / 60)} 小时##额度`), h('span', null, `${y.p}%`), h('span', null, T`${clock(y.at)} 恢复`)))) : null)
}
/** 压缩过的地方。end 是做完以后点的，画在那一段下面 */
const packed = (z, end) => (z.pack ?? []).filter((x) => !!x.end === end).map((x) => h('div', { class: 'cpt' }, h('span', null, h('b', null, T('已压缩较早的内容')), x.a ? `${kilo(x.a)} → ${kilo(x.b)}` : null)))
