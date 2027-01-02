import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { unmark } from '../core/say.js'
import { cx, it, running, who } from './kit.js'

test.describe('跟 Codex 说话', { concurrency: 4 }, () => {
  it('改文件：过程、改动', async ({ ws, talk, done, last, said }) => {
    const c = await done(await talk(...cx('帮我修好首屏，谢谢'))), z = last(c); assert.equal(z.a, 'codex'); assert.match(said(z), /修好了/); assert.deepEqual(z.parts.filter((p) => p.kind).map((p) => p.kind), ['find', 'edit']); assert.deepEqual(z.files.map((f) => [f.p, f.add, f.by]), [['hero.css', 3, undefined]]); assert.ok(existsSync(join(ws, 'hero.css'))); assert.equal(c.items.at(-1).k, 'ag')
  })
  it('写给它自己看的标记，不露给你', async ({ talk, done, last }) => {
    const c = await done(await talk(...cx('照说：' + JSON.stringify('::browser-complete{title="预览不可用"}')))), z = last(c); assert.deepEqual(z.parts.filter((p) => !p.kind).map((p) => p.x), ['看完了。']); assert.ok(z.parts.some((p) => p.kind))
    await talk('照说：' + JSON.stringify('先看目录。\n\n::git-stage{cwd="/x"}\n\n再说。'), { id: c.id, to: 'codex' }); await done(c); assert.equal(last(c).parts.find((p) => !p.kind).x.replace(/\n+/g, '|'), '先看目录。|再说。')
  })
  it('删东西先问，允许才删', async ({ app, ws, talk, done, ask, last }) => { const c = await talk(...cx('删掉 old')), a = await ask(c); assert.equal(a.t, '请求删除文件'); assert.equal(a.code, 'rm -rf ./old'); assert.ok(existsSync(join(ws, 'old'))); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true }); await done(c); assert.ok(!existsSync(join(ws, 'old'))); assert.deepEqual(last(c).files.map((f) => [f.p, f.gone]), [['old/a.txt', 1]]) })
  it('不同意就不删', async ({ app, ws, talk, done, ask, last }) => { const c = await talk(...cx('删掉 old')), a = await ask(c); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c); assert.ok(existsSync(join(ws, 'old'))); assert.equal(last(c).parts.find((p) => p.kind === 'run').said, 2) })
  it('以前存过“以后都允许”，删东西照样问', async ({ app, root, ws, talk, done, ask }) => { mkdirSync(join(root, 'codex/rules')); writeFileSync(join(root, 'codex/rules/default.rules'), 'prefix_rule(pattern=["rm"], decision="allow")\n'); const c = await talk(...cx('删掉 old')), a = await ask(c); assert.equal(a.t, '请求删除文件'); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c); assert.ok(existsSync(join(ws, 'old'))) })
  it('用改文件的工具删，也先问', async ({ app, ws, talk, done, ask }) => { const c = await talk(...cx('去掉：README.md')), a = await ask(c); assert.equal(a.t, '请求删除文件'); assert.equal(a.code, '删除 README.md'); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c); assert.ok(existsSync(join(ws, 'README.md'))) })
  it('工作区外面的文件、没见过的命令先问', async ({ app, ws, talk, done, ask }) => { const c = await talk(...cx('写到外面')), a = await ask(c); assert.equal(a.t, '请求修改工作区外的文件'); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c); assert.ok(!existsSync(ws + '-outside.txt')); await talk('联网看看', { id: c.id, to: 'codex' }); const b = await ask(c); assert.equal(b.t, '请求运行命令'); await app.do({ c: 'answer', id: c.id, ask: b.id, ok: false }); await done(c) })
  it('等你点头时直接打字，它听得到', async ({ ws, model, talk, done, ask }) => { const c = await talk(...cx('删掉 old')); await ask(c); await talk('先别动', { id: c.id, to: 'codex' }); await done(c); assert.ok(existsSync(join(ws, 'old'))); assert.deepEqual(who(c), ['me', 'codex', 'me', 'codex']); assert.ok(model.seen.some((x) => x.said === '先别动')) })
  it('仅可查看：写不了，也不问', async ({ ws, talk, done, last }) => { const c = await done(await talk(...cx('能改吗', { perm: 'view' }))); assert.ok(!existsSync(join(ws, 'nope.txt'))); assert.equal(last(c).parts.some((p) => p.said), false); await talk('跑：echo x > made.txt', { id: c.id, to: 'codex', perm: 'view' }); await done(c); assert.ok(!existsSync(join(ws, 'made.txt'))) })
  it('完全放手：不再询问，直接执行', async ({ ws, talk, done }) => { await done(await talk(...cx('删掉 old', { perm: 'free' }))); assert.ok(!existsSync(join(ws, 'old'))) })
  it('停下，命令也停，还能接着说', async ({ app, ws, talk, done, last, said, until }) => { const c = await talk(...cx('慢慢来，暗号是蓝鲸，', { perm: 'free' })); await until(() => running(ws)); const t = Date.now(); await app.do({ c: 'stop', id: c.id }); await done(c); assert.ok(Date.now() - t < 4000); assert.match(last(c).cut, /已停止/); await until(() => !running(ws)); await talk('刚才的暗号是什么', { id: c.id, to: 'codex' }); await done(c); assert.equal(said(last(c)), '暗号是蓝鲸。'); assert.deepEqual(who(c), ['me', 'codex', 'me', 'codex']) })
  it('关掉重开，接着上次说', async ({ app, open, talk, done, last, said }) => { const c = await done(await talk(...cx('记住，暗号是海豚，'))); app.quit(); const b = open(), d = b.chats.get(c.id); await talk('刚才的暗号是什么', { id: c.id, app: b, to: 'codex' }); await done(d, b); assert.equal(said(last(d)), '暗号是海豚。') })
  it('Codex 那边的记录没了，也能接着说', async ({ root, talk, done, last, said }) => { const c = await done(await talk(...cx('记住，暗号是企鹅，'))); for (const d of ['sessions', 'archived_sessions']) rmSync(join(root, 'codex', d), { recursive: true, force: true }); for (const f of readdirSync(join(root, 'codex')).filter((f) => /sqlite/.test(f))) rmSync(join(root, 'codex', f), { force: true }); await talk('刚才的暗号是什么', { id: c.id, to: 'codex' }); await done(c); assert.equal(said(last(c)), '暗号是企鹅。') })
  it('做的时候补一句话', async ({ model, talk, done, last, until }) => { const c = await talk(...cx('帮我修好')); await until(() => last(c).parts.some((p) => p.kind)); await talk('手机上也看看', { id: c.id, to: 'codex' }); await done(c); assert.deepEqual(who(c).slice(0, 4), ['me', 'codex', 'me', 'codex']); assert.ok(c.items.every((z) => !z.live)); assert.ok(model.seen.some((x) => x.said.includes('手机上也看看'))) })
  it('没登录、没额度说清楚；登好再试，话不重复', async ({ app, model, talk, done, last, said }) => { model.state.codex = 'login'; const c = await done(await talk(...cx('你好'))); assert.equal(last(c).err.kind, 'login'); model.state.codex = 'limit'; await app.do({ c: 'again', id: c.id }); await done(c); assert.equal(last(c).err.kind, 'limit'); model.state.codex = ''; await app.do({ c: 'again', id: c.id }); await done(c); assert.deepEqual(who(c), ['me', 'codex']); assert.equal(said(last(c)), '收到：你好') })
  it('按量计费的密钥不用', async ({ app, model, talk, last }) => { app.agents = { codex: { found: true, login: true, how: 'key' } }; const c = await talk(...cx('你好')); assert.equal(last(c).err.key, 1); assert.equal(model.seen.length, 0) })
  it('图片送得到', async ({ talk, done, last, said }) => { const data = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='; const c = await done(await talk(...cx('看看这个', { att: [{ n: '截图', type: 'image/png', data }] }))); assert.match(said(last(c)), /看到 1 张图。看看这个/) })
  it('会员额度用完、开始扣点数：马上停', async ({ model, talk, done, last }) => {
    const h = (p, has) => ({ 'x-codex-primary-used-percent': p, 'x-codex-primary-window-minutes': '300', 'x-codex-primary-reset-at': String(Math.floor(Date.now() / 1000) + 3600), 'x-codex-credits-has-credits': has, 'x-codex-credits-unlimited': 'false' })
    model.state.head = h('40', 'true'); const c = await done(await talk(...cx('你好'))); assert.equal(last(c).err, undefined); model.state.head = h('100', 'true'); await talk('你好', { id: c.id, to: 'codex' }); await done(c); assert.equal(last(c).err.kind, 'limit'); assert.equal(last(c).err.paid, 1)
  })
  it('程序太旧，用不了设置的模型：说清楚', async ({ model, talk, done, last }) => { model.state.codex = 'old'; const c = await done(await talk(...cx('你好'))); assert.equal(last(c).err.x, 'Codex 不支持当前设置的模型'); assert.match(last(c).err.more, /版本过旧/) })
})

test('Codex 的标记：状态收走，有内容的换成普通文字，代码不动', () => {
  const at = (p) => p.replace('/w/', ''), whole = (x) => { const f = unmark(at); return f(x) + f('', true) }, bit = (x) => { const f = unmark(at); return [...x].map((c) => f(c)).join('') + f('', true) }
  for (const [x, y] of [
    ['::browser-complete{title="检测到浏览器预览不可用"}', ''],
    ['::git-stage{cwd="/w"} ::git-commit{cwd="/w" n=2}', ''],
    ['好了。\n::archive{reason="带 } 和 \\" 也算一个"}\n下一步。', '好了。\n\n下一步。'],
    ['见 :codex-file-citation{path="/w/表.xlsx" purpose="source"}。', '见 `表.xlsx`。'],
    [':codex-file-citation{path="https://docs.example.com/d/1" purpose="output"}', '[docs.example.com](https://docs.example.com/d/1)'],
    [':codex-followup[用我的数据做一份]{prompt="x"}', '用我的数据做一份'],
    ['::code-comment{title="[P2] 少算一个" body="循环多走一步" file="/w/a.js" start=10 end=11}', '**[P2] 少算一个** 循环多走一步 `a.js:10`'],
    // 长得像，其实不是
    ['a::before{content:"";width:8px}', 'a::before{content:"";width:8px}'], ['::placeholder{color:#666}', '::placeholder{color:#666}'], ['std::vector{a="b"}', 'std::vector{a="b"}'],
    ['写成 `::x{a="b"}` 就行', '写成 `::x{a="b"}` 就行'], ['```\n::x{a="b"}\n```\n::x{a="b"}', '```\n::x{a="b"}\n```\n'],
    ['说明: 时间 9:30，注意::', '说明: 时间 9:30，注意::'], ['没写完 ::browser-complete{title="断', '没写完 ::browser-complete{title="断'],
  ]) { assert.equal(whole(x), y); assert.equal(bit(x), y) }
  // 平常的字到了就给，不用等这一行写完
  const f = unmark(at); assert.equal(f('正在看'), '正在看'); assert.equal(f('首页::'), '首页'); assert.equal(f('，好'), '::，好')
})
