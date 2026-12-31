import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { FREE } from '../core/agents.js'
import { title } from '../core/app.js'
import { hand } from '../core/say.js'
import { fakeHarness, real } from './fake-harness.js'
import { it as base, plug, running, who } from './kit.js'

/** 和 it 一样，多一个装好、启用了的 Harness */
const it = (name, fn, { max, set, on = true } = {}) => real ? base(name, async (k) => {
  const f = fakeHarness(k.root, k.ws, max, set), arm = async (a) => { a.bins = { ...a.bins, harness: f.bin }; await a.look(); return a }; await arm(k.app); if (on) await k.app.do({ c: 'set', paid: 'on' })
  await fn({ ...k, ...f, arm })
}) : test(name, { skip: '没有装 moyyi-harness' }, () => {})
const hs = (t, o = {}) => [t, { to: 'harness', ...o }]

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
  it('改文件：过程、改动、待确认、请求次数', async ({ ws, talk, done, last, said }) => {
    const c = await done(await talk(...hs('帮我修好首屏', { perm: 'free' }))), z = last(c); assert.equal(z.err, undefined); assert.equal(z.a, 'harness'); assert.match(said(z), /修好了/); assert.deepEqual(z.parts.filter((p) => p.kind).map((p) => p.kind), ['run', 'edit'])
    assert.ok(existsSync(join(ws, 'hero.css'))); assert.deepEqual(z.files.map((f) => [f.p, f.made, f.add]), [['hero.css', 1, 3]]); assert.equal(c.items.at(-1).k, 'end'); assert.deepEqual(z.use, { n: 3, max: 8 }); assert.equal(c.who.harness.model, 'fake-harness')
  })
  it('在工作树里做，合并后才到当前文件夹', async ({ app, ws, talk, done }) => { for (const g of [['init', '-q', '-b', 'main'], ['config', 'user.name', 't'], ['config', 'user.email', 't@example.com'], ['config', 'commit.gpgsign', 'false'], ['add', '-A'], ['commit', '-qm', '开始']]) execFileSync('git', g, { cwd: ws }); const c = await done(await talk(...hs('补丁：a.css=x', { tree: { from: 'main' } }))); assert.ok(existsSync(join(c.tree.dir, 'a.css'))); assert.ok(!existsSync(join(ws, 'a.css'))); await app.do({ c: 'tree', do: 'merge', id: c.id }); assert.ok(existsSync(join(ws, 'a.css'))) })
  it('撤销它的改动', async ({ app, ws, talk, done }) => { const c = await done(await talk(...hs('补丁：a.css=x'))); assert.ok(existsSync(join(ws, 'a.css'))); await app.do({ c: 'undo', id: c.id }); assert.ok(!existsSync(join(ws, 'a.css'))) })
  it('工作区内修改：改文件和只读命令不问，别的命令先问', async ({ app, ws, talk, done, ask, last }) => {
    await done(await talk(...hs('补丁：a.css=x'))); assert.equal(readFileSync(join(ws, 'a.css'), 'utf8'), 'x\n'); const r = await done(await talk(...hs('跑：cat README.md'))); assert.equal(last(r).parts.find((p) => p.kind === 'run').out.trim(), 'hi')
    const c = await talk(...hs('删掉 old')), a = await ask(c); assert.equal(a.t, '请求删除文件'); assert.equal(a.code, 'rm -rf ./old'); assert.ok(a.risk); assert.ok(existsSync(join(ws, 'old'))); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true }); await done(c); assert.ok(!existsSync(join(ws, 'old')))
  })
  it('不同意就不删', async ({ app, ws, talk, done, ask, last }) => { const c = await talk(...hs('删掉 old')), a = await ask(c); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c); assert.ok(existsSync(join(ws, 'old'))); assert.equal(last(c).parts.find((p) => p.kind === 'run').said, 2) })
  it('仅可查看：写不了，也跑不了命令，不问', async ({ ws, talk, done, last }) => { for (const t of ['能改吗', '跑：echo x > nope.txt']) { const c = await done(await talk(...hs(t, { perm: 'view' }))); assert.ok(!existsSync(join(ws, 'nope.txt'))); assert.equal(last(c).parts.find((p) => p.kind).bad, 1); assert.equal(last(c).parts.some((p) => p.said), false) } })
  it('工作区外面写不了，完全权限也一样', async ({ ws, talk, done }) => { await done(await talk(...hs('写到外面', { perm: 'free' }))); assert.ok(!existsSync(ws + '-outside.txt')); await done(await talk(...hs(`跑：echo x > ${ws}-2.txt`, { perm: 'free' }))); assert.ok(!existsSync(ws + '-2.txt')) })
  it('停下，命令也停，还能接着说', async ({ app, ws, talk, done, last, said, until }) => { const c = await talk(...hs('慢慢来，暗号是蓝鲸，', { perm: 'free' })); await until(() => running(ws)); const t = Date.now(); await app.do({ c: 'stop', id: c.id }); await done(c); assert.ok(Date.now() - t < 5000); await until(() => !running(ws)); assert.match(last(c).cut, /已停止/); await talk('刚才的暗号是什么', { id: c.id, to: 'harness' }); await done(c); assert.match(said(last(c)), /蓝鲸/) })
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
  it('到了每轮上限就停下来说', async ({ talk, done, last, seen }) => { const c = await done(await talk(...hs('一直做'))); assert.equal(last(c).err.x, 'Harness 已达到本轮上限（4 次请求）'); assert.equal(seen().length, 4) }, { max: 4 })
  it('余额不足说清楚，会员那两家不受影响', async ({ app, talk, done, last }) => { const c = await done(await talk(...hs('余额'))); assert.equal(last(c).err.x, 'Harness 的账户余额不足'); assert.equal(app.out.harness, undefined); await talk('你好', { id: c.id, to: 'claude' }); await done(c); assert.equal(last(c).err, undefined) })
  it('没设模型：看得出来，不会开始', async ({ app, talk, done, last }) => { assert.deepEqual([app.agents.harness.found, app.agents.harness.login, app.agents.harness.why], [true, false, 'missing']); const c = await done(await talk(...hs('你好'))); assert.equal(last(c).err.x, 'Harness 尚未设置模型') }, { set: false })
  it('指了名的接力：做完交给它', async ({ talk, done, seen, until }) => { const c = await talk('接力忘了写：你先改首屏，再让 @Harness 看看', { to: 'claude', team: ['claude', 'harness'] }); await until(() => c.items.some((z) => z.a === 'harness'), 15000); await done(c); assert.deepEqual(who(c).filter((x) => x !== 'end'), ['me', 'claude', 'ho', 'harness']); assert.ok(seen()[0].said.includes('你是 Harness')) })
  test('交接和标题认得它', () => { assert.deepEqual(hand('好了\n\n>>> 交给 Harness：看一遍'), { rest: '好了', to: 'harness', ask: '看一遍' }); assert.equal(hand('x\n>>> 交给 Codex：a').to, 'codex'); assert.equal(hand('x\n>>> 交给 Claude Code：a').to, 'claude'); assert.equal(title('@Harness 改一下首屏'), '改一下首屏') })
})
