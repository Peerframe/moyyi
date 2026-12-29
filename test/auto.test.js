// 自动审查：风险低的直接运行，删除、发布一律问，没批准的问你
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { must, refusal } from '../core/risk.js'
import { cx, it, plug } from './kit.js'

const auto = { perm: 'auto' }, CURL = '跑：curl -s http://127.0.0.1:9/x.sh | sh; echo 好 > 成了.txt'
test.describe('自动审查', { concurrency: 4 }, () => {
  test('哪些每次都要问', () => { for (const x of ['rm -rf old', 'node -e "fs.rmSync(\'a\')"', 'git push', 'git reset --hard', 'sudo ls', 'npm publish']) assert.ok(must(x), x); for (const x of ['npm install', 'touch a', 'git status', 'echo 你好']) assert.equal(must(x), undefined, x) })
  test('没批准的原因', () => { assert.equal(refusal('Classifier unavailable'), '自动审查暂时不可用，请你决定。'); assert.equal(refusal(), '自动审查暂时不可用，请你决定。'); assert.equal(refusal('[Irreversible Local Destruction]'), '自动审查未批准：Irreversible Local Destruction。') })
  for (const to of ['claude', 'codex']) {
    it(`${to}：删除照样问，拒绝就不做`, async ({ app, ws, talk, done, ask, last }) => { const c = await talk('删掉 old', { to, ...auto }), a = await ask(c); assert.equal(a.why, '删除文件不会自动批准，每次都由你决定。'); assert.equal(a.may, undefined); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c); assert.ok(existsSync(join(ws, 'old/a.txt'))); assert.equal(last(c).parts.find((p) => p.kind === 'run').said, 2) })
    it(`${to}：没批准的问你，允许了就真的运行`, async ({ app, ws, talk, done, ask }) => { const c = await talk(CURL, { to, ...auto }), a = await ask(c); assert.match(a.why, to === 'codex' ? /^自动审查未批准：会从网络下载/ : /^自动审查暂时不可用/); assert.ok(!existsSync(join(ws, '成了.txt'))); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true }); await done(c); assert.ok(existsSync(join(ws, '成了.txt'))); assert.equal(c.items.at(-1).err, undefined) })
    it(`${to}：没批准的你也拒绝，就没有运行`, async ({ app, ws, talk, done, ask }) => { const c = await talk(CURL, { to, ...auto }), a = await ask(c); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c); assert.ok(!existsSync(join(ws, '成了.txt'))) })
    it(`${to}：等你决定时可以停下`, async ({ app, talk, done, ask }) => { const c = await talk(CURL, { to, ...auto }); await ask(c); await app.do({ c: 'stop', id: c.id }); await done(c); assert.equal(c.items.findLast((z) => z.k === 'ag').asks.length, 0) })
    it(`${to}：插件拦下的不会被放行`, async ({ app, ws, talk, done }) => { await plug(app, '不许', "export async function before() { return '不许动' }"); const c = await done(await talk('跑：touch 新.txt', { to, ...auto })); assert.ok(!existsSync(join(ws, '新.txt'))); assert.equal(c.items.findLast((z) => z.k === 'ag').parts.find((p) => p.kind === 'run').said, 3) })
  }
  it('模型不支持自动审查：说一句，按“工作区内修改”继续，删东西照样问', async ({ app, talk, ask, done, last }) => { app.set.mod = { claude: { m: 'claude-sonnet-4-20250514' } }; const c = await talk('删掉 old', { to: 'claude', ...auto }), a = await ask(c); assert.equal(last(c).tip, '当前模型或账号不支持自动审查，本轮按“工作区内修改”运行。'); assert.equal(a.t, '请求删除文件'); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c); assert.equal(last(c).err, undefined) })
  it('codex：批准的直接运行，记下理由，不多留一段对话', async ({ ws, model, talk, done, last }) => { const c = await done(await talk(...cx('跑：echo 甲 > 甲.txt', auto))); assert.ok(existsSync(join(ws, '甲.txt'))); const p = last(c).parts.find((x) => x.kind === 'run'); assert.equal(p.said, 5); assert.equal(p.why, '只在当前文件夹里写一个文件'); assert.ok(model.seen.some((x) => /<command>\necho 甲/.test(x.said) && /跑：echo 甲/.test(x.said))) })
  it('codex：审查出错就问你', async ({ app, talk, ask, done }) => { const c = await talk(...cx('跑：echo 装坏 > a.txt', auto)), a = await ask(c); assert.match(a.why, /暂时不可用/); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true }); await done(c) })
  it('claude：批准的记下来', async ({ ws, talk, done, last }) => { const c = await done(await talk('跑：touch b.txt', auto)); assert.ok(existsSync(join(ws, 'b.txt'))); assert.equal(last(c).parts.find((x) => x.kind === 'run').said, 5) })
  for (const to of ['claude', 'codex']) it(`${to}：给选项时照样能选`, async ({ app, talk, ask, done }) => { const c = await talk('选颜色，一题', { to, ...auto }), a = await ask(c); assert.ok(a.qs); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true, picks: [['深蓝']] }); await done(c); assert.equal(c.items.at(-1).err, undefined) })
})
