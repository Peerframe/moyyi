import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { bins, it, plug } from './kit.js'
import { Plugs } from '../core/plug.js'
import { trial } from '../core/trial.js'

const SHELF = join(import.meta.dirname, '../plugins'), code = (f) => readFileSync(join(SHELF, 'apps', f), 'utf8')
/** 装上“应用”，返回它，再给一个直接叫它那一页的函数 */
const apps = async (app) => { const p = app.plugs.make('应用'); writeFileSync(app.plugs.at(p, 'draft/index.mjs'), code('index.mjs')); writeFileSync(app.plugs.at(p, 'draft/page.html'), code('page.html')); await app.plugs.try(p); assert.equal(p.st, 'ok', p.why); app.plugs.use(p); return [p, async (a = {}) => { const r = await app.plugs.call(p, 'page', a); assert.equal(r.bad, undefined); return r.v }] }
const use = (n, a) => `工具：${n} ${JSON.stringify(a)}`

test.describe('插件给 Agent 的工具', { concurrency: 4 }, () => {
  for (const [n, to] of [['Claude Code', 'claude'], ['Codex', 'codex']]) {
    it(`${n}：说一句就加进去，不用点头，回复下面能点过去`, async ({ app, talk, done, last }) => {
      const [p, page] = await apps(app), c = await done(await talk(use('apps_add', { app: '灵感库', kind: '收藏夹', items: [{ title: '一个链接', link: 'example.com/a' }] }), { to })), z = last(c), s = z.parts.find((x) => x.kind === 'app')
      assert.equal(z.err, undefined); assert.equal(s.x, '往“应用”里加'); assert.ok(!s.bad, s.out); assert.match(s.out, /加进“灵感库”了：#\d+ 一个链接/); assert.equal(s.said, undefined, '不用问'); assert.deepEqual(z.go, [{ p: p.id, id: 'a1', t: '灵感库', n: 1 }])
      const v = await page({ at: 'a1' }); assert.equal(v.items[0].url, 'https://example.com/a'); assert.equal(c.items.at(-1).k, 'ag', '没改文件，不用你点“可以”'); assert.ok(app.ev.some((e) => e.e === 'did' && e.p === p.id))
      // 接着上次的聊，工具照样在
      await done(await talk(use('apps_add', { app: '灵感库', items: [{ title: '一个链接', link: 'https://example.com/a' }, { title: '第二个' }] }), { to, id: c.id })); assert.equal((await page({ at: 'a1' })).items.length, 2, '一样的不重复加'); assert.equal(last(c).go[0].n, 1)
    })
    it(`${n}：删东西先问你，不同意就不删；完全放手不问`, async ({ app, talk, done, ask, last }) => {
      const [, page] = await apps(app); await page({ do: 'make', t: '灵感库', kind: 'box' }); for (const t of ['甲', '乙']) await page({ do: 'put', app: 'a1', v: { t } }); const [b, a] = (await page({ at: 'a1' })).items
      const c = await talk(use('apps_remove', { ids: [a.id] }), { to }), q = await ask(c); assert.equal(q.t, '请求从“灵感库”中删除 1 条内容'); assert.equal(q.code, '甲'); await app.do({ c: 'answer', id: c.id, ask: q.id, ok: false }); await done(c)
      assert.equal((await page({ at: 'a1' })).items.length, 2); assert.equal(last(c).parts.find((x) => x.kind === 'app').said, 2)
      const d = await talk(use('apps_remove', { ids: [a.id] }), { to, id: c.id }), q2 = await ask(d); await app.do({ c: 'answer', id: d.id, ask: q2.id, ok: true }); await done(d); assert.equal((await page({ at: 'a1' })).items.length, 1)
      const e = await done(await talk(use('apps_remove', { ids: [b.id] }), { to, perm: 'free' })); assert.equal(last(e).err, undefined); assert.equal((await page({ at: 'a1' })).items.length, 0)
    })
    it(`${n}：仅可查看时只能看，不能加`, async ({ app, talk, done, last, model }) => {
      const [, page] = await apps(app); await page({ do: 'make', t: '灵感库', kind: 'box' }); const c = await done(await talk(use('apps_look', {}), { to, perm: 'view' })), s = last(c).parts.find((x) => x.kind === 'app'); assert.match(s?.out ?? '', /灵感库（收藏夹，0 条）/)
      const t = model.seen.map((x) => String(x.tools)).join(); assert.match(t, /apps_look/); assert.doesNotMatch(t, /apps_add/)
    })
  }
  it('没做成的，原因说给 Agent，不算插件坏了；用完套接字就没了', async ({ app, talk, done, last }) => {
    const at = [], tools = app.tools; app.tools = (...x) => { const d = tools.apply(app, x); at.push(d.at); assert.ok(existsSync(d.at)); return d }
    const [p] = await apps(app), c = await done(await talk(use('apps_add', { app: '没有的', items: [{ title: '甲' }] }))), s = last(c).parts.find((x) => x.kind === 'app')
    assert.ok(s.bad); assert.match(s.out, /没有叫“没有的”的应用/); assert.doesNotMatch(s.out, /第 \d+ 行/); assert.equal(p.bad, undefined); assert.equal(at.length, 1); assert.ok(!existsSync(at[0]))
  })
  it('对话里附的图能收进去', async ({ app, talk, done }) => {
    const [, page] = await apps(app), png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    await done(await talk(use('apps_add', { app: '界面参考', kind: '收藏夹', items: [{ title: '首屏', picture: '附图1' }] }), { att: [{ n: 'a.png', type: 'image/png', data: png }] })); const v = await page({ at: 'a1' }); assert.ok(v.items[0]?.pic); assert.equal((await page({ do: 'pic', id: v.items[0].id, i: 0 })).b, png)
  })
  it('工具写错了，试的时候就知道', async ({ app }) => {
    const bad = async (x) => (await plug(app, 'x', x, false)).why
    assert.match(await bad('export const tools = { a_b: { about: "x" } }'), /没有写 run/); assert.match(await bad('export const tools = { "A-b": { about: "x", run() {} } }'), /只能用小写/); assert.match(await bad('export const tools = { a_b: { about: "x", read: true, run() { nope() } } }'), /Agent 用 a_b 时出错：nope/)
    assert.equal(await bad('export const tools = { a_b: { about: "x", run() { return "好" } } }'), undefined)
  })
  it('没有插件时，只带 Moyyi 自带的几样', async ({ talk, done, model }) => { await done(await talk('你好')); assert.deepEqual([...new Set(model.seen.flatMap((x) => x.tools).filter((t) => /moyyi/.test(t)))].sort(), ['chats_look', 'chats_read', 'memory_add', 'memory_change', 'memory_look', 'memory_remove'].map((k) => `mcp__moyyi__${k}`)) })
  for (const a of ['claude', 'codex']) it(`试新版时也试工具：${a}`, async ({ app }) => { await apps(app); assert.deepEqual(await trial({ a, bin: bins[a], env: app.env, plugs: app.plugs }), { why: undefined, bad: [] }) })

  it('现成的没有对话，出错了点“让它改好”，就开一段', async ({ app, until }) => {
    app.set.to = 'codex'; const [p] = await apps(app); assert.equal(p.chat, undefined); await app.do({ c: 'plug', do: 'fix', p: p.id, why: '坏了' }); const c = app.chats.get(p.chat); assert.ok(c); assert.ok(app.ev.some((e) => e.e === 'made' && e.id === c.id)); assert.match(c.items[0].x, /坏了/); await until(() => c.items.at(-1).k === 'end'); assert.equal(c.items.at(-1).plug, 2, '改好了等你换上')
  })
  test('现成的：装上、你没改过的跟着换、改过的不动、坏的不换', async (t) => {
    const root = mkdtempSync(join(tmpdir(), 'moyyi-shelf-')), sh = join(root, 'shelf'), d = join(root, 'plugins'); t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 })); mkdirSync(join(sh, 'one'), { recursive: true })
    const ship = (n, more = '') => writeFileSync(join(sh, 'one/index.mjs'), `export const about = '第${n}版'\nexport const after = () => {}\n${more}`); ship(1); writeFileSync(join(sh, 'one/page.html'), '<title>小本</title>')
    const open = () => { const P = new Plugs(d, sh); t.after(() => P.quit()); return P }, live = (P, p) => P.code(p, 'live.mjs').match(/第(.+)版/)[1]
    let P = open(); assert.deepEqual(P.goods().map(({ k, t, x }) => [k, t, x]), [['one', '小本', '第1版']]); let p = await P.take('one'); assert.ok(p.on); assert.deepEqual(P.goods(), []); assert.equal(await P.take('one'), undefined)
    ship(2); P = open(); await P.renew(); p = P.all[0]; assert.equal(live(P, p), '2'); assert.ok(p.on)
    ship(3, 'nope()\n'); P = open(); await P.renew(); p = P.all[0]; assert.equal(live(P, p), '2', '坏的不换'); assert.ok(p.on); assert.equal(p.st, 'ok'); assert.equal(P.view()[0].up, false)
    writeFileSync(P.at(p, 'draft/index.mjs'), "export const about = '第我的版'\nexport const after = () => {}\n"); await P.try(p); P.use(p); ship(4); P = open(); await P.renew(); assert.equal(live(P, P.all[0]), '我的')
    P.off(P.all[0]); P.remove(P.all[0]); assert.equal(P.goods().length, 1, '删了还能再装')
  })
})
