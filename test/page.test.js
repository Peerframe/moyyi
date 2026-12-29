import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { flaw } from '../core/plug.js'
import { it, plug } from './kit.js'

const HELP = readFileSync(join(import.meta.dirname, '../core/plug-help.md'), 'utf8'), EX = [HELP.split('```js').at(-2).split('```')[0], HELP.split('```html').at(-1).split('```')[0]] // 说明里带页面的例子，就是要能用
const ASK = "export const before = async (s) => /push|rm/.test(s.command ?? '') ? { ask: '要推上去了，可以吗？' } : undefined"

test.describe('插件自己的一页', { concurrency: 4 }, () => {
  it('说明里的例子能用：做完一轮，页面要得到，也知道该重新要', async ({ app, talk, done, until }) => {
    const p = await plug(app, '改过的文件', EX[0], true, EX[1]); assert.equal(p.st, 'ok', p.why); const v = app.plugs.view()[0]; assert.deepEqual([v.pg, v.hooks, v.live, v.up], ['改过的文件', ['after', 'page'], true, false]); assert.match(v.x, /记录修改过的文件/)
    await app.do({ c: 'page', p: p.id }); assert.equal(app.ev.at(-1).html, EX[1]); const c = await done(await talk('帮我修好')); await until(() => app.ev.some((m) => m.e === 'did' && m.p === p.id)); await app.do({ c: 'page', p: p.id, n: 7, ask: 'list' }); const r = app.ev.findLast((m) => m.e === 'said'); assert.equal(r.n, 7); assert.equal(r.v[0].chat, c.t); assert.match(r.v[0].files[0], /hero\.css$/)
  })
  it('只有一页也行；关着就不给；出错由那一页自己说', async ({ app }) => {
    const p = await plug(app, '空的', 'export const page = async (a) => { if (a.x) throw new Error("没有这个") ; return 1 }', false, '<title>空&amp;的</title>'); assert.equal(p.st, 'ok', p.why); const n = app.ev.length; await app.do({ c: 'page', p: p.id }); assert.equal(app.ev.length, n); app.plugs.use(p); assert.equal(p.pg, '空&的')
    await app.do({ c: 'page', p: p.id, n: 1, ask: { x: 1 } }); assert.match(app.ev.at(-1).bad, /没有这个/); assert.equal(p.bad, undefined)
  })
  it('页面写得不对，试一下就知道', async ({ app }) => {
    const bad = async (code, page, re) => { const p = await plug(app, 'x', code, false, page); assert.equal(p.st, 'bad'); assert.match(p.why, re) }, B = 'export const before = async () => {}'
    await bad(B, '<script>let a = </script>', /脚本写错了/); await bad(B, '<script src="https://a.com/x.js"></script>', /引用了外部资源 https:\/\/a\.com/); await bad(B, '<style>@import url(//a.com/x.css)</style>', /外部资源/); await bad('export const page = async () => {}', undefined, /没有写 page\.html/); await bad('export const page = async () => { nope() }', '<p>', /页面请求数据时出错：nope/); await bad('export const x = 1', undefined, /一个都没有导出/); await bad(B + '\nexport const icon = "<b>"', '<p>', /icon/)
    assert.equal(flaw('<a href="https://a.com">去</a><script type="module">await 1; const x = 2</script><script type="application/json">{</script><svg xmlns="http://www.w3.org/2000/svg"><path d="M1 1"/></svg>'), undefined)
  })
  it('改了页面：没换上之前用旧的，换上以后是新的一版；拿掉页面就没有了', async ({ app }) => {
    const p = await plug(app, 'x', EX[0], true, EX[1]), v = p.v, f = app.plugs.at(p, 'draft/page.html'); writeFileSync(f, '<title>新的</title>'); assert.ok(app.plugs.fresh(p)); await app.plugs.try(p); assert.deepEqual([app.plugs.view()[0].up, app.plugs.view()[0].pg], [true, '改过的文件']); app.plugs.use(p); assert.deepEqual([p.pg, p.v > v, app.plugs.view()[0].up], ['新的', true, false])
    const { rmSync } = await import('node:fs'); rmSync(f); writeFileSync(app.plugs.at(p, 'draft/index.mjs'), 'export const before = async () => {}'); await app.plugs.try(p); app.plugs.use(p); assert.equal(p.pg, undefined); assert.ok(!existsSync(app.plugs.at(p, 'live.html')))
  })
  it('左侧放几行：最多 8 行，重开还在，空着就拿掉', async ({ app, open }) => {
    const p = await plug(app, 'x', "export const page = async (a, m) => { m.side(a.off ? null : { t: '置顶', l: Array.from({ length: 12 }, (_, i) => ({ id: i, t: i ? '第' + i : '' })) }) }", true, '<title>应用</title>'); await app.do({ c: 'page', p: p.id, n: 1, ask: {} }); assert.equal(p.side.t, '置顶'); assert.deepEqual(p.side.l.map((r) => r.id), ['1', '2', '3', '4', '5', '6', '7']); assert.equal(open().plugs.view()[0].side.l.length, 7); await app.do({ c: 'page', p: p.id, n: 2, ask: { off: 1 } }); assert.equal(p.side, undefined)
  })
  it('页面在等的时候，不挡 Agent 要做的那一步', async ({ app, talk, done, last }) => { const p = await plug(app, 'x', "export const page = async (a) => { if (a.slow) await new Promise((f) => setTimeout(f, 6000)); return 1 }\nexport const before = async () => {}", true, '<p>'), t = Date.now(), r = app.do({ c: 'page', p: p.id, n: 1, ask: { slow: 1 } }); const g = await app.plugs.call(p, 'before', { files: [] }); assert.ok(!g.bad && Date.now() - t < 5000); await r; assert.equal(app.ev.findLast((m) => m.e === 'said').v, 1) })
  it('说一句就写出带页面的插件；存了多少看得到；删掉连对话一起', async ({ app, until }) => {
    await app.do({ c: 'plug', do: 'make', t: '改了几个，给我一页' }); const p = app.plugs.all[0], c = app.chats.get(p.chat); assert.ok(app.ev.some((m) => m.e === 'plug' && m.p === p.id)); await until(() => c.items.at(-1).k === 'end' || c.items.at(-1).err); assert.equal(p.st, 'ok', p.why); await app.do({ c: 'fine', id: c.id }); assert.equal(p.pg, '改了几个'); await app.do({ c: 'plug', do: 'see', p: p.id }); assert.deepEqual([app.ev.at(-1).n, app.ev.at(-1).s], [0, 0]); await app.plugs.call(p, 'after', { files: [1, 2] }); writeFileSync(app.plugs.at(p, 'data/a.txt'), '12345'); await app.do({ c: 'plug', do: 'see', p: p.id }); assert.deepEqual([app.ev.at(-1).n, app.ev.at(-1).b, app.ev.at(-1).s], [1, 5, 1])
    await app.do({ c: 'plug', do: 'del', p: p.id }); assert.deepEqual([app.chats.has(c.id), app.plugs.all.length], [false, 0]); assert.ok(app.ev.some((m) => m.e === 'trash'))
  })
})
test.describe('插件先问你', { concurrency: 4 }, () => {
  for (const to of ['claude', 'codex']) {
    for (const perm of ['work', 'free']) it(`${to}，${perm}：点头才做，只问一次`, async ({ app, ws, talk, done, ask, last }) => {
      await plug(app, '推之前问我', ASK); const c = await talk('删掉 old', { to, perm }), a = await ask(c); assert.match(a.t, /推之前问我.*请求确认/); assert.deepEqual([a.note, a.may], ['要推上去了，可以吗？', undefined]); assert.ok(existsSync(join(ws, 'old'))); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true }); await done(c); assert.ok(!existsSync(join(ws, 'old'))); assert.equal(app.ev.filter((m) => m.e === 'call').length, 2, '问一次，做完说一次'); assert.equal(last(c).err, undefined)
    })
    it(`${to}：不同意就不做`, async ({ app, ws, talk, done, ask, last }) => { await plug(app, '推之前问我', ASK); const c = await talk('删掉 old', { to, perm: 'free' }), a = await ask(c); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c); assert.ok(existsSync(join(ws, 'old'))); assert.equal(last(c).parts.find((p) => p.said === 3)?.out, '已拒绝') })
  }
})
