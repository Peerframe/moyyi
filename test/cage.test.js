import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { test } from 'node:test'
import { it, plug } from './kit.js'

test.describe('插件关在笼子里', { concurrency: 4 }, () => {
  const bad = async (app, code) => { const p = await plug(app, 'x', code, false); assert.equal(p.st, 'bad'); return p.why }
  it('写不了别处、开不了程序、没说要上网就上不了', async ({ app, ws }) => {
    const w = await Promise.all([bad(app, "import { writeFileSync } from 'node:fs'\nexport const before = async (s) => writeFileSync(s.ws + '/x', '1')"), bad(app, "import { execFileSync } from 'node:child_process'\nexport const before = async () => execFileSync('/bin/ls')"), bad(app, "export const after = async () => { await fetch('https://example.com') }"), bad(app, "import { get } from 'node:http'\nexport const after = () => new Promise((ok, no) => get('http://127.0.0.1:9', ok).on('error', no))"), bad(app, "import { lookup } from 'node:dns/promises'\nexport const after = () => lookup('example.com')")])
    assert.match(w[0], /插件不能写/); assert.match(w[1], /插件不能启动其他程序/); assert.match(w[2], /export const net = true/); assert.match(w[3], /插件不能访问网络/); assert.match(w[4], /插件不能访问网络/)
  })
  it('会上网的：真上得了网，但只能读工作区', async ({ app, ws, root }) => {
    const srv = createServer((q, r) => r.end('在')); await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); writeFileSync(join(root, 'secret'), 'x')
    const p = await plug(app, '看看网站', `import { readFileSync } from 'node:fs'\nexport const net = true\nexport const after = async (t, m) => { m.state.web = await (await fetch('http://127.0.0.1:${srv.address().port}')).text(); m.state.ws = readFileSync(t.ws + '/README.md', 'utf8'); try { readFileSync(${JSON.stringify(join(root, 'secret'))}); m.state.out = '读到了' } catch (e) { m.state.out = e.code } }`); assert.equal(p.st, 'ok', p.why); assert.equal(p.net, true)
    const r = await app.plugs.call(p, 'after', { ws, files: [] }); srv.close(); assert.equal(r.bad, undefined); assert.deepEqual(JSON.parse(readFileSync(app.plugs.at(p, 'data/.state.json'))), { web: '在', ws: 'hi\n', out: 'ERR_ACCESS_DENIED' })
  })
  it('死循环、卡住、话太多、什么都没写，都拦得下来', async ({ app }) => {
    const w = await Promise.all([bad(app, 'export const before = () => { for (;;); }'), bad(app, 'export const before = () => new Promise(() => {})'), bad(app, "export const minute = async (i, m) => m.notify('在')"), bad(app, 'export const x = 1'), bad(app, 'export const before = async () => true'), bad(app, 'export const before = (')])
    assert.match(w[0], /5 秒内未完成/); assert.match(w[1], /5 秒内未完成/); assert.match(w[2], /每天会提醒 1440 次/); assert.match(w[3], /一个都没有导出/); assert.match(w[4], /返回一句话/); assert.ok(w[5])
  })
})
