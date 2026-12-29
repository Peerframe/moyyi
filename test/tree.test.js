// 工作树：新建、合并、冲突、搬家。只用系统的 git 和临时文件夹
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { Trees } from '../core/tree.js'

const sh = (cwd, ...a) => execFileSync('git', a, { cwd, stdio: 'pipe', timeout: 20000 }).toString().trim()
const repo = (ws) => { sh(ws, 'init', '-q', '-b', 'main'); sh(ws, 'config', 'user.name', 't'); sh(ws, 'config', 'user.email', 't@example.com'); sh(ws, 'config', 'commit.gpgsign', 'false'); writeFileSync(join(ws, 'a.txt'), '1\n2\n3\n4\n5\n6\n7\n8\n9\n'); sh(ws, 'add', '-A'); sh(ws, 'commit', '-qm', '开始') }
const it = (n, f) => test(n, { timeout: 40000 }, async (t) => { const root = realpathSync(mkdtempSync(join(tmpdir(), 'moyyi-tr-'))), ws = join(root, '我的 项目'); t.after(() => rmSync(root, { recursive: true, force: true })); mkdirSync(ws); repo(ws); await f({ root, ws, T: new Trees(join(root, 'trees'), process.env) }) })
const put = (d, f, x) => writeFileSync(join(d, f), x), get = (d, f) => readFileSync(join(d, f), 'utf8')

describe('工作树', { concurrency: 4 }, () => {
  it('新建、改、合回去：合并前不影响当前文件夹，合并后两边一样', async ({ ws, T }) => {
    const t = await T.add({ ws, from: 'main', id: 'abcdef123456', hint: '重做 Hero 首屏，Claude Code 来' }); assert.equal(t.br, 'moyyi/hero'); assert.deepEqual(await T.left(t), []); put(t.dir, 'a.txt', '改\n'); put(t.dir, '新 的.txt', 'n\n'); assert.deepEqual((await T.left(t)).sort(), ['a.txt', '新 的.txt']); assert.ok(!existsSync(join(ws, '新 的.txt')))
    assert.deepEqual(await T.merge(t, '重做首屏'), { ok: 1 }); assert.equal(get(ws, 'a.txt'), '改\n'); assert.equal(get(ws, '新 的.txt'), 'n\n'); assert.equal(sh(ws, 'log', '-1', '--format=%s'), '重做首屏'); assert.equal(sh(ws, 'status', '--porcelain'), ''); assert.deepEqual(await T.left(t), []); assert.equal(await T.wipe(t), undefined); assert.ok(!existsSync(t.dir)); assert.equal(sh(ws, 'branch', '--list', 'moyyi/*'), '')
  })
  it('起始分支也往前走了：改的不是同一处就合得上，没提交的改动还在', async ({ ws, T }) => {
    const t = await T.add({ ws, from: 'main', id: 'abcdef123456' }); put(t.dir, 'a.txt', get(ws, 'a.txt').replace('1\n', '一\n')); put(ws, 'b.txt', 'b\n'); sh(ws, 'add', '-A'); sh(ws, 'commit', '-qm', '加 b'); put(ws, 'c.txt', '没提交\n'); assert.match(t.br, /^moyyi\/\d{4}-abcd$/)
    assert.deepEqual(await T.merge(t, 'x'), { ok: 1 }); assert.match(get(ws, 'a.txt'), /^一/); assert.equal(get(ws, 'c.txt'), '没提交\n'); assert.equal(get(t.dir, 'b.txt'), 'b\n')
  })
  it('冲突：什么都不动；并进来改好，再合就行；还有标记不让合', async ({ ws, T }) => {
    const t = await T.add({ ws, from: 'main', id: 'abcdef123456' }); put(t.dir, 'a.txt', '树\n'); put(ws, 'a.txt', '主\n'); sh(ws, 'commit', '-qam', '主线也改'); const old = sh(ws, 'rev-parse', 'HEAD')
    assert.deepEqual(await T.merge(t, 'x'), { clash: [{ p: 'a.txt', by: '主线也改' }] }); assert.equal(sh(ws, 'rev-parse', 'HEAD'), old); assert.equal(get(ws, 'a.txt'), '主\n'); assert.equal(sh(ws, 'status', '--porcelain'), ''); assert.equal(get(t.dir, 'a.txt'), '树\n')
    assert.equal(await T.meet(t, 'x'), undefined); assert.match(get(t.dir, 'a.txt'), /<<<<<<< /); assert.match((await T.merge(t, 'x')).bad, /a\.txt 中仍有冲突标记/); assert.equal(await T.meet(t, 'x'), undefined); put(t.dir, 'a.txt', '都要\n'); assert.deepEqual(await T.merge(t, 'x'), { ok: 1 }); assert.equal(get(ws, 'a.txt'), '都要\n')
  })
  it('当前文件夹里没提交的会被盖掉：不合，两边都不变', async ({ ws, T }) => { const t = await T.add({ ws, from: 'main', id: 'abcdef123456' }), old = sh(ws, 'rev-parse', 'HEAD'); put(t.dir, 'a.txt', '树\n'); put(ws, 'a.txt', '手头的\n'); assert.match((await T.merge(t, 'x')).bad, /未提交的改动会被覆盖/); assert.equal(get(ws, 'a.txt'), '手头的\n'); assert.equal(sh(ws, 'rev-parse', 'HEAD'), old); assert.deepEqual(await T.left(t), ['a.txt']) })
  it('起始分支没有开着：只动分支，不动当前文件夹', async ({ ws, T }) => { sh(ws, 'branch', 'dev'); const t = await T.add({ ws, from: 'dev', id: 'abcdef123456' }); put(t.dir, 'a.txt', '树\n'); assert.deepEqual(await T.merge(t, 'x'), { ok: 1 }); assert.equal(sh(ws, 'show', 'dev:a.txt'), '树'); assert.match(get(ws, 'a.txt'), /^1/); assert.equal(sh(ws, 'status', '--porcelain'), '') })
  it('工作区是项目里的一层；那一层没提交过就建不成，不留东西', async ({ ws, T }) => { const at = join(ws, '里'); mkdirSync(at); assert.match((await T.add({ ws: at, from: 'main', id: 'abcdef123456' })).bad, /没有此文件夹/); assert.equal(sh(ws, 'branch', '--list', 'moyyi/*'), ''); assert.equal(sh(ws, 'worktree', 'list').split('\n').length, 1); put(at, 'x', 'x'); sh(ws, 'add', '-A'); sh(ws, 'commit', '-qm', 'x'); const t = await T.add({ ws: at, from: 'main', id: 'abcdef123456' }); assert.equal(t.sub, '里/'); assert.ok(existsSync(join(t.dir, t.sub, 'x'))) })
  it('能不能用：不是 git、没提交过、不存在；有没有没提交的', async ({ root, ws, T }) => { const d = join(root, 'd'); mkdirSync(d); assert.match((await T.look(d)).no, /不是 git/); sh(d, 'init', '-q'); assert.match((await T.look(d)).no, /还没有提交/); assert.match((await T.look(join(root, '没'))).no, /找不到/); sh(ws, 'branch', 'dev'); appendFileSync(join(ws, 'a.txt'), 'x'); assert.deepEqual(await T.look(ws), { ok: 1, head: 'main', list: ['main', 'dev'], dirty: 1 }) })
  it('名字撞了往后排；已经有叫 moyyi 的分支也行', async ({ ws, T }) => { const a = await T.add({ ws, from: 'main', id: 'aaaaaaaa', hint: 'hero' }), b = await T.add({ ws, from: 'main', id: 'bbbbbbbb', hint: 'hero' }); assert.deepEqual([a.br, b.br], ['moyyi/hero', 'moyyi/hero-2']); await T.wipe(a); await T.wipe(b); sh(ws, 'branch', 'moyyi'); assert.equal((await T.add({ ws, from: 'main', id: 'cccccccc', hint: 'hero' })).br, 'moyyi-hero') })
  it('项目的提交检查没过：说清楚，不硬来', async ({ ws, T }) => { writeFileSync(join(ws, '.git/hooks/pre-commit'), '#!/bin/sh\necho 格式不对 >&2\nexit 1\n', { mode: 0o755 }); const t = await T.add({ ws, from: 'main', id: 'abcdef123456' }); put(t.dir, 'a.txt', '树\n'); assert.deepEqual(await T.merge(t, 'x'), { bad: '格式不对', fix: 1 }); assert.match(get(ws, 'a.txt'), /^1/) })
  it('文件夹被删了，分支还在：放得回来；工作区换成别的项目，删的也是自己那份', async ({ root, ws, T }) => { const t = await T.add({ ws, from: 'main', id: 'abcdef123456', hint: 'hero' }); put(t.dir, 'n.txt', 'n'); sh(t.dir, 'add', '-A'); sh(t.dir, 'commit', '-qm', 'n'); rmSync(t.dir, { recursive: true }); assert.equal(await T.back(t, ws), undefined); assert.equal(get(t.dir, 'n.txt'), 'n'); const o = join(root, '别的'); mkdirSync(o); repo(o); sh(o, 'branch', 'moyyi/hero'); assert.equal(await T.wipe(t), undefined); assert.equal(sh(o, 'branch', '--list', 'moyyi/*'), 'moyyi/hero'); assert.equal(sh(ws, 'branch', '--list', 'moyyi/*'), '') })
  it('项目搬了家，还认得', async ({ root, ws, T }) => { const t = await T.add({ ws, from: 'main', id: 'abcdef123456' }), to = join(root, '新家'); put(t.dir, 'a.txt', '树\n'); renameSync(ws, to); await T.moved(to); assert.deepEqual(await T.merge(t, 'x'), { ok: 1 }); assert.equal(get(to, 'a.txt'), '树\n') })
})
