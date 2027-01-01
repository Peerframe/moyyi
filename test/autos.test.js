// 自动化任务：到时间自己运行，结果、审批、撤销都和平常的对话一样
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { it, plug } from './kit.js'
import { first } from '../core/auto.js'
import '../ui/when.js'

const DAY = { k: 'day', d: [1, 2, 3, 4, 5, 6, 7], h: '09:00' }, { nextAt, readWhen, taskOf, titleOf } = globalThis.When
const add = async (app, ws, x, o = {}) => { await app.do({ c: 'auto', do: 'new', x: { x, w: DAY, ws, a: 'claude', perm: 'work', mod: {}, ...o } }); return app.autos.l[0] }
const go = (app, x, d, o = {}) => app.do({ c: 'auto', do: d, id: x.id, ...o }), now = (app, x) => app.autos.one(x).runs[0]

test('从话里认出时间，中文和英文都行', () => {
  const at = (x) => { const r = readWhen(x); return r && [r.w.k, r.w.d?.join('') ?? r.w.n, r.w.h, taskOf(x, r.l)] }
  assert.deepEqual(at('每天早上 9 点，汇总昨天的改动'), ['day', '1234567', '09:00', '汇总昨天的改动']); assert.deepEqual(at('每周一三五上午十点检查'), ['day', '135', '10:00', '检查']); assert.deepEqual(at('每周五下午 4 点写说明'), ['day', '5', '16:00', '写说明'])
  assert.deepEqual(at('每月 1 号备份'), ['month', 1, '09:00', '备份']); assert.deepEqual(at('每 2 小时看一次'), ['gap', 2, undefined, '看一次']); assert.equal(at('帮我改首页'), null)
  assert.deepEqual(at('every Monday and Friday at 10:30 check links'), ['day', '15', '10:30', 'check links']); assert.deepEqual(at('weekdays at 9 am, review'), ['day', '12345', '09:00', 'review']); assert.deepEqual(at('every month on the 1st at 8 pm, back up'), ['month', 1, '20:00', 'back up']); assert.deepEqual(at('hourly ping'), ['gap', 1, undefined, 'ping']); assert.equal(at('fix the home page'), null)
  assert.equal(titleOf('汇总昨天的改动，发给我'), '汇总昨天的改动'); assert.equal(first('```\n\n## **结果**：见 [这里](https://a.b)\n- 一'), '结果：见 这里')
})
test('下一次是什么时候', () => {
  const d = (s) => new Date(s).getTime(), t = d('2027-02-01T10:20'); assert.equal(nextAt(DAY, t), d('2027-02-02T09:00')); assert.equal(nextAt({ k: 'day', d: [1], h: '11:00' }, t), d('2027-02-01T11:00')); assert.equal(nextAt({ k: 'day', d: [7], h: '09:00' }, t), d('2027-02-07T09:00'))
  assert.equal(nextAt({ k: 'month', n: 31, h: '09:00' }, t), d('2027-02-28T09:00'), '没有 31 号的月份算最后一天'); assert.equal(nextAt({ k: 'gap', n: 2 }, t), d('2027-02-01T12:00'))
})

test.describe('自动化任务', { concurrency: 4 }, () => {
  it('到时间就运行；改了什么看得到，能撤销、恢复，能接着聊', async ({ app, ws, until, model }) => {
    const x = await add(app, ws, '修好首屏空白'); assert.ok(x.next > Date.now()); assert.equal(x.t, '修好首屏空白'); assert.equal(app.ev.findLast((m) => m.e === 'autos').made, x.id)
    app.tick(x.next - 1000); assert.equal(x.runs.length, 0); app.tick(x.next); assert.equal(now(app, x).st, 'run'); assert.ok(x.next > Date.now()); await until(() => x.runs[0].st !== 'run')
    const r = now(app, x), c = app.chats.get(r.c); assert.equal(r.st, 'ok'); assert.equal(r.say, '首屏空白修好了。'); assert.equal(x.nu, 1); assert.equal(r.f[0].p, 'hero.css'); assert.equal(r.f[0].h, undefined, '哪几行点开才送'); assert.ok(r.undo); assert.match(model.seen[0].said, /<automation>/)
    app.all(); assert.ok(!app.ev.findLast((m) => m.e === 'all').chats.some((k) => k.id === c.id), '不出现在左侧'); await app.do({ c: 'find', q: '首屏' }); assert.equal(app.ev.findLast((m) => m.e === 'found').list.length, 0)
    assert.match(app.ev.findLast((m) => m.e === 'call').x, /^已完成，修改 1 个文件$/); await go(app, x, 'see', { r: r.id }); assert.ok(app.ev.findLast((m) => m.e === 'ran').f[0].h.some(([m, t]) => m === '+' && /min-height/.test(t)))
    await go(app, x, 'undo'); assert.ok(!existsSync(join(ws, 'hero.css'))); assert.ok(now(app, x).off && now(app, x).redo); await go(app, x, 'redo'); assert.ok(existsSync(join(ws, 'hero.css'))); assert.ok(now(app, x).undo)
    await go(app, x, 'seen'); assert.equal(x.nu, 0); await go(app, x, 'talk', { r: r.id }); assert.equal(app.brief(c).auto, undefined); assert.equal(app.ev.at(-1).e, 'go')
    await app.do({ c: 'send', id: c.id, text: '刚才改了什么' }); await until(() => !app.runs.has(c.id)); assert.equal(x.runs.length, 1); assert.equal(x.runs[0].say, '首屏空白修好了。', '接着聊的不改这一次的结果')
  })
  it('没改文件的写回复的第一句，下一次带上这一次的结果', async ({ app, ws, until, model }) => {
    const x = await add(app, ws, '看一眼'); await go(app, x, 'run'); await until(() => x.runs[0].st !== 'run'); assert.equal(x.runs[0].st, 'none'); assert.ok(x.runs[0].say); const said = x.runs[0].say
    await go(app, x, 'run'); await until(() => x.runs.length === 2 && x.runs[0].st !== 'run'); assert.ok(model.seen.at(-1).said.includes(`结果：${said}`))
  })
  it('上一次的改动被撤销了，下一次知道是你撤销的；恢复了的不说', async ({ app, ws, until, model }) => {
    const x = await add(app, ws, '修好首屏空白'), css = join(ws, 'hero.css'), run = async (n) => { await go(app, x, 'run'); await until(() => x.runs.length === n && x.runs[0].st !== 'run'); return model.seen.findLast((m) => /<automation>/.test(m.said)).said }
    assert.doesNotMatch(await run(1), /撤销/); await go(app, x, 'undo'); assert.ok(!existsSync(css))
    assert.match(await run(2), /结果：首屏空白修好了。\n那次的改动后来被用户在 Moyyi 里撤销了/); assert.ok(existsSync(css), '照样按任务内容做')
    await go(app, x, 'undo'); await go(app, x, 'redo'); assert.ok(existsSync(css)); assert.doesNotMatch(await run(3), /撤销/)
  })
  it('要批准的停下来等你，认的是看到的那一步', async ({ app, ws, until }) => {
    const x = await add(app, ws, '删掉 old'); await go(app, x, 'run'); await until(() => now(app, x).st === 'ask'); const r = now(app, x); assert.equal(r.code, 'rm -rf ./old'); assert.ok(app.brief(app.chats.get(r.c)).wait); assert.ok(r.risk)
    await go(app, x, 'yes', { ask: '别的' }); assert.equal(now(app, x).st, 'ask'); await go(app, x, 'no', { ask: r.ask }); await until(() => x.runs[0].st !== 'run'); assert.ok(existsSync(join(ws, 'old')))
    await go(app, x, 'run'); await until(() => now(app, x).st === 'ask'); await go(app, x, 'yes', { ask: now(app, x).ask }); await until(() => x.runs[0].st !== 'run'); assert.ok(!existsSync(join(ws, 'old')))
  })
  it('暂停的不运行；还没结束的不重叠；能停下', async ({ app, ws, until }) => {
    const x = await add(app, ws, '慢慢来'); await go(app, x, 'on', { on: false }); app.tick(x.next + 1); assert.equal(x.runs.length, 0); await go(app, x, 'on', { on: true }); app.tick(x.next); await until(() => now(app, x).steps?.some((p) => p.kind === 'run'))
    const was = x.next; app.tick(was); assert.equal(x.runs.length, 1); assert.ok(x.next > was); await go(app, x, 'stop'); await until(() => x.runs[0]?.st !== 'run'); assert.equal(x.runs[0].say, '已停止'); assert.equal(x.nu, 0)
  })
  it('关着时错过的记一条；运行到一半关掉的说清楚', async ({ app, ws, open, until }) => {
    const x = await add(app, ws, '慢慢来'), y = await add(app, ws, '看一眼'); await go(app, x, 'run'); await until(() => now(app, x).steps?.length); y.next = Date.now() - 3 * 864e5; app.autos.save(); app.quit()
    const b = open(), x2 = b.autos.get(x.id), y2 = b.autos.get(y.id); assert.equal(x2.runs[0].st, 'bad'); assert.equal(x2.runs[0].say, '运行被中断'); assert.equal(y2.runs.length, 1); assert.equal(y2.runs[0].st, 'miss'); assert.ok(Date.now() - y2.runs[0].at < 864e5, '只记最近的一次'); assert.ok(y2.next > Date.now())
  })
  it('额度用完：写明原因；设置成等恢复的，到点自己接着做', async ({ app, ws, until, model }) => {
    const x = await add(app, ws, '没额度也要做'); await go(app, x, 'run'); await until(() => x.runs[0].st !== 'run'); assert.equal(x.runs[0].st, 'bad'); assert.match(x.runs[0].say, /额度/); assert.ok(!app.brief(app.chats.get(x.runs[0].c)).wait, '不一直占着角标')
    await app.do({ c: 'set', limit: 'later' }); model.state.down = 'limit'; const y = await add(app, ws, '修好首屏'); await go(app, y, 'run'); await until(() => now(app, y).later); model.state.down = ''; app.tick((now(app, y).later + 61) * 1000); await until(() => y.runs[0].st !== 'run'); assert.equal(y.runs[0].st, 'ok')
  })
  it('删掉的能恢复；没恢复的，下次打开时连对话一起删', async ({ app, ws, open, until }) => {
    const x = await add(app, ws, '看一眼'), y = await add(app, ws, '再看一眼'); await go(app, x, 'run'); await until(() => x.runs[0].st !== 'run'); const c = x.runs[0].c
    await go(app, x, 'del'); assert.deepEqual(app.autos.l.map((k) => k.id), [y.id]); await go(app, x, 'keep'); assert.deepEqual(app.autos.l.map((k) => k.id), [y.id, x.id]); assert.ok(app.chats.has(c)); await go(app, x, 'del'); app.quit(); const b = open(); assert.ok(!b.chats.has(c)); assert.equal(b.autos.l.length, 1)
  })
  it('不收按量计费的、完全权限的和写错的时间；改了时间就重新算', async ({ app, ws }) => {
    for (const o of [{ a: 'harness' }, { w: { k: 'day', d: [], h: '09:00' } }, { w: { k: 'day', d: [1], h: '25:00' } }, { w: { k: 'gap', n: 0 } }, { ws: 'x' }, { x: ' ' }]) await app.do({ c: 'auto', do: 'new', x: { x: '看', w: DAY, ws, a: 'claude', ...o } }); assert.equal(app.autos.l.length, 0)
    const x = await add(app, ws, '看', { perm: 'free', mod: { claude: { m: 'opus', e: 'low' }, harness: { m: 'x' } } }); assert.equal(x.perm, 'work'); assert.deepEqual(x.mod, { claude: { m: 'opus', e: 'low' } }); const was = x.next
    await go(app, x, 'set', { x: { w: { k: 'gap', n: 1 } } }); assert.notEqual(x.next, was); await go(app, x, 'set', { x: { x: '', t: '新名字' } }); assert.equal(x.x, '看'); const to = join(ws, 'old'); await app.do({ c: 'ws', path: ws, to }); assert.equal(x.ws, to)
  })
  it('只留最近 50 次，更早的连对话一起删', async ({ app, ws, until }) => {
    const x = await add(app, ws, '看一眼'); await go(app, x, 'run'); await until(() => x.runs[0].st !== 'run'); const c = x.runs[0].c; for (let i = 0; i < 49; i++) x.runs.unshift({ id: 'r' + i, at: 1, st: 'miss' }); await go(app, x, 'run'); assert.equal(x.runs.length, 50); assert.ok(!app.chats.has(c)); await until(() => x.runs[0].st !== 'run')
  })
  it('“每日思路”：一天问一次，只看不改，认不出时间的不要', async ({ app, ws, talk, done, until, model }) => {
    const code = readFileSync(new URL('../plugins/ideas/index.mjs', import.meta.url), 'utf8'), p = await plug(app, '每日思路', code); assert.equal(p.st, 'ok', p.why); assert.deepEqual(p.hooks, ['ideas']); await app.look()
    await app.autos.think(); assert.equal(model.seen.length, 0, '没说过几句就不问'); app.autos.idea = {}; const c = await done(await talk('你好')); for (const t of ['一', '二', '三', '四']) { await talk(t, { id: c.id }); await done(c) }
    const n = model.seen.length; await app.autos.think(); await until(() => app.autos.idea.l); assert.deepEqual(app.autos.idea.l, [['汇总改动', '每周五下午 4 点', '汇总这周的改动', '最近三个周五都做过']]); assert.deepEqual(app.ev.findLast((m) => m.e === 'ideas').l, app.autos.idea.l)
    assert.equal(app.chats.size, 1, '问过的那段不留'); await app.autos.think(); assert.equal(model.seen.length, n + 1); assert.ok(!app.ev.some((m) => m.e === 'call' && m.t === '每日思路'))
  })
})
