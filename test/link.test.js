// 连接器：两家各自的设置里看、加、开关、移除。都在测试自己的文件夹里，碰不到你的设置
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { guess, LINK, linkOf, signs } from '../core/link.js'
import { fakeLogin } from './fake-service.js'
import { cx, it } from './kit.js'

const CMD = `node ${resolve('test/mcp.mjs')}`
/** 做一步，等它把结果送出来 */
const step = async (app, m) => { const n = app.ev.length; await app.do({ c: 'wire', ...m }); const l = app.ev.slice(n); return { bad: l.findLast((x) => x.e === 'link')?.bad, l: l.findLast((x) => x.e === 'links' && !x.busy)?.l, at(k) { return this.l?.find((x) => x.n === k) } } }
test.describe('连接器', { concurrency: 4 }, () => {
  test('名称和地址', () => {
    for (const x of [{ n: '-s', url: 'https://a.com' }, { n: 'a b', url: 'https://a.com' }, { n: 'moyyi', url: 'https://a.com' }, { n: 'a', url: 'http://a.com' }, { n: 'a', url: 'https://u:p@a.com' }, { n: 'a', url: 'file:///x' }, { n: 'a', cmd: 'a | b' }, { n: 'a', cmd: 'KEY=1 a' }, { n: 'a', cmd: '$(x)' }, { n: 'a', cmd: '' }]) assert.ok(linkOf(x).bad, JSON.stringify(x))
    assert.deepEqual(linkOf({ n: 'a', cmd: 'npx -y "b c"' }), { to: { cmd: ['npx', '-y', 'b c'] } }); assert.deepEqual(linkOf({ n: 'a', url: 'http://localhost:3/mcp' }), { to: { url: 'http://localhost:3/mcp' } })
  })
  test('只给一行，名称自己取：网址看域名，命令看程序名；重名的加上编号', () => {
    for (const [x, n, k] of [['https://api.githubcopilot.com/mcp/', 'githubcopilot', 'url'], ['https://mcp.notion.com/mcp', 'notion', 'url'], ['npx -y @modelcontextprotocol/server-filesystem /tmp/x', 'filesystem', 'cmd'], ['postgres-mcp --port 1', 'postgres', 'cmd']]) { const g = guess(x, []); assert.deepEqual([g.n, !!g[k]], [n, true], x); assert.equal(linkOf(g).bad, undefined, x) }
    const a = guess('https://mcp.notion.com/mcp', []).n; assert.notEqual(guess('https://mcp.notion.com/mcp', [a]).n, a)
  })
  test('问得出能不能用浏览器登录；问不清楚的当作能', async () => {
    for (const [reg, yes] of [['', false], ['dcr', true], ['cimd', true], ['none', true]]) { const s = await fakeLogin(reg); assert.equal(await signs(s.url), yes, reg || '都不支持'); s.close() }
    const gone = await fakeLogin(); gone.close(); assert.equal(await signs(gone.url), true, '连不上'); const slow = createServer(() => {}); await new Promise((ok) => slow.listen(0, '127.0.0.1', ok)); const t = Date.now(); assert.equal(await signs(`http://127.0.0.1:${slow.address().port}/mcp`, 300), true, '一直不回'); assert.ok(Date.now() - t < 2000); slow.closeAllConnections(); slow.close()
    const open = createServer((q, r) => { r.writeHead(200, { 'content-type': 'application/json' }); r.end('{}') }); await new Promise((ok) => open.listen(0, '127.0.0.1', ok)); assert.equal(await signs(`http://127.0.0.1:${open.address().port}/mcp`), true, '不用登录'); open.close()
    const lure = createServer((q, r) => { r.writeHead(401, { 'www-authenticate': 'Bearer resource_metadata="file:///etc/hosts"' }); r.end() }); await new Promise((ok) => lure.listen(0, '127.0.0.1', ok)); assert.equal(await signs(`http://127.0.0.1:${lure.address().port}/mcp`), true, '乱给的地址不去'); lure.close()
  })
  it('不能用浏览器登录的不添加，两家的设置都不动；能的照常', async ({ app, root }) => {
    const no = await fakeLogin(), yes = await fakeLogin('dcr'), saved = () => [join(root, 'codex/config.toml'), join(root, 'cfg/.claude.json')].map((f) => { try { return readFileSync(f, 'utf8') } catch { return '' } }).join('')
    try {
      await step(app, { do: 'look' }); const r = await step(app, { do: 'add', x: no.url, to: ['claude', 'codex'] }); assert.equal(r.bad, '这个服务不能用浏览器登录，请使用 Agent 自己的命令添加'); assert.ok(!saved().includes(no.url))
      const y = await step(app, { do: 'add', n: 'ok1', url: yes.url, to: ['claude', 'codex'] }); assert.equal(y.bad, undefined); assert.deepEqual([y.at('ok1').claude.st, y.at('ok1').codex.st], ['login', 'login'])
      // 用它自己的命令带着令牌加过的，打开另一家时令牌带不过去，也先说清
      await LINK.claude.add(app.bins.claude, app.env, 'tok', { url: no.url }); await step(app, { do: 'look' }); const z = await step(app, { do: 'turn', n: 'tok', a: 'codex', on: true }); assert.equal(z.bad, '无法更改：这个服务不能用浏览器登录，请使用 Agent 自己的命令添加'); assert.ok(!readFileSync(join(root, 'codex/config.toml'), 'utf8').includes('tok'))
    } finally { no.close(); yes.close() }
  })
  it('从一行添加：同一个不能加两次', async ({ app }) => {
    await step(app, { do: 'look' }); const r = await step(app, { do: 'add', x: CMD, to: ['claude'] }); assert.equal(r.bad, undefined); assert.equal(r.l.length, 1); assert.match((await step(app, { do: 'add', x: CMD, to: ['claude'] })).bad, /已经添加过/)
  })
  it('插件或账号带来的同一个地址，不算添加过', async ({ app }) => {
    const s = await fakeLogin('dcr'), has = { n: 'plugin:x:notion', st: 'login', tools: 0, own: false, to: { url: s.url } }
    try { await step(app, { do: 'look' }); app.wires.claude.push(has); const r = await step(app, { do: 'add', x: s.url, to: ['claude', 'codex'] }), n = r.l[0].n; assert.equal(r.bad, undefined); assert.deepEqual([r.at(n).claude.st, r.at(n).codex.st], ['login', 'login']); assert.match((await step(app, { do: 'add', x: s.url, to: ['codex'] })).bad, /已经添加过/) } finally { s.close() }
  })
  it('加一次两家都有；关掉、打开、移除都写回去', async ({ app, root }) => {
    const toml = () => readFileSync(join(root, 'codex/config.toml'), 'utf8'), json = () => JSON.parse(readFileSync(join(root, 'cfg/.claude.json'), 'utf8')).mcpServers ?? {}
    let r = await step(app, { do: 'look' }); assert.deepEqual(r.l, [])
    r = await step(app, { do: 'add', n: 'files', cmd: CMD, to: ['claude', 'codex'] }); assert.equal(r.bad, undefined); assert.deepEqual([r.at('files').claude.st, r.at('files').claude.tools, r.at('files').codex.st, r.at('files').codex.tools], ['ok', 4, 'ok', 4]); assert.ok(json().files); assert.match(toml(), /\[mcp_servers\.files\]/); assert.match(toml(), /model = "fake-codex"/)
    assert.match((await step(app, { do: 'add', n: 'files', cmd: CMD, to: ['claude'] })).bad, /同名/)
    r = await step(app, { do: 'turn', n: 'files', a: 'codex', on: false }); assert.equal(r.at('files').codex.st, 'off'); assert.match(toml(), /enabled = false/); r = await step(app, { do: 'turn', n: 'files', a: 'codex', on: true }); assert.equal(r.at('files').codex.st, 'ok')
    r = await step(app, { do: 'turn', n: 'files', a: 'claude', on: false }); assert.equal(r.at('files').claude.st, 'off'); assert.ok(json().files); r = await step(app, { do: 'drop', n: 'files' }); assert.deepEqual(r.l, []); assert.ok(!json().files); assert.doesNotMatch(toml(), /files/); assert.deepEqual(app.set.mute, [])
  })
  it('只在一家有的，打开另一家就照着加；起不来的说原因', async ({ app }) => {
    let r = await step(app, { do: 'look' }); r = await step(app, { do: 'add', n: 'one', cmd: CMD, to: ['claude'] }); assert.equal(r.at('one').codex, undefined); r = await step(app, { do: 'turn', n: 'one', a: 'codex', on: true }); assert.equal(r.at('one').codex.st, 'ok')
    r = await step(app, { do: 'add', n: 'gone', cmd: 'no-such-mcp', to: ['claude', 'codex'] }); assert.equal(r.at('gone').claude.st, 'bad'); assert.equal(r.at('gone').codex.st, 'bad'); assert.ok(r.at('gone').codex.why)
  })
  it('送到界面的不带完整命令和网址', async ({ app }) => { await step(app, { do: 'look' }); await step(app, { do: 'add', n: 'k', cmd: CMD + ' --token 很秘密', to: ['claude', 'codex'] }); assert.doesNotMatch(JSON.stringify(app.ev.filter((x) => x.e === 'links')), /很秘密/) })
  it('会改东西的工具 Codex 都先问，只读的直接用；你自己设过的照你的来', async ({ app, root, talk, last, until }) => {
    const f = join(root, 'codex/config.toml'), set = (mode) => writeFileSync(f, readFileSync(f, 'utf8').replace(/\n\[mcp_servers\.t\][\s\S]*$/, '') + `\n[mcp_servers.t]\ncommand = ${JSON.stringify(process.execPath)}\nargs = [${JSON.stringify(resolve('test/mcp.mjs'))}]\n${mode}`)
    const asks = async (k, perm) => { const c = await talk(...cx('外接工具：' + k, { perm })), z = await until(() => { const z = last(c); return z && (z.asks?.length || !app.runs.has(c.id)) && z }), a = z.asks?.[0]; if (a) { await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await until(() => !app.runs.has(c.id)) } else assert.ok(z.parts.some((p) => p.kind === 'other' && !p.bad), k + ' 要用得成'); return !!a }
    set(''); for (const perm of ['work', 'auto']) for (const [k, yes] of [['look', false], ['make', true], ['drop', true], ['poke', true]]) assert.equal(await asks(k, perm), yes, `${perm} ${k}`)
    assert.equal(await asks('make', 'free'), false, '完全权限不问'); set('default_tools_approval_mode = "prompt"\n'); assert.equal(await asks('look', 'work'), true, '自己设成每次都问'); set('default_tools_approval_mode = "approve"\n'); assert.equal(await asks('make', 'work'), false, '自己设成不问')
  })
  it('Claude Code 关掉的这一轮就不带，仅可查看时都不带', async ({ app, model, talk, done }) => {
    await step(app, { do: 'look' }); await step(app, { do: 'add', n: 't', cmd: CMD, to: ['claude', 'codex'] }); const has = () => /mcp__t__|ToolSearch/.test(JSON.stringify(model.seen.at(-1).tools))
    const c = await done(await talk('外接工具', { perm: 'free' })); assert.ok(c.items.findLast((z) => z.k === 'ag').parts.some((p) => p.kind === 'other' && !p.bad)); await step(app, { do: 'turn', n: 't', a: 'claude', on: false }); const d = await done(await talk('外接工具', { perm: 'free' })); assert.ok(d.items.findLast((z) => z.k === 'ag').parts.some((p) => p.kind === 'other' && p.bad))
    await done(await talk('你好', { perm: 'view' })); assert.ok(!has()); await done(await talk(...cx('你好'))); assert.match(model.seen.at(-1).tools, /mcp__t__poke/); await done(await talk(...cx('你好', { perm: 'view' }))); assert.doesNotMatch(model.seen.at(-1).tools, /mcp__t__poke/)
  })
})
