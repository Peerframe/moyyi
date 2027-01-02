// 技能：列出两家各自有的，点名就用；只有一家有的，另一家也能用
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { it } from './kit.js'

const mk = (dir, body, x = '去掉空话') => { mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, 'SKILL.md'), x ? `---\nname: ${dir.split('/').at(-1)}\ndescription: ${x}\n---\n${body}\n` : body) }
/** 换一个空的个人文件夹，看不到你自己的技能 */
const home = (app, root, ws) => {
  app.env = { ...app.env, HOME: join(root, 'home') }; mkdirSync(join(root, 'home')); mk(join(root, 'cfg/skills/humanizer'), 'CLAUDE-BODY'); mk(join(root, 'codex/skills/humanizer'), 'CODEX-BODY'); mk(join(root, 'cfg/skills/only-claude'), 'x', '只有一家')
  mk(join(ws, '.claude/skills/publish'), 'LOCAL', '发布网站'); mk(join(ws, '.agents/skills/publish'), 'LOCAL', '发布网站'); mk(join(ws, '.agents/skills/broken'), '没有头\n', '')
}
test.describe('技能', { concurrency: 4 }, () => {
  it('两家的并在一起，分清所有工作区和只在这里的；读不了的说原因；不花额度', async ({ app, root, ws, model }) => {
    home(app, root, ws); await app.do({ c: 'skills' }); const l = app.sk.l, at = (n) => l.find((x) => x.n === n); assert.deepEqual(app.sk.lost, []); assert.deepEqual(l.map((x) => x.n), ['broken', 'humanizer', 'only-claude', 'publish'])
    assert.deepEqual(Object.keys(at('humanizer').by), ['claude', 'codex']); assert.equal(at('humanizer').two, 1); assert.equal(at('humanizer').ws, undefined); assert.equal(at('humanizer').x, '去掉空话'); assert.deepEqual(Object.keys(at('only-claude').by), ['claude'])
    assert.equal(at('publish').ws, ws); assert.equal(at('publish').two, undefined); assert.equal(realpathSync(at('publish').by.claude.path), join(ws, '.claude/skills/publish/SKILL.md')); assert.equal(at('broken').ws, ws); assert.equal(at('broken').by.codex.bad, 'SKILL.md 开头缺少名称和说明'); assert.equal(model.seen.length, 0)
    assert.equal(app.ev.filter((m) => m.e === 'skills').length, 2)
  })
  for (const [a, body] of [['claude', 'CLAUDE-BODY'], ['codex', 'CODEX-BODY']]) it(`${a}：点名用技能，内容真的带过去；下一句不再带`, async ({ app, root, ws, model, talk, done, last }) => {
    home(app, root, ws); const c = await done(await talk('改这段', { to: a, skill: 'humanizer' })), s = model.seen.at(-1); assert.ok(s.said.includes(body), s.said); assert.equal(c.items[0].skill, 'humanizer'); assert.equal(c.items[0].x, '改这段'); assert.deepEqual(last(c).parts.filter((p) => p.kind).map((p) => [p.kind, p.x]), [['skill', 'humanizer']]); assert.equal(c.items.filter((z) => z.k === 'ho').length, 0)
    await talk('下一句', { id: c.id, to: a }); await done(c); assert.ok(!model.seen.at(-1).said.includes(body)); assert.equal(last(c).parts.filter((p) => p.kind).length, 0)
  })
  it('只有一家有的，另一家也能用：点名能用，不点名它自己也看得到；两家自己的文件夹不多东西', async ({ app, root, ws, model, talk, done, last }) => {
    home(app, root, ws); mk(join(root, 'codex/skills/only-codex'), 'ONLY-CODEX', '只有另一家'); writeFileSync(join(root, 'cfg/skills/only-claude/SKILL.md'), '---\nname: only-claude\ndescription: 只有一家\n---\nONLY-CLAUDE\n'); await app.do({ c: 'skills' })
    for (const [to, n, body] of [['codex', 'only-claude', 'ONLY-CLAUDE'], ['claude', 'only-codex', 'ONLY-CODEX']]) {
      const c = await done(await talk('改这段', { to, skill: n })); assert.ok(model.seen.at(-1).said.includes(body), `${to} ${model.seen.at(-1).said}`); assert.deepEqual(last(c).parts.filter((p) => p.kind).map((p) => [p.kind, p.x]), [['skill', n]]); assert.equal(last(c).err, undefined)
    }
    assert.ok(!existsSync(join(root, 'codex/skills/only-claude'))); assert.ok(!existsSync(join(root, 'cfg/skills/only-codex'))); const d = app.borrow({ ws }, 'claude'); assert.ok(existsSync(join(d, 'skills/only-codex/SKILL.md'))); assert.equal(app.borrow({ ws }, 'claude'), d, '没变就用同一个'); assert.ok(!existsSync(join(d, 'skills/humanizer')), '自己有的不重复带')
  })
  it('停用的、读不了的、别的工作区的不借；名字带冒号的是插件里的，也不借', async ({ app, root, ws }) => {
    home(app, root, ws); await app.do({ c: 'skills' }); const other = join(root, 'other'), at = (n, o = {}) => ({ n, x: '', by: { codex: { path: join(ws, '.agents/skills/publish/SKILL.md'), ...o } }, ...(o.ws && { ws: o.ws }) }); app.sk = { l: [at('good'), at('off', { off: 1 }), at('bad', { bad: 'x' }), at('a:b'), at('far', { ws: other })] }
    const d = app.borrow({ ws }, 'claude'); assert.deepEqual(['good', 'off', 'bad', 'a:b', 'far'].map((n) => existsSync(join(d, 'skills', n))), [true, false, false, false, false]); assert.equal(app.borrow({ ws }, 'codex'), undefined)
  })
  it('技能写了什么：只读名单里的；Harness 点名时把内容直接给它', async ({ app, root, ws }) => {
    home(app, root, ws); await app.do({ c: 'skills' }); const read = async (p) => { await app.do({ c: 'skill', do: 'read', p }); return app.ev.findLast((x) => x.e === 'skill' && x.p === p).x }; assert.equal(await read(app.sk.l.find((x) => x.n === 'humanizer').by.claude.path), 'CLAUDE-BODY'); assert.equal(await read('/etc/hosts'), '')
    const k = app.skill({ ws }, 'harness', 'humanizer'); assert.match(k.text, /^文件夹：.*humanizer\n\nCLAUDE-BODY$/); assert.equal(app.skill({ ws }, 'harness', '没有的'), undefined)
  })
  it('关掉重开先用上次的名单', async ({ app, root, ws, open }) => { home(app, root, ws); await app.do({ c: 'skills' }); const n = app.sk.l.length; app.quit(); assert.equal(open().sk.l.length, n) })
  it('只选技能、不写字也能发；乱写的名字不收', async ({ app, root, ws, model, talk, done }) => {
    home(app, root, ws); const c = await done(await talk('', { skill: 'publish' })); assert.ok(model.seen.at(-1).said.includes('LOCAL')); assert.equal(c.t, 'publish'); assert.equal(c.items[0].x, ''); const n = app.chats.size; await app.do({ c: 'send', ws, text: '', skill: '../x y' }); assert.equal(app.chats.size, n)
  })
  it('工作区自己的技能，在工作树里用工作树里的那一份', async ({ app, root, ws }) => {
    home(app, root, ws); await app.do({ c: 'skills' }); const c = { ws, tree: { dir: join(root, 'tree'), br: 'x', from: 'main' } }; mk(join(root, 'tree/.agents/skills/publish'), 'LOCAL'); assert.equal(app.skill(c, 'codex', 'publish').path, join(root, 'tree/.agents/skills/publish/SKILL.md')); assert.equal(app.skill({ ws }, 'codex', 'publish').path, app.sk.l.find((x) => x.n === 'publish').by.codex.path); assert.equal(app.skill({ ws }, 'codex', 'only-claude').path, app.sk.l.find((x) => x.n === 'only-claude').by.claude.path); assert.equal(app.skill({ ws }, 'codex', '没有的'), undefined)
  })
})
