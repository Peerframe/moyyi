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
  const on = srcOn(), l = svcs(), pick = (k) => () => { S.src = k; S.sure = false; S.mq = ''; S.menu = null; draw() }
  const mine = (a) => { const g = S.agents[a], q = least(a), out = g?.out > Date.now() / 1000, off = g && !g.found; return oneOf(a, on === a, off ? 'of' : '', pick(a), tile(logo(a, 18)), h('span', null, WHO[a]), !g || off ? null : g.how === 'key' ? dot(T('使用按量计费的密钥'), 'r') : g.login === false ? dot(T('未登录')) : out ? h('small', { title: T`额度已用完，${clock(g.out)} 恢复` }, '0%') : q ? h('small', { title: T`${spanOf(q)}剩余 ${q.p}%` }, `${q.p}%`) : null) }
  return [narrow() && on ? null : lists(T('模型来源'), pgHead(T('模型##设置'), '', {}, h('button', { type: 'button', class: 'ib', 'aria-label': T('添加服务'), title: T('添加服务'), onclick: addSvc }, ic('plus'))),
    h('h2', { key: 'h1' }, T('会员')), FREE.map(mine), l.length ? [h('h2', { key: 'h2' }, T('按量计费')), l.map((s) => oneOf('s:' + s.id, on === 's:' + s.id, s.on ? '' : 'of', pick('s:' + s.id), tile(svcLogo(s)), h('span', { title: s.n }, s.n), s.on && s.bad ? dot(BAD1[s.bad]?.[0] ?? '', 'r') : null))] : null),
    on ? sheet('src:' + on, FREE.includes(on) ? agentPage(on) : svcPage(svcOf(on.slice(2)))) : null]
}
/** 哪一种额度：“5 小时”“本周” */
const spanOf = (x) => x.m === 10080 ? T('本周') : T`${Math.round(x.m / 60)} 小时##额度`
const btn = (t, f, k = '', more) => h('button', { type: 'button', class: 'bt' + (k && ' ' + k), onclick: f, ...more }, t)

/** 会员的 Agent：登录、额度、模型、版本 */
function agentPage(a) {
  const g = S.agents[a], login = (t, pr) => btn(t, () => post({ c: 'login', a }), pr), top = (x, o, ...b) => pgHead(WHO[a], x, { i: logo(a, 22), ...o }, b), say = (x) => h('p', { class: 'des' }, x), u = g?.up, turn = (to) => () => post({ c: 'turn', a, to })
  if (!g) return top(T('正在检测'), { run: 1 })
  if (!g.found) return [top(T('未安装'), {}, btn(T('安装'), () => post({ c: 'install', a }))), say(T`点“安装”后会打开终端，运行 ${WHO[a]} 官方的安装命令。装好后这里会自动更新。`)]
  if (g.how === 'key') return [top(T('使用按量计费的密钥'), { k: 'bad' }, login(T('更换账号'))), say(T('Claude Code 和 Codex 在 Moyyi 中只使用会员额度，请改用会员账号登录。'))]
  const v = g.busy ? [T`发现新版本 ${g.busy}，正在进行兼容测试，不影响使用`]
    : u?.bad ? [T`新版本 ${u.v} 与插件“${u.bad.map((b) => b.t).join(T('”“'))}”不兼容：${C(u.bad[0].why)}`, btn(T('修复插件'), () => mend(a))] : u?.why ? [T`新版本 ${u.v} 暂不兼容：${C(u.why)}`]
    : u ? [u.left ? T`可以重新更新到 ${u.v}` : g.n ? T`可以更新到 ${u.v}，已通过插件兼容测试` : T`可以更新到 ${u.v}，已通过兼容测试`, btn(T('更新'), turn('new'), 'pr')] : [T('已是最新版本'), g.prev ? btn(T`退回 ${g.prev}`, turn('old')) : null]
  const ver = h('div', { class: 'gc' }, line(T`版本 ${g.version ?? T('未知')}`, ...v))
  if (g.login === false) return [top(T('未登录'), {}, login(T('登录'), 'pr')), say(T`点“登录”后会打开终端，按 ${WHO[a]} 的提示登录会员账号。Moyyi 不会读取或保存你的密码。`), ver]
  return [top(T`已登录${['claude.ai', 'member'].includes(g.how) ? T('，会员') : ''}${!left(a) && g.out > Date.now() / 1000 ? T`，额度 ${clock(g.out)} 恢复` : ''}`, {}, login(T('重新登录'))), left(a) ? h('div', { class: 'gc' }, quota(a)) : null, h('h2', null, T('模型')), h('div', { class: 'gc' }, modSet(a)), ver]
}

/** 一组能勾选的模型。至少留一个 */
const ticks = (l, show, pick) => h('div', { class: 'mbc', role: 'group', 'aria-label': T('菜单里的模型') }, l.map((x) => h('button', { key: x.v, type: 'button', role: 'checkbox', 'aria-checked': String(show.includes(x.v)), title: x.t || x.v, disabled: show.length === 1 && show[0] === x.v, onclick: () => pick(x.v) }, h('i', null, ic('check', 12)), h('span', null, x.t || x.v), x.def && !x.none ? h('small', null, T('默认')) : null)))

/** 按量计费的服务：地址、密钥、菜单里的模型 */
function svcPage(s) {
  const say = (o) => post({ c: 'svc', id: s.id, ...o }), k = known(s.url), bad = s.on && s.bad && BAD1[s.bad], sw = flip(T`启用 ${s.n}`, s.on, (v) => { if (s.host) return pickSet('paid', v ? 'on' : 'off'); s.on = v; say({ do: 'on', on: v }); draw() }), ed = (w) => icb('pen', { n: T('修改名称'), url: T('修改接口地址'), key: T('更换密钥') }[w], () => { S.dlg = { k: 'svc', id: s.id, w, n: s.n, url: s.url, key: '' }; draw(); focus('sv' + w) })
  if (s.host) return [pgHead(s.n, s.on ? T('已设置，按量计费') : T('已停用'), { i: svcLogo(s, 22) }, sw), h('div', { class: 'gc' }, line(T('模型'), null, h('span', { class: 'sz' }, s.l[0].t ?? T('未知'))), line(T('设置文件'), T('模型和密钥在这个文件中更改'), h('span', { class: 'sz' }, '~/.moyyi-harness/host.mjs')))]
  if (!kitOk()) { const g = S.agents.harness, get = S.kit === 'get'; return [pgHead(s.n, get ? T('正在下载 Harness') : S.kitBad ? C(S.kitBad) : g?.found ? T('需要更新 Harness 才能使用') : T('需要下载 Harness 才能使用'), { i: svcLogo(s, 22), k: S.kitBad && !get ? 'bad' : undefined, run: get }, btn(T('删除'), () => { S.dlg = { k: 'svdel', id: s.id }; draw(); focus('no') }), get ? null : btn(g?.found ? T('更新') : T('下载'), kitGet, 'pr'))] }
  const fix = { net: () => { S.svb = s.id; say({ do: 'look' }); draw() }, key: () => { S.dlg = { k: 'svc', id: s.id, w: 'key', key: '' }; draw(); focus('svkey') }, pay: () => link(k?.[5] ?? new URL(s.url).origin) }[s.bad], busy = S.svb === s.id
  const show = svcShown(s).map((x) => x.v), q = (S.mq ?? '').trim().toLowerCase(), many = s.l.length > 8, l = many && q ? s.l.filter((x) => `${x.v}\n${x.t ?? ''}`.toLowerCase().includes(q)) : s.l, pick = (v) => { s.show = show.includes(v) ? show.filter((x) => x !== v) : [...show, v]; say({ do: 'show', show: s.show }); draw() }
  return [pgHead(s.n, busy ? T('正在连接') : bad ? bad[0] : s.on ? T('已连接，按量计费') : T('已停用'), { i: svcLogo(s, 22), k: bad && !busy ? 'bad' : undefined, run: busy }, bad && !busy ? btn(bad[1], fix) : null, btn(T('删除'), () => { S.dlg = { k: 'svdel', id: s.id }; draw(); focus('no') }), sw),
    h('div', { class: 'gc' }, k ? null : [line(T('名称'), null, h('span', { class: 'sz' }, s.n), ed('n')), line(T('接口地址'), s.wire === 'anthropic' ? T('Anthropic 兼容') : T('OpenAI 兼容'), h('span', { class: 'sz', title: s.url }, s.url), ed('url'))], line(T('API 密钥'), T('保存在 macOS 钥匙串中'), ed('key'))),
    h('h2', { class: 'cnt' }, T('菜单里的模型'), h('span', null, `${show.length} / ${s.l.length}`), s.hand ? icb('plus', T('添加模型'), () => { S.dlg = { k: 'svc', id: s.id, w: 'model', model: '' }; draw(); focus('svmodel') }) : icb('again', T('刷新模型列表'), () => { S.svb = s.id; say({ do: 'look' }); draw() }, { disabled: busy })),
    h('div', { class: 'gc' }, many ? sift('mq', T('搜索模型'), S.mq, (v) => { S.mq = v }) : null, l.length ? ticks(l, show, pick) : h('p', { class: 'nil' }, T('没有匹配的模型')))]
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
  const key = () => h('div', { class: 'ef' }, h('div', { class: 'lab' }, h('label', { for: 'svkey' }, T('API 密钥')), (k ?? known(svcOf(d.id)?.url))?.[4] ? h('button', { type: 'button', onclick: () => link((k ?? known(svcOf(d.id)?.url))[4]) }, T`获取 ${(k ?? known(svcOf(d.id)?.url))[1]} 密钥`) : null), inp('svkey', d.key, (v) => set({ key: v }), { at: 'key', type: 'password' }), err('key'))
  const model = (x) => h('div', { class: 'ef' }, h('label', { for: 'svmodel' }, h('span', null, T('模型名称'))), inp('svmodel', d.model, (v) => set({ model: v }), { at: 'model', placeholder: 'model-name' }), err('model'), x ? h('p', { class: 'hlp' }, x) : null)
  const wire = () => h('div', { class: 'ef' }, h('span', null, T('接口类型')), seg(T('接口类型'), [['openai', T('OpenAI 兼容')], ['anthropic', T('Anthropic 兼容')]], d.wire ?? 'openai', (v) => { d.wire = v; draw() }), h('p', { class: 'hlp' }, T('无法自动识别，请按服务的说明选择。')))
  const t = { add: T('添加服务'), n: T('修改名称'), url: T('修改接口地址'), key: T('更换密钥'), model: T('添加模型') }[d.w], say = d.busy === 'get' ? T('正在下载') : d.busy ? T('正在连接') : node ? T('前往 nodejs.org') : bad.at === 'get' ? T('重新下载') : d.w === 'n' || d.w === 'model' ? T('保存') : add && !kitOk() ? T('下载并连接') : T('连接')
  return box(t, go, d.w === 'n' ? h('label', null, h('span', null, T('名称')), inp('svn', d.n, (v) => set({ n: v }), { maxlength: 40 })) : null, add || d.w === 'url' ? url() : null, add || d.w === 'key' ? key() : null, d.w === 'model' || d.ask === 'model' ? model(d.ask ? T('这个服务没有提供模型列表，请填写要使用的模型。') : '') : null, d.ask === 'wire' ? wire() : null,
    add && !d.ask && !d.busy && !['get', 'node', ''].includes(bad.at) ? h('p', { class: 'xk' }, ic('info', 16), h('span', null, T('对话和用到的文件会发送给这个服务，请只添加你信任的。密钥保存在 macOS 钥匙串中。'))) : null, err('get'), err('node'), err(''),
    h('button', { class: 'bt pr bz', disabled: !can }, d.busy ? h('i', { class: 'sp' }) : null, say), d.busy === 'get' ? h('p', { class: 'ftx' }, T('可以关闭窗口，下载完成后会自动连接')) : add && !kitOk() && !bad.at ? h('p', { class: 'ftx' }, T('第一次添加需要下载运行程序 Harness，约占 120 MB 空间')) : null)
}
const svcDel = (box, d, shut) => { const s = svcOf(d.id); return s ? askBox(box, T`删除“${s.n}”？`, T('保存在钥匙串中的密钥会一起删除，已有的对话会保留。'), T('删除'), () => { S.src = null; post({ c: 'svc', do: 'drop', id: s.id }) }, shut) : null }
/** 后台回话：连上了、要补什么、哪里不对 */
function svcGot(m) {
  const add = m.do === 'add', open = S.dlg?.k === 'svc' && (add ? S.dlg.w === 'add' : S.dlg.id === m.id) && S.dlg, d = open || (add && S.adding); if (m.do === 'look' || m.do === 'on') { if (S.svb === m.id) S.svb = null; return }
  if (m.step) { if (d) d.busy = m.step; return }
  if (m.bad || m.ask) { if (d) { Object.assign(d, { busy: null, bad: m.bad ?? null }); if (m.ask) d.ask = m.ask; if (m.ask === 'wire') d.wire ??= 'openai' } if (!open && m.bad) S.tips.push({ t: C(m.bad.x), x: T('未能添加服务'), n: S.tn = (S.tn ?? 0) + 1 }); if (open) focus({ url: 'svurl', key: 'svkey', model: 'svmodel' }[m.bad?.at ?? m.ask] ?? 'svurl'); return }
  if (add) S.adding = null; if (open) S.dlg = null; if (add) { S.mq = ''; if (S.v === 'set' && S.part === 'model') S.src = 's:' + m.id }
}
/** 下载 Harness，或者换成新的 */
const kitGet = () => { S.kit = 'get'; S.kitBad = null; post({ c: 'kit', do: 'get' }); draw() }
/** 运行页里 Harness 那一行：版本，自己装的才能在这里卸载 */
function kitRow(g) {
  if (!g?.found) return line('Harness', S.kit === 'get' ? T('正在下载') : S.kitBad ? C(S.kitBad) : T('未安装，用来运行按量计费的模型'), S.kit === 'get' ? h('i', { class: 'sp' }) : btn(T('下载'), kitGet))
  const old = !(g.proto >= 2), busy = S.kit === 'get', x = busy ? T('正在下载') : S.kitBad ? C(S.kitBad) : old ? T('版本过旧，更新后才能使用添加的服务') : g.mine ? T('用来运行按量计费的模型') : T('用来运行按量计费的模型，不是由 Moyyi 安装'), sure = S.sure === 'kit'
  return line(T`Harness ${g.version ?? ''}`, sure ? T('卸载后不能使用按量计费的模型，添加的服务会保留') : x, busy ? h('i', { class: 'sp' }) : old ? btn(T('更新'), kitGet, 'pr') : g.mine ? btn(sure ? T('确认卸载') : T('卸载'), () => { if (!sure) { S.sure = 'kit'; return draw() } S.sure = false; post({ c: 'kit', do: 'drop' }); draw() }, sure ? 'dg2' : '') : null)
}
