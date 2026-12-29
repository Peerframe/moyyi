// 空间：做出来的图片、网页、文档收不收得到，样子画不画得出来
import assert from 'node:assert/strict'
import { renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { it } from './kit.js'

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const last = (app, e) => app.ev.findLast((x) => x.e === e), list = async (app) => { await app.do({ c: 'space' }); return last(app, 'space').list }, names = (l) => l.map((x) => x.p.split('/').at(-1)).sort()

it('空间：收到、画样子、放回去、拿掉、删对话、重开', async ({ app, ws, talk, done, open }) => {
  const c = await talk(`补丁：${ws}/页面.html=<title>海边三天</title><h1>海边</h1>`); await done(c)
  const d = await talk('补丁：文章.md=# 怎么写插件', { to: 'codex' }); await done(d)
  const e = await talk(`跑：echo ${PNG} | base64 -d > 图.png; echo a > a.css; echo 新 > README.md; mkdir -p dist; echo x > dist/index.html`, { perm: 'free' }); await done(e)
  const all = ['图.png', '文章.md', '页面.html'].sort(); let l = await list(app); assert.deepEqual(names(l), all, '代码、本来就有的、打包结果都不收')
  const page = l.find((x) => x.k === 'page'), doc = l.find((x) => x.k === 'doc'), pic = l.find((x) => x.k === 'pic'); assert.deepEqual([page.n, page.id, page.a], ['海边三天', c.id, 'claude']); assert.deepEqual([doc.n, doc.id, doc.a], ['怎么写插件', d.id, 'codex'])
  const peek = async (p) => { const n = app.ev.length; await app.do({ c: 'space', do: 'peek', p }); return app.ev.slice(n).find((x) => x.e === 'peek') }
  assert.match((await peek(page.p)).url, /^data:image\/png/); assert.match((await peek(pic.p)).url, /^data:image\/png/); assert.match((await peek(doc.p)).x, /怎么写插件/); assert.equal(await peek(ws + '/README.md'), undefined, '不在列表里的不给看')
  await app.do({ c: 'undo', id: c.id }); assert.ok(!names(await list(app)).includes('页面.html'), '放回去就没有了'); await app.do({ c: 'redo', id: c.id }); assert.deepEqual(names(await list(app)), all)
  await app.do({ c: 'space', do: 'off', p: pic.p }); assert.ok(!names(last(app, 'space').list).includes('图.png')); await app.do({ c: 'space', do: 'on', p: pic.p }); assert.deepEqual(names(last(app, 'space').list), all)
  await app.do({ c: 'del', id: d.id }); l = await list(app); assert.deepEqual(names(l), all, '对话删了，东西还在'); assert.equal(l.find((x) => x.k === 'doc').id, undefined)
  app.quit(); assert.deepEqual(names(await list(open())), all, '重开还在')
})
it('空间：工作区换了文件夹，东西跟着过去', async ({ app, ws, root, talk, done }) => {
  const c = await talk('补丁：a.html=<title>甲</title>'); await done(c); const d = await talk('补丁：b.html=<title>乙</title>'); await done(d); const e = await talk('补丁：c.html=<title>丙</title>'); await done(e)
  await list(app); await app.do({ c: 'space', do: 'off', p: ws + '/c.html' }); await app.do({ c: 'del', id: d.id }); assert.deepEqual(names(await list(app)), ['a.html', 'b.html'])
  const to = join(root, '搬家'); renameSync(ws, to); await app.do({ c: 'ws', path: ws, to }); assert.deepEqual((await list(app)).map((x) => x.p).sort(), [to + '/a.html', to + '/b.html'], '删了对话的也跟着，拿掉的还是拿掉')
})
/** 替身：照真的 Codex 的样子报“画了一张图”。真的画图走它自己的后台，假模型触发不了 */
const DRAW = (png, copy) => `#!/usr/bin/env node
const { createInterface } = require('node:readline'), fs = require('node:fs'), out = (o) => process.stdout.write(JSON.stringify(o) + '\\n'), t = { threadId: 'T', turnId: 'U' }
if (process.argv[2] !== 'app-server') { console.log('codex-cli 9.9.9'); process.exit() }
createInterface({ input: process.stdin }).on('line', (l) => {
  const m = JSON.parse(l); if (m.id === undefined) return; if (m.method !== 'turn/start') return out({ id: m.id, result: m.method === 'thread/start' ? { thread: { id: 'T' }, model: 'x' } : {} })
  out({ id: m.id, result: { turn: { id: 'U' } } }); const i = { type: 'imageGeneration', id: 'g1', status: 'inProgress', revisedPrompt: null, failure: null }
  out({ method: 'turn/started', params: { ...t, turn: { id: 'U' } } }); out({ method: 'item/started', params: { ...t, item: i } })
  fs.writeFileSync('${png}', Buffer.from('${PNG}', 'base64')); ${copy ? `fs.copyFileSync('${png}', '${copy}'); out({ method: 'item/completed', params: { ...t, item: { type: 'commandExecution', id: 'c1', status: 'completed', command: 'cp a b', commandActions: [], exitCode: 0, aggregatedOutput: '' } } });` : ''}
  out({ method: 'item/completed', params: { ...t, item: { ...i, status: 'completed', revisedPrompt: '海边的傍晚', savedPath: '${png}' } } }); out({ method: 'turn/completed', params: { ...t, turn: { id: 'U', status: 'completed' } } })
})`
for (const copy of [false, true]) it(`空间：Codex 自己画的图也收得到${copy ? '，又拷进工作区的只收一次' : ''}`, async ({ app, ws, root, talk, done }) => {
  const png = join(root, '画.png'), bin = join(root, 'codex-draw'); writeFileSync(bin, DRAW(png, copy && ws + '/海边.png'), { mode: 0o755 }); app.bins = { ...app.bins, codex: bin }
  const c = await talk('画一张海边', { to: 'codex' }); await done(c); const z = c.items.findLast((x) => x.k === 'ag'), s = z.parts.find((p) => p.kind === 'draw')
  assert.equal(s?.out, '海边的傍晚', JSON.stringify(z)); const l = await list(app); assert.deepEqual(l.map((x) => [x.p, x.k, x.id]), [[copy ? ws + '/海边.png' : png, 'pic', c.id]]); assert.equal(c.items.at(-1).k, 'end')
})
