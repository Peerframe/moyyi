// 省心的几样：同类命令不再问、找对话、记住开着哪段和没说完的话、喊你、额度还剩多少
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { it } from './kit.js'

const pack = (ws) => writeFileSync(join(ws, 'package.json'), JSON.stringify({ scripts: { test: 'echo 过了', build: 'echo 好了' } })), steps = (c) => c.items.flatMap((z) => z.parts ?? []).filter((p) => p.kind === 'run')
test.describe('本次对话始终允许', { concurrency: 4 }, () => {
  for (const [n, o] of [['Claude Code', {}], ['Codex', { to: 'codex' }]]) it(`${n}：点过一次，后面同类的不问；删东西照样问`, async ({ app, open, ws, talk, done, ask, last, said }) => {
    pack(ws); const c = await talk('跑：npm test', o), a = await ask(c); assert.deepEqual(a.may, ['npm test']); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true, all: true }); await done(c); assert.deepEqual(c.yes, ['npm test']); assert.equal(steps(c)[0].said, 1)
    await talk('跑：npm test 2>&1 | tail -3', { id: c.id, ...o }); await done(c); assert.equal(steps(c)[1].said, 4); assert.match(steps(c)[1].out, /过了/); assert.equal(said(last(c)), '跑完了。')
    await talk('跑：npm test && npm run build', { id: c.id, ...o }); const b = await ask(c); assert.deepEqual(b.may, ['npm test', 'npm run build']); await app.do({ c: 'answer', id: c.id, ask: b.id, ok: false }); await done(c); assert.deepEqual(c.yes, ['npm test'], '不同意就不记')
    await talk('跑：npm test && rm old/a.txt', { id: c.id, ...o }); const d = await ask(c); assert.equal(d.t, '请求删除文件'); assert.equal(d.may, undefined); await app.do({ c: 'answer', id: c.id, ask: d.id, ok: false, all: true }); await done(c); assert.ok(existsSync(join(ws, 'old/a.txt')))
    app.quit(); const e = open(), f = e.chats.get(c.id); assert.deepEqual(e.brief(f).yes, ['npm test'], '重开还记得'); await e.do({ c: 'asks', id: f.id, k: 'npm test' }); assert.deepEqual(f.yes, []); await e.do({ c: 'send', id: f.id, ws, text: '跑：npm test', ...o }); assert.deepEqual((await ask(f)).may, ['npm test'], '收回来以后又会问')
  })
  it('只在这段对话里算数', async ({ app, ws, talk, done, ask }) => { pack(ws); const c = await talk('跑：npm test'), a = await ask(c); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true, all: true }); await done(c); const d = await talk('跑：npm test'); assert.notEqual(d.id, c.id); assert.ok(await ask(d)) })
  it('你在 Claude Code 里写过规矩要问的，不给这个选项', async ({ app, root, ws, talk, done, ask }) => { pack(ws); mkdirSync(join(root, 'cfg'), { recursive: true }); writeFileSync(join(root, 'cfg/settings.json'), JSON.stringify({ permissions: { ask: ['Bash(npm test *)', 'Bash(npm test)'] } })); const c = await talk('跑：npm test'), a = await ask(c); assert.equal(a.may, undefined); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true, all: true }); await done(c); assert.equal(c.yes, undefined) })
})
test.describe('找得到、记得住、喊得到', { concurrency: 4 }, () => {
  it('找对话：标题、说过的话、改过的文件；几个词都要有', async ({ app, ws, talk, done }) => {
    const a = await done(await talk('帮我修好首屏')), b = await done(await talk('记住，暗号是海豚，')), q = async (x) => { await app.do({ c: 'find', q: x }); const m = app.ev.findLast((y) => y.e === 'found'); assert.equal(m.q, x); return m.list.map((y) => y.id) }
    assert.deepEqual(await q('首屏'), [a.id]); assert.deepEqual(await q('HERO.css'), [a.id]); assert.deepEqual(await q('海豚'), [b.id]); assert.match(app.ev.at(-1).list[0].x, /暗号是海豚/); assert.deepEqual(await q('首屏 高度写死'), [a.id]); assert.deepEqual(await q('首屏 海豚'), []); assert.deepEqual(await q('  '), []); assert.deepEqual(await q('.*'), [])
  })
  it('开着哪段、话写到哪，重开还在；删掉的不留', async ({ app, open, root, ws, talk, done }) => {
    const c = await done(await talk('你好')), d = await done(await talk('再见')); await app.do({ c: 'here', id: c.id, ws, draft: { new: '写到一半', [c.id]: '还没说完', [d.id]: '', 没有这段: 'x' } }); app.quit(); const b = open(); await b.do({ c: 'hello' }); const m = b.ev.find((x) => x.e === 'all'); assert.deepEqual(m.here, { id: c.id, ws, draft: { new: '写到一半', [c.id]: '还没说完' } })
    await b.do({ c: 'del', id: c.id }); await b.do({ c: 'here', id: c.id, ws, draft: { [c.id]: 'x' } }); assert.deepEqual(JSON.parse(readFileSync(join(root, 'data/here.json'), 'utf8')), { ws, draft: {} })
  })
  it('拿掉一个工作区：对话和文件都还在', async ({ app, ws, talk, done }) => { const c = await done(await talk('你好')); await app.do({ c: 'forget', path: ws }); assert.deepEqual(app.set.ws, []); assert.ok(app.chats.has(c.id)); assert.ok(existsSync(ws)); await talk('还能接着说', { id: c.id }); await done(c); assert.equal(c.items.length, 4) })
  it('喊你时说清是哪段、什么事；你自己停下的不喊', async ({ app, talk, done, ask, until }) => {
    const l = () => app.ev.filter((m) => m.e === 'call').map((m) => [m.id, m.x]), c = await talk('删掉 old'), a = await ask(c); assert.deepEqual(l(), [[c.id, 'Claude Code 请求删除文件']]); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true }); await done(c); assert.deepEqual(l()[1], [c.id, '已完成，修改 1 个文件']); assert.equal(app.ev.findLast((m) => m.e === 'call').t, c.t)
    const d = await done(await talk('你好', { to: 'codex' })); assert.deepEqual(l()[2], [d.id, 'Codex 已回复']); const e = await done(await talk('没额度')); assert.deepEqual(l()[3], [e.id, 'Claude Code 会员额度已用完']); const f = await talk('慢慢来', { perm: 'free' }); await until(() => f.items.at(-1).parts?.some((p) => p.on)); await app.do({ c: 'stop', id: f.id }); await done(f); assert.equal(l().length, 4)
  })
  it('额度还剩多少：做事时顺带收到的', async ({ app, model, talk, done }) => {
    const h = Math.floor(Date.now() / 1000) + 3600; model.state.head = { 'anthropic-ratelimit-unified-status': 'allowed', 'anthropic-ratelimit-unified-reset': String(h), 'anthropic-ratelimit-unified-representative-claim': 'five_hour', 'anthropic-ratelimit-unified-5h-utilization': '0.374', 'anthropic-ratelimit-unified-5h-reset': String(h), 'anthropic-ratelimit-unified-7d-utilization': '0.12', 'anthropic-ratelimit-unified-7d-reset': String(h + 4e5), 'x-codex-primary-used-percent': '41', 'x-codex-primary-window-minutes': '300', 'x-codex-primary-reset-at': String(h), 'x-codex-secondary-used-percent': '66', 'x-codex-secondary-window-minutes': '10080', 'x-codex-secondary-reset-at': String(h + 4e5) }
    app.agents = { claude: { found: true, login: true }, codex: { found: true, login: true } }; const a = await talk('你好'), b = await talk('你好', { to: 'codex' }); await Promise.all([done(a), done(b)]); const v = app.crew(); assert.deepEqual(v.claude.left.l, [{ m: 300, p: 63, at: h }, { m: 10080, p: 88, at: h + 4e5 }]); assert.deepEqual(v.codex.left.l, [{ m: 300, p: 59, at: h }, { m: 10080, p: 34, at: h + 4e5 }])
  })
  it('切回来时会看有没有新版', async ({ app }) => { let n = 0; app.fresh = () => { n++ }; app.look = () => { n += 100 }; app.agents = { claude: { found: true, login: true } }; await app.do({ c: 'look', back: true }); assert.equal(n, 1); app.agents.claude.login = false; await app.do({ c: 'look', back: true }); assert.equal(n, 101) })
})
