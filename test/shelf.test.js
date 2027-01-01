// 跟着 Moyyi 一起来的插件：每个都装得上，做的事跟说明写的一样
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { it } from './kit.js'
import { Plugs } from '../core/plug.js'
import '../ui/words.js'

const SHELF = join(import.meta.dirname, '../plugins'), load = (k) => import(`../plugins/${k}/index.mjs`), use = (n, a) => `工具：${n} ${JSON.stringify(a)}`
const room = (t) => { const root = realpathSync(mkdtempSync(join(tmpdir(), 'moyyi-shelf-'))); t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 })); return root }
const shelf = (t) => { const P = new Plugs(join(room(t), 'plugins'), SHELF); t.after(() => P.quit()); return P }
const put = async (app, k) => { const s = app.plugs, p = s.make(k); writeFileSync(s.at(p, 'draft/index.mjs'), readFileSync(join(SHELF, k, 'index.mjs'), 'utf8')); await s.try(p); assert.equal(p.st, 'ok', p.why); s.use(p); return p }
const fake = (state = {}) => ({ state }), ZH = /[\u3400-\u9fff]/
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd, stdio: 'pipe' }).toString()

test('内置的都有名字、说明和图标，装得上，都不上网', async (t) => {
  const P = shelf(t), goods = P.goods(); assert.deepEqual(goods.map((g) => [g.k, g.t]), [['apps', '应用'], ['ideas', '每日思路'], ['prompts', '常用指令'], ['secrets', '密钥检查']])
  for (const g of goods) { assert.ok(g.x && g.ic, g.k); const p = await P.take(g.k); assert.equal(p.st, 'ok', `${g.k}：${p.why}`); assert.ok(p.on); assert.equal(p.x, g.x); assert.equal(p.t, g.t); assert.ok(!p.net, g.k) }
  const names = (await P.offer()).map((x) => x.n); assert.equal(new Set(names).size, names.length, '工具不重名'); assert.deepEqual((await P.offer(true)).map((x) => x.n).sort(), ['apps_look', 'prompts_look'], '仅可查看时只给只看的'); assert.deepEqual(P.goods(), [])
})

test('内置的每句给你看的话都有英文', async () => {
  const { C, speak } = globalThis.Words; speak('en'); try {
    for (const k of readdirSync(SHELF)) { const m = await load(k); for (const x of [m.name, m.about, ...Object.values(m.tools ?? {}).map((v) => v.t)].filter(Boolean)) assert.ok(!ZH.test(C(x)), `${k}：${x}`) }
    for (const x of ['即将提交的文件可能包含密钥：a.js:1 GitHub。', '即将提交的文件可能包含密钥：a.js:1 GitHub、b.js:2 PEM 等 7 处。', '文件较多，密钥检查未能全部完成。', '请求替换常用指令“x”', '请求删除常用指令“x”']) assert.ok(!ZH.test(C(x)), C(x))
  } finally { speak('zh') }
})

// 假密钥拼起来写，免得这个文件自己被当成泄露
const GH = 'gh' + 'p_' + 'aB3dE5fG7hJ9kL1mN3pQ5rS7tU9vW1xY3zA5', PEM = '-----BEGIN ' + 'RSA PRIVATE KEY-----'
test('密钥检查：提交前看新改动的文件，看得出是哪种，占位的不算', async (t) => {
  const { before } = await load('secrets'), ws = room(t), m = fake(), run = (command = 'git commit -m x', at = ws) => before({ kind: 'run', command, ws: at }, m)?.ask, put = (f, x) => { mkdirSync(join(ws, f, '..'), { recursive: true }); writeFileSync(join(ws, f), x) }, clear = (f) => rmSync(join(ws, f))
  git(ws, 'init', '-q'); put('old.js', `k = "${GH}"\n`); const past = new Date(Date.now() - 1e8); utimesSync(join(ws, 'old.js'), past, past); put('.gitignore', '/.env\nout/\n*.log\n!keep.log\n')
  assert.match(run(), /old\.js:1 GitHub/, '第一次提交，全都看'); assert.ok(!run().includes(GH), '不写密钥本身'); git(ws, 'add', '-A'); git(ws, 'commit', '-qm', 'a'); assert.equal(run(), undefined, '提交过的就是看过的，不再问')
  for (const [f, x, re] of [['a.js', `\n\nconst t = '${GH}'`, /a\.js:3 GitHub/], ['b.pem', PEM, /b\.pem:1 PEM/], ['c.yml', 'db: postgres://' + 'app:hunter2secret@db.internal/x', /c\.yml:1 URL/], ['d.env', 'API_TOKEN=' + 'q8Zr2LmX0vTb7NcY4wKj9', /d\.env:1 token/], ['e.js', 'x = "AKIA' + 'QWERTYUIOP123456"', /e\.js:1 AWS/], ['keep.log', GH, /keep\.log:1/], ['子/文 件.js', GH, /子\/文 件\.js:1/]]) { put(f, x); assert.match(run() ?? '没问', re, f); clear(f); assert.equal(run(), undefined, f) }
  for (const [f, x] of [['.env', GH], ['out/a.js', GH], ['x/b.log', GH], ['node_modules/a/i.js', GH], ['f.js', `t = '${GH}' // gitleaks:allow`], ['g.js', 'token = process.env.MY_SERVICE_ACCESS_TOKEN_V2'], ['h.md', 'API_KEY=your_api_key_goes_here_123'], ['i.js', 'const secret = getSecretFromVault2(name)'], ['j.yml', 'url: postgres://' + 'user:password@localhost/x'], ['k.bin', '\0' + GH], ['l.json', '"integrity": "sha512-' + 'q8Zr2LmX0vTb7NcY4wKj9q8Zr2LmX0vTb7NcY4wKj9=="']]) { put(f, x); assert.equal(run(), undefined, f) }
  put('m.js', GH); for (const c of ['git add -A && git commit -am "x"', 'git -c user.name=a commit', `cd / && git -C "${ws}" commit -m x`]) assert.ok(run(c), c); assert.ok(run(`cd ${ws} && git commit -m x`, tmpdir()), '先 cd 过去的'); assert.ok(run('git commit', join(ws, '子')), '在里面的文件夹提交'); for (const c of ['git status', 'git log --grep commit', 'npm test', '']) assert.equal(run(c), undefined, c)
  assert.equal(before({ kind: 'edit', files: [join(ws, 'm.js')], ws }, m), undefined); assert.equal(run('git commit', join(room(t))), undefined, '不是 git 项目'); assert.ok(!JSON.stringify(m.state).includes(GH), '自己也不存密钥')
})

test('密钥检查：在工作树里提交，看的是工作树', async (t) => {
  const { before } = await load('secrets'), root = room(t), a = join(root, 'a'), b = join(root, 'b'), m = fake(); mkdirSync(a); git(a, 'init', '-q'); writeFileSync(join(a, 'x'), '1'); git(a, 'add', '-A'); git(a, 'commit', '-qm', 'a'); git(a, 'worktree', 'add', '-q', b, '-b', 'w'); writeFileSync(join(b, 'k.js'), GH)
  assert.match(before({ kind: 'run', command: 'git commit -am x', ws: b }, m).ask, /k\.js:1/); assert.equal(before({ kind: 'run', command: 'git commit -am x', ws: a }, m), undefined)
})

test('常用指令：存、取、替换、删', async () => {
  const { tools: { prompts_look: look, prompts_save: save, prompts_remove: cut } } = await load('prompts'), m = fake()
  assert.match(look.run({}, m), /一条也没有/); save.run({ name: '“代码审查”', text: ' 先看安全\n再看命名 ' }, m); assert.match(look.about(m), /代码审查/); assert.match(look.run({ name: '审查' }, m), /先看安全\n再看命名$/, '名字差一点也认得')
  assert.equal(save.ask({ name: '发版', text: 'x' }, m), undefined); assert.deepEqual(save.ask({ name: '代码审查', text: '新的' }, m), { t: '请求替换常用指令“代码审查”', code: '新的' }); assert.match(save.run({ name: '代码 审查', text: '新的' }, m), /原来的内容是：\n先看安全/); assert.equal(m.state.list.length, 1)
  save.run({ name: '代码说明', text: 'y' }, m); assert.throws(() => look.run({ name: '代码' }, m), /没有叫“代码”/, '像的不止一个就不猜'); assert.throws(() => save.run({ name: '空', text: ' ' }, m)); assert.throws(() => save.run({ name: '长', text: '字'.repeat(8001) }, m), /8000/)
  assert.deepEqual(cut.ask({ name: '代码审查' }, m), { t: '请求删除常用指令“代码审查”', code: '新的' }); cut.run({ name: '代码审查' }, m); assert.deepEqual(m.state.list.map((p) => p.t), ['代码说明'])
})

test.describe('在对话里', { concurrency: 4 }, () => {
  it('两家通用：Claude Code 存的常用指令，Codex 取得出；替换先问', async ({ app, talk, done, ask, last }) => {
    await put(app, 'prompts'); await done(await talk(use('prompts_save', { name: '审查', text: '先看安全' }))); const c = await done(await talk(use('prompts_look', { name: '审查' }), { to: 'codex' })); assert.match(JSON.stringify(last(c).parts.find((x) => x.kind === 'app')), /先看安全/)
    const d = await talk(use('prompts_save', { name: '审查', text: '只看命名' })), a = await ask(d); assert.equal(a.t, '请求替换常用指令“审查”'); await app.do({ c: 'answer', id: d.id, ask: a.id, ok: false }); await done(d); assert.equal((await app.plugs.offer()).length, 3); assert.match((await app.plugs.call(app.plugs.all[0], 'tool', { k: 'prompts_look', a: { name: '审查' }, c: {} })).v.text, /先看安全/)
  })
})
