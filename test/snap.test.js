import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { appendFileSync, chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { Snap } from '../core/snap.js'

const env = { PATH: process.env.PATH, HOME: process.env.HOME }
/** 一个文件夹里所有文件的内容和时间，拿来确认没被动过 */
const look = (d) => readdirSync(d, { recursive: true }).sort().map((f) => { const s = statSync(join(d, f)); return s.isFile() ? `${f} ${s.mtimeMs} ${readFileSync(join(d, f)).toString('base64').slice(0, 200)}` : f }).join('\n')
const it = (name, git, fn) => test(name, async (t) => {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'moyyi-sn-'))); const made = [], home = mkdtempSync(join(tmpdir(), 'moyyi-sh-')); t.after(() => { rmSync(home, { recursive: true, force: true }); made.forEach((s) => s.done()); rmSync(ws, { recursive: true, force: true }) }); const g = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: ws, stdio: 'pipe' })
  writeFileSync(join(ws, 'a.txt'), '一\n二\n三\n'); writeFileSync(join(ws, '有 空格.md'), 'x\n'); writeFileSync(join(ws, 'old.txt'), '很长的一行内容\n第二行\n第三行\n'); writeFileSync(join(ws, 'p.png'), Buffer.from([0, 1, 2, 0, 255])); writeFileSync(join(ws, '.gitignore'), 'dist/\n'); mkdirSync(join(ws, 'dist')); mkdirSync(join(ws, 'sub')); writeFileSync(join(ws, 'sub/s.txt'), 's\n')
  if (git) { g('init', '-q'); g('add', '-A'); g('commit', '-qm', '1'); appendFileSync(join(ws, 'a.txt'), '没提交的\n') }
  await fn({ ws, g, snap: (d = ws) => { const s = new Snap(d, env, home); made.push(s); return s } })
})
for (const git of [true, false]) it(git ? 'git 项目：改、加、删、改名、二进制都认得' : '普通文件夹也一样', git, async ({ ws, snap }) => {
  const s = snap(), was = git && look(join(ws, '.git')); assert.equal(await s.before(), true); const tmp = s.dir
  writeFileSync(join(ws, 'a.txt'), '一\n贰\n三\n' + (git ? '没提交的\n' : '')); writeFileSync(join(ws, '新 的.txt'), '@@ 像差异的内容\ndiff --git a/x b/x\n-- 减号开头\n'); rmSync(join(ws, '有 空格.md')); renameSync(join(ws, 'old.txt'), join(ws, 'new.txt')); writeFileSync(join(ws, 'p.png'), Buffer.from([0, 9, 9, 0])); writeFileSync(join(ws, 'dist/x'), 'x'); writeFileSync(join(ws, 'empty'), '')
  const f = Object.fromEntries((await s.after()).map((x) => [x.p, x]))
  assert.deepEqual(Object.keys(f).sort(), ['a.txt', 'empty', 'new.txt', 'p.png', '新 的.txt', '有 空格.md'].sort()); assert.deepEqual([f['a.txt'].add, f['a.txt'].del], [1, 1]); assert.ok(f['a.txt'].h.some((l) => l[0] === '+' && l[1] === '贰')); assert.equal(f['有 空格.md'].gone, 1); assert.equal(f['new.txt'].was, 'old.txt'); assert.equal(f['p.png'].bin, 1); assert.equal(f['empty'].made, 1); assert.equal(f['a.txt'].made, undefined); assert.deepEqual(f['新 的.txt'].h.map((l) => l[1]), ['@@ 像差异的内容', 'diff --git a/x b/x', '-- 减号开头'])
  s.done(); assert.ok(!existsSync(tmp)); assert.equal(existsSync(join(ws, '.git')), git); if (git) assert.deepEqual(look(join(ws, '.git')).split('\n').filter((l) => !was.split('\n').includes(l)), [])
})
it('什么都没改就是空的；只看子文件夹', true, async ({ ws, snap }) => { const s = snap(); await s.before(); assert.deepEqual(await s.after(), []); const u = snap(join(ws, 'sub')); await u.before(); writeFileSync(join(ws, 'a.txt'), 'x'); writeFileSync(join(ws, 'sub/s.txt'), 't\n'); assert.deepEqual((await u.after()).map((x) => x.p), ['s.txt']) })
for (const git of [true, false]) it('接着用第二轮，只算第二轮的' + (git ? '' : '（普通文件夹）'), git, async ({ ws, snap }) => { const s = snap(); await s.before(); writeFileSync(join(ws, 'a.txt'), '第一轮\n'); assert.deepEqual((await s.after()).map((x) => x.p), ['a.txt']); const d = s.dir; writeFileSync(join(ws, 'old.txt'), '两轮中间自己改的\n'); await s.before(); assert.equal(s.dir, d); writeFileSync(join(ws, 'sub/s.txt'), '第二轮\n'); assert.deepEqual((await s.after()).map((x) => x.p), ['sub/s.txt']) })
it('中途提交了也比得出来', true, async ({ ws, g, snap }) => { const s = snap(); await s.before(); writeFileSync(join(ws, 'a.txt'), '改了\n'); g('add', '-A'); g('commit', '-qm', '2'); assert.deepEqual((await s.after()).map((x) => x.p), ['a.txt']) })
it('刚建的空项目、读不了的文件不会坏事', false, async ({ ws, g, snap }) => { g('init', '-q'); writeFileSync(join(ws, 'no'), 'x'); chmodSync(join(ws, 'no'), 0); const s = snap(); assert.equal(await s.before(), true); writeFileSync(join(ws, 'a.txt'), 'y\n'); assert.ok((await s.after()).some((x) => x.p === 'a.txt')) })
it('项目里配的过滤器和钩子不会被跑', true, async ({ ws, g, snap }) => { writeFileSync(join(ws, '.gitattributes'), '*.txt filter=lfs\n'); g('config', 'filter.lfs.clean', `touch ${ws}/ran; cat`); g('config', 'core.fsmonitor', `touch ${ws}/ran; false`); const s = snap(); await s.before(); writeFileSync(join(ws, 'a.txt'), 'z\n'); await s.after(); assert.ok(!existsSync(join(ws, 'ran'))) })
it('太多文件就不比，马上放手', false, async ({ ws, snap }) => { mkdirSync(join(ws, 'm')); for (let i = 0; i < 8100; i++) writeFileSync(join(ws, 'm', '' + i), ''); const s = snap(); assert.equal(await s.before(), false); assert.equal(await s.after(), undefined) })
