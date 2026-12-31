// 技能：列出两家各自有的，点名就用
import assert from 'node:assert/strict'
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs'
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
  it('接着做的那个没有这个技能，就照要求直接做', async ({ app, root, ws, model, talk, done, last }) => {
    home(app, root, ws); const c = await done(await talk('改这段', { to: 'codex', skill: 'only-claude' })); assert.ok(!model.seen.at(-1).said.includes('only-claude')); assert.equal(last(c).parts.filter((p) => p.kind).length, 0)
  })
  it('只选技能、不写字也能发；乱写的名字不收', async ({ app, root, ws, model, talk, done }) => {
    home(app, root, ws); const c = await done(await talk('', { skill: 'publish' })); assert.ok(model.seen.at(-1).said.includes('LOCAL')); assert.equal(c.t, 'publish'); assert.equal(c.items[0].x, ''); const n = app.chats.size; await app.do({ c: 'send', ws, text: '', skill: '../x y' }); assert.equal(app.chats.size, n)
  })
  it('工作区自己的技能，在工作树里用工作树里的那一份', async ({ app, root, ws }) => {
    home(app, root, ws); await app.do({ c: 'skills' }); const c = { ws, tree: { dir: join(root, 'tree'), br: 'x', from: 'main' } }; mk(join(root, 'tree/.agents/skills/publish'), 'LOCAL'); assert.equal(app.skill(c, 'codex', 'publish').path, join(root, 'tree/.agents/skills/publish/SKILL.md')); assert.equal(app.skill({ ws }, 'codex', 'publish').path, app.sk.l.find((x) => x.n === 'publish').by.codex.path); assert.equal(app.skill({ ws }, 'codex', 'only-claude'), undefined)
  })
})
