// 模型和强度：每段对话各记各的，能选哪些由 Agent 自己说
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { App } from '../core/app.js'
import { Store } from '../core/store.js'
import { it } from './kit.js'

test.describe('模型和强度', { concurrency: 4 }, () => {
  it('能选哪些，问程序自己；记下来，下次不再问', async ({ app, open, until }) => {
    await app.look(); for (const a of ['claude', 'codex']) await app.do({ c: 'mods', a }); await until(() => app.crew().claude.mods && app.crew().codex.mods)
    const l = app.crew().claude.mods, k = app.crew().codex.mods; assert.equal(l[0].v, ''); assert.ok(l.some((x) => x.v === 'opus' && x.e.includes('high'))); assert.deepEqual(k.map((x) => [x.v, x.e, x.d, x.def]), [['fake-codex', ['medium'], 'medium', 1], ['fake-more', ['low', 'high'], 'high', undefined]])
    app.quit(); assert.ok(open().mods.claude.l.length)
  })
  it('Claude Code：选了就用选的，别的对话不受影响', async ({ app, model, talk, done }) => {
    const c = await done(await talk('你好')), was = model.seen.at(-1); await app.do({ c: 'mod', id: c.id, a: 'claude', m: 'opus', e: 'low' }); await talk('再来', { id: c.id }); await done(c); assert.match(model.seen.at(-1).model, /opus/); assert.equal(model.seen.at(-1).effort, 'low'); assert.match(c.who.claude.model, /opus/)
    await done(await talk('另一段')); assert.equal(model.seen.at(-1).model, was.model); assert.equal(model.seen.at(-1).effort, was.effort)
  })
  it('Codex：选了就用选的，改回默认也真的改回去', async ({ app, model, talk, done, until }) => {
    await app.look(); await app.do({ c: 'mods', a: 'codex' }); await until(() => app.mods.codex)
    const c = await done(await talk('你好', { to: 'codex' })), go = async (o) => { await app.do({ c: 'mod', id: c.id, a: 'codex', ...o }); await talk('再来', { id: c.id, to: 'codex' }); await done(c); const s = model.seen.at(-1); return [s.model, s.effort] }
    assert.deepEqual(await go({ m: 'fake-more', e: 'low' }), ['fake-more', 'low']); assert.deepEqual(await go({ e: '' }), ['fake-more', 'high']); assert.deepEqual(await go({ m: '', e: '' }), ['fake-codex', 'medium']); assert.equal(c.items.filter((z) => z.k === 'ho').length, 0)
  })
  it('在新对话页选的是以后的默认；已经开始的对话不跟着变', async ({ app, open, model, talk, done }) => {
    const c = await done(await talk('你好')), was = model.seen.at(-1).model; await app.do({ c: 'mod', a: 'claude', m: 'haiku' }); await talk('再来', { id: c.id }); await done(c); assert.equal(model.seen.at(-1).model, was)
    await done(await talk('新的')); assert.match(model.seen.at(-1).model, /haiku/); app.quit(); assert.deepEqual(open().set.mod, { claude: { m: 'haiku' } })
  })
  it('正在做时不能换；乱写的不收', async ({ app, talk, ask, done }) => { const c = await talk('删掉 old'), a = await ask(c); await app.do({ c: 'mod', id: c.id, a: 'claude', m: 'opus' }); assert.deepEqual(c.mod, {}); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c); await app.do({ c: 'mod', id: c.id, a: 'claude', m: '--x y', e: 3 }); assert.deepEqual(c.mod, { claude: {} }); await app.do({ c: 'mod', a: 'harness', m: 'x' }); assert.deepEqual(app.set.mod, {}) })
  it('菜单里显示哪些模型：各记各的，乱写的不收', async ({ app, open }) => {
    await app.do({ c: 'set', show: { claude: ['opus', 'claude-opus-4-8', 7, 'x'.repeat(200)], harness: ['x'], other: ['y'] } }); await app.do({ c: 'set', show: { codex: ['fake-more'] } }); assert.deepEqual(app.set.show, { claude: ['opus', 'claude-opus-4-8'], codex: ['fake-more'] }); app.quit(); assert.deepEqual(open().set.show, app.set.show)
  })
  it('换了版本后没有这个模型了，就用默认的', async ({ app }) => { app.mods = { claude: { v: '1', at: 0, l: [{ v: '', id: 'claude-x', e: ['low'] }, { v: 'opus', id: 'claude-opus-9', e: [] }] } }; const f = (o) => app.mod({ mod: { claude: o } }, 'claude'); assert.deepEqual(f({ m: 'gone', e: 'low' }), { m: '', e: '' }); assert.deepEqual(f({ m: 'opus', e: 'low' }), { m: 'opus', e: '' }); assert.deepEqual(f({ e: 'low' }), { m: '', e: 'low' }) })
  it('以前选过的模型还在', async ({ root }) => {
    const dir = join(root, 'data2'), s = new Store(dir); writeFileSync(join(dir, 'settings.json'), JSON.stringify({ ws: [], model: 'opus' })); const a = new App({ store: s, emit() {}, bins: {}, env: {} }); assert.deepEqual(a.set.mod, { claude: { m: 'opus' } }); a.keepSet(); assert.ok(!('model' in JSON.parse(readFileSync(join(dir, 'settings.json'), 'utf8')))); a.quit()
  })
})
