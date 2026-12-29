import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { it, team, who } from './kit.js'

const strip = (c) => c.items.filter((z) => z.k === 'ho').at(-1)
test.describe('额度用完', { concurrency: 4 }, () => {
  it('一开口就没额度：换人，你的原话带过去', async ({ app, model, talk, done, last }) => {
    model.state.down = 'limit'; const c = await done(await talk('帮我修好')); assert.equal(last(c).err.kind, 'limit'); assert.equal(app.crew().claude, undefined); assert.ok(app.out.claude > Date.now() / 1000); assert.equal(app.spare('claude'), 'codex'); assert.equal(app.brief(c).wait, true)
    await app.do({ c: 'swap', id: c.id }); await done(c); assert.deepEqual(who(c), ['me', 'ho', 'codex']); const h = strip(c); assert.deepEqual([h.a, h.b, h.x], ['claude', 'codex', '你的原话']); assert.equal(c.to, 'codex')
    const sent = model.seen.find((x) => x.who === 'codex').said; for (const [k, v] of h.l) if (k) assert.ok(sent.includes(v), k)
  })
  it('做到一半没额度：当前进度、改过什么都带过去', async ({ app, ws, model, talk, done, last }) => {
    model.state.after = 2; const c = await done(await talk('帮我修好')); assert.equal(last(c).err.kind, 'limit'); assert.ok(existsSync(join(ws, 'hero.css'))); const cut = last(c)
    model.state.after = 0; await app.do({ c: 'swap', id: c.id }); await done(c); assert.deepEqual(who(c).slice(0, 4), ['me', 'claude', 'ho', 'codex']); assert.equal(cut.err.gone, 1); const h = strip(c); assert.equal(h.x, '你的原话、当前进度、改动')
    const sent = model.seen.find((x) => x.who === 'codex').said; for (const [k, v] of h.l) if (k) assert.ok(sent.includes(v), k); assert.match(sent, /改 hero\.css/); assert.ok(sent.includes('+  min-height: 100svh;')); assert.ok(!/<relay>/.test(sent))
  })
  it('接力到一半没额度：剩下的步骤也由另一个做，不再交回去', async ({ app, model, talk, done, last }) => {
    model.state.codex = 'limit'; const c = await done(await talk('接力，Claude Code 改，改完给 Codex 检查', team)); assert.equal(last(c).a, 'codex'); assert.equal(last(c).err.kind, 'limit')
    await app.do({ c: 'swap', id: c.id }); await done(c); assert.deepEqual(who(c).slice(0, 4), ['me', 'claude', 'ho', 'claude']); assert.equal(c.team, undefined); const h = strip(c); assert.deepEqual([h.a, h.b], ['codex', 'claude']); assert.match(h.ask, /这一步是：检查 hero\.css/); assert.match(h.ask, /原本轮到 Codex 的步骤/); assert.equal(c.items.at(-1).k, 'end')
  })
  it('两个都用完：不硬换', async ({ app, model, talk, done, last }) => { model.state.down = 'limit'; app.out.codex = Date.now() / 1000 + 999; const c = await done(await talk('帮我修好')); assert.equal(app.spare('claude'), undefined); await app.do({ c: 'swap', id: c.id }); assert.equal(last(c).err.kind, 'limit'); assert.deepEqual(who(c), ['me', 'claude']) })
  it('没登录、按量计费的，不会被换上来', async ({ app }) => { app.agents.codex = { found: true, login: false }; assert.equal(app.spare('claude'), undefined); app.agents.codex = { found: true, login: true, how: 'key' }; assert.equal(app.spare('claude'), undefined); app.agents.codex = { found: true, login: true, how: 'member' }; assert.equal(app.spare('claude'), 'codex') })
  it('等到恢复：到点自己接着做，没到点不动', async ({ app, model, talk, done, last }) => {
    model.state.after = 2; const c = await done(await talk('帮我修好')), at = last(c).err.at; assert.ok(at); await app.do({ c: 'later', id: c.id, on: true, perm: 'work' }); assert.equal(app.brief(c).wait, false); assert.equal(app.brief(c).later, at)
    app.tick(at * 1000); assert.ok(!app.runs.has(c.id)); model.state.after = 0; app.tick((at + 61) * 1000); assert.ok(app.runs.has(c.id)); await done(c); assert.deepEqual(who(c), ['me', 'claude', 'no', 'claude', 'end']); assert.equal(last(c).err, undefined); assert.equal(app.out.claude, undefined); assert.ok(!model.seen.at(-1).said.includes('<earlier>'), '它自己做过的不用再说一遍')
  })
  it('等的时候改主意：不等了，或者直接换人', async ({ app, model, talk, done, last }) => {
    model.state.down = 'limit'; const c = await done(await talk('帮我修好')), z = last(c); await app.do({ c: 'later', id: c.id, on: true }); await app.do({ c: 'later', id: c.id, on: false }); assert.equal(app.brief(c).wait, true); app.tick(Date.now() + 1e9); assert.ok(!app.runs.has(c.id))
    await app.do({ c: 'later', id: c.id, on: true }); await app.do({ c: 'swap', id: c.id }); await done(c); assert.equal(z.err.wait, undefined); app.tick(Date.now() + 1e9); assert.ok(!app.runs.has(c.id))
  })
  it('等的时候关掉过 Moyyi：下次打开时接着做', async ({ app, open, root, model, talk, done, last, until }) => {
    model.state.down = 'limit'; const c = await done(await talk('帮我修好')); await app.do({ c: 'later', id: c.id, on: true, perm: 'work' }); app.quit(); assert.ok(JSON.parse(readFileSync(join(root, 'data/chats', c.id + '.json'))).items.at(-1).err.wait)
    model.state.down = ''; const b = open(), d = b.chats.get(c.id); b.tick(Date.now() + 2 * 3600e3); await until(() => b.runs.has(c.id)); await done(d, b); assert.equal(last(d).err, undefined); assert.equal(d.items.at(-1).k, 'end')
  })
  it('你说了别的，就不再等', async ({ app, model, talk, done }) => { model.state.down = 'limit'; const c = await done(await talk('帮我修好')); await app.do({ c: 'later', id: c.id, on: true }); model.state.down = ''; await talk('算了，说点别的', { id: c.id }); await done(c); const n = c.items.length; app.tick(Date.now() + 1e9); assert.equal(c.items.length, n) })
})
