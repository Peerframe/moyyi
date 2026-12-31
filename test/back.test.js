import assert from 'node:assert/strict'
import { appendFileSync, chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
import { Back, change } from '../core/back.js'
import { Snap } from '../core/snap.js'
import { it, team } from './kit.js'

/** 一个文件夹里的样子：内容、权限、链接 */
const look = (d) => readdirSync(d, { recursive: true }).filter((f) => !f.startsWith('.git/') && f !== '.git').sort().map((f) => { const s = lstatSync(join(d, f)); return s.isDirectory() ? f + '/' : s.isSymbolicLink() ? `${f} -> ${readlinkSync(join(d, f))}` : `${f} ${(s.mode & 0o777).toString(8)} ${readFileSync(join(d, f)).toString('base64')}` })
const scene = (git) => async (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'moyyi-bk-'))), top = join(root, 'top'), ws = join(top, '里 面'), at = (f) => join(ws, f); t.after(() => rmSync(root, { recursive: true, force: true })); mkdirSync(at('空的'), { recursive: true }); mkdirSync(join(root, 'home')); const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: top, stdio: 'pipe' })
  writeFileSync(at('.gitattributes'), 'crlf.txt text eol=crlf\n'); writeFileSync(at('crlf.txt'), 'a\r\nb\r\n'); writeFileSync(at('run.sh'), '#!/bin/sh\n', { mode: 0o755 }); writeFileSync(at('secret'), 'x\n', { mode: 0o600 }); symlinkSync('run.sh', at('link')); writeFileSync(at('p.png'), Buffer.from([0, 1, 255, 0])); writeFileSync(at('空.txt'), ''); writeFileSync(at('旧名.txt'), '改个名字而已\n第二行\n'); writeFileSync(at('gone.md'), '会被删掉\n'); writeFileSync(at('mod.md'), '一\n二\n')
  if (git) { g('init', '-q'); g('add', '-A'); g('commit', '-qm', '1'); appendFileSync(at('mod.md'), '没提交的\n') }
  const s = new Snap(ws, { PATH: process.env.PATH, HOME: process.env.HOME }, join(root, 'home')), B = new Back(join(root, 'back')), was = look(ws), t0 = Date.now(); assert.equal(await s.before(), true)
  writeFileSync(at('crlf.txt'), 'c\r\n'); chmodSync(at('run.sh'), 0o644); renameSync(at('旧名.txt'), at('新名.txt')); writeFileSync(at('secret'), 'y\n'); rmSync(at('link')); writeFileSync(at('p.png'), 'no'); writeFileSync(at('空.txt'), '有了\n'); rmSync(at('gone.md')); writeFileSync(at('mod.md'), '换了\n'); mkdirSync(at('新/深'), { recursive: true }); writeFileSync(at('新/深/a.txt'), 'n\n'); writeFileSync(at('空的/b.txt'), 'n\n')
  const now = look(ws), net = await s.after([], true), saved = s.kept.map(k => B.record('c', ws, k)), list = saved.map(f => change(f)); s.done(); assert.ok(net.length >= 10 && net.some((f) => f.was === '旧名.txt')); assert.ok(list.every((x) => x.from !== undefined && x.to !== undefined), JSON.stringify(list))
  assert.deepEqual(B.turn('c', ws, list, t0).left, []); assert.deepEqual(look(ws), was, '撤销'); assert.ok(existsSync(at('空的')), '原来就有的空文件夹留着'); assert.ok(!existsSync(at('新')), '新建的空文件夹收走')
  assert.deepEqual(B.turn('c', ws, saved.map(f => change(f, true))).left, []); assert.deepEqual(look(ws), now, '恢复改动')
  // 后来又改过的不碰
  writeFileSync(at('mod.md'), '你自己改的\n'); const r = B.turn('c', ws, list, t0); assert.deepEqual(r.left, [{ p: 'mod.md', x: '之后又有改动' }]); assert.equal(readFileSync(at('mod.md'), 'utf8'), '你自己改的\n'); assert.ok(existsSync(at('gone.md')))
  B.sweep('c', []); assert.deepEqual(readdirSync(join(root, 'back/c')), [])
}
test.describe('留底', { concurrency: 4 }, () => {
  test('git 项目的子文件夹里，放回去、再放上来都一模一样', scene(true)); test('普通文件夹也一样', scene(false))
  test('太大的、指到外面去的、LFS 的条子都不动', async (t) => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'moyyi-bk-'))), ws = join(root, 'ws'), out = join(root, 'out'); t.after(() => rmSync(root, { recursive: true, force: true })); mkdirSync(ws); mkdirSync(out); const B = new Back(join(root, 'back'))
    writeFileSync(join(ws, 'big'), Buffer.alloc(20e6 + 1)); assert.equal(B.look(join(ws, 'big')), undefined); writeFileSync(join(ws, 'lfs'), 'version https://git-lfs.github.com/spec/v1\noid sha256:0\nsize 9\n'); assert.equal(B.look(join(ws, 'lfs')), undefined); assert.equal(B.look(ws), ''); assert.equal(B.look(join(ws, 'big/没有')), '')
    writeFileSync(join(out, 'a'), 'x'); symlinkSync(out, join(ws, 'd')); assert.deepEqual(B.turn('c', ws, [{ p: 'd/a', from: B.look(join(out, 'a')), to: '' }]).left, [{ p: 'd/a', x: '已不在工作区中' }]); assert.ok(existsSync(join(out, 'a')))
    writeFileSync(join(ws, 'ro'), 'x'); const from = B.look(join(ws, 'ro')); writeFileSync(join(root, 'y'), 'y'); const to = B.look(join(root, 'y'), 'c'); chmodSync(ws, 0o555); const r = B.turn('c', ws, [{ p: 'ro', from, to }]); chmodSync(ws, 0o755); assert.deepEqual(r.left, [{ p: 'ro', x: '无法写入' }]); assert.equal(readFileSync(join(ws, 'ro'), 'utf8'), 'x')
  })
})

test.describe('不对，放回去', { concurrency: 4 }, () => {
  for (const [n, o] of [['Claude Code', {}], ['Codex', { to: 'codex' }]]) it(`${n}：放回去，再放上来，说一句它也知道`, async ({ app, ws, model, talk, done }) => {
    writeFileSync(join(ws, 'a.css'), '原来的样子\n'); const c = await done(await talk('换掉：a.css=新的样子', o)); assert.equal(readFileSync(join(ws, 'a.css'), 'utf8'), '新的样子\n'); assert.deepEqual(app.brief(c).back, { n: 1, by: 0, job: c.job })
    await app.do({ c: 'undo', id: c.id }); assert.equal(readFileSync(join(ws, 'a.css'), 'utf8'), '原来的样子\n'); assert.deepEqual(c.items.at(-1).p, ['a.css']); assert.equal(app.brief(c).wait, false); assert.equal(app.brief(c).back, undefined); assert.deepEqual(c.items.find((z) => z.files?.length).off, ['a.css'])
    await app.do({ c: 'redo', id: c.id }); assert.equal(readFileSync(join(ws, 'a.css'), 'utf8'), '新的样子\n'); assert.equal(app.brief(c).wait, true); assert.equal(c.items.at(-1).k, 'end'); assert.equal(c.items.find((z) => z.files?.length).off, undefined)
    await app.do({ c: 'undo', id: c.id }); await talk('换掉：a.css=再来一次', { id: c.id, ...o }); await done(c); const s = model.seen.findLast((x) => x.said.includes('再来一次') && !x.n).said; assert.match(s, /用户没有要刚才的改动，已经放回去了。这些文件现在是改之前的样子：a\.css/); assert.equal(readFileSync(join(ws, 'a.css'), 'utf8'), '再来一次\n')
    await app.do({ c: 'redo', id: c.id }); assert.equal(readFileSync(join(ws, 'a.css'), 'utf8'), '再来一次\n', '又说了新的，旧的就不能再放上来'); assert.equal(c.back.length, 1)
  })
  it('同一份内容的不同权限各自保留，重开后重做，手动改过权限的跳过', async ({ app, open, ws, talk, done }) => {
    const mode = (p) => lstatSync(join(ws, p)).mode & 0o777
    writeFileSync(join(ws, 'old.sh'), 'original\n'); chmodSync(join(ws, 'old.sh'), 0o650)
    const c = await done(await talk('跑：echo same > old.sh; cp old.sh private; cp old.sh shared; cp old.sh manual; chmod 644 old.sh manual; chmod 600 private; chmod 640 shared', { perm: 'free' }))
    assert.deepEqual(['old.sh', 'private', 'shared', 'manual'].map(mode), [0o644, 0o600, 0o640, 0o644])
    chmodSync(join(ws, 'manual'), 0o600)
    await app.do({ c: 'undo', id: c.id })
    assert.equal(mode('old.sh'), 0o650); assert.equal(mode('manual'), 0o600)
    assert.ok(!existsSync(join(ws, 'private')) && !existsSync(join(ws, 'shared')))
    assert.deepEqual(c.items.at(-1).left, [{ p: 'manual', x: '之后又有改动' }])
    app.quit(); const next = open(); await next.do({ c: 'redo', id: c.id })
    assert.deepEqual(['old.sh', 'private', 'shared', 'manual'].map(mode), [0o644, 0o600, 0o640, 0o600])
  })
  it('接力改了几个文件，一次全放回去，新建的也收走', async ({ app, ws, talk, done }) => { const was = look(ws), c = await done(await talk('接力，Claude Code 改，改完给 Codex 检查', team)); assert.ok(existsSync(join(ws, 'nav.css'))); assert.equal(app.brief(c).back.n, 2); await app.do({ c: 'undo', id: c.id }); assert.deepEqual(look(ws), was); assert.deepEqual(c.items.at(-1).p.sort(), ['hero.css', 'nav.css']) })
  it('仅撤销 Agent 的改动：跑命令期间变的留着，还算改动；放上来以后又能全部放', async ({ app, ws, talk, done, until }) => {
    const c = await talk('帮我修好首屏', { perm: 'free' }), mine = join(ws, '我的.txt'), hero = join(ws, 'hero.css'); await until(() => c.items.at(-1).parts?.some((p) => p.kind === 'run')); writeFileSync(mine, '我写的\n'); await done(c); const z = c.items.find((x) => x.files?.length)
    assert.deepEqual(app.brief(c).back, { n: 2, by: 1, job: c.job }); await app.do({ c: 'undo', id: c.id, own: true }); assert.ok(!existsSync(hero)); assert.equal(readFileSync(mine, 'utf8'), '我写的\n'); assert.deepEqual(z.off, ['hero.css']); assert.deepEqual(c.items.at(-1).left, [{ p: '我的.txt', x: '在运行命令期间变化' }])
    await app.do({ c: 'redo', id: c.id }); assert.ok(existsSync(hero)); assert.equal(z.off, undefined); await app.do({ c: 'undo', id: c.id }); assert.ok(!existsSync(hero) && !existsSync(mine)); await app.do({ c: 'redo', id: c.id }); assert.equal(readFileSync(mine, 'utf8'), '我写的\n')
    // 放回去以后你自己又写了一个同名的：放不上来的那个照样写着放回去了
    await app.do({ c: 'undo', id: c.id }); writeFileSync(hero, '我另写的'); await app.do({ c: 'redo', id: c.id }); assert.equal(readFileSync(hero, 'utf8'), '我另写的'); assert.ok(existsSync(mine)); assert.deepEqual(z.off, ['hero.css'])
  })
  it('命令改的也算；可以只放回它亲手改的', async ({ app, ws, talk, done }) => {
    const was = look(ws), c = await done(await talk('跑：echo 新 > README.md; rm old/a.txt; mkdir n; echo 1 > n/x', { perm: 'free' })); assert.deepEqual(app.brief(c).back, { n: 3, by: 3, job: c.job }); await app.do({ c: 'undo', id: c.id, own: true }); assert.equal(app.ev.at(-1).e, 'tip'); assert.ok(existsSync(join(ws, 'n/x')))
    await app.do({ c: 'undo', id: c.id }); assert.deepEqual(look(ws), was)
  })
  it('你后来又改过的不动，说清楚是哪个', async ({ app, ws, talk, done }) => { const c = await done(await talk('接力，Claude Code 改，改完给 Codex 检查', team)); writeFileSync(join(ws, 'hero.css'), '我自己写的\n'); await app.do({ c: 'undo', id: c.id }); assert.equal(readFileSync(join(ws, 'hero.css'), 'utf8'), '我自己写的\n'); assert.ok(!existsSync(join(ws, 'nav.css'))); assert.deepEqual(c.items.at(-1).left, [{ p: 'hero.css', x: '之后又有改动' }]) })
  it('一次放回一件事，还能再往前；再放上来也按顺序', async ({ app, ws, talk, done }) => {
    writeFileSync(join(ws, 'a.css'), '原来的样子\n'); const f = () => readFileSync(join(ws, 'a.css'), 'utf8'), c = await done(await talk('换掉：a.css=原来的样子二')); await talk('换掉：a.css=三', { id: c.id }); await done(c); assert.equal(f(), '三二\n')
    await app.do({ c: 'undo', id: c.id }); assert.equal(f(), '原来的样子二\n'); assert.deepEqual(app.brief(c).back, { n: 1, by: 0, job: c.items[0].id }); await app.do({ c: 'undo', id: c.id }); assert.equal(f(), '原来的样子\n'); await app.do({ c: 'redo', id: c.id }); assert.equal(f(), '原来的样子二\n'); await app.do({ c: 'redo', id: c.id }); assert.equal(f(), '三二\n'); assert.equal(app.brief(c).wait, true)
  })
  it('中途停下也能放回去；关掉重开还行；删掉对话就不留了', async ({ app, open, ws, root, talk, done, until, last }) => {
    const c = await talk('帮我修好'); await until(() => existsSync(join(ws, 'hero.css'))); await app.do({ c: 'stop', id: c.id }); await done(c); assert.ok(last(c).cut); app.quit(); const b = open(), d = b.chats.get(c.id); assert.deepEqual(b.brief(d).back, { n: 1, by: 0, job: d.job })
    await b.do({ c: 'undo', id: d.id }); assert.ok(!existsSync(join(ws, 'hero.css'))); assert.ok(readdirSync(join(root, 'data/back', d.id)).length); await b.do({ c: 'del', id: d.id }); assert.ok(!existsSync(join(root, 'data/back', d.id)))
  })
  it('没跑过命令，停在文件写完、结果还没回来的时候：这个文件也算它改的，能放回去', async ({ app, ws }) => {
    const c = { id: 'x1', ws, items: [{ k: 'ag', id: 'a', files: [], parts: [] }] }, step = { p: { kind: 'edit', x: 'a.css' } }, snap = { skip: new Map(), kept: [], after: async () => [{ p: 'a.css', add: 1, del: 0, h: [] }, { p: 'b.css', add: 1, del: 0, h: [] }], done() {}, rest() {} }
    await app.changed({ ...c, plug: 'p' }, c.items, snap, Promise.resolve(), new Map([['1', step]]), Date.now()); assert.deepEqual(c.items[0].files.map((f) => [f.p, f.by]), [['a.css', undefined]])
  })
  it('问了一句别的以后，前面那次的改动还能放回去，也说清是哪一次', async ({ app, ws, model, talk, done }) => {
    writeFileSync(join(ws, 'a.css'), '原来的样子\n'); const c = await done(await talk('换掉：a.css=新的样子')); await talk('为什么这样改', { id: c.id }); await done(c); assert.equal(app.brief(c).back.job, c.items[0].id); await app.do({ c: 'undo', id: c.id }); assert.equal(readFileSync(join(ws, 'a.css'), 'utf8'), '原来的样子\n')
    assert.equal(c.items.at(-1).old, '换掉：a.css=新的样子'); await talk('好的，继续', { id: c.id }); await done(c); assert.match(model.seen.at(-1).said, /用户没有要“换掉：a\.css=新的样子”那次的改动，已经放回去了/)
  })
  it('文件换成了文件夹、文件夹换成了文件，都能换回来，也能再换过去', async ({ app, ws, talk, done }) => {
    writeFileSync(join(ws, 'f'), '是文件\n'); mkdirSync(join(ws, 'd')); writeFileSync(join(ws, 'd/x'), '在文件夹里\n'); const was = look(ws), c = await done(await talk('跑：rm f; mkdir f; echo 1 > f/y; rm -r d; echo 2 > d', { perm: 'free' })), now = look(ws); assert.notDeepEqual(now, was)
    await app.do({ c: 'undo', id: c.id }); assert.deepEqual(c.items.at(-1).left, []); assert.deepEqual(look(ws), was); await app.do({ c: 'redo', id: c.id }); assert.deepEqual(look(ws), now)
  })
  it('只改了名字的大小写：不会把文件弄丢', async ({ app, ws, talk, done }) => {
    const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: ws, stdio: 'pipe' }); writeFileSync(join(ws, 'Logo.svg'), '图\n'); mkdirSync(join(ws, 'Src')); writeFileSync(join(ws, 'Src/a.js'), 'a\n'); g('init', '-q'); g('config', 'core.ignorecase', 'false'); g('add', '-A'); g('commit', '-qm', '1')
    const c = await done(await talk('跑：mv Logo.svg l.tmp; mv l.tmp logo.svg; mv Src s.tmp; mv s.tmp src; echo 新 > n.txt', { perm: 'free' })); await app.do({ c: 'undo', id: c.id }); assert.equal(readFileSync(join(ws, 'logo.svg'), 'utf8'), '图\n'); assert.equal(readFileSync(join(ws, 'src/a.js'), 'utf8'), 'a\n'); assert.ok(!existsSync(join(ws, 'n.txt'))); assert.deepEqual(c.items.at(-1).left.map((f) => f.x), ['不是这次新建的', '不是这次新建的'])
  })
  it('从别处挪进来的文件不删；挪了位置的挪回去', async ({ app, root, ws, talk, done }) => {
    writeFileSync(join(root, '照片.jpg'), '只有这一份\n'); const c = await done(await talk(`跑：mv '${root}/照片.jpg' .; mv README.md 说明.md; mkdir n; echo 1 > n/x`, { perm: 'free' })); await app.do({ c: 'undo', id: c.id }); assert.equal(readFileSync(join(ws, '照片.jpg'), 'utf8'), '只有这一份\n'); assert.deepEqual(c.items.at(-1).left, [{ p: '照片.jpg', x: '不是这次新建的' }]); assert.ok(existsSync(join(ws, 'README.md')) && !existsSync(join(ws, '说明.md')) && !existsSync(join(ws, 'n')))
  })
  it('另一段对话正在同一个文件夹里改，就先不换文件', async ({ app, ws, talk, done, until }) => {
    writeFileSync(join(ws, 'a.css'), '原来的样子\n'); const c = await done(await talk('换掉：a.css=新的样子')), d = await talk('慢慢来', { perm: 'free' }); assert.notEqual(c.id, d.id); await until(() => d.items.at(-1).parts?.some((p) => p.on)); await app.do({ c: 'undo', id: c.id }); assert.equal(readFileSync(join(ws, 'a.css'), 'utf8'), '新的样子\n'); assert.match(app.ev.findLast((m) => m.e === 'tip').x, /另一个对话正在此文件夹中运行/)
    await app.do({ c: 'stop', id: d.id }); await done(d); await app.do({ c: 'undo', id: c.id }); assert.equal(readFileSync(join(ws, 'a.css'), 'utf8'), '原来的样子\n')
  })
  it('还在做的时候不能放回去；工作区外面的改动说没有留底', async ({ app, ws, talk, done, ask }) => {
    const c = await talk('写到外面'), a = await ask(c); await app.do({ c: 'undo', id: c.id }); assert.ok(app.runs.has(c.id)); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true }); await done(c); assert.equal(app.brief(c).back, undefined); rmSync(ws + '-outside.txt', { force: true })
  })
})
