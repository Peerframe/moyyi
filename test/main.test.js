// 入口：出了没料到的错也不能整个停掉，关窗口时一定退得干净。不碰真的登录和对话。
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { lines } from '../core/util.js'

const start = (t, more = []) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'moyyi-main-'))), ev = [], p = spawn(process.execPath, [...more, join(import.meta.dirname, '../core/main.js')], { env: { HOME: root, PATH: '/usr/bin:/bin', SHELL: '/bin/sh', TMPDIR: tmpdir(), MOYYI_DATA: join(root, 'data') } }); let err = ''; p.stderr.on('data', (d) => { err += d }); lines(p.stdout, (m) => ev.push(m))
  const gone = new Promise((f) => p.on('exit', (code) => f(code))); t.after(async () => { p.kill('SIGKILL'); await gone; rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }) })
  const until = async (f) => { for (const t0 = Date.now(); Date.now() - t0 < 15000;) { const v = f(); if (v) return v; await new Promise((r) => setTimeout(r, 20)) } throw new Error(`等不到：${f}\n${err}`) }
  return { root, ev, until, gone, log: () => err, say: (m) => p.stdin.write(JSON.stringify(m) + '\n'), end: () => p.stdin.end(), kill: (s) => p.kill(s) }
}
test('有没料到的错：说一声，接着跑；关窗口就退出', async (t) => {
  const c = start(t, ['--import', 'data:text/javascript,' + encodeURIComponent("setTimeout(() => { throw new Error('没料到的') }, 1500); setTimeout(() => Promise.reject(new Error('又一个')), 1600)")]); c.say({ c: 'set', look: 'dark' }); await c.until(() => c.ev.some((m) => m.e === 'all' && m.set.look === 'dark'))
  await c.until(() => /没料到的[^]*又一个/.test(c.log())); assert.deepEqual(c.ev.filter((m) => m.e === 'tip').map((m) => m.x), ['没料到的'], '一分钟里只说一次'); c.say({ c: 'set', look: 'light' }); await c.until(() => c.ev.some((m) => m.e === 'all' && m.set.look === 'light')); c.end(); assert.equal(await c.gone, 0)
})
test('设置写不进去：告诉你，好了自己补上', async (t) => {
  const c = start(t), f = join(c.root, 'data/settings.json.new'); c.say({ c: 'set', look: 'dark' }); await c.until(() => c.ev.length); mkdirSync(f); c.say({ c: 'set', look: 'light' }); await c.until(() => c.ev.some((m) => m.e === 'disk' && m.why)); rmSync(f, { recursive: true }); await c.until(() => c.ev.some((m) => m.e === 'disk' && !m.why)); c.kill('SIGTERM'); assert.equal(await c.gone, 0)
})
test('一句话没做成：说一声，不留半段对话', async (t) => {
  const c = start(t); c.say({ c: 'folder', path: c.root }); await c.until(() => c.ev.some((m) => m.e === 'ws')); writeFileSync(join(c.root, 'data/pics'), ''); c.say({ c: 'send', ws: c.root, text: '看图', att: [{ n: 'a.png', type: 'image/png', data: 'AAAA' }] }); await c.until(() => c.ev.some((m) => m.e === 'tip')); assert.ok(!c.ev.some((m) => m.e === 'made'))
})
