'use strict'
/* 设置里的“模型”：左边是模型从哪里来（会员的两个 Agent、按量计费的服务），右边是点开的那个。服务由 Harness 运行，密钥只进钥匙串，不留在这里 */
/** 认得的服务：地址里有什么、叫什么、图标、常用地址、去哪里拿密钥、去哪里充值 */
const SVC = [[/(^|\.)deepseek\.com$/, 'DeepSeek', 'deepseek', 'https://api.deepseek.com', 'https://platform.deepseek.com/api_keys', 'https://platform.deepseek.com/top_up'], [/(^|\.)moonshot\.(cn|ai)$/, 'Kimi', 'kimi', 'https://api.moonshot.cn/v1', 'https://platform.moonshot.cn/console/api-keys', 'https://platform.moonshot.cn/console/pay'], [/(^|\.)openrouter\.ai$/, 'OpenRouter', 'openrouter', '', 'https://openrouter.ai/keys', 'https://openrouter.ai/credits'], [/(^|\.)siliconflow\.(cn|com)$/, tt(() => [T('硅基流动')]), 'siliconflow'], [/(^|\.)(bigmodel\.cn|z\.ai)$/, tt(() => [T('智谱')]), 'zhipu']]
const hostOf = (u) => { try { return new URL(u).hostname } catch { return '' } }, known = (u) => { const at = hostOf(u); return at ? SVC.find(([re]) => re.test(at)) : undefined }
/** 添加过的服务。以前在 Harness 自己的设置文件里配好的那一个也算，排在最前面 */
const svcs = () => { const g = S.agents.harness, own = g?.found && g.login ? [{ id: '', n: 'Harness', host: 1, on: S.set.paid === 'on', l: [{ v: '', t: g.model }], show: [''] }] : []; return [...own, ...S.set.svcs ?? []] }
const svcOf = (id) => svcs().find((s) => s.id === id), svcLogo = (s, w = 18) => { const k = known(s?.url); return k ? logo(k[2], w) : ic(s?.host ? 'cube' : 'srv', w) }
/** 能用的：开着，而且装着能认服务的 Harness */
const svcReady = (s) => !!s?.on && S.agents.harness?.found && (s.host || S.agents.harness.proto >= 2)
/** 能选的服务 */
const payable = () => svcs().filter(svcReady)
/** 这段对话里用的是哪个服务、哪个模型。选的那个模型没有了，就是第一个 */
const svcNow = (c) => { const { s = '', m } = modOf('harness', c), v = svcOf(s); return { v, x: v?.l.find((y) => y.v === m) ?? (v && svcShown(v)[0]) } }
/** 名字：会员的说 Agent 的名字，按量计费的说服务的名字。by 是对话里已经做过的一段，删掉的服务也还认得 */
const whoIs = (a, c) => (PAID.includes(a) && svcNow(c).v?.n) || (WHO[a] ?? ''), by = (z) => z.n ?? WHO[z.a ?? 'claude']
const svcShown = (s) => { const l = s.l.filter((x) => s.show?.includes(x.v)); return l.length ? l : s.l.slice(0, 3) }
const BAD1 = tt(() => ({ net: [T('无法连接，请检查网络'), T('重试')], key: [T('密钥已失效'), T('更换密钥')], pay: [T('账户余额不足'), T('前往充值')] }))

/** 现在点开的是哪一个。窄窗口里没点就是在看列表 */
const srcOn = () => { const ok = (k) => FREE.includes(k) || (k?.startsWith('s:') && svcOf(k.slice(2))); return ok(S.src) ? S.src : narrow() ? null : FREE.includes(S.set.to) ? S.set.to : FREE[0] }
function modelView() {
  const on = srcOn(), l = svcs(), pick = (k) => () => { S.src = k; S.sure = false; S.mq = ''; S.menu = null; S.old1 = false; draw() }
  const num = (n) => [n ? '' : T('未选择模型')], one = (k, i, t, x, off) => oneOf(k, on === k, off ? 'of' : '', pick(k), tile(i), h('span', { title: t }, t), x[0] ? h('small', { class: x[1] ?? '' }, x[0]) : null)
  const mine = (a) => { const g = S.agents[a]; return one(a, logo(a, 18), WHO[a], !g ? [T('正在检测')] : !g.found ? [T('未安装')] : g.how === 'key' ? [T('无法使用'), 'bad'] : g.login === false ? [T('未登录'), 'wait'] : g.out > Date.now() / 1000 ? [T('额度已用完'), 'wait'] : num(modShown(a).length), g && !g.found) }
  return [narrow() && on ? null : lists(T('模型来源'), pgHead(T('模型##设置')),
    h('h2', { key: 'h1' }, T('会员')), FREE.map(mine), h('div', { key: 'h2', class: 'sh' }, h('h2', null, T('按量计费')), h('button', { type: 'button', class: 'ib', 'aria-label': T('添加服务'), title: T('添加服务'), onclick: addSvc }, ic('plus'))),
    l.length ? l.map((s) => one('s:' + s.id, svcLogo(s), s.n, !s.on ? [T('已停用')] : s.bad ? [{ net: T('无法连接'), key: T('密钥失效'), pay: T('余额不足') }[s.bad] ?? '', 'bad'] : !svcReady(s) ? [T('暂时不能使用'), 'wait'] : s.host ? [T('已设置')] : num(svcShown(s).length), !s.on)) : h('p', { class: 'nil' }, T('还没有添加服务'))),
    on ? sheet('src:' + on, FREE.includes(on) ? agentPage(on) : svcPage(svcOf(on.slice(2)))) : null]
}
/** 右上角“更多”里的几样 */
const moreOf = (k, l) => { const op = S.menu === k; return h('div', { class: 'pw ms0' }, h('button', { type: 'button', class: 'ib', 'aria-label': T('更多'), title: T('更多'), 'aria-expanded': String(op), onclick: () => { S.menu = op ? null : k; draw() } }, ic('dots')), op ? h('div', { class: 'po' }, l.filter(Boolean).map(([i, t, f, k]) => act(i, t, () => { S.menu = null; f(); draw() }, k))) : null) }
/** 中转站里的模型来自哪一家，看名字就知道 */
const makerOf = (v) => [[/claude/i, 'claude'], [/gpt|codex/i, 'codex'], [/deepseek/i, 'deepseek'], [/kimi|moonshot/i, 'kimi'], [/glm/i, 'zhipu']].find(([re]) => re.test(v))?.[1]
/** 菜单里的一个模型：名字、强度，指针停上去可以设为默认、从菜单移除 */
function rowOf(x, { mark, first, only, off, home }) {
  return h('div', { key: 'r' + x.v, 'data-f': 'm:' + x.v, class: 'mrw' }, mark ? h('i', { class: 'mk' }, makerOf(x.v) ? logo(makerOf(x.v), 16) : ic('cube', 16)) : null, h('span', { title: x.x ? C(x.x) : x.v }, x.t || x.v, first ? h('small', null, T('默认')) : null),
    home && !first ? h('button', { type: 'button', class: 'mrb', 'aria-label': T`把 ${x.t} 设为默认`, title: T('用于新对话'), onclick: home }, T('设为默认')) : null,
    x.e?.length > 1 ? picker('ef:' + x.v, T`${x.t} 的强度`, x.d ? effortName(x.d) : T('默认'), levels(x).map((k) => [k, k ? effortName(k) : T('默认'), k && k === x.d0 ? T('默认') : '']), x.d ?? '', (k) => setEff(x.v, k === x.d0 ? '' : k)) : null,
    h('button', { type: 'button', class: 'mbi mrx', disabled: only, 'aria-label': T`从菜单移除 ${x.t || x.v}`, title: only ? T('至少保留一个') : T('从菜单移除'), onclick: off }, ic('x', 16)))
}
/** 全部模型，勾选的出现在菜单里。可以连着勾几个，多了能搜索。again 是打开时再读一遍，foot 是底部的一行小字。
    打开期间顺序不变：新的接在最后，没有了的留在原处，指针下面的那一项不会移动 */
function addPop(k, l, show, pick, { mark, old, again, foot } = {}) {
  const op = S.menu === 'addm'; if (!op) { if (S.adl?.k === k) S.adl = null } else if (S.adl?.k !== k) S.adl = { k, l }
  if (op) { const was = S.adl.l.map((x) => l.find((y) => y.v === x.v) ?? { ...x, gone: 1 }); l = S.adl.l = [...was, ...l.filter((x) => !was.some((y) => y.v === x.v))] }
  const q = (S.mq ?? '').trim().toLowerCase(), hit = q ? l.filter((x) => `${x.v}\n${x.t ?? ''}`.toLowerCase().includes(q)) : l, now = hit.filter((x) => !old?.has(x.v)), was = hit.filter((x) => old?.has(x.v))
  const one = (x) => { const on = show.includes(x.v), only = on && show.length === 1; return h('button', { key: x.v, type: 'button', class: 'mi mck', role: 'menuitemcheckbox', 'aria-checked': String(on), disabled: only || !!x.gone, title: x.gone ? T('服务中已没有这个模型') : only ? T('至少保留一个') : x.x ? C(x.x) : x.v, onclick: () => pick(x.v) }, h('i', { class: 'mk' }, on ? ic('check', 16) : null), mark ? h('i', { class: 'mk' }, makerOf(x.v) ? logo(makerOf(x.v), 16) : ic('cube', 16)) : null, h('span', null, x.t || x.v)) }
  const keys = (e) => { const n = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!n) return; e.preventDefault(); const b = [...e.currentTarget.querySelectorAll('.mck:not(:disabled)')], at = b.indexOf(document.activeElement); (b[at + n] ?? (n < 0 ? e.currentTarget.querySelector('input') : null) ?? b[at] ?? b[0])?.focus() }
  return h('div', { key: 'add', class: 'pw apw' }, h('button', { type: 'button', class: 'kyb', 'aria-label': T('添加模型'), title: T('添加模型'), 'aria-haspopup': 'menu', 'aria-expanded': String(op), onclick: () => { S.menu = op ? null : 'addm'; S.mq = ''; if (!op) again?.(); draw(); if (!op && l.length > 8) focus('mq') } }, ic('plus', 16)),
    op ? h('div', { class: 'po apo', role: 'menu', 'aria-label': T('全部模型'), onkeydown: keys }, l.length > 8 ? sift('mq', T('搜索模型'), S.mq, (v) => { S.mq = v }) : null, h('div', { class: 'apl' }, now.map(one), was.length ? h('h4', null, T('较早的版本')) : null, was.map(one), hit.length ? null : h('p', { class: 'nil' }, T('没有匹配的模型'))),
      foot ? h('p', { key: 'ft', class: 'apa', role: 'status' }, foot) : null) : null)
}
/** 标题一行：菜单里的模型、添加 */
const modHead = (add, ef) => h('h2', { class: 'cnt mhd' }, T('菜单里的模型'), h('span', null, ef ? T('强度') : null), add)
/** 移除以后可以恢复 */
const offMod = (x, was, put) => () => { put(was.filter((v) => v !== x.v)); toast1(T`已从菜单移除“${x.t || x.v}”`, T('恢复'), () => put(was)) }
/** 会员 Agent 的模型：这里列的就是输入框菜单里的，顺序也一样 */
function modTable(a) {
  const l = modRows(a); if (!l) return h('div', { class: 'gc' }, modWait(a))
  const shown = modShown(a), show = shown.map((x) => x.v), top = new Set(newest(l).map((x) => x.v)), raw = new Map(S.agents[a].mods.map((m) => [m.v, m.x])), all = l.map((x) => ({ ...x, x: raw.get(x.v) })), now = modNow(a)
  const put = (n) => { S.set.show = { ...S.set.show, [a]: n }; post({ c: 'set', show: { [a]: n } }); draw() }, pick = (v) => put(show.includes(v) ? show.filter((y) => y !== v) : [...show, v]), rows = all.filter((x) => show.includes(x.v) || x.v === now?.v)
  return [modHead(addPop(a, all, show, pick, { old: new Set(l.filter((x) => !top.has(x.v)).map((x) => x.v)) }), 1), h('div', { class: 'gc mrs' }, rows.map((x) => rowOf(x, { first: x.v === now?.v, only: rows.length === 1 || x.v === now?.v, home: () => setMod(a, undefined, { m: x.def ? '' : x.v }), off: offMod(x, show, put) })))]
}
/** 剩余额度，两种并排 */
const meters = (a) => { const l = left(a), g = S.agents[a], out = g.out > Date.now() / 1000; return h('div', { class: 'gc qg' }, l ? l.map((x) => h('div', { class: x.p < 20 ? 'lo' : '' }, h('div', null, h('span', null, T`${spanOf(x)}剩余`), h('b', null, `${x.p}%`), h('small', null, T`${clock(x.at)} 恢复`)), h('u', null, h('i', { style: `width:${Math.min(100, x.p)}%` })))) : h('p', null, out ? T`额度已用完，${clock(g.out)} 恢复` : T('运行一次后显示剩余额度'))) }
/** 哪一种额度：“5 小时”“本周” */
const spanOf = (x) => x.m === 10080 ? T('本周') : T`${Math.round(x.m / 60)} 小时##额度`
const btn = (t, f, k = '', more) => h('button', { type: 'button', class: 'bt' + (k && ' ' + k), onclick: f, ...more }, t)

/** 会员的 Agent：登录、额度、模型、版本 */
function agentPage(a) {
  const g = S.agents[a], go1 = () => { (S.lg ??= {})[a] = 1; post({ c: 'login', a }); draw() }, wait1 = !!S.lg?.[a], login = (t, pr) => wait1 ? null : btn(t, go1, pr), top = (x, o, ...b) => pgHead(WHO[a], x, { i: logo(a, 22), ...o }, b), say = (x) => h('p', { class: 'des' }, x), u = g?.up, turn = (to) => () => post({ c: 'turn', a, to })
  if (!g) return top(T('正在检测'), { run: 1 })
  if (!g.found) return [top(wait1 ? T('正在终端中安装') : T('未安装'), { run: wait1 }, wait1 ? null : btn(T('安装'), () => { (S.lg ??= {})[a] = 1; post({ c: 'install', a }); draw() }, 'pr')), say(T`点“安装”后会打开终端，运行 ${WHO[a]} 官方的安装命令。装好后这里会自动更新。`)]
  if (g.how === 'key') return [top(T('使用按量计费的密钥'), { k: 'bad' }, login(T('更换账号'))), say(T('Claude Code 和 Codex 在 Moyyi 中只使用会员额度，请改用会员账号登录。'))]
  const mb = ['claude.ai', 'member'].includes(g.how) ? T('，会员') : '', home = a === (FREE.includes(S.set.to) ? S.set.to : FREE[0]), ver = T`版本 ${g.version ?? T('未知')}`
  const v = u?.bad ? [T`新版本 ${u.v} 与插件“${u.bad.map((b) => b.t).join(T('”“'))}”不兼容`, C(u.bad[0].why), btn(T('修复插件'), () => mend(a))] : u?.why ? [T`新版本 ${u.v} 暂不兼容`, C(u.why)]
    : u ? [T`可以更新到 ${u.v}`, u.left ? T('之前退回过这个版本') : g.n ? T('已通过插件兼容测试') : T('已通过兼容测试'), btn(T('更新'), turn('new'), 'pr')] : null
  const easy = u && !u.bad && !u.why && !g.busy, up = v && !easy && !g.busy ? h('div', { class: 'gc' }, line(...v)) : null, more = moreOf('ag', [['again', T('更换账号'), go1], g.prev && !u ? ['rev', T`退回版本 ${g.prev}`, turn('old')] : null])
  if (g.login === false) return [top(wait1 ? T('请在终端中完成登录') : T('未登录'), { k: 'wait', run: wait1 }, login(T('登录'), 'pr')), say(T`点“登录”后会打开终端，按 ${WHO[a]} 的提示登录会员账号。Moyyi 不会读取或保存你的密码。`)]
  return [top(S.lg?.[a] ? T('请在终端中完成登录') : g.busy ? T`正在更新到 ${g.busy}` : easy ? T`${ver}，可以更新到 ${u.v}` : ver, { run: !!S.lg?.[a] || !!g.busy }, easy && !S.lg?.[a] ? btn(T('更新'), turn('new')) : null, more), up, meters(a), modTable(a)]
}


/** 打开“添加模型”时自动再读一遍列表。一分钟内读过的不再读；没读到的不算，下次打开再试。S.rd 按服务记：at 什么时候读到的，st 现在怎样，n 多了几个，was 打开时页头写的是什么 */
function reread(s) { const r = (S.rd ??= {})[s.id] ??= { at: 0 }; r.was = s.bad; if (r.st === 'on') return; r.st = null; r.n = 0; if (Date.now() - r.at < 6e4) return; r.st = 'on'; r.had = s.l.length; post({ c: 'svc', id: s.id, do: 'look' }) }
const readSay = (s) => { const r = S.rd?.[s.id]; return !r ? null : r.st === 'on' ? [h('i', { class: 'sp' }), T('正在刷新')] : r.st === 'bad' ? T('无法刷新，显示的是上次的列表') : r.n > 0 ? T`新增 ${r.n} 个模型` : null }
/** 按量计费的服务：地址、密钥、菜单里的模型 */
function svcPage(s) {
  const rd = S.menu === 'addm' && S.rd?.[s.id], ill = rd && 'was' in rd ? rd.was : s.bad // 菜单开着时页头不变，不然窄窗口里会多出一行，把菜单推下去
  const say = (o) => post({ c: 'svc', id: s.id, ...o }), k = known(s.url), bad = s.on && ill && BAD1[ill], sw = flip(T`启用 ${s.n}`, s.on, (v) => { if (s.host) return pickSet('paid', v ? 'on' : 'off'); s.on = v; say({ do: 'on', on: v }); draw() }), ed = (w) => icb('pen', { edit: T('修改服务'), key: T('更换密钥') }[w], () => { S.dlg = { k: 'svc', id: s.id, w, n: s.n, url: s.url, key: '' }; draw(); focus('sv' + w) })
  if (s.host) return [pgHead(s.n, s.on ? T('已设置，按量计费') : T('已停用'), { i: svcLogo(s, 22) }, sw), h('div', { class: 'gc' }, line(T('模型'), null, h('span', { class: 'sz' }, s.l[0].t ?? T('未知'))), line(T('设置文件'), T('模型和密钥在这个文件中更改'), h('span', { class: 'sz' }, '~/.moyyi-harness/host.mjs')))]
  if (!kitOk()) { const g = S.agents.harness, get = S.kit === 'get'; return [pgHead(s.n, get ? T('正在下载 Harness') : S.kitBad ? C(S.kitBad) : g?.found ? T('需要更新 Harness 才能使用') : T('需要下载 Harness 才能使用'), { i: svcLogo(s, 22), k: S.kitBad && !get ? 'bad' : undefined, run: get }, btn(T('删除'), () => { S.dlg = { k: 'svdel', id: s.id }; draw(); focus('no') }), get ? null : btn(g?.found ? T('更新') : T('下载'), kitGet, 'pr'))] }
  const fix = { net: () => { S.svb = s.id; say({ do: 'look' }); draw() }, key: () => { S.dlg = { k: 'svc', id: s.id, w: 'key', key: '' }; draw(); focus('svkey') }, pay: () => link(k?.[5] ?? new URL(s.url).origin) }[ill], busy = S.svb === s.id
  const shown = svcShown(s), show = shown.map((x) => x.v), put = (n) => { s.show = n; say({ do: 'show', show: n }); draw() }, pick = (v) => put(show.includes(v) ? show.filter((x) => x !== v) : [...show, v])
  const more = moreOf('sv', [['pen', T('修改…'), () => { S.dlg = { k: 'svc', id: s.id, w: 'edit', n: s.n, url: s.url, key: '' }; focus('svurl') }], ['bin', T('删除…'), () => { S.dlg = { k: 'svdel', id: s.id }; focus('no') }, 'dg1']])
  const mark = new Set(s.l.map((x) => makerOf(x.v))).size > 1, all = s.l.map((x) => ({ v: x.v, t: x.t || x.v }))
  const add = s.hand ? icb('plus', T('添加模型'), () => { S.dlg = { k: 'svc', id: s.id, w: 'model', model: '' }; draw(); focus('svmodel') }) : addPop(s.id, all, show, pick, { mark, again: () => reread(s), foot: readSay(s) })
  return [pgHead(s.n, busy ? T('正在连接') : bad ? bad[0] : s.on ? s.url : T('已停用'), { i: svcLogo(s, 22), k: bad && !busy ? 'bad' : undefined, run: busy }, bad && !busy ? btn(bad[1], fix, 'pr') : null, sw, more),
    modHead(add), h('div', { class: 'gc mrs' + (s.on ? '' : ' of') }, all.filter((x) => show.includes(x.v)).map((x) => rowOf(x, { mark, only: show.length === 1, off: offMod(x, show, put) })))]
}

/** 添加服务。上次没连上，或者还在下载，就接着那一次 */
function addSvc() { if (!S.adding || !(S.adding.busy || S.adding.bad)) S.adding = { k: 'svc', w: 'add', url: '', key: '' }; S.dlg = S.adding; S.menu = null; draw(); focus('svurl') }
/** Harness 能不能直接用。没装，或者太旧认不得服务，就要先下载 */
const kitOk = () => { const g = S.agents.harness; return !!g?.found && g.proto >= 2 }
function svcDlg(box, d) {
  const add = d.w === 'add', bad = d.bad ?? {}, set = (o) => { Object.assign(d, o, { bad: null }); if ('url' in o) d.ask = d.wire = undefined; draw() }, k = known(d.url), node = bad.at === 'node'
  const can = !d.busy && (d.w === 'n' ? d.n.trim() : d.w === 'key' ? d.key.trim() : d.w === 'model' ? d.model.trim() : d.url.trim() && (!add || d.key.trim() || /^http:/.test(d.url.trim())) && (d.ask !== 'model' || d.model?.trim()))
  const go = () => { if (!can) return; if (node) return link('https://nodejs.org'); d.bad = null; d.busy = add && !kitOk() ? 'get' : 'try'; post({ c: 'svc', do: d.w === 'n' ? 'name' : d.w, id: d.id, n: add ? k?.[1] : d.n?.trim(), url: d.url?.trim(), key: d.key?.trim(), wire: d.wire, model: d.model?.trim() }); draw() }
  const err = (at) => bad.at === at ? h('p', { class: 'ero', role: 'alert', id: 'er-' + at }, C(bad.x)) : null, inp = (id, v, f, o) => h('input', { id, autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', value: v ?? '', disabled: !!d.busy, 'aria-invalid': bad.at === o?.at ? 'true' : undefined, 'aria-describedby': bad.at === o?.at ? 'er-' + bad.at : undefined, oninput: (e) => f(e.target.value), ...o, at: undefined })
  const url = () => h('div', { class: 'ef' }, h('label', { for: 'svurl' }, h('span', null, T('接口地址'))), inp('svurl', d.url, (v) => set({ url: v }), { at: 'url', placeholder: 'https://', inputmode: 'url' }), err('url'), add ? h('div', { class: 'chs' }, SVC.filter((x) => x[3]).map((x) => h('button', { type: 'button', 'aria-pressed': String(k === x), disabled: !!d.busy, onclick: () => { set({ url: x[3] }); focus('svkey') } }, logo(x[2], 16), x[1]))) : null)
  const key = () => h('div', { class: 'ef' }, h('div', { class: 'lab' }, h('label', { for: 'svkey' }, T('API 密钥')), (k ?? known(svcOf(d.id)?.url))?.[4] ? h('button', { type: 'button', onclick: () => link((k ?? known(svcOf(d.id)?.url))[4]) }, T`获取 ${(k ?? known(svcOf(d.id)?.url))[1]} 密钥`) : null), inp('svkey', d.key, (v) => set({ key: v }), { at: 'key', type: 'password', placeholder: d.w === 'edit' ? T('留空则不更换') : undefined }), err('key'))
  const model = (x) => h('div', { class: 'ef' }, h('label', { for: 'svmodel' }, h('span', null, T('模型名称'))), inp('svmodel', d.model, (v) => set({ model: v }), { at: 'model', placeholder: 'model-name' }), err('model'), x ? h('p', { class: 'hlp' }, x) : null)
  const wire = () => h('div', { class: 'ef' }, h('span', null, T('接口类型')), seg(T('接口类型'), [['openai', T('OpenAI 兼容')], ['anthropic', T('Anthropic 兼容')]], d.wire ?? 'openai', (v) => { d.wire = v; draw() }), h('p', { class: 'hlp' }, T('无法自动识别，请按服务的说明选择。')))
  const t = { add: T('添加服务'), edit: T('修改服务'), key: T('更换密钥'), model: T('添加模型') }[d.w], say = d.busy === 'get' ? T('正在下载') : d.busy ? T('正在连接') : node ? T('前往 nodejs.org') : bad.at === 'get' ? T('重新下载') : d.w === 'edit' || d.w === 'model' ? T('保存') : add && !kitOk() ? T('下载并连接') : T('连接')
  return box(t, go, d.w === 'edit' ? h('label', null, h('span', null, T('名称')), inp('svn', d.n, (v) => set({ n: v }), { at: 'n', maxlength: 40 })) : null, add || d.w === 'edit' ? url() : null, add || d.w === 'key' || d.w === 'edit' ? key() : null, d.w === 'model' || d.ask === 'model' ? model(d.ask ? T('这个服务没有提供模型列表，请填写要使用的模型。') : '') : null, d.ask === 'wire' ? wire() : null,
    add && !d.ask && !d.busy && !['get', 'node', ''].includes(bad.at) ? h('p', { class: 'xk' }, ic('info', 16), h('span', null, T('对话和用到的文件会发送给这个服务，请只添加你信任的。密钥保存在 macOS 钥匙串中。'))) : null, err('get'), err('node'), err(''),
    h('button', { class: 'bt pr bz', disabled: !can }, d.busy ? h('i', { class: 'sp' }) : null, say), d.busy === 'get' ? h('p', { class: 'ftx' }, T('可以关闭窗口，下载完成后会自动连接')) : add && !kitOk() && !bad.at ? h('p', { class: 'ftx' }, T('第一次添加需要下载运行程序 Harness，约占 120 MB 空间')) : null)
}
const svcDel = (box, d, shut) => { const s = svcOf(d.id); return s ? askBox(box, T`删除“${s.n}”？`, T('保存在钥匙串中的密钥会一起删除，已有的对话会保留。'), T('删除'), () => { S.src = null; post({ c: 'svc', do: 'drop', id: s.id }) }, shut) : null }
/** 后台回话：连上了、要补什么、哪里不对 */
function svcGot(m) {
  const add = m.do === 'add', open = S.dlg?.k === 'svc' && (add ? S.dlg.w === 'add' : S.dlg.id === m.id) && S.dlg, d = open || (add && S.adding); if (m.do === 'look' || m.do === 'on') { if (S.svb === m.id) S.svb = null; if (m.do === 'look' && !m.step) { const r = (S.rd ??= {})[m.id] ??= {}, v = svcOf(m.id), on = r.st === 'on'; if (v?.bad || m.bad) r.st = on ? 'bad' : null; else { r.n = on ? v.l.length - r.had : 0; r.at = Date.now(); r.st = null } } return }
  if (m.step) { if (d) d.busy = m.step; return }
  if (m.bad || m.ask) { if (d) { Object.assign(d, { busy: null, bad: m.bad ?? null }); if (m.ask) d.ask = m.ask; if (m.ask === 'wire') d.wire ??= 'openai' } if (!open && m.bad) S.tips.push({ t: C(m.bad.x), x: T('未能添加服务'), n: S.tn = (S.tn ?? 0) + 1 }); if (open) focus({ url: 'svurl', key: 'svkey', model: 'svmodel' }[m.bad?.at ?? m.ask] ?? 'svurl'); return }
  if (add) { S.adding = null; (S.rd ??= {})[m.id] = { at: Date.now(), was: undefined } } if (open) S.dlg = null; if (add) { S.mq = ''; if (S.v === 'set' && S.part === 'model') { S.src = 's:' + m.id; const v = svcOf(m.id); if (v && !v.hand && v.l.length > 3) S.menu = 'addm' } }
}
/** 下载 Harness，或者换成新的 */
const kitGet = () => { S.kit = 'get'; S.kitBad = null; post({ c: 'kit', do: 'get' }); draw() }
/** 运行页里 Harness 那一行：版本，自己装的才能在这里卸载 */
function kitRow(g) {
  if (!g?.found) return line('Harness', S.kit === 'get' ? T('正在下载') : S.kitBad ? C(S.kitBad) : T('未安装，用来运行按量计费的模型'), S.kit === 'get' ? h('i', { class: 'sp' }) : btn(T('下载'), kitGet))
  const old = !(g.proto >= 2), busy = S.kit === 'get', x = busy ? T('正在下载') : S.kitBad ? C(S.kitBad) : old ? T('版本过旧，更新后才能使用添加的服务') : g.mine ? T('用来运行按量计费的模型') : T('用来运行按量计费的模型，不是由 Moyyi 安装'), sure = S.sure === 'kit'
  return line(T`Harness ${g.version ?? ''}`, sure ? T('卸载后不能使用按量计费的模型，添加的服务会保留') : x, busy ? h('i', { class: 'sp' }) : old ? btn(T('更新'), kitGet, 'pr') : g.mine ? btn(sure ? T('确认卸载') : T('卸载'), () => { if (!sure) { S.sure = 'kit'; return draw() } S.sure = false; post({ c: 'kit', do: 'drop' }); draw() }, sure ? 'dg2' : '') : null)
}
