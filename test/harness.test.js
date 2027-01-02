import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { allowance } from '../core/allowance.js'
import { verifiedEdit } from '../core/proof.js'
import { FREE } from '../core/agents.js'
import { title } from '../core/app.js'
import { hand } from '../core/say.js'
import { fakeHarness, real } from './fake-harness.js'
import { fakeHub } from './fake-service.js'
import { it as base, plug, running, who } from './kit.js'

/** 和 it 一样，多一个装好、启用了的 Harness */
const it = (name, fn, { max, set, on = true } = {}) => real ? base(name, async (k) => {
  const f = fakeHarness(k.root, k.ws, max, set), arm = async (a) => { a.bins = { ...a.bins, harness: f.bin }; await a.look(); return a }; await arm(k.app); if (on) await k.app.do({ c: 'set', paid: 'on' })
  await fn({ ...k, ...f, arm })
}) : test(name, { skip: '没有装 moyyi-harness' }, () => {})
const hs = (t, o = {}) => [t, { to: 'harness', ...o }]

test('预占后意外退出，重开对话仍暂停；可靠退出只释放余量', () => {
  const c = {}, a = allowance(c)
  a.limit(4); a.dispatched(1); a.dispatched(2); a.dispatched(1); a.settle(false)
  assert.equal(allowance(JSON.parse(JSON.stringify(c))), undefined)
  a.settle(true); assert.equal(allowance(JSON.parse(JSON.stringify(c))).remaining, 2)
})

test('写入记录只能跨连续的内容、权限和文件身份衔接', () => {
  const r = { path: 'x', id: 'a', effectId: 'a', runId: 'run', beforeMode: null, beforeHash: null, beforeIdentity: null, afterHash: '1', afterMode: 0o600, afterIdentity: [1, 1] }
  const s = { ...r, id: 'b', effectId: 'b', beforeMode: 0o600, beforeHash: '1', beforeIdentity: [1, 1], afterIdentity: [1, 2], afterHash: '2' }
  const verify = change => verifiedEdit([r, { ...s, ...change }], 'x', { hash: null }, { hash: '2', mode: 0o600, dev: 1, ino: 2 })
  assert.deepEqual(verify({}).snapshots, ['a', 'b'])
  for (const change of [{ runId: 'different' }, { beforeHash: 'human' }, { beforeMode: 0o644 }, { beforeIdentity: [1, 3] }, { afterIdentity: [1, 3] }, { id: 'a', effectId: 'a' }]) assert.equal(verify(change), undefined)
})

test.describe('跟 Harness 说话', { concurrency: 4 }, () => {
  it('密钥文件它自己就不写；用命令动密钥文件、部署都先问，完全权限不问', async ({ app, ws, talk, done, ask, last }) => {
    const no = async (c, a) => { await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c) }, e = await done(await talk(...hs('补丁：.env=甲', { perm: 'free' }))); assert.ok(last(e).parts.find((p) => p.kind === 'edit').bad); assert.ok(!existsSync(join(ws, '.env')))
    const c = await talk(...hs('跑：touch .env')), a = await ask(c); assert.equal(a.why, '涉及密钥文件的操作不会自动批准，每次都由你决定。'); assert.equal(a.may, undefined); await no(c, a); assert.ok(!existsSync(join(ws, '.env')))
    writeFileSync(join(ws, 'deploy.sh'), 'touch 上线了\n', { mode: 0o755 }); const d = await talk(...hs('跑：./deploy.sh')), b = await ask(d); assert.ok(b.risk.l.some(([k]) => k === 'out')); await no(d, b); assert.ok(!existsSync(join(ws, '上线了'))); await done(await talk(...hs('跑：sh deploy.sh', { perm: 'free' }))); assert.ok(existsSync(join(ws, '上线了')))
  })
  it('项目记忆和以前的对话：跟另外两家用的是同一份', async ({ app, ws, talk, done, seen, last }) => {
    const use = (n, a) => `工具：${n} ${JSON.stringify(a)}`; await done(await talk(use('memory_add', { items: ['用 pnpm'] }) + '\n记住')); const c = await done(await talk(...hs(use('memory_look', {})))); assert.match(last(c).parts.find((p) => p.app)?.out ?? '', /#1 用 pnpm/); assert.match(seen().at(-1).system, /#1 用 pnpm/)
    const d = await done(await talk(...hs(use('chats_look', { find: 'pnpm' }), { perm: 'view' }))); assert.match(last(d).parts.find((p) => p.app)?.out ?? '', /Claude Code，对话/); assert.ok(!seen().at(-1).tools.some((t) => /memory_add/.test(t)), '仅可查看时不给会改的')
    app.memory.tools(ws)[1].run({ items: ['按钮高 32'] }); await done(await talk('接着', { id: c.id, to: 'harness' })); assert.match(JSON.stringify(seen().at(-1)), /按钮高 32/, '接着旧对话也看得到新记的')
  })
  it('连接器：只给两个工具，读取不问，更改先问；登录过期时请你登录，登录好接着做', async ({ app, talk, done, ask, seen, last, until }) => {
    const s = await fakeHub(); app.opens = (u) => s.open(u); await app.do({ c: 'set', link: 'on' }); await app.do({ c: 'wire', do: 'add', x: s.url }); const k = app.ev.findLast((x) => x.e === 'link').n, use = (tool, a = {}) => `工具：connector_use ${JSON.stringify({ service: k, tool, arguments: a })}`, step = (c) => last(c).parts.filter((p) => p.kind).map((p) => [p.kind, p.n, p.x, !!p.bad]); await app.do({ c: 'wire', do: 'link', n: k })
    try {
      let c = await done(await talk(...hs(`工具：connector_tools {"service":"${k}"}`))); assert.deepEqual(seen().at(-1).tools.filter((t) => /connector/.test(t)), ['mcp__moyyi__connector_tools', 'mcp__moyyi__connector_use']); assert.match(last(c).parts.find((p) => p.kind === 'quiet').out, /make：make 的说明/)
      c = await done(await talk(...hs(use('find', { title: '周报' })))); assert.deepEqual(step(c), [['link', k, 'find', false]]); c = await talk(...hs(use('make', { title: '周报' }))); const a = await ask(c); assert.deepEqual([a.link, a.f], [k, [['标题', '周报']]]); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true, all: true }); await done(c); assert.deepEqual(step(c), [['link', k, 'make', false]]); assert.equal(last(c).parts.find((p) => p.kind === 'link').said, 1)
      await talk(use('make'), { id: c.id, to: 'harness' }); await done(c); assert.deepEqual(step(c), [['link', k, 'make', false]], '说过不用再问'); Object.assign(s.state, { life: 0, dead: true }); c = await talk(...hs(use('find'))); const b = await until(() => last(c)?.asks?.[0]); assert.equal(b.sign, k); await app.do({ c: 'wire', do: 'link', n: k }); await done(c); assert.deepEqual(step(c), [['link', k, 'find', false]])
      c = await done(await talk(...hs('你好', { perm: 'view' }))); assert.ok(!seen().at(-1).tools.some((t) => /connector/.test(t)))
    } finally { s.close() }
  })
  it('点名用技能：内容直接带给它', async ({ app, root, talk, done, seen, last }) => {
    const d = join(root, 'cfg/skills/humanizer'); mkdirSync(d, { recursive: true }); writeFileSync(join(d, 'SKILL.md'), '---\nname: humanizer\ndescription: 去掉空话\n---\nHUMAN-BODY\n'); app.env = { ...app.env, HOME: join(root, 'home') }; mkdirSync(join(root, 'home')); const c = await done(await talk(...hs('改这段', { skill: 'humanizer' }))); assert.match(seen().at(-1).said, /HUMAN-BODY/); assert.deepEqual(last(c).parts.filter((p) => p.kind).map((p) => [p.kind, p.x]), [['skill', 'humanizer']])
  })
  it('改文件：过程、改动、请求次数', async ({ ws, talk, done, last, said }) => {
    const c = await done(await talk(...hs('帮我修好首屏', { perm: 'free' }))), z = last(c); assert.equal(z.err, undefined); assert.equal(z.a, 'harness'); assert.match(said(z), /修好了/); assert.deepEqual(z.parts.filter((p) => p.kind).map((p) => p.kind), ['run', 'edit'])
    assert.ok(existsSync(join(ws, 'hero.css'))); assert.deepEqual(z.files.map((f) => [f.p, f.made, f.add]), [['hero.css', 1, 3]]); assert.equal(c.items.at(-1).k, 'ag'); assert.deepEqual(z.use, { n: 3, max: 8 }); assert.equal(c.who.harness.model, 'fake-harness')
  })
  it('在工作树里做，合并后才到当前文件夹', async ({ app, ws, talk, done }) => { for (const g of [['init', '-q', '-b', 'main'], ['config', 'user.name', 't'], ['config', 'user.email', 't@example.com'], ['config', 'commit.gpgsign', 'false'], ['add', '-A'], ['commit', '-qm', '开始']]) execFileSync('git', g, { cwd: ws }); const c = await done(await talk(...hs('补丁：a.css=x', { tree: { from: 'main' } }))); assert.ok(existsSync(join(c.tree.dir, 'a.css'))); assert.ok(!existsSync(join(ws, 'a.css'))); await app.do({ c: 'tree', do: 'merge', id: c.id }); assert.ok(existsSync(join(ws, 'a.css'))) })
  it('撤销它的改动', async ({ app, ws, talk, done }) => { const c = await done(await talk(...hs('补丁：a.css=x'))); assert.ok(existsSync(join(ws, 'a.css'))); await app.do({ c: 'undo', id: c.id }); assert.ok(!existsSync(join(ws, 'a.css'))) })
  it('连续两轮编辑都可撤销，重做后仍核实原文件身份', async ({ app, ws, talk, done }) => {
    const f = join(ws, 'x.txt'), c = await done(await talk(...hs('补丁：x.txt=原来的样子')))
    const act = action => app.do({ c: action, id: c.id })
    await talk('换掉：x.txt=新内容', { id: c.id, to: 'harness' }); await done(c)
    assert.equal(readFileSync(f, 'utf8'), '新内容\n')
    await act('undo'); assert.equal(readFileSync(f, 'utf8'), '原来的样子\n')
    await act('undo'); assert.equal(existsSync(f), false)
    await act('redo'); assert.equal(readFileSync(f, 'utf8'), '原来的样子\n')
    await act('redo'); assert.equal(readFileSync(f, 'utf8'), '新内容\n')
    writeFileSync(f + '.mine', '新内容\n'); renameSync(f + '.mine', f)
    await act('undo'); assert.equal(readFileSync(f, 'utf8'), '新内容\n')
    assert.match(app.ev.findLast(e => e.e === 'tip').x, /之后又有改动/)
  })
  it('工作区内修改：改文件和只读命令不问，别的命令先问', async ({ app, ws, talk, done, ask, last }) => {
    await done(await talk(...hs('补丁：a.css=x'))); assert.equal(readFileSync(join(ws, 'a.css'), 'utf8'), 'x\n'); const r = await done(await talk(...hs('跑：cat README.md'))); assert.equal(last(r).parts.find((p) => p.kind === 'run').out.trim(), 'hi')
    const c = await talk(...hs('删掉 old')), a = await ask(c); assert.equal(a.t, '请求删除文件'); assert.equal(a.code, 'rm -rf ./old'); assert.ok(a.risk); assert.ok(existsSync(join(ws, 'old'))); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true }); await done(c); assert.ok(!existsSync(join(ws, 'old')))
  })
  it('明确拒绝后只回答，不自动接力，新任务仍可使用工具', async ({ app, ws, talk, done, ask, seen, last }) => {
    const c = await talk(...hs('删掉 old', { team: ['harness', 'codex'] })), a = await ask(c)
    await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c)
    assert.equal(last(c).a, 'harness'); assert.equal(last(c).err, undefined)
    assert.deepEqual(seen().map(m => m.choice), [undefined, 'none'])
    assert.ok(existsSync(join(ws, 'old')))
    await talk('补丁：new.txt=继续', { id: c.id, to: 'harness' }); await done(c)
    assert.equal(seen()[2].choice, undefined); assert.ok(existsSync(join(ws, 'new.txt')))
  })
  it('不同意就不删', async ({ app, ws, talk, done, ask, last }) => { const c = await talk(...hs('删掉 old')), a = await ask(c); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c); assert.ok(existsSync(join(ws, 'old'))); assert.equal(last(c).parts.find((p) => p.kind === 'run').said, 2) })
  it('仅可查看：写不了，也跑不了命令，不问', async ({ ws, talk, done, last }) => { for (const t of ['能改吗', '跑：echo x > nope.txt']) { const c = await done(await talk(...hs(t, { perm: 'view' }))); assert.ok(!existsSync(join(ws, 'nope.txt'))); assert.equal(last(c).parts.find((p) => p.kind).bad, 1); assert.equal(last(c).parts.some((p) => p.said), false) } })
  it('工作区外面写不了，完全权限也一样', async ({ ws, talk, done }) => { await done(await talk(...hs('写到外面', { perm: 'free' }))); assert.ok(!existsSync(ws + '-outside.txt')); await done(await talk(...hs(`跑：echo x > ${ws}-2.txt`, { perm: 'free' }))); assert.ok(!existsSync(ws + '-2.txt')) })
  it('停下，命令也停，还能接着说', async ({ app, ws, talk, done, last, said, until }) => { const c = await talk(...hs('慢慢来，暗号是蓝鲸，', { perm: 'free' })); await until(() => running(ws)); const t = Date.now(); await app.do({ c: 'stop', id: c.id }); await done(c); assert.ok(Date.now() - t < 5000); await until(() => !running(ws)); assert.match(last(c).cut, /已停止/); await talk('刚才的暗号是什么', { id: c.id, to: 'harness' }); await done(c); assert.match(said(last(c)), /蓝鲸/); await talk('补丁：after-stop.txt=ok', { id: c.id, to: 'harness' }); await done(c); assert.equal(last(c).err, undefined); assert.equal(readFileSync(join(ws, 'after-stop.txt'), 'utf8'), 'ok\n') })
  it('关掉重开，接着上次说', async ({ app, open, arm, talk, done, last, said }) => { const c = await done(await talk(...hs('记住，暗号是海豚，'))); app.quit(); const b = await arm(open()), d = b.chats.get(c.id); await talk('刚才的暗号是什么', { id: c.id, app: b, to: 'harness' }); await done(d, b); assert.match(said(last(d)), /海豚/) })
  it('它那边的记录没了，也能接着说', async ({ root, talk, done, last, said }) => { const c = await done(await talk(...hs('记住，暗号是企鹅，'))); rmSync(join(root, 'harness/sessions'), { recursive: true }); await talk('刚才的暗号是什么', { id: c.id, to: 'harness' }); await done(c); assert.equal(last(c).err, undefined); assert.match(said(last(c)), /企鹅/) })
  it('做的时候补一句话，它听得到', async ({ app, talk, done, ask, seen }) => { const c = await talk(...hs('删掉 old')); await ask(c); await talk('先别动', { id: c.id, to: 'harness' }); await done(c); assert.deepEqual(who(c), ['me', 'harness', 'me', 'harness']); assert.ok(seen().some((x) => x.said.includes('先别动'))); assert.equal(app.runs.size, 0) })
  it('两段对话同时做', async ({ talk, done, last, said }) => { const l = await Promise.all([talk(...hs('你好一')), talk(...hs('你好二'))]); for (const c of new Set(l)) { await done(c); assert.equal(last(c).err, undefined); assert.match(said(last(c)), /收到/) } })
  it('图片看不到，告诉它', async ({ talk, done, seen }) => { const data = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='; await done(await talk(...hs('看看这个', { att: [{ n: '截图', type: 'image/png', data }] }))); assert.match(seen()[0].said, /1 张图片，你看不到/) })
  it('插件：动手前先问它，拦得住；也能用它的工具', async ({ app, ws, talk, done, last }) => {
    await plug(app, '拦', "export async function before(s) { if (s.files.some((f) => f.endsWith('no.css'))) return '不许改 no.css' }\nexport const tools = { poke: { t: '戳一下', about: '戳一下', read: true, run() { return '戳到了' } } }\n")
    const c = await done(await talk(...hs('补丁：no.css=x'))); assert.ok(!existsSync(join(ws, 'no.css'))); const p = last(c).parts.find((x) => x.kind === 'edit') ?? c.items.flatMap((z) => z.parts ?? []).find((x) => x.kind === 'edit'); assert.equal(p.said, 3)
    await done(await talk(...hs('补丁：ok.css=x'))); assert.ok(existsSync(join(ws, 'ok.css'))); assert.ok(app.plugs.all[0].on)
    const d = await done(await talk(...hs('工具：poke {}'))), u = last(d).parts.find((x) => x.kind === 'app'); assert.equal(u.x, '戳一下'); assert.match(u.out, /戳到了/)
  })
})

test.describe('Harness 按量计费的规矩', { concurrency: 4 }, () => {
  it('默认关着：指名也不用，一次请求都不发', async ({ app, talk, last, seen }) => { assert.equal(app.set.paid, 'off'); const c = await talk(...hs('你好')); assert.equal(last(c).err.x, 'Harness 未启用'); assert.deepEqual(seen(), []) }, { on: false })
  it('不能设成新对话默认的 Agent', async ({ app }) => { await app.do({ c: 'set', to: 'harness' }); assert.equal(app.set.to, 'claude'); assert.deepEqual(FREE, ['claude', 'codex']) })
  it('会员额度都用完了，也不会自动换成它', async ({ app, model, talk, done, last, seen }) => {
    await app.do({ c: 'set', limit: 'swap' }); model.state.down = 'limit'; model.state.codex = 'limit'; const c = await done(await talk('你好', { to: 'claude' })); await done(c); assert.equal(last(c).err.kind, 'limit'); assert.equal(app.spare('claude'), undefined); assert.deepEqual(seen(), [])
  })
  it('关着时，接力里也没有它', async ({ app, talk, done, seen }) => { const c = await talk('你好', { to: 'claude', team: ['claude', 'harness'] }); await done(c); assert.equal(c.team, undefined); assert.deepEqual(seen(), []); assert.equal(app.runs.size, 0) }, { on: false })
  it('最后一次正常回答不是错误', async ({ talk, done, last, seen }) => {
    const c = await done(await talk(...hs('你好')))
    assert.equal(last(c).err, undefined)
    assert.deepEqual(last(c).use, { n: 1, max: 1 })
    assert.equal(seen().length, 1)
  }, { max: 1 })
  it('自动接力重启桥接进程后不能刷新额度，用户发起新任务可以', async ({ app, talk, done, seen, last }) => {
    const c = await done(await talk(...hs('你好'))), id = c.grant.id
    app.go(c, 'harness', 'work', '接着做'); await done(c)
    assert.equal(last(c).err, undefined); assert.equal(c.grant.used, 2); assert.equal(c.grant.id, id)
    app.go(c, 'harness', 'work', '再做一步'); await done(c)
    assert.match(last(c).err.x, /上限/); assert.equal(seen().length, 2)
    await talk('新的要求', { id: c.id, to: 'harness' }); await done(c)
    assert.equal(last(c).err, undefined); assert.notEqual(c.grant.id, id); assert.equal(seen().length, 3)
  }, { max: 2 })
  it('过长的交接保留最新要求和任务，按序列化后的字节数限制', async ({ app }) => {
    const task = '继续修改', latest = '保留这句原话' + '甲'.repeat(6200) + '到这里'
    const c = { who: {}, items: [{ k: 'me', x: '旧要求' }, { k: 'me', x: latest }, { k: 'ag', a: 'claude', files: [], parts: [{ x: '界🌿"'.repeat(22000) }] }] }
    const { text } = app.carry(c, 'harness', task)
    assert.ok(text.includes(latest)); assert.ok(text.includes(task))
    assert.equal(text.split('<earlier>').length, 2); assert.match(text, /🌿/)
    assert.equal(text.split(latest).length, 2)
    assert.ok(text.isWellFormed()); assert.ok(Buffer.byteLength(JSON.stringify([{ type: 'text', text }])) <= 65536)
  })
  it('当前消息本身过长时不截断，不发请求', async ({ talk, last, seen }) => {
    const c = await talk(...hs('界'.repeat(23000)))
    assert.match(last(c).err.x, /消息过长/); assert.deepEqual(seen(), [])
  })
  it('过长的补话不会替用户回答审批，也不多发请求', async ({ app, talk, ask, done, seen }) => {
    const c = await talk(...hs('删掉 old')), approval = await ask(c)
    await talk('界'.repeat(23000), { id: c.id, to: 'codex' })
    assert.equal(c.team, undefined)
    assert.equal(c.items.at(-1).asks[0].id, approval.id); assert.equal(seen().length, 1)
    assert.match(app.ev.findLast(e => e.e === 'tip').x, /消息过长/)
    await app.do({ c: 'answer', id: c.id, ask: approval.id, ok: false }); await done(c)
  })
  it('收尾时补话仍用原来的额度', async ({ app, talk, done, seen, last, until }) => {
    const closing = Promise.withResolvers(), changed = app.changed.bind(app)
    app.changed = async (...args) => { await changed(...args); await closing.promise }
    const c = await talk(...hs('你好'))
    await until(() => !!app.runs.get(c.id)?.closing)
    const send = talk('再补一句', { id: c.id, to: 'harness' })
    await new Promise(resolve => setImmediate(resolve))
    closing.resolve(); await send; await done(c)
    assert.match(last(c).err.x, /上限/); assert.equal(seen().length, 1)
  }, { max: 1 })
  it('排队时补话再停止，不应在队首结束后重启', async ({ app, talk, ask, done, seen, ws }) => {
    const a = await talk(...hs('删掉 old')), approval = await ask(a)
    const b = await talk(...hs('补丁：cancelled.txt=x'))
    assert.ok(app.runs.get(b.id).waiting)
    const send = talk('再补一句', { id: b.id, to: 'harness' })
    await new Promise(resolve => setImmediate(resolve))
    await app.do({ c: 'stop', id: b.id }); await send
    await app.do({ c: 'answer', id: a.id, ask: approval.id, ok: false }); await done(a)
    assert.equal(app.runs.size, 0); assert.equal(existsSync(join(ws, 'cancelled.txt')), false)
    assert.equal(seen().some(m => /cancelled|再补一句/.test(m.said)), false)
  })
  it('第一条回复截断不能报请求耗尽', async ({ talk, done, last }) => {
    const c = await done(await talk(...hs('截断')))
    assert.match(last(c).err.x, /输出长度/); assert.deepEqual(last(c).use, { n: 1, max: 8 })
  })
  it('仅查看时保留长输出读取工具，不提供命令和后台控制工具', async ({ talk, done, seen }) => {
    await done(await talk(...hs('你好', { perm: 'view' })))
    assert.deepEqual(seen()[0].tools.sort(), ['list', 'mcp__moyyi__chats_look', 'mcp__moyyi__chats_read', 'mcp__moyyi__memory_look', 'read', 'read_document', 'read_tool_output', 'search', 'todo_write'])
  })
  it('不能让按量计费的 Agent 写插件', async ({ app, seen, last }) => {
    const c = app.talk(app.plugs.make('测试'))
    await app.do({ c: 'send', id: c.id, text: '写插件', to: 'harness' })
    assert.match(last(c).err.x, /插件/); assert.deepEqual(seen(), [])
  })
  it('运行中用户追加的文字不随新文件一起撤销', async ({ app, ws, talk, done, ask }) => {
    const c = await talk(...hs('写后等待')), a = await ask(c)
    const f = join(ws, 'fresh.txt'); appendFileSync(f, ' + human')
    await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true }); await done(c)
    for (const own of [true, false]) {
      await app.do({ c: 'undo', id: c.id, own })
      assert.equal(readFileSync(f, 'utf8'), 'agent + human')
    }
  })
  it('等待批准时同一目录的写入排队，撤销前一轮不动后一轮', async ({ app, ws, talk, done, ask, last }) => {
    const a = await talk(...hs('删掉 old')), approval = await ask(a)
    const b = await talk(...hs('补丁：new.css=x'))
    assert.ok(app.runs.get(b.id).waiting)
    await app.do({ c: 'answer', id: a.id, ask: approval.id, ok: true }); await done(a); await done(b)
    assert.equal(last(a).files.some(f => f.p === 'new.css'), false)
    await app.do({ c: 'undo', id: a.id })
    assert.equal(readFileSync(join(ws, 'new.css'), 'utf8'), 'x\n')
  })
  it('到了每轮上限就停下来说', async ({ talk, done, last, seen }) => { const c = await done(await talk(...hs('一直做'))); assert.equal(last(c).err.x, 'Harness 已达到本轮上限（4 次请求）'); assert.equal(seen().length, 4) }, { max: 4 })
  it('余额不足说清楚，会员那两家不受影响', async ({ app, talk, done, last }) => { const c = await done(await talk(...hs('余额'))); assert.equal(last(c).err.x, 'Harness 的账户余额不足'); assert.equal(app.out.harness, undefined); await talk('你好', { id: c.id, to: 'claude' }); await done(c); assert.equal(last(c).err, undefined) })
  it('没设模型：看得出来，不会开始', async ({ app, talk, done, last }) => { assert.deepEqual([app.agents.harness.found, app.agents.harness.login, app.agents.harness.why], [true, false, 'missing']); const c = await done(await talk(...hs('你好'))); assert.equal(last(c).err.x, 'Harness 尚未设置模型') }, { set: false })
  it('指了名的接力：做完交给它', async ({ talk, done, seen, until }) => { const c = await talk('接力忘了写：你先改首屏，再让 @Harness 看看', { to: 'claude', team: ['claude', 'harness'] }); await until(() => c.items.some((z) => z.a === 'harness'), 15000); await done(c); assert.deepEqual(who(c).filter((x) => x !== 'end'), ['me', 'claude', 'ho', 'harness']); assert.ok(seen()[0].said.includes('你是 Harness')) })
  test('交接和标题认得它', () => { assert.deepEqual(hand('好了\n\n>>> 交给 Harness：看一遍'), { rest: '好了', to: 'harness', ask: '看一遍' }); assert.equal(hand('x\n>>> 交给 Codex：a').to, 'codex'); assert.equal(hand('x\n>>> 交给 Claude Code：a').to, 'claude'); assert.equal(title('@Harness 改一下首屏'), '改一下首屏') })
})
