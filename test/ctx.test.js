// 上下文用量：两家各说各的，记在对话里；快满时自己压缩，也能点一下就压缩
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { it } from './kit.js'

const ctx = (c, a) => c.who[a]?.ctx
test.describe('上下文用量', { concurrency: 4 }, () => {
  it('Claude Code：做完以后有总数、明细和什么时候压缩；重新打开还在', async ({ app, open, model, talk, done, until }) => {
    model.state.size = 60000; const c = await done(await talk('你好')), x = await until(() => ctx(c, 'claude')); assert.equal(x.n, 60000); assert.ok(x.max >= 200000); assert.ok(x.at > x.n && x.at < x.max); assert.equal(x.cut, undefined)
    const l = Object.fromEntries(x.l); assert.ok(l.talk > 30000 && l.sys > 0); assert.ok(Object.values(l).reduce((a, b) => a + b, 0) <= x.n + 5); assert.ok(app.ev.some((m) => m.e === 'ctx' && m.id === c.id && m.a === 'claude' && m.ctx.n === 60000))
    app.quit(); const b = open(); b.whole(b.chats.get(c.id)); assert.equal(b.ev.at(-1).ctx.claude.n, 60000)
  })
  it('Codex：只有总数，没有明细', async ({ model, talk, done }) => { model.state.size = 60000; const c = await done(await talk('你好', { to: 'codex' })), x = ctx(c, 'codex'); assert.deepEqual([x.n, x.max, x.l, x.at], [60004, 258400, undefined, undefined]) })
  for (const a of ['claude', 'codex']) it(`${a}：快满时它自己压缩，记在那一段上，摘要不会混进回复`, async ({ model, talk, done, last, said, until }) => {
    model.state.size = a === 'claude' ? 990000 : 250000; const c = await done(await talk('第一句', { to: a })); await until(() => ctx(c, a)); await talk('第二句', { id: c.id, to: a }); model.state.size = 0; await done(c); const z = last(c)
    assert.equal(z.pack.length, 1); assert.ok(z.pack[0].a > 200000 && z.pack[0].b < 20000 && !z.pack[0].end); assert.equal(z.tight, undefined); assert.equal(said(z), '收到：第二句'); assert.ok(ctx(c, a).cut)
  })
  for (const a of ['claude', 'codex']) it(`${a}：点一下就压缩，压缩时不能再点，之后接着说`, async ({ app, model, talk, done, last, said, until }) => {
    model.state.size = 50000; const c = await done(await talk('暗号是芝麻。', { to: a })); await done(await talk('再说一句', { id: c.id, to: a })); await until(() => ctx(c, a)); model.state.size = 0; const n = c.items.length, sid = c.who[a].sid
    const p = app.do({ c: 'pack', id: c.id, a }); assert.equal(app.brief(c).pack, 1); assert.ok(app.busy(c)); await app.do({ c: 'pack', id: c.id, a }); await p; await until(() => !app.busy(c))
    assert.equal(app.brief(c).pack, undefined); assert.equal(c.items.length, n); assert.ok(last(c).pack[0].end); assert.ok(ctx(c, a).cut); assert.equal(c.who[a].sid, sid); assert.equal(app.ev.filter((m) => m.e === 'tip').length, 0)
    await talk('接着说', { id: c.id, to: a }); await done(c); assert.equal(said(last(c)), '收到：接着说')
  })
  it('没做成时说一句，对话还能用；没用过的、按量计费的不压缩', async ({ app, model, talk, done, last, said, until }) => {
    const c = await done(await talk('你好')); await until(() => ctx(c, 'claude')); model.state.down = 'limit'; await app.do({ c: 'pack', id: c.id, a: 'claude' }); await until(() => !app.busy(c)); assert.match(app.ev.findLast((m) => m.e === 'tip').x, /^未能压缩：/); assert.equal(last(c).pack, undefined)
    model.state.down = ''; await talk('再来', { id: c.id }); await done(c); assert.equal(said(last(c)), '收到：再来'); const k = app.ev.length; await app.do({ c: 'pack', id: c.id, a: 'codex' }); await app.do({ c: 'pack', id: c.id, a: 'harness' }); assert.equal(app.ev.length, k)
  })
  it('压缩时说的话等它压缩完再送；也能停下', async ({ app, model, talk, done, last, said, until }) => {
    const c = await done(await talk('你好')); await until(() => ctx(c, 'claude')); app.do({ c: 'pack', id: c.id, a: 'claude' }); await talk('后面的话', { id: c.id }); await done(c); assert.equal(said(last(c)), '收到：后面的话'); await until(() => !app.busy(c))
    app.do({ c: 'pack', id: c.id, a: 'claude' }); await app.do({ c: 'pack', id: c.id, a: 'claude', stop: true }); await until(() => !app.busy(c)); await talk('停下以后', { id: c.id }); await done(c); assert.equal(said(last(c)), '收到：停下以后'); assert.equal(model.seen.at(-1).said, '停下以后')
  })
})
