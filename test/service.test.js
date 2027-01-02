import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { ask, find } from '../core/util.js'
import { Kit } from '../core/kit.js'
import { isKey, memory } from '../core/vault.js'
import { fakeHarness, real } from './fake-harness.js'
import { fakeService } from './fake-service.js'
import { it as base, PATH } from './kit.js'

const proto = real ? JSON.parse(await ask(real, ['status'], process.env) || '{}').protocol : 0
/** 装了认得服务的 Harness，加上一个假服务。Harness 自己没有设置模型 */
const it = (name, fn, o = {}) => proto >= 2 ? base(name, async (k) => {
  const s = await fakeService(o), f = fakeHarness(k.root, k.ws, 8, false), app = k.app; app.bins = { ...app.bins, harness: f.bin }; await app.look()
  const ev = () => app.ev.filter((e) => e.e === 'svc').at(-1), add = async (x = {}) => { await app.do({ c: 'svc', do: 'add', url: s.url, key: s.state.key, n: '测试服务', ...x }); return app.set.svcs?.at(-1) }
  const say = async (v, t, m = v.show[0], x = {}) => { if (!x.id) await app.do({ c: 'mod', a: 'harness', s: v.id, m }); return k.talk(t, { to: 'harness', ...x }) }
  try { await fn({ ...k, s, ev, add, say, keys: app.svcs.vault.all }) } finally { s.close() }
}) : test(name, { skip: '没有装认得服务的 moyyi-harness' }, () => {})

test.describe('按量计费的服务', { concurrency: 3 }, () => {
  it('添加：先连一次，密钥只在钥匙串里，不发一条消息', async ({ app, s, ev, add, keys, root }) => {
    await add({ key: 'sk-wrong' }); assert.deepEqual(ev().bad, { at: 'key', x: '密钥无效，请重新填写。' }); assert.equal(app.set.svcs, undefined); assert.equal(keys.size, 0)
    const v = await add(); assert.equal(ev().bad, undefined); assert.equal(ev().id, v.id); assert.deepEqual([v.n, v.wire, v.on, v.url], ['测试服务', 'openai', true, s.url + '/v1']); assert.deepEqual(v.l, [{ v: 'kimi-k3.1-pro', c: 200000 }, { v: 'glm-5.2' }]); assert.deepEqual(v.show, ['kimi-k3.1-pro', 'glm-5.2'])
    assert.equal(keys.get(v.id), 'sk-good-1234'); assert.ok(!readFileSync(join(root, 'data/settings.json'), 'utf8').includes('sk-good')); assert.ok(!JSON.stringify(app.ev).includes('sk-good')); assert.equal(s.seen.length, 0)
    await add(); assert.equal(ev().bad.x, '已经添加过这个服务。'); assert.equal(app.set.svcs.length, 1)
  })
  it('地址不对：说清是哪一栏，不留下东西', async ({ app, s, ev, add }) => {
    for (const [url, x] of [['http://example.com', '接口地址需要以 https:// 开头。'], ['', '接口地址需要以 https:// 开头。'], ['http://127.0.0.1:9', '无法连接这个地址，请检查网络和地址。']]) { await add({ url }); assert.deepEqual(ev().bad, { at: 'url', x }, url) }
    await add({ url: s.url + '/other/v1' }); assert.equal(ev().ask, 'wire'); await add({ url: s.url + '/other/v1', wire: 'openai' }); assert.equal(ev().bad.at, 'url'); assert.equal(app.set.svcs, undefined)
  })
  it('没有模型列表：填了名字才加上，以后可以再加', async ({ app, ev, add }) => {
    await add(); assert.equal(ev().ask, 'model'); const v = await add({ model: 'my-model' }); assert.deepEqual([v.l, v.show, v.hand], [[{ v: 'my-model' }], ['my-model'], 1])
    await app.do({ c: 'svc', do: 'model', id: v.id, model: 'my model' }); assert.equal(ev().bad.at, 'model'); await app.do({ c: 'svc', do: 'model', id: v.id, model: 'other' }); assert.deepEqual(app.set.svcs[0].show, ['my-model', 'other']); await app.do({ c: 'svc', do: 'look', id: v.id }); assert.equal(app.set.svcs[0].l.length, 2, '再连一次，自己填的还在')
  }, { list: null })
  it('用它说话：模型、名字、次数、上下文；换一个模型接着说', async ({ app, s, add, say, talk, done, last, said }) => {
    const v = await add(), c = await done(await say(v, '你好')), z = last(c); assert.equal(z.err, undefined); assert.match(said(z), /收到：你好/); assert.deepEqual([z.a, z.n, z.use], ['harness', '测试服务', { n: 1, max: 10 }]); assert.equal(s.seen[0].model, 'kimi-k3.1-pro')
    assert.equal(c.who.harness.ctx.n >= 900, true); assert.equal(c.who.harness.ctx.max, 200000); assert.ok(c.who.harness.ctx.at > 900); await app.do({ c: 'mod', id: c.id, a: 'harness', s: v.id, m: 'glm-5.2' }); await talk('再来', { id: c.id, to: 'harness' }); await done(c)
    assert.equal(s.seen[1].model, 'glm-5.2'); assert.ok(JSON.stringify(s.seen[1].messages).includes('你好'), '记得前面的'); assert.equal(c.who.harness.ctx.max, null, '没说上限的，不编一个'); assert.equal(app.ev.filter((e) => e.e === 'call').at(-1).x, '测试服务 已回复')
    for (const m of ['nope', 7]) await app.do({ c: 'mod', id: c.id, a: 'harness', s: v.id, m }); await app.do({ c: 'mod', id: c.id, a: 'harness', s: 'nope', m: 'glm-5.2' }); assert.deepEqual(c.mod.harness, { s: v.id, m: 'glm-5.2' })
  })
  it('密钥失效、没钱：在对话里说清，在设置里标出来，换好就去掉', async ({ app, s, ev, add, say, talk, done, last }) => {
    const v = await add(); s.state.key = 'sk-new-5678'; const c = await done(await say(v, '你好')); assert.deepEqual([last(c).err.x, last(c).err.bad, last(c).err.svc], ['测试服务 的密钥无效', 'key', v.id]); assert.equal(app.set.svcs[0].bad, 'key')
    await app.do({ c: 'svc', do: 'key', id: v.id, key: 'sk-bad' }); assert.equal(ev().bad.at, 'key'); assert.equal(app.svcs.vault.all.get(v.id), 'sk-good-1234', '不对的不存'); await app.do({ c: 'svc', do: 'key', id: v.id, key: 'sk-new-5678' }); assert.equal(app.set.svcs[0].bad, undefined)
    s.state.broke = true; await talk('你好', { id: c.id, to: 'harness' }); await done(c); assert.equal(last(c).err.x, '测试服务 的账户余额不足'); assert.equal(app.set.svcs[0].bad, 'pay'); s.state.broke = false; await talk('你好', { id: c.id, to: 'harness' }); await done(c); assert.equal(last(c).err, undefined); assert.equal(app.set.svcs[0].bad, undefined)
  })
  it('修改服务：名称、地址、密钥一起改，连不上就都不改', async ({ app, s, ev, add }) => {
    const v = await add(), now = () => app.set.svcs[0], edit = (o) => app.do({ c: 'svc', do: 'edit', id: v.id, n: now().n, url: now().url, key: '', ...o }), key = () => app.svcs.vault.all.get(v.id), n = s.seen.length
    await edit({ n: '我的中转站' }); assert.equal(now().n, '我的中转站'); assert.deepEqual([ev().do, ev().bad, ev().step], ['edit', undefined, undefined], '只改名称，不用连，弹窗也要关掉')
    await edit({ n: '不该存', key: 'sk-bad' }); assert.equal(ev().bad.at, 'key'); assert.deepEqual([now().n, key()], ['我的中转站', 'sk-good-1234'])
    await edit({ n: '不该存', url: 'http://127.0.0.1:9' }); assert.equal(ev().bad.at, 'url'); assert.deepEqual([now().n, now().url], ['我的中转站', v.url])
    s.state.key = 'sk-new-5678'; await edit({ n: '新名字', key: 'sk-new-5678' }); assert.equal(ev().bad, undefined); assert.deepEqual([now().n, key(), now().bad], ['新名字', 'sk-new-5678', undefined]); assert.equal(s.seen.length, n, '不发消息')
  })
  it('每轮上限用设置里的那个', async ({ app, s, add, say, done, last }) => { await app.do({ c: 'set', most: 5 }); await app.do({ c: 'set', most: 7 }); assert.equal(app.set.most, 5); const v = await add(); s.state.loop = true; const c = await done(await say(v, '一直做')); assert.ok(s.seen.length <= 5); assert.equal(last(c).use.max, 5) })
  it('停用、删除以后不再用，也不换成别的', async ({ app, s, add, say, talk, done, last, keys }) => {
    const v = await add(), c = await done(await say(v, '你好')); await app.do({ c: 'svc', do: 'on', id: v.id, on: false }); await talk('你好', { id: c.id, to: 'harness' }); assert.equal(last(c).err.x, '测试服务 已停用')
    await app.do({ c: 'svc', do: 'drop', id: v.id }); assert.equal(keys.size, 0); assert.deepEqual(app.set.svcs, []); await talk('你好', { id: c.id, to: 'harness' }); assert.equal(last(c).err.x, '这个服务已删除'); assert.equal(s.seen.length, 1); assert.equal(c.items.find((z) => z.k === 'ag').n, '测试服务', '以前说过的还写着名字')
  })
  it('旧的 Harness 认不得服务，不交给它', async ({ app, root, s, add, say, last }) => {
    const v = await add(), old = join(root, 'old-harness'); writeFileSync(old, `#!/bin/sh\necho "$@" >> ${JSON.stringify(join(root, 'ran'))}\n[ "$1" = --version ] && echo 0.1.0 || echo '{"ready":true,"model":"other"}'\n`); chmodSync(old, 0o755); app.bins.harness = old; await app.look()
    const c = await say(v, '你好'); assert.equal(last(c).err.x, '需要更新 Harness'); assert.ok(!readFileSync(join(root, 'ran'), 'utf8').includes('serve')); assert.equal(s.seen.length, 0)
  })
  it('立即压缩：点了才做，做完记一条', async ({ app, s, add, say, talk, done }) => {
    const v = await add(), c = await done(await say(v, '第一句')); for (const t of ['第二句', '第三句', '第四句']) { await talk(t, { id: c.id, to: 'harness' }); await done(c) } const n = s.seen.length; await app.do({ c: 'pack', id: c.id, a: 'harness' })
    const tip = app.ev.filter((e) => e.e === 'tip').at(-1), pack = c.items.findLast((z) => z.k === 'ag').pack; assert.ok(pack?.length === 1 ? s.seen.length > n : /没有可压缩的内容/.test(tip?.x), JSON.stringify([pack, tip])); assert.equal(app.packs.size, 0)
  })
})

test('密钥里只能有看得见的英文、数字和符号', async () => { for (const [k, ok] of [['sk-1"$`\\', true], ['', false], ['a b', false], ['a\nb', false], ['密钥', false], ['x'.repeat(1801), false]]) assert.equal(isKey(k), ok, k); const m = memory(); assert.equal(await m.put('a', 'x y'), false); assert.equal(await m.get('a'), undefined) })

test('下载 Harness：内容对得上才装，装好能用，卸得干净', { skip: parseInt(process.versions.node) < 26 || !find('npm', PATH) ? '需要 Node 26 和 npm' : false }, async () => {
  const root = mkdtempSync(join(tmpdir(), 'moyyi-kit-')), dir = join(root, 'programs'), pkg = join(root, 'package'); mkdirSync(pkg)
  writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: 'moyyi-harness', version: '9.9.9', bin: { 'moyyi-harness': 'main.js' }, scripts: { postinstall: `touch ${join(root, 'ran')}` } })); writeFileSync(join(pkg, 'main.js'), "#!/usr/bin/env node\nconsole.log('9.9.9')\n"); execFileSync('/usr/bin/tar', ['-czf', join(root, 'h.tgz'), '-C', root, 'package'])
  const data = readFileSync(join(root, 'h.tgz')), sha = createHash('sha256').update(data).digest('hex'), web = createServer((q, r) => q.url === '/h.tgz' ? r.end(data) : (r.writeHead(404), r.end())); await new Promise((ok) => web.listen(0, '127.0.0.1', ok)); const url = `http://127.0.0.1:${web.address().port}/h.tgz`
  const kit = (from) => new Kit({ dir, env: { ...process.env, PATH }, path: root, from }), k = kit({ v: '9.9.9', url, sha }); k.path = PATH.split(':').filter((p) => !existsSync(join(p, 'moyyi-harness'))).join(':'); const at = async (o, x = k.path) => { const j = kit({ v: '9.9.9', url, sha, ...o }); j.path = x; return j.get().then(() => undefined, (e) => [e.at, e.x]) }
  try {
    assert.deepEqual(await at({ sha: '0'.repeat(64) }), ['get', '下载的文件不完整，已经删除，请重新下载。']); assert.deepEqual(await at({ url: url + '1' }), ['get', '无法连接 GitHub，请检查网络后重新下载。']); assert.deepEqual(await at({ url: '' }), ['get', '暂时没有可以下载的 Harness，请稍后再试。'])
    const old = join(root, 'old'); mkdirSync(old); writeFileSync(join(old, 'node'), '#!/bin/sh\necho v24.21.0\n'); chmodSync(join(old, 'node'), 0o755); assert.deepEqual(await at({}, old), ['node', 'Harness 需要 Node 26 或更高版本，这台电脑上是 24.21。']); assert.deepEqual(readdirSync(dir), [])
    assert.equal(k.now, undefined); const [a, b] = await Promise.all([k.get(), k.get()]); assert.equal(a, b); assert.equal(await ask(a, ['--version'], { ...process.env, PATH }), '9.9.9'); assert.ok(!existsSync(join(root, 'ran')), '不跑安装脚本'); assert.equal(await k.pick(), a); assert.ok(k.mine(a)); assert.deepEqual(readdirSync(dir), ['harness-9.9.9']); k.clean(); assert.equal(await k.pick(), a)
    k.drop(); assert.deepEqual(readdirSync(dir), []); assert.equal(await k.pick(), undefined)
  } finally { web.close(); rmSync(root, { recursive: true, force: true }) }
})
