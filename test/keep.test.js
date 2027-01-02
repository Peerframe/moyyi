// 假的“新版”：外面套一层，里面还是真的 claude，这样能一样一样地弄坏它
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { installed, newer } from '../core/agents.js'
import { Keep } from '../core/keep.js'
import { bins, it, plug } from './kit.js'

const wrap = (v, how) => `#!/usr/bin/env node
const { spawn } = require('node:child_process'), a = process.argv.slice(2), how = '${how}'
if (a[0] === '--version') { console.log('${v} (Claude Code)'); process.exit() }
if (how === 'dead') { console.error('新版打不开'); process.exit(1) }
if (how === 'loose') a[a.indexOf('--settings') + 1] = '{}'
const odd = how === 'mute' || how === 'loose', p = spawn('${bins.claude}', a, { stdio: [odd ? 'pipe' : 'inherit', 'inherit', 'inherit'] }); p.on('exit', (c) => process.exit(c ?? 0))
if (odd) { let b = ''; process.stdin.on('data', (d) => { b += d; let i; while ((i = b.indexOf('\\n')) >= 0) { const m = JSON.parse(b.slice(0, i)); b = b.slice(i + 1); if (how === 'mute' && m.request?.hooks) m.request.hooks = {}; if (how === 'loose' && m.response?.response?.hookSpecificOutput?.permissionDecision === 'ask') m.response.response = {}; p.stdin.write(JSON.stringify(m) + '\\n') } }).on('end', () => p.stdin.end()) }
`
const NOTE = "export const before = async (s, m) => { m.state.n = (m.state.n ?? 0) + 1 }"
/** 装一个 1.0.0，再开 Moyyi */
async function rig({ app, root }) {
  const bin = join(root, 'bin'); mkdirSync(bin); const put = (v, how = 'fine') => { writeFileSync(join(bin, 'claude'), wrap(v, how)); chmodSync(join(bin, 'claude'), 0o755) }; put('1.0.0')
  const keep = new Keep({ dir: join(root, 'data/programs'), env: app.env, path: bin, plugs: app.plugs, ags: ['claude'] }); app.keep = keep; keep.put = (a, b) => { app.bins[a] = b }; app.bins = { ...app.bins, ...await keep.open() }; assert.equal(app.bins.claude, join(bin, 'claude'), '第一次先直接用，不让你等'); await keep.check(); return { keep, put, bin, up: () => keep.view('claude') }
}
test.describe('新版先试再换', { concurrency: 4 }, () => {
  it('自己留一份：电脑上换了新的，用的还是原来那个', async (k) => {
    const { app, talk, done, last } = k, { put, keep } = await rig(k), old = app.bins.claude; assert.ok(old.startsWith(join(k.root, 'data/programs/claude-1.0.0'))); put('2.0.0', 'dead')
    const c = await done(await talk('帮我修好')); assert.equal(last(c).err, undefined); assert.equal((await new Keep({ dir: keep.dir, env: app.env, path: keep.path, plugs: app.plugs, ags: ['claude'] }).open()).claude, old, '重开也是')
  })
  it('合得上：你点了才换；能退回来，退了还能再换', async (k) => {
    const { app, talk, done, last } = k, { keep, put, up } = await rig(k), old = app.bins.claude; await plug(app, '记一次数', NOTE); put('2.0.0'); await keep.check(); assert.deepEqual(up(), { busy: undefined, n: 1, prev: undefined, up: { v: '2.0.0', why: undefined, bad: undefined, left: undefined } }); assert.equal(app.bins.claude, old)
    await app.do({ c: 'turn', a: 'claude', to: 'new' }); assert.match(app.bins.claude, /claude-2\.0\.0/); assert.equal(up().prev, '1.0.0'); assert.equal(up().up, undefined); assert.equal(app.agents.claude.version, '2.0.0'); assert.equal(last(await done(await talk('帮我修好'))).err, undefined)
    await app.do({ c: 'turn', a: 'claude', to: 'old' }); assert.equal(app.bins.claude, old); assert.equal(up().up.v, '2.0.0'); await keep.check(); assert.equal(up().up.left, 1, '退回来以后不催你'); await app.do({ c: 'turn', a: 'claude', to: 'new' }); assert.match(app.bins.claude, /claude-2\.0\.0/)
  })
  it('新版不再告诉插件：说出是哪个插件，不让换；插件关了也不行', async (k) => {
    const { app } = k, { keep, put, up } = await rig(k), old = app.bins.claude, p = await plug(app, '改文件前，先留一份', NOTE); put('2.0.0', 'mute'); await keep.check(); assert.deepEqual(up().up.bad, [{ id: p.id, t: '改文件前，先留一份', why: '修改文件前、运行命令前不再通知插件' }]); await app.do({ c: 'turn', a: 'claude', to: 'new' }); assert.equal(app.bins.claude, old)
    app.plugs.off(p); await keep.check(); assert.equal(up().up.bad, undefined); assert.match(up().up.why, /插件无法运行/); await app.do({ c: 'turn', a: 'claude', to: 'new' }); assert.equal(app.bins.claude, old)
  })
  it('新版删东西不先问、或者打不开：不让换', async (k) => { const { app } = k, { keep, put, up } = await rig(k), old = app.bins.claude; put('2.0.0', 'loose'); await keep.check(); assert.match(up().up.why, /删除文件前不再询问/); put('2.0.1', 'dead'); await keep.check(); assert.equal(up().up.v, '2.0.1'); assert.match(up().up.why, /新版打不开/); await app.do({ c: 'turn', a: 'claude', to: 'new' }); assert.equal(app.bins.claude, old); assert.deepEqual(readdirSync(keep.dir).filter((d) => d.startsWith('claude-')).sort(), ['claude-1.0.0', 'claude-2.0.1'], '不用的不留') })
  it('插件本来就坏的，不怪新版', async (k) => { const { app } = k, { keep, put, up } = await rig(k); await plug(app, '早就坏了', "export const before = async (s) => { if (s.ws.includes('moyyi-try-')) throw new Error('坏的') }"); put('2.0.0'); await keep.check(); assert.equal(up().up.bad, undefined); assert.equal(up().up.why, undefined) })
  it('试过的不再试；插件变了才重试；试的时候不动插件存的东西', async (k) => {
    const { app } = k, { keep, put, up } = await rig(k), p = await plug(app, '记一次数', NOTE); let n = 0; keep.seen = () => { if (keep.rec.claude.busy) n++ }; put('2.0.0'); await keep.check(); await keep.check(); assert.equal(n, 1); assert.ok(!existsSync(app.plugs.at(p, 'data/.state.json'))); await plug(app, '又一个', NOTE); await keep.check(); assert.equal(n, 2); assert.equal(up().n, 2)
  })
  it('旧的、一样的不理；卸掉了就是没有', async (k) => { const { keep, put, bin, up } = await rig(k); put('0.9.0'); await keep.check(); put('1.0.0'); await keep.check(); assert.equal(up().up, undefined); rmSync(join(bin, 'claude')); assert.equal((await keep.open()).claude, undefined) })
  it('试到一半退出：不留进程，也不留临时文件夹', async (k) => { const { app, root, until } = k, { keep, put, up } = await rig(k); put('2.0.0'); const w = keep.check(); await until(() => keep.stop); const t = readdirSync(tmpdir()).filter((d) => d.startsWith('moyyi-try-')); assert.ok(t.length); await new Promise((r) => setTimeout(r, 300)); keep.quit(); app.quit(); await w; assert.equal(up().up, undefined, '没试完不算数'); assert.deepEqual(execFileSync('/bin/ps', ['-axo', 'command'], { encoding: 'utf8' }).split('\n').filter((l) => l.includes(root + '/data/programs')), []) })
  it('npm 装的：整个包一起留', async ({ app, root }) => {
    const pkg = join(root, 'g/node_modules/@x/claude'), bin = join(root, 'bin'); mkdirSync(join(pkg, 'bin'), { recursive: true }); mkdirSync(bin); writeFileSync(join(pkg, 'v.js'), "module.exports = '3.1.0'"); writeFileSync(join(pkg, 'bin/c.js'), "#!/usr/bin/env node\nconsole.log(require('../v.js') + ' (Claude Code)')"); chmodSync(join(pkg, 'bin/c.js'), 0o755)
    const keep = new Keep({ dir: join(root, 'data/programs'), env: app.env, path: bin, plugs: app.plugs, ags: ['claude'] }), got = await keep.take('claude', { bin: join(pkg, 'bin/c.js'), v: '3.1.0' }); assert.ok(got.bin.endsWith('claude-3.1.0/claude/bin/c.js')); assert.equal(await keep.take('claude', { bin: join(pkg, 'bin/c.js'), v: '9.9.9' }), undefined, '跑起来对不上就不留')
  })
})
test('版本谁新', async () => {
  const up = [['0.180.0', '0.163.0'], ['0.180.0-alpha.6', '0.180.0-alpha.5.1'], ['0.180.0-alpha.5.1', '0.180.0-alpha.5'], ['0.180.0', '0.180.0-alpha.9'], ['2.1.10', '2.1.9'], ['1.0.0', undefined]]; for (const [a, b] of up) { assert.equal(newer(a, b), true, `${a} > ${b}`); assert.equal(newer(b, a), false, `${b} < ${a}`) } assert.equal(newer('1.2.3', '1.2.3'), false); assert.equal(await installed('claude', '/nowhere', process.env), undefined)
})
