// 连接器的登录：找登录服务、同意、换令牌、续期、存进钥匙串。服务是假的，在这台电脑上，不联网
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { meet, renew, signIn } from '../core/sign.js'
import { keychain, memory, purse } from '../core/vault.js'
import { fakeHub, fakeLogin } from './fake-service.js'

const words = { ok: ['好了', '回去'], no: ['没成', '再试'] }, kind = (k) => (e) => (assert.equal(e.kind, k, e.message), true)
const go = async (s, o = {}) => { let page; const c = await signIn(await meet(s.url), { words, open: (u) => { page = s.open(u) }, ...o }); return { c, page: await page } }
const plain = async (f) => { const s = createServer(f); await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); return { url: `http://127.0.0.1:${s.address().port}/mcp`, close: () => { s.closeAllConnections(); s.close() } } }
test.describe('登录', { concurrency: true }, () => {
  test('同意一次就拿到登录信息；过期能续，续过的旧令牌不再用', async () => {
    const s = await fakeHub(); try {
      const { c, page } = await go(s); assert.match(page, /好了/); assert.deepEqual([s.n.ask, s.n.reg, s.n.who, s.n.scope], [1, 1, 'Moyyi', 'read write']); assert.equal(c.res, s.url); assert.ok(c.x > Date.now() + 3e6)
      const d = await renew(c); assert.notEqual(d.a, c.a); assert.notEqual(d.r, c.r); assert.equal(d.id, c.id); assert.equal(s.n.renew, 1); await assert.rejects(renew(c), kind('gone')); s.state.down = true; await assert.rejects(renew(d), kind('net'))
    } finally { s.close() }
  })
  test('服务给了密码的，换令牌和续期都带上', async () => { const s = await fakeHub({ secret: true }); try { const { c } = await go(s); assert.equal(c.m, 'client_secret_basic'); await renew(c); assert.equal(s.n.renew, 1) } finally { s.close() } })
  test('点了拒绝、中途取消、不让登记，各说各的', async () => {
    const s = await fakeHub({ no: true }); try {
      let page; await assert.rejects(signIn(await meet(s.url), { words, open: (u) => { page = s.open(u) } }), kind('deny')); assert.match(await page, /没成/); const stop = new AbortController(); await assert.rejects(signIn(await meet(s.url), { words, signal: stop.signal, open: () => stop.abort() }), kind('stop')); s.state.shut = true; await assert.rejects(signIn(await meet(s.url), { words, open: () => assert.fail('不该打开') }), kind('none'))
      await assert.rejects(signIn(await meet((s.state.shut = false, s.url)), { words, ms: 80, open: () => {} }), kind('deny'))
    } finally { s.close() }
  })
  test('回来的网址对不上就不理：别的路径、别的 state、别的请求方式', async () => {
    const s = await fakeHub(); try {
      const { c } = await go(s, { open: async (u) => { const b = new URL(new URL(u).searchParams.get('redirect_uri')), st = new URL(u).searchParams.get('state'); assert.equal((await fetch(`${b.origin}/callback?code=x&state=wrong`)).status, 404); assert.equal((await fetch(`${b.origin}/other?code=x&state=${st}`)).status, 404); assert.equal((await fetch(`${b.origin}/callback?code=x&state=${st}`, { method: 'POST' })).status, 404); s.open(u) } }); assert.ok(c.a)
    } finally { s.close() }
  })
  test('看得出要不要登录、能不能登录；乱给的地址不去', async () => {
    const open = await plain((q, r) => { r.writeHead(200, { 'content-type': 'application/json' }); r.end('{}') }), lure = await plain((q, r) => { r.writeHead(401, { 'www-authenticate': 'Bearer resource_metadata="file:///etc/hosts"' }); r.end() }), ill = await plain((q, r) => { r.writeHead(500); r.end() }), slow = await plain(() => {}), hits = []
    const other = await plain((q, r) => { hits.push(q.url); r.end('{}') }), far = await plain((q, r) => { if (q.url === '/mcp') { r.writeHead(401, { 'www-authenticate': `Bearer resource_metadata="${other.url}"` }); return r.end() } r.writeHead(404); r.end() })
    try {
      assert.deepEqual(await meet(open.url), { open: true }); assert.deepEqual(await meet(lure.url), { none: true }); await assert.rejects(meet(ill.url), kind('net')); const t = Date.now(); await assert.rejects(meet(slow.url, 200), kind('net')); assert.ok(Date.now() - t < 2000); assert.deepEqual(await meet(far.url), { none: true }); assert.deepEqual(hits, [], '不去别的本机地址')
      for (const reg of ['', 'cimd', 'none']) { const s = await fakeLogin(reg); assert.deepEqual(await meet(s.url), { none: true }, reg || '都不支持'); s.close() } const gone = await fakeLogin('dcr'); assert.ok((await meet(gone.url)).at); gone.close(); await assert.rejects(meet(gone.url), kind('net'))
    } finally { for (const s of [open, lure, ill, slow, other, far]) s.close() }
  })
  test('长的拆开存，换短了不留尾巴，删得干净', async () => {
    const m = memory(), p = purse(m), long = { a: 'x'.repeat(5000), r: '中文也行' }; assert.equal(await p.put('link-a', long), true); assert.ok(m.all.size > 3); assert.deepEqual(await p.get('link-a'), long); await p.put('link-a', { a: 1 }); assert.equal(m.all.size, 1); assert.deepEqual(await p.get('link-a'), { a: 1 })
    await p.put('link-a', long); m.all.delete('link-a-2'); assert.equal(await p.get('link-a'), undefined, '缺了一条就当没有'); await p.put('link-a', long); await p.drop('link-a'); assert.equal(m.all.size, 0); assert.equal(await p.get('no'), undefined)
  })
  test('真的钥匙串也存得住', { skip: process.platform !== 'darwin' }, async () => {
    const d = mkdtempSync(join(tmpdir(), 'moyyi-k-')), f = join(d, 't.keychain-db'); try { execFileSync('security', ['create-keychain', '-p', 'x', f]); execFileSync('security', ['unlock-keychain', '-p', 'x', f]); const p = purse(keychain(f, 'Moyyi 连接器')), o = { a: 'y'.repeat(4000), r: 'z' }; assert.equal(await p.put('link-t', o), true); assert.deepEqual(await p.get('link-t'), o); await p.drop('link-t'); assert.equal(await p.get('link-t'), undefined) } finally { try { execFileSync('security', ['delete-keychain', f]) } catch {} rmSync(d, { recursive: true, force: true }) }
  })
})
