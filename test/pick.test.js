// 待选择：Agent 给出选项，用户点选、直接打字或跳过
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { it, team } from './kit.js'

test.describe('待选择', { concurrency: 4 }, () => {
  for (const to of ['claude', 'codex']) {
    it(`${to}：选好的答案送回去，过程里留得下`, async ({ app, model, talk, done, ask, last, said }) => {
      const c = await talk('选颜色', { to }), a = await ask(c); assert.equal(a.t, '首页用哪种主色？'); assert.equal(a.qs.length, 2); assert.equal(a.qs[0].l[1].t, '深蓝'); assert.equal(app.brief(c).need, 'pick'); assert.equal(app.brief(c).say, '首页用哪种主色？')
      await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true, picks: [['深蓝'], ['作品', '关于']] }); await done(c)
      const p = last(c).parts.find((x) => x.kind === 'ask'); assert.deepEqual(p.qa, [['首页用哪种主色？', '深蓝'], ['哪些页面要一起改？', '作品、关于']]); assert.ok(!p.on && !p.bad); assert.match(said(last(c)), /按你选的来/); assert.notEqual(c.items.at(-1).k, 'end')
      const { out } = model.seen.at(-1); assert.match(out, /深蓝/); assert.match(out, /作品.*关于/)
    })
    it(`${to}：可以跳过，可以自己写`, async ({ app, model, talk, done, ask, last }) => {
      const c = await talk('选颜色', { to }), a = await ask(c); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true, picks: [['青绿'], []] }); await done(c)
      assert.deepEqual(last(c).parts.find((x) => x.kind === 'ask').qa, [['首页用哪种主色？', '青绿'], ['哪些页面要一起改？', '']]); const { out } = model.seen.at(-1); assert.match(out, /青绿/); assert.match(out, /跳过了这个问题/)
    })
    it(`${to}：仅可查看和完全权限时也问`, async ({ app, talk, done, ask }) => { for (const perm of ['view', 'free']) { const c = await talk('选颜色，一题', { to, perm }), a = await ask(c); assert.equal(a.qs.length, 1); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true, picks: [['黑白']] }); await done(c) } })
    it(`${to}：没点选，直接说别的`, async ({ talk, done, ask }) => { const c = await talk('选颜色', { to }); await ask(c); await talk('先不改了', { id: c.id }); await done(c); assert.deepEqual(c.items.map((z) => z.k), ['me', 'ag', 'me', 'ag']); assert.ok(c.items.every((z) => !z.live)) })
  }
  it('换人时把选过的带过去', async ({ app, talk, done, ask }) => {
    const c = await talk('选颜色，一题'), a = await ask(c); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true, picks: [['深蓝']] }); await done(c); await talk('你好', { id: c.id, to: 'codex' }); await done(c)
    const h = c.items.find((z) => z.k === 'ho'); assert.ok(h.l.some(([k, v]) => k === '你的选择' && v === '首页用哪种主色？ 深蓝')); assert.match(h.x, /你的选择/)
  })
  it('等着选的时候能停', async ({ app, talk, done, ask, last }) => { const c = await talk('选颜色', team); await ask(c); await app.do({ c: 'stop', id: c.id }); await done(c); assert.match(last(c).cut, /已停止/); assert.equal(last(c).asks.length, 0) })
})
