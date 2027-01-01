import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { it, team, who } from './kit.js'

test.describe('交接', { concurrency: 4 }, () => {
  it('改、检查、改、复查，都好了才叫你', async ({ app, ws, model, talk, done }) => {
    const c = await done(await talk('接力，Claude Code 改，改完给 Codex 检查', team)); assert.deepEqual(who(c), ['me', 'claude', 'ho', 'codex', 'ho', 'claude', 'ho', 'codex']); assert.ok(existsSync(join(ws, 'nav.css'))); assert.ok(!JSON.stringify(c.items).includes('>>>')); assert.equal(app.ev.filter((m) => m.e === 'call').length, 1)
    const h = c.items.filter((z) => z.k === 'ho'), sent = model.seen.filter((x) => x.who === 'codex')[0].said; assert.equal(h[0].x, '你的原话、Claude Code 的回复、改动'); assert.deepEqual(h[0].l.at(-1), ['交接任务', '检查 hero.css，有问题列出来'])
    // 条上写的每一样，都真的在送过去的话里
    for (const [k, v] of h[0].l) if (k) assert.ok(sent.includes(v), k); assert.ok(sent.includes('+  min-height: 100svh;')); assert.ok(!h[1].l.some(([k]) => k === '你的原话'), '它看过的不再带')
    // 做完就结束，下一句只交给最后回复的那个
    assert.equal(c.team, undefined); assert.equal(app.brief(c).to, 'codex'); await talk('再看看', { id: c.id }); await done(c); assert.deepEqual(who(c).slice(-2), ['me', 'codex'])
  })
  it('没点名就不接力，也不带规矩', async ({ model, talk, done }) => { const c = await done(await talk('接力')); assert.deepEqual(who(c), ['me', 'claude']); assert.ok(!model.seen[0].said.includes('<relay>')) })
  it('它忘了写交给谁，点了名的照样轮到', async ({ talk, done }) => { const c = await done(await talk('接力，忘了写', team)); assert.deepEqual(who(c).slice(0, 4), ['me', 'claude', 'ho', 'codex']) })
  it('它有话要问你，就不往下交', async ({ talk, done }) => { const c = await done(await talk('接力，先问我', team)); assert.deepEqual(who(c), ['me', 'claude']); assert.deepEqual(c.team, ['claude', 'codex'], '你答了以后还接着交') })
  it('来回太多次就停下来等你', async ({ app, talk, done, last }) => { const c = await done(await talk('接力，没完没了', team)); assert.equal(last(c).err.kind, 'many'); assert.equal(c.items.filter((z) => z.k === 'ho').length, 8); assert.equal(app.brief(c).wait, true) })
  it('接力时停下，就不再往下交', async ({ app, talk, done, until, last }) => { const c = await talk('接力，Claude Code 改', team); await until(() => last(c).a === 'codex'); await app.do({ c: 'stop', id: c.id }); await done(c); const n = c.items.length; await new Promise((r) => setTimeout(r, 400)); assert.equal(c.items.length, n); assert.match(last(c).cut, /已停止/) })
  it('接力时要点头的，照样先问', async ({ app, ws, talk, done, ask, last }) => { const c = await talk('删掉 old', { ...team, to: 'codex', team: ['codex', 'claude'] }), a = await ask(c); assert.equal(last(c).a, 'codex'); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c); assert.ok(existsSync(join(ws, 'old'))) })
  it('你直接换人：前面的话带过去，换回来只带新的', async ({ talk, done, last, said }) => {
    const c = await done(await talk('记住，暗号是海豚，')); await talk('刚才的暗号是什么', { id: c.id, to: 'codex' }); await done(c); assert.equal(said(last(c)), '暗号是海豚。'); assert.deepEqual(who(c), ['me', 'claude', 'me', 'ho', 'codex'])
    await talk('好了吗', { id: c.id, to: 'claude' }); await done(c); const h = c.items.filter((z) => z.k === 'ho').at(-1); assert.deepEqual(h.l, [['你的原话', '刚才的暗号是什么'], ['Codex 说', '暗号是海豚。']])
  })
  it('交过去时对方没登录：登好再试，带过去的一样不少', async ({ app, model, talk, done, last }) => {
    model.state.codex = 'login'; const c = await done(await talk('接力，Claude Code 改，改完给 Codex 检查', team)); assert.equal(last(c).a, 'codex'); assert.equal(last(c).err.kind, 'login'); const l = c.items.find((z) => z.k === 'ho').l; model.state.codex = ''
    await app.do({ c: 'again', id: c.id }); await done(c); assert.deepEqual(c.items.find((z) => z.k === 'ho').l, l); assert.deepEqual(who(c), ['me', 'claude', 'ho', 'codex', 'ho', 'claude', 'ho', 'codex'])
  })
  it('对方没装：说清楚，做好的都在', async ({ app, talk, done, last, ws }) => { app.bins = { ...app.bins, codex: undefined }; const c = await done(await talk('接力，Claude Code 改', team)); assert.equal(last(c).err.kind, 'none'); assert.match(last(c).err.x, /Codex/); assert.ok(existsSync(join(ws, 'hero.css'))) })
  it('做到一半点别人的名，做完就交给他', async ({ talk, done, until, last }) => { const c = await talk('帮我修好'); await until(() => last(c).parts.some((p) => p.kind)); await talk('做完让 Codex 检查', { id: c.id, to: 'claude', team: ['claude', 'codex'] }); await done(c); assert.ok(c.items.some((z) => z.k === 'ho' && z.b === 'codex')) })
  it('做完以后说“好”“可以”，照样送到，也看得到', async ({ model, talk, done, last, said }) => { const c = await done(await talk('帮我修好')); for (const x of ['好', '可以了']) { const n = model.seen.length; await talk(x, { id: c.id }); await done(c); assert.equal(model.seen.length, n + 1); assert.equal(c.items.at(-2).x, x); assert.equal(said(last(c)), `收到：${x}`) } })
  it('第一步存下来的对话还能接着说', async ({ app, open, root, talk, done, last, said }) => { const c = await done(await talk('记住，暗号是海豚，')); app.quit(); const f = join(root, 'data/chats', c.id + '.json'), o = JSON.parse(readFileSync(f)); o.sid = o.who.claude.sid; o.model = 'x'; for (const k of ['who', 'to', 'job', 'hops']) delete o[k]; writeFileSync(f, JSON.stringify(o)); const b = open(), d = b.chats.get(c.id); await talk('刚才的暗号是什么', { id: c.id, app: b }); await done(d, b); assert.equal(said(last(d)), '暗号是海豚。'); assert.deepEqual(who(d), ['me', 'claude', 'me', 'claude']) })
})
