// 左侧：置顶、归档、未读、分叉、工作区的先后；模型自己的默认强度
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { it } from './kit.js'

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
test.describe('左侧', { concurrency: 4 }, () => {
  it('置顶、归档、未读都存着，重开还在；归档的说句话就回来', async ({ app, open, talk, done }) => {
    const c = await done(await talk('你好')), b = () => app.brief(c); assert.equal(b().new, 1); await app.do({ c: 'seen', id: c.id, on: true }); assert.equal(b().new, undefined); await app.do({ c: 'seen', id: c.id, on: false }); assert.equal(b().new, 1)
    await app.do({ c: 'pin', id: c.id, on: true }); assert.equal(b().pin, true); await app.do({ c: 'arc', ids: [c.id, '没有'], on: true }); assert.equal(b().arc, true); assert.equal(b().pin, undefined, '归档的不占着置顶'); app.quit()
    const a2 = open(), d = a2.chats.get(c.id); assert.ok(a2.brief(d).arc && a2.brief(d).new); await talk('还在吗', { id: c.id, app: a2 }); assert.equal(a2.brief(d).arc, undefined); await done(d, a2)
  })
  it('自己停下的、出错的不算有新回复', async ({ app, talk, done, last, until }) => {
    const c = await talk('慢慢来'); await until(() => last(c)?.parts.some((p) => p.kind)); await app.do({ c: 'stop', id: c.id }); await done(c); assert.equal(app.brief(c).new, undefined); const d = await done(await talk('没登录')); assert.equal(app.brief(d).new, undefined); assert.ok(app.brief(d).wait)
  })
  it('分叉：内容和图片都在，两边各走各的，前面说过的带得过去', async ({ app, talk, done, model, last, said }) => {
    const c = await done(await talk('记住，暗号是青苔。', { att: [{ n: 'a.png', type: 'image/png', data: PNG }] })); await done(await talk('帮我修好', { id: c.id })); await app.do({ c: 'pin', id: c.id, on: true }); await app.do({ c: 'fork', id: c.id }); const k = [...app.chats.values()].at(-1)
    assert.notEqual(k.id, c.id); assert.match(k.t, /（分叉）$/); assert.equal(k.items.length, c.items.length); assert.deepEqual(k.who, {}); assert.equal(app.brief(k).back, undefined); assert.equal(app.brief(k).pin, undefined); assert.ok(app.brief(c).back); assert.equal(app.ev.at(-1).id, k.id); assert.ok(app.store.seePic(k.id, k.items[0].att[0].f))
    const n = c.items.length; await talk('刚才说了什么', { id: k.id }); await done(k); assert.match(said(last(k)), /<earlier>[\s\S]*暗号是青苔/); assert.equal(c.items.length, n); assert.notEqual(k.who.claude.sid, c.who.claude.sid); await app.do({ c: 'del', id: k.id }); assert.ok(app.store.seePic(c.id, c.items[0].att[0].f))
  })
  it('工作区：换先后，移除以后放得回原处', async ({ app, ws }) => {
    const a = ws, b = join(ws, 'old'); app.folder(b); assert.deepEqual(app.set.ws, [b, a]); await app.do({ c: 'set', ws: [a, b] }); assert.deepEqual(app.set.ws, [a, b]); await app.do({ c: 'set', ws: [a] }); await app.do({ c: 'set', ws: [a, '/x'] }); assert.deepEqual(app.set.ws, [a, b])
    await app.do({ c: 'forget', path: a }); assert.deepEqual(app.set.ws, [b]); await app.do({ c: 'keep', path: a }); assert.deepEqual(app.set.ws, [a, b]); await app.do({ c: 'set', view: 'time' }); assert.equal(app.set.view, 'time'); await app.do({ c: 'set', view: '别的' }); assert.equal(app.set.view, 'time'); assert.ok(existsSync(a))
  })
  it('每个模型自己的默认强度；对话里选过的以选的为准', async ({ app, talk, done, model }) => {
    await app.look(); await app.models('claude'); const l = app.mods.claude.l, x = l.find((m) => m.v && m.e.includes('low') && m.e.includes('high')); await app.do({ c: 'set', eff: { [x.v]: 'low', 坏: '<x>' } }); assert.deepEqual(app.set.eff, { [x.v]: 'low' }); await app.do({ c: 'mod', a: 'claude', m: x.v, e: '' })
    const c = await done(await talk('你好')); assert.equal(model.seen.at(-1).effort, 'low'); await app.do({ c: 'mod', id: c.id, a: 'claude', m: x.v, e: 'high' }); await talk('再来', { id: c.id }); await done(c); assert.equal(model.seen.at(-1).effort, 'high')
  })
  it('不是 git 项目的说得出来', async ({ app, ws }) => { await app.do({ c: 'tree', do: 'look', ws }); const m = app.ev.at(-1); assert.ok(m.no); assert.equal(m.nogit, 1) })
  it('旧对话里没点过确认的：打得开，不算在等你，也不多出绿点', async ({ app, open, talk, done }) => {
    const c = await done(await talk('帮我修好')); c.items.push({ k: 'end', id: 'old' }); delete c.new; app.store.now(c); app.quit(); const b = open(), d = b.chats.get(c.id), f = b.brief(d); assert.equal(f.wait, false); assert.equal(f.need, undefined); assert.equal(f.new, undefined); assert.ok(f.back)
    await talk('好', { id: c.id, app: b }); await done(d, b); assert.equal(d.items.at(-2).x, '好')
  })
})
