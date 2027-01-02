// 连接器：连接一次，两家都能用；登录、断开、移除、恢复；读取不问、更改先问。服务是假的，在这台电脑上；设置也是测试自己的，碰不到你的
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { guess, LINK, linkOf } from '../core/link.js'
import { Wires } from '../core/wire.js'
import { fakeHub, fakeLogin } from './fake-service.js'
import { cx, it } from './kit.js'

const MCP = resolve('test/mcp.mjs'), CMD = `node ${MCP}`, E1 = (app, e) => app.ev.findLast((x) => x.e === e && !x.busy), at = (app, n) => app.wires.view().l.find((r) => r.n === n)
/** 打开这项功能，假服务当浏览器 */
const on = async (app, s) => { await app.do({ c: 'set', link: 'on' }); app.opens = (u) => s?.open(u) }
const wire = (app, o) => app.do({ c: 'wire', ...o })
/** 加一个要登录的，登录好 */
const join1 = async (app, s, n) => { await on(app, s); await wire(app, { do: 'add', x: s.url }); const k = n ?? E1(app, 'link').n; await wire(app, { do: 'link', n: k }); assert.equal(at(app, k).st, 'ok', JSON.stringify(app.ev.filter((x) => x.e === 'link'))); return k }
const toml = (root) => readFileSync(join(root, 'codex/config.toml'), 'utf8'), json = (root) => { try { return JSON.parse(readFileSync(join(root, 'cfg/.claude.json'), 'utf8')).mcpServers ?? {} } catch { return {} } }
const own = (root, n, url, more = '') => writeFileSync(join(root, 'codex/config.toml'), `${toml(root)}\n[mcp_servers.${n}]\nurl = ${JSON.stringify(url)}\n${more}`)
const steps = (z) => z.parts.filter((p) => p.kind && p.kind !== 'quiet').map((p) => [p.kind, p.n, p.x, !!p.bad])

test.describe('连接器', { concurrency: 4 }, () => {
  test('名称和地址', () => {
    for (const x of [{ n: '-s', url: 'https://a.com' }, { n: 'a b', url: 'https://a.com' }, { n: 'moyyi', url: 'https://a.com' }, { n: 'a', url: 'http://a.com' }, { n: 'a', url: 'https://u:p@a.com' }, { n: 'a', url: 'file:///x' }, { n: 'a', cmd: 'a | b' }, { n: 'a', cmd: 'KEY=1 a' }, { n: 'a', cmd: '$(x)' }, { n: 'a', cmd: '' }]) assert.ok(linkOf(x).bad, JSON.stringify(x))
    assert.deepEqual(linkOf({ n: 'a', cmd: 'npx -y "b c"' }), { to: { cmd: ['npx', '-y', 'b c'] } }); assert.deepEqual(linkOf({ n: 'a', url: 'http://localhost:3/mcp' }), { to: { url: 'http://localhost:3/mcp' } })
    for (const [x, n, k] of [['https://api.githubcopilot.com/mcp/', 'githubcopilot', 'url'], ['https://mcp.notion.com/mcp', 'notion', 'url'], ['npx -y @modelcontextprotocol/server-filesystem /tmp/x', 'filesystem', 'cmd'], ['postgres-mcp --port 1', 'postgres', 'cmd']]) { const g = guess(x, []); assert.deepEqual([g.n, !!g[k]], [n, true], x); assert.equal(linkOf(g).bad, undefined, x) }
    const a = guess('https://mcp.notion.com/mcp', []).n; assert.notEqual(guess('https://mcp.notion.com/mcp', [a]).n, a)
  })
  it('没打开这项功能时，什么都不带，也不列', async ({ app, model, talk, done }) => {
    const s = await fakeHub(); try { const k = await join1(app, s); await app.do({ c: 'set', link: 'off' }); for (const to of ['claude', 'codex']) { await done(await talk('你好', { to })); assert.doesNotMatch(JSON.stringify(model.seen.at(-1).tools), /mcp__moyyi_(?!_)/) } await app.do({ c: 'set', link: 'on' }); assert.equal(at(app, k).st, 'ok', '登录还在') } finally { s.close() }
  })
  it('登录一次，两家都能用：读取不问，新建先问；看得到要写什么；名单里没有密码和令牌', async ({ app, root, talk, done, ask, last }) => {
    const s = await fakeHub(); try {
      const k = await join1(app, s); assert.deepEqual([s.n.ask, s.n.reg], [1, 1])
      for (const to of ['claude', 'codex']) {
        let c = await done(await talk(`外接：moyyi_${k}__find {"title":"周报"}`, { to })); assert.deepEqual(steps(last(c)), [['link', k, 'find', false]], to); assert.equal(last(c).parts.find((p) => p.kind === 'link').q, '周报'); assert.equal(last(c).parts.at(-1).x, '用过了。')
        c = await talk(`外接：moyyi_${k}__make {"title":"周报","content":"第一行\\n第二行","page_id":"p1"}`, { to }); const a = await ask(c); assert.equal(a.link, k); assert.match(a.t, /^请求使用 .+ 的 make$/); assert.deepEqual(a.f, [['标题', '周报'], ['内容', '第一行\n第二行'], ['page id', 'p1']]); assert.equal(app.brief(c).need, 'ask')
        await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c); assert.equal(last(c).parts.find((p) => p.kind === 'link').said, 2); const n = s.n.calls.length
        await talk(`外接：moyyi_${k}__make {"title":"二"}`, { to, id: c.id }); const b = await ask(c); await app.do({ c: 'answer', id: c.id, ask: b.id, ok: true, all: true }); await done(c); assert.equal(s.n.calls.length, n + 1); await talk(`外接：moyyi_${k}__make {"title":"三"}`, { to, id: c.id }); await done(c); assert.equal(s.n.calls.length, n + 2, '说过这段对话里不用再问'); assert.deepEqual(c.yes, b.may)
      }
      assert.equal(s.n.ask, 1, '只登录过一次'); assert.equal(s.n.reg, 1); assert.deepEqual(json(root), {}); assert.doesNotMatch(toml(root), /mcp_servers/, 'Agent 的设置没有动')
      const disk = ['links.json', 'tools.json', 'settings.json'].map((f) => readFileSync(join(root, 'data', f), 'utf8')).join('') + JSON.stringify(app.ev.filter((x) => x.e !== 'web')); assert.doesNotMatch(disk, /"a\d+"|"r\d+"/)
    } finally { s.close() }
  })
  it('没标只读的一律先问，自动审查也问；完全权限不问；仅可查看不带', async ({ app, model, talk, done, last, until }) => {
    const s = await fakeHub(); try {
      const k = await join1(app, s), asks = async (to, tool, perm) => { const c = await talk(`外接：moyyi_${k}__${tool}`, { to, perm }), a = await until(() => last(c)?.asks?.[0] ?? (!app.runs.has(c.id) && 1)); if (a !== 1) { await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true }); await done(c) } assert.equal(last(c).parts.find((p) => p.kind === 'link')?.bad, undefined, `${to} ${tool} ${perm} 要用得成`); return a !== 1 }
      for (const to of ['claude', 'codex']) { for (const perm of ['work', 'auto']) for (const [t, yes] of [['find', false], ['make', true], ['poke', true]]) assert.equal(await asks(to, t, perm), yes, `${to} ${perm} ${t}`); assert.equal(await asks(to, 'make', 'free'), false); await done(await talk('你好', { to, perm: 'view' })); assert.doesNotMatch(JSON.stringify(model.seen.at(-1).tools), /mcp__moyyi_(?!_)|ToolSearch/) }
      await wire(app, { do: 'ask', n: k, on: true }); for (const to of ['claude', 'codex']) assert.equal(await asks(to, 'find', 'work'), true, `${to} 读取也先问`); await wire(app, { do: 'ask', n: k, on: false }); assert.equal(at(app, k).ask, false)
      await wire(app, { do: 'turn', n: k, on: false }); assert.equal(at(app, k).off, true); await done(await talk(...cx('你好'))); assert.doesNotMatch(JSON.stringify(model.seen.at(-1).tools), /mcp__moyyi_(?!_)/)
    } finally { s.close() }
  })
  it('令牌过期自己续，不打扰；续不了的在对话里请你登录，登录好接着做；跳过就不做', async ({ app, talk, done, until, last }) => {
    const s = await fakeHub(); try {
      const k = await join1(app, s); for (const to of ['claude', 'codex']) { s.state.life = 0; const n = s.n.renew, c = await done(await talk(`外接：moyyi_${k}__find`, { to })); assert.deepEqual(steps(last(c)), [['link', k, 'find', false]]); assert.ok(s.n.renew > n) }
      for (const to of ['claude', 'codex']) {
        Object.assign(s.state, { life: 0, dead: true }); let c = await talk(`外接：moyyi_${k}__find`, { to }); const a = await until(() => last(c)?.asks?.[0]); assert.equal(a.sign, k); assert.match(a.t, /需要重新登录$/); assert.equal(app.brief(c).need, 'sign'); assert.equal(at(app, k).st, 'login')
        await wire(app, { do: 'link', n: k }); await done(c); assert.deepEqual(steps(last(c)), [['link', k, 'find', false]], to); assert.equal(last(c).parts.find((p) => p.kind === 'link').said, undefined); assert.equal(at(app, k).st, 'ok'); assert.equal(app.wires.signs.size, 0)
        Object.assign(s.state, { life: 0, dead: true }); c = await talk(`外接：moyyi_${k}__find`, { to }); const b = await until(() => last(c)?.asks?.[0]); await app.do({ c: 'answer', id: c.id, ask: b.id, ok: false }); await done(c); assert.deepEqual(steps(last(c)), [['link', k, 'find', true]]); assert.equal(app.wires.signs.size, 0)
        c = await talk(`外接：moyyi_${k}__find`, { to }); await until(() => last(c)?.asks?.[0]); await app.do({ c: 'stop', id: c.id }); await done(c); assert.equal(app.wires.signs.size, 0, '停下以后不再等'); await wire(app, { do: 'link', n: k })
      }
    } finally { s.close() }
  })
  it('取消、没同意、登录服务不让登记，各有各的结果；没登录好的不算连接', async ({ app }) => {
    const s = await fakeHub(), no = await fakeLogin(); try {
      await on(app, s); await wire(app, { do: 'add', x: s.url }); const k = E1(app, 'link').n; assert.deepEqual([at(app, k).on, at(app, k).st], [false, 'none'])
      s.state.no = true; await wire(app, { do: 'link', n: k }); assert.equal(E1(app, 'link').bad, '没有完成登录'); app.opens = () => {}; const wait = wire(app, { do: 'link', n: k }); while (!app.wires.flow?.url) await new Promise((r) => setTimeout(r, 10)); const n = app.ev.filter((x) => x.e === 'web').length; await wire(app, { do: 'link', n: k, again: true }); assert.equal(app.ev.filter((x) => x.e === 'web').length, n + 1, '再打开一次浏览器'); await wire(app, { do: 'stop' }); await wait; assert.equal(E1(app, 'link').stop, 1); assert.equal(at(app, k).on, false)
      assert.equal(app.wires.l.length, 0); await wire(app, { do: 'add', x: no.url }); assert.equal(E1(app, 'link').bad, '这个服务不能用浏览器登录，请使用 Agent 自己的命令添加'); for (const [x, bad] of [['', /请填写/], ['随便', /请填写/], ['http://example.com/mcp', /https/], ['notion', undefined]]) { await wire(app, { do: 'add', x }); bad ? assert.match(E1(app, 'link').bad, bad, x) : assert.equal(E1(app, 'link').n, 'notion') }
      s.close(); await wire(app, { do: 'add', x: s.url }); assert.ok(E1(app, 'link').n, '已经有的指给你看'); await wire(app, { do: 'link', n: k }); assert.match(E1(app, 'link').bad, /^无法连接 127/)
    } finally { s.close(); no.close() }
  })
  it('关掉重开还在；换一个钥匙串就要重新登录；移除能恢复，过了时间才删登录信息', async ({ app, open, root, until }) => {
    const s = await fakeHub(); try {
      const k = await join1(app, s), id = app.wires.l[0].id; app.quit(); const b = open(); assert.equal(at(b, k).st, 'ok'); await wire(b, { do: 'again', n: k }); assert.equal(at(b, k).st, 'ok'); assert.ok(await b.wires.logins.get(`link-${id}`))
      await wire(b, { do: 'drop', n: k }); assert.equal(at(b, k), undefined); await wire(b, { do: 'keep', n: k }); assert.equal(at(b, k).st, 'ok'); b.wires.undo = 50; await wire(b, { do: 'drop', n: k }); await until(() => !b.wires.l.length); await until(async () => !await b.wires.logins.get(`link-${id}`)); assert.equal(await b.wires.logins.get(`link-${id}`), undefined)
      const c = await join1(b, s); b.wires.logins = { get: async () => {}, put: async () => true, drop: async () => {} }; b.wires.keys.clear(); await wire(b, { do: 'again', n: c }); assert.equal(at(b, c).st, 'login')
      assert.equal(existsSync(join(root, 'data/links.json')), true)
    } finally { s.close() }
  })
  it('移除以后还没到时间就退出，下次打开接着删', async ({ app, open }) => { const s = await fakeHub(); try { const k = await join1(app, s), id = app.wires.l[0].id; await wire(app, { do: 'drop', n: k }); app.quit(); const b = open(); assert.equal(b.wires.l.length, 0); assert.equal(at(b, k), undefined); await new Promise((r) => setTimeout(r, 50)); assert.equal(await b.wires.logins.get(`link-${id}`), undefined) } finally { s.close() } })
  it('连不上的说明原因，恢复后自己好；这一轮不被拖慢', async ({ app, talk, done, last }) => {
    const s = await fakeHub(); try {
      const k = await join1(app, s); s.state.down = true; await wire(app, { do: 'again', n: k }); assert.deepEqual([at(app, k).st, at(app, k).why], ['bad', 'HTTP 503']); for (const to of ['claude', 'codex']) { const c = await done(await talk(`外接：moyyi_${k}__find`, { to })); assert.deepEqual(steps(last(c)), [['link', k, 'find', true]], to); assert.equal(last(c).err, undefined) }
      s.state.down = false; const c = await done(await talk(`外接：moyyi_${k}__find`)); assert.deepEqual(steps(last(c)), [['link', k, 'find', false]]); assert.equal(at(app, k).st, 'ok')
    } finally { s.close() }
  })
  it('命令的也一样：加一次两家都有；起不来的说原因；完整命令不送到界面', async ({ app, talk, done, last, root }) => {
    await on(app); await wire(app, { do: 'add', x: `${CMD} --token 很秘密` }); const k = E1(app, 'link').n; assert.deepEqual([at(app, k).on, at(app, k).st, at(app, k).kind], [true, 'ok', 'cmd']); assert.doesNotMatch(JSON.stringify(app.ev), /很秘密/)
    for (const to of ['claude', 'codex']) { const c = await done(await talk(`外接：moyyi_${k}__look`, { to })); assert.deepEqual(steps(last(c)), [['link', k, 'look', false]], to) } await wire(app, { do: 'add', x: 'no-such-mcp --x' }); const g = E1(app, 'link').n; assert.deepEqual([at(app, g).st, at(app, g).why], ['bad', '找不到 no-such-mcp']); assert.deepEqual(json(root), {})
  })
  it('Agent 自己设置里的：两家都有就算已连接；只有一家的能连接给大家；同一个服务不带两份；移除才改它们的设置', async ({ app, root, model, talk, done, last, until }) => {
    const s = await fakeHub(); try {
      await LINK.claude.add(app.bins.claude, app.env, 'mine', { cmd: ['node', MCP] }); await on(app, s); await wire(app, { do: 'look' }); let r = at(app, 'mine'); assert.deepEqual([r.on, r.st, r.from, r.join], [true, 'ok', { a: 'claude', k: 'set' }, 1])
      await wire(app, { do: 'link', n: 'mine' }); r = at(app, 'mine'); assert.deepEqual([r.held, r.from, r.own], [true, undefined, ['claude']]); assert.ok(json(root).mine, '原来的还在')
      const c = await done(await talk('外接：moyyi_mine__look')); assert.deepEqual(steps(last(c)), [['link', 'mine', 'look', false]]); const d = await done(await talk('外接：mine__look')); assert.equal(steps(last(d))[0][3], true, '原来那份这一轮不带'); const e = await done(await talk(...cx('外接：moyyi_mine__look'))); assert.deepEqual(steps(last(e)), [['link', 'mine', 'look', false]])
      await wire(app, { do: 'drop', n: 'mine' }); assert.ok(json(root).mine, '还能恢复'); await wire(app, { do: 'keep', n: 'mine' }); assert.equal(at(app, 'mine').held, true); app.wires.undo = 50; await wire(app, { do: 'drop', n: 'mine' }); await until(() => !json(root).mine && !app.wires.gone.length); assert.equal(at(app, 'mine'), undefined)
    } finally { s.close() }
  })
  it('两家都设过同一个：列成一行，停用只在 Moyyi 里有效', async ({ app, root, model, talk, done }) => {
    await on(app); for (const a of ['claude', 'codex']) await LINK[a].add(app.bins[a], app.env, 't', { cmd: ['node', MCP] }); await wire(app, { do: 'look' }); const r = at(app, 't'); assert.deepEqual([r.on, r.st, r.from, r.own], [true, 'ok', undefined, ['claude', 'codex']]); const has = () => /mcp__t__poke/.test(JSON.stringify(model.seen.at(-1).tools))
    await done(await talk(...cx('你好'))); assert.ok(has()); await wire(app, { do: 'turn', n: 't', on: false }); assert.equal(at(app, 't').off, true); await done(await talk(...cx('你好'))); assert.ok(!has()); const c = await done(await talk('外接工具', { perm: 'free' })); assert.equal(c.items.at(-1).parts.find((p) => p.kind === 'link').bad, 1); assert.doesNotMatch(toml(root), /enabled/); await wire(app, { do: 'turn', n: 't', on: true }); await done(await talk(...cx('你好'))); assert.ok(has())
  })
  it('带着密钥的照搬不了，不提议连接；没登录过、也不是你加的，不列', async ({ app, root }) => {
    const s = await fakeHub(); try { own(root, 'keyed', s.url, 'http_headers = { "X-Key" = "很秘密" }\n'); await on(app, s); await wire(app, { do: 'look' }); assert.deepEqual([at(app, 'keyed').from, at(app, 'keyed').join], [{ a: 'codex', k: 'set' }, undefined]); assert.doesNotMatch(JSON.stringify(app.ev) + readFileSync(join(root, 'data/links.json'), 'utf8'), /很秘密/) } finally { s.close() }
  })
  it('只认 Claude Code 和 Codex 登录的，由它们各同意一次，两家都能用', async ({ app, root, talk, done, last }) => {
    const s = await fakeHub({ shut: /^(Claude|Codex)/ }); try {
      await on(app, s); const w = app.wires; w.draft.set('figma', { n: 'figma', t: 'Figma', k: 'figma', url: s.url }); const real = (await import('../core/wire.js')).KNOWN, was = real.figma[1]; real.figma[1] = s.url
      try {
        await wire(app, { do: 'link', n: 'figma' }); assert.deepEqual(E1(app, 'link'), { e: 'link', do: 'link', n: 'figma', ok: 1 }); assert.deepEqual(app.ev.filter((x) => x.e === 'link' && x.do === 'step').map((x) => [x.i, x.of]).slice(-2), [[1, 2], [2, 2]]); assert.equal(s.n.reg, 2); assert.ok(json(root).figma); assert.match(toml(root), /\[mcp_servers\.figma\]/); const r = at(app, 'figma'); assert.deepEqual([r.on, r.st, r.from, r.two], [true, 'ok', undefined, 1])
      } finally { real.figma[1] = was }
    } finally { s.close() }
  })
  it('以前在 Claude Code 里关掉的还算数', async ({ app, root, open }) => { app.quit(); const f = join(root, 'data/settings.json'); writeFileSync(f, JSON.stringify({ ws: [], mute: ['old'] })); const b = open(); assert.deepEqual(b.wires.hush('claude'), ['old']); assert.equal(b.set.mute, undefined); assert.ok(b.wires instanceof Wires) })
})
