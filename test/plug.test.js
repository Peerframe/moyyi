import assert from 'node:assert/strict'
import { chmodSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { cx, it, plug, who } from './kit.js'

const KEEP = readFileSync(join(import.meta.dirname, '../core/plug-help.md'), 'utf8').split('```js').at(-1).split('```')[0] // 说明里的例子，就是要能用
const STILL = 'export const after = async () => {}\n' // 不会每分钟自己跑：跑成一次就会把错误清掉
const LOG = "import { appendFileSync } from 'node:fs'\nimport { join } from 'node:path'\nconst log = (m, k, a) => appendFileSync(join(m.dir, 'log'), JSON.stringify({ k, ...a }) + '\\n')\nexport const before = async (s, m) => log(m, 'before', s)\nexport const after = async (t, m) => log(m, 'after', t)\nexport const minute = async (i, m) => log(m, 'minute', i)\n"
const logged = (app, p) => !existsSync(app.plugs.at(p, 'data/log')) ? [] : readFileSync(app.plugs.at(p, 'data/log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
const walk = (d) => existsSync(d) ? readdirSync(d, { recursive: true }).map(String) : []

test.describe('插件', { concurrency: 4 }, () => {
  for (const [n, to] of [['Claude Code', 'claude'], ['Codex', 'codex']]) {
    it(`${n}：改文件前先留一份，留的是原来的`, async ({ app, ws, talk, done, last }) => {
      const p = await plug(app, '改文件前，先留一份原来的', KEEP); assert.equal(p.st, 'ok', p.why); writeFileSync(join(ws, 'nav.css'), '原来的样子\n'); const c = await done(await talk('换掉：nav.css=新的样子', { to })); assert.equal(last(c).err, undefined)
      assert.equal(readFileSync(join(ws, 'nav.css'), 'utf8'), '新的样子\n'); const d = app.plugs.at(p, 'data'), f = walk(d).find((x) => x.endsWith('nav.css')); assert.ok(f, '没有留'); assert.equal(readFileSync(join(d, f), 'utf8'), '原来的样子\n'); assert.equal(p.bad, undefined)
    })
    for (const perm of ['work', 'free']) it(`${n}：插件说不行就不做，${perm === 'free' ? '完全放手也一样' : '理由看得到'}`, async ({ app, ws, talk, done, last }) => {
      await plug(app, '不许动 hero.css', "export const before = async (s) => s.files.some((f) => f.endsWith('hero.css')) ? 'hero.css 不能动' : undefined"); const c = await done(await talk('帮我修好', { to, perm })), s = last(c).parts.find((x) => x.said === 3)
      assert.ok(!existsSync(join(ws, 'hero.css'))); assert.equal(s?.by, '不许动 hero.css'); assert.equal(s.out, 'hero.css 不能动')
    })
    it(`${n}：放手时插件照样先听到，命令也不多问你`, async ({ app, ws, talk, done, last }) => { const p = await plug(app, '记下来', LOG), c = await done(await talk('删掉 old', { to, perm: 'free' })); assert.equal(last(c).err, undefined); assert.ok(!existsSync(join(ws, 'old'))); assert.deepEqual(logged(app, p).filter((x) => x.k === 'before').map((x) => [x.agent, x.kind, x.command, x.ws]), [[to, 'run', 'rm -rf ./old', ws]]) })
    it(`${n}：开着插件，该你点头的照样先问`, async ({ app, ws, talk, done, ask }) => { await plug(app, '记下来', LOG); const c = await talk('删掉 old', { to }), a = await ask(c); assert.equal(a.t, '请求删除文件'); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c); assert.ok(existsSync(join(ws, 'old'))) })
  }
  it('仅可查看时，插件不用听', async ({ app, talk, done, until }) => { const p = await plug(app, '记下来', LOG); await done(await talk('能改吗', { perm: 'view' })); await until(() => logged(app, p).length); assert.ok(!logged(app, p).some((x) => x.k === 'before')) })
  it('插件没跑成：先问你；你说做就接着做，这一轮不再问', async ({ app, ws, talk, done, ask }) => {
    const p = await plug(app, '会坏的', "export const before = async (s, m) => { if (!s.ws.includes('moyyi-plug-')) throw new Error('盘满了') }"); assert.equal(p.st, 'ok', p.why); const c = await talk('帮我修好'), a = await ask(c); assert.match(a.t, /会坏的.*运行出错/); assert.match(a.code, /盘满了/); assert.equal(p.bad.x.slice(0, 3), '盘满了')
    await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true }); await done(c); assert.ok(existsSync(join(ws, 'hero.css'))); assert.equal(app.ev.filter((m) => m.e === 'call').length, 2)
  })
  it('插件没跑成：你说不做，就不做', async ({ app, ws, talk, done, ask, until }) => { await plug(app, '会坏的', "export const before = async (s, m) => { if (!s.ws.includes('moyyi-plug-')) process.exit(3) }"); const c = await talk('帮我修好'); for (let i = 0; i < 2; i++) { const a = await ask(c); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await until(() => !c.items.at(-1).asks?.includes(a)) } await done(c); assert.ok(!existsSync(join(ws, 'hero.css'))) })
  it('做完一轮告诉插件：改了什么、接着轮到谁', async ({ app, ws, talk, done, until }) => {
    const p = await plug(app, '记下来', LOG), c = await done(await talk('帮我修好')); await until(() => logged(app, p).some((x) => x.k === 'after')); const t = logged(app, p).find((x) => x.k === 'after'); assert.equal(t.how, 'done'); assert.deepEqual(t.files.map((f) => f.path), [join(ws, 'hero.css')]); assert.match(t.said, /首屏空白修好了/); assert.equal(t.chat, c.t)
  })
  it('每分钟叫一次，知道谁在等你、等了多久；能提醒', async ({ app, talk, done, ask, until }) => {
    const p = await plug(app, '等我超过 10 分钟，就提醒我', "export const minute = async (i, m) => { const l = i.waiting.filter((w) => w.minutes >= 10 && !m.state[w.chat]); for (const w of l) { m.state[w.chat] = 1; m.notify(`“${w.chat}”等你 ${w.minutes} 分钟了`) } }"); assert.equal(p.st, 'ok', p.why)
    const c = await talk('删掉 old'), t = (await ask(c), app.since.get(c.id)), tips = () => app.ev.filter((m) => m.e === 'tip'); app.minute(t + 5 * 6e4); app.minute(t + 12 * 6e4); await until(() => tips().length); app.minute(t + 13 * 6e4); await new Promise((r) => setTimeout(r, 300)); assert.deepEqual(tips().map((m) => [m.t, m.x]), [['等我超过 10 分钟，就提醒我', '“删掉 old”等你 12 分钟了']])
  })
})
test.describe('加插件', { concurrency: 4 }, () => {
  const mine = (app) => app.plugs.all.at(-1)
  it('说一句就写好、试过，你点头才打开', async ({ app, model, until, done }) => {
    await app.do({ c: 'plug', do: 'make', t: '改文件前，记一次数。' }); const p = mine(app), c = app.chats.get(p.chat); assert.equal(p.t, '改文件前，记一次数'); assert.equal(p.st, 'make'); await until(() => c.items.at(-1).k === 'end'); assert.equal(p.st, 'ok'); assert.ok(!p.on); assert.equal(app.plugs.live('before').length, 0)
    assert.match(model.seen[0].said, /说明\.md/); assert.ok(existsSync(join(c.ws, '说明.md'))); await app.do({ c: 'fine', id: c.id }); assert.equal(p.on, true); assert.equal(app.plugs.live('before').length, 1); assert.equal(app.brief(c).wait, false)
  })
  it('写坏了：试一下就知道，让它自己改', async ({ app, model, until }) => { await app.do({ c: 'plug', do: 'make', t: '先写坏' }); const p = mine(app), c = app.chats.get(p.chat); await until(() => c.items.at(-1).k === 'end'); assert.deepEqual(who(c), ['me', 'claude', 'no', 'claude', 'end']); assert.match(c.items[2].x, /修改文件前出错：nope is not defined（第 1 行）/); assert.match(model.seen.at(-1).said, /没有通过/); assert.equal(p.st, 'ok') })
  it('怎么改都不行：停下来告诉你，也打不开', async ({ app, until, last }) => { await app.do({ c: 'plug', do: 'make', t: '改不好' }); const p = mine(app), c = app.chats.get(p.chat); await until(() => last(c)?.err); assert.equal(last(c).err.kind, 'plug'); assert.equal(who(c).filter((k) => k === 'claude').length, 3); assert.equal(p.st, 'bad'); await app.do({ c: 'plug', do: 'on', p: p.id }); assert.ok(!p.on) })
  it('开着的时候改：没点头之前，用的还是旧的', async ({ app, until }) => {
    await app.do({ c: 'plug', do: 'make', t: '记一次数' }); const p = mine(app), c = app.chats.get(p.chat); await until(() => c.items.at(-1).k === 'end'); await app.do({ c: 'plug', do: 'on', p: p.id }); assert.equal(c.items.at(-1).ok, 1); const old = app.plugs.code(p, 'live.mjs')
    writeFileSync(app.plugs.at(p, 'draft/index.mjs'), old + '// 新的\n'); assert.equal(app.plugs.code(p, 'live.mjs'), old); await app.plugs.try(p); assert.equal(app.plugs.code(p, 'live.mjs'), old); app.plugs.use(p); assert.match(app.plugs.code(p, 'live.mjs'), /新的/)
  })
  it('试的时候磁盘满了：照实说，不怪插件；好了再试一次就行', async ({ app, until, last }) => {
    const P = app.plugs; P.try = async () => { throw Object.assign(new Error('x'), { code: 'ENOSPC' }) }; await app.do({ c: 'plug', do: 'make', t: '记一次数' }); const p = mine(app), c = app.chats.get(p.chat); await until(() => last(c)?.err)
    assert.deepEqual([last(c).err.kind, last(c).err.more, p.st, who(c).length], ['other', '磁盘空间不足', 'cut', 2]); delete P.try; await app.do({ c: 'again', id: c.id }); await until(() => c.items.at(-1).k === 'end'); assert.equal(p.st, 'ok')
  })
  it('存不进去：说一声，过几秒自己补上', async ({ app, until }) => {
    const p = await plug(app, '记下来', STILL), d = app.plugs.at(p), l = () => app.ev.filter((m) => m.e === 'disk').map((m) => m.why); chmodSync(d, 0o500); app.plugs.hurt(p, '坏了一下'); assert.deepEqual(l(), ['没有写入的权限']); chmodSync(d, 0o700); await until(() => l().at(-1) === ''); assert.equal(JSON.parse(readFileSync(join(d, 'about.json'), 'utf8')).bad.x, '坏了一下')
    const q = await plug(app, '要删的', STILL), e = app.plugs.at(q); chmodSync(e, 0o500); app.plugs.hurt(q, 'x'); chmodSync(e, 0o700); app.plugs.remove(q); await until(() => l().at(-1) === ''); assert.ok(!existsSync(e), '删掉了就不再补存')
  })
  it('它的文件夹打不开：算它没跑成，不连累对话', async ({ app, talk, done, until }) => { const p = await plug(app, '记下来', LOG); writeFileSync(app.plugs.at(p, 'data'), ''); const c = await done(await talk('你好')); await until(() => p.bad); assert.equal(c.items.length, 2) })
  it('没试过的，换不上去', async ({ app }) => { const p = await plug(app, 'x', 'export const before = async () => {}'), old = app.plugs.code(p, 'live.mjs'); writeFileSync(app.plugs.at(p, 'draft/index.mjs'), 'export const before = async () => { throw 1 }'); app.plugs.use(p); assert.equal(app.plugs.code(p, 'live.mjs'), old) })
  it('关掉就不再听；重开 Moyyi 还是原来的样子', async ({ app, open, talk, done }) => { const p = await plug(app, '记下来', LOG); app.plugs.off(p); await done(await talk('帮我修好')); assert.ok(!existsSync(app.plugs.at(p, 'data/log'))); app.plugs.use(p); app.quit(); const b = open(); assert.deepEqual(b.plugs.view().map((x) => [x.t, x.on, x.st]), [['记下来', true, 'ok']]); assert.equal(b.plugs.live('after').length, 1) })
  it('删掉：连它存的东西一起挪走，由窗口放进废纸篓', async ({ app, root, until }) => { await app.do({ c: 'plug', do: 'make', t: '记一次数' }); const p = mine(app), c = app.chats.get(p.chat); await until(() => c.items.at(-1).k === 'end'); await app.do({ c: 'del', id: c.id }); const m = app.ev.find((x) => x.e === 'trash'); assert.ok(existsSync(join(m.path, 'draft/index.mjs'))); assert.ok(m.path.startsWith(join(root, 'data/removed'))); assert.equal(app.plugs.all.length, 0) })
  it('写插件的人能换：选 Codex 就由 Codex 写', async ({ app, until }) => { await app.do({ c: 'plug', do: 'make', t: '记一次数', to: 'codex' }); const c = app.chats.get(mine(app).chat); await until(() => c.items.at(-1).k === 'end'); assert.deepEqual(who(c), ['me', 'codex', 'end']) })
})
