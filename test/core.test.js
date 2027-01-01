import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { title } from '../core/app.js'
import { it, running } from './kit.js'

test.describe('跟 Claude Code 说话', { concurrency: 4 }, () => {
  it('改文件：过程、改动', async ({ app, ws, talk, done, last, said }) => {
    const c = await done(await talk('帮我修好首屏，谢谢')), z = last(c)
    assert.equal(c.t, '帮我修好首屏'); assert.match(said(z), /修好了/); assert.deepEqual(z.parts.filter((p) => p.kind).map((p) => p.kind), ['run', 'edit'])
    assert.equal(z.files[0].p, 'hero.css'); assert.equal(z.files[0].add, 3); assert.ok(existsSync(join(ws, 'hero.css'))); assert.equal(z.asks.length, 0); assert.equal(z.live, false)
    assert.equal(z.files[0].by, undefined); assert.equal(c.items.at(-1).k, 'ag'); assert.equal(app.brief(c).wait, false); assert.equal(app.brief(c).new, 1); await app.do({ c: 'open', id: c.id }); assert.equal(app.brief(c).new, undefined)
  })
  it('删东西先问，允许才删', async ({ app, ws, talk, done, ask }) => {
    const c = await talk('删掉 old'), a = await ask(c); assert.equal(a.t, '请求删除文件'); assert.equal(a.code, 'rm -rf ./old'); assert.ok(existsSync(join(ws, 'old'))); assert.equal(app.brief(c).wait, true)
    await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true }); await done(c); assert.ok(!existsSync(join(ws, 'old')))
  })
  it('不同意就不删', async ({ app, ws, talk, done, ask, last }) => {
    const c = await talk('删掉 old'), a = await ask(c); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c)
    assert.ok(existsSync(join(ws, 'old'))); assert.equal(last(c).parts.find((p) => p.kind === 'run').said, 2)
  })
  it('等你点头时直接打字，等于不同意并告诉它', async ({ ws, talk, done, ask }) => {
    const c = await talk('删掉 old'); await ask(c); await talk('先别动', { id: c.id }); await done(c); assert.ok(existsSync(join(ws, 'old'))); assert.deepEqual(c.items.map((z) => z.k), ['me', 'ag', 'me', 'ag'])
  })
  it('工作区外面的文件先问', async ({ app, ws, talk, done, ask }) => {
    const c = await talk('写到外面'), a = await ask(c); assert.equal(a.t, '请求修改工作区外的文件'); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c); assert.ok(!existsSync(ws + '-outside.txt'))
  })
  it('没见过的命令先问', async ({ app, talk, done, ask }) => { const c = await talk('联网看看'), a = await ask(c); assert.equal(a.t, '请求运行命令'); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c) })
  it('仅可查看：改文件的工具根本没有', async ({ ws, model, talk, done }) => { const c = await done(await talk('能改吗', { perm: 'view' })); assert.ok(!existsSync(join(ws, 'nope.txt'))); assert.ok(!model.seen[0].tools.some((t) => /Bash|Write|Edit/.test(t))); assert.notEqual(c.items.at(-1).k, 'end') })
  it('完全放手：不再询问，直接执行', async ({ ws, talk, done }) => { await done(await talk('删掉 old', { perm: 'free' })); assert.ok(!existsSync(join(ws, 'old'))) })
  it('停下，还能接着说', async ({ app, ws, talk, done, last, said, until }) => {
    const c = await talk('慢慢来，暗号是蓝鲸，', { perm: 'free' }); await until(() => running(ws)); const t = Date.now(); await app.do({ c: 'stop', id: c.id }); await done(c); assert.ok(Date.now() - t < 4000); assert.match(last(c).cut, /已停止/)
    await until(() => !running(ws))
    await talk('刚才的暗号是什么', { id: c.id }); await done(c); assert.equal(said(last(c)), '暗号是蓝鲸。')
  })
  it('关掉重开，接着上次说', async ({ app, open, talk, done, last, said }) => {
    const c = await done(await talk('记住，暗号是海豚，')); app.quit(); const b = open(), d = b.chats.get(c.id); assert.equal(d.items.length, 2)
    await talk('刚才的暗号是什么', { id: c.id, app: b }); await done(d, b); assert.equal(said(last(d)), '暗号是海豚。')
  })
  it('做到一半关掉，重开后说明停在哪', async ({ app, ws, open, talk, last, until }) => { const c = await talk('慢慢来', { perm: 'free' }); await until(() => running(ws)); app.quit(); await until(() => !running(ws)); const d = open().chats.get(c.id); assert.equal(last(d).live, false); assert.match(last(d).cut, /被中断/) })
  it('Claude Code 那边的记录没了，也能接着说', async ({ root, talk, done, last, said }) => { const c = await done(await talk('记住，暗号是企鹅，')); rmSync(join(root, 'cfg/projects'), { recursive: true }); await talk('刚才的暗号是什么', { id: c.id }); await done(c); assert.equal(said(last(c)), '暗号是企鹅。') })
  it('做的时候补一句话', async ({ talk, done, last, said, until }) => { const c = await talk('帮我修好'); await until(() => last(c).parts.some((p) => p.kind)); await talk('手机上也看看', { id: c.id }); await done(c); assert.deepEqual(c.items.map((z) => z.k).slice(0, 4), ['me', 'ag', 'me', 'ag']); assert.ok(c.items.every((z) => !z.live)); assert.ok(said(last(c))) })
  it('补话时上一段在界面上也停了', async ({ app, talk, done, last, until }) => {
    // 照界面的办法只听事件，最后要和核心里的一样。补话前先等攒着的更新都送完，免得被顺带盖过去
    const shown = () => { let l = []; for (const m of app.ev) { if (m.e === 'open') l = structuredClone(m.items); if (m.e === 'item') { const i = l.findIndex((z) => z.id === m.item.id); if (i < 0) l.push(m.item); else l[i] = m.item } } return l }
    const emit = app.emit; app.emit = (m) => emit(structuredClone(m))
    const c = await talk('慢慢来', { perm: 'free' }); await until(() => last(c).parts.some((p) => p.on)); await new Promise((r) => setTimeout(r, 200)); await talk('手机上也看看', { id: c.id })
    await until(() => shown().filter((z) => z.k === 'ag').length === 2); assert.equal(shown().find((z) => z.k === 'ag').live, false); await app.do({ c: 'stop', id: c.id }); await done(c)
  })
  it('一个字没说就补话，不留空段', async ({ talk, done }) => { const c = await talk('你好'); await talk('手机上也看看', { id: c.id }); await done(c); assert.deepEqual(c.items.map((z) => z.k), ['me', 'me', 'ag']) })
  it('没登录马上说，不闷头重试', async ({ app, talk, done, last }) => { const t = Date.now(), c = await done(await talk('没登录')); assert.equal(last(c).err.kind, 'login'); assert.ok(Date.now() - t < 6000); assert.equal(app.brief(c).wait, true) })
  it('额度用完说清楚', async ({ talk, done, last }) => { const c = await done(await talk('没额度')); assert.equal(last(c).err.kind, 'limit') })
  it('登好以后再试一次，话不重复', async ({ app, model, talk, done, last, said }) => {
    model.state.down = 'login'; const c = await done(await talk('你好')); assert.equal(last(c).err.kind, 'login'); model.state.down = ''
    await app.do({ c: 'again', id: c.id }); await done(c); assert.deepEqual(c.items.map((z) => z.k), ['me', 'ag']); assert.equal(said(last(c)), '收到：你好')
  })
  it('做到一半没额度，恢复后接着做', async ({ app, model, talk, done, ask, last, said }) => {
    const c = await talk('删掉 old'), a = await ask(c); model.state.down = 'limit'; await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c); assert.equal(last(c).err.kind, 'limit'); model.state.down = ''
    await app.do({ c: 'again', id: c.id }); await done(c); assert.deepEqual(c.items.map((z) => z.k), ['me', 'ag', 'me', 'ag']); assert.equal(said(last(c)), '收到：接着做')
  })
  it('换默认的权限只管新对话，正在跑的照实显示', async ({ app, ws, talk, done, until, last }) => {
    const c = await talk('慢慢来', { perm: 'free' }); await until(() => running(ws)); await app.do({ c: 'set', perm: 'view' }); assert.equal(app.brief(c).perm, 'free'); await app.do({ c: 'stop', id: c.id }); await done(c); assert.equal(app.brief(c).perm, 'free'); assert.equal((await done(await talk('你好'))).perm, undefined)
  })
  it('命令改的、删的文件也列进改动', async ({ app, talk, done, ask, last }) => {
    const c = await done(await talk('跑：echo 新的 > README.md && cp README.md copy.md')), f = last(c).files; assert.deepEqual(f.map((x) => [x.p, x.add, x.del, x.by]), [['README.md', 1, 1, 1], ['copy.md', 1, 0, 1]]); assert.equal(c.items.at(-1).k, 'ag')
    const d = await talk('删掉 old', { id: c.id }), a = await ask(d); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: true }); await done(c); assert.deepEqual(last(c).files.map((x) => [x.p, x.gone]), [['old/a.txt', 1]])
  })
  it('没跑命令时，你自己改的不算在它头上', async ({ ws, model, talk, done, last, until }) => { const c = await talk('你好'); await until(() => model.seen.length); writeFileSync(join(ws, 'mine.txt'), '我写的'); await done(c); assert.deepEqual(last(c).files, []); assert.equal(c.items.at(-1).k, 'ag') })
  it('只看不改时不记文件状态，什么都不列', async ({ talk, done, last }) => { const c = await done(await talk('你好', { perm: 'view' })); assert.deepEqual(last(c).files, []) })
  it('图片送得到，存在旁边，重开还在', async ({ app, open, root, talk, done, last, said }) => {
    const data = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', c = await done(await talk('看看这个', { att: [{ n: '截图', type: 'image/png', data }] })); assert.match(said(last(c)), /看到 1 张图：image\/(png|jpeg|webp)。看看这个/)
    assert.ok(!JSON.stringify(c).includes(data)); app.quit(); const b = open(); await b.do({ c: 'pic', id: c.id, f: b.chats.get(c.id).items[0].att[0].f }); assert.equal(b.ev.at(-1).url, 'data:image/png;base64,' + data)
    b.ev.length = 0; await b.do({ c: 'pic', id: c.id, f: '../../settings.json' }); assert.equal(b.ev.length, 0)
    const only = await done(await talk('', { app: b, att: [{ n: '只有图', type: 'image/png', data }] }), b); assert.equal(only.t, '只有图'); assert.match(said(last(only)), /看到 1 张图/)
  })
  it('附文件只送位置；坏的附件不送', async ({ ws, model, talk, done }) => { await done(await talk('看看', { att: [{ path: join(ws, 'README.md') }, { path: '/没有这个' }, { type: 'text/html', data: 'PGI+' }] })); assert.match(model.seen[0].said, /看看\n\n附上的文件：\n.*README\.md$/) })
  it('改名、删对话：文件不动，在做的删不掉', async ({ app, root, ws, talk, done, until, last }) => {
    const c = await talk('慢慢来', { perm: 'free' }); await until(() => last(c).parts.some((p) => p.on)); await app.do({ c: 'del', id: c.id }); assert.ok(app.chats.has(c.id)); await app.do({ c: 'stop', id: c.id }); await done(c)
    await app.do({ c: 'name', id: c.id, t: '  新 名字 \n' }); assert.equal(c.t, '新 名字'); await app.do({ c: 'name', id: c.id, t: ' ' }); assert.equal(c.t, '新 名字')
    await app.do({ c: 'del', id: c.id }); assert.ok(!existsSync(join(root, 'data/chats', c.id + '.json'))); assert.ok(existsSync(join(ws, 'README.md'))); await new Promise((r) => setTimeout(r, 700)); assert.ok(!existsSync(join(root, 'data/chats', c.id + '.json')))
    await talk('还在吗', { id: c.id }); assert.equal(app.chats.size, 0)
  })
  it('还没送出去就停下，马上停', async ({ app, talk, done, last }) => { const c = await talk('慢慢来'); await app.do({ c: 'stop', id: c.id }); const t = Date.now(); await done(c); assert.ok(Date.now() - t < 1500); assert.match(last(c).cut, /已停止/) })
  it('同一个文件夹的写任务排队，共用快照，最后不留临时文件', async ({ app, ws, talk, done, until, last }) => {
    const [a, b] = [await talk('慢慢来', { perm: 'free' }), await talk('帮我修好')]; const mine = app.snaps.get(ws); assert.equal(app.runs.get(a.id).snap, mine); assert.ok(app.runs.get(b.id).waiting)
    await app.do({ c: 'stop', id: a.id }); await done(a); await done(b); assert.ok(last(b).files.some((f) => f.p === 'hero.css')); const d = mine.dir; assert.ok(existsSync(d)); app.quit(); assert.ok(!existsSync(d))
  })
  it('文件夹太大比不了，照实说', async ({ ws, talk, done, last }) => { mkdirSync(join(ws, 'm')); for (let i = 0; i < 8100; i++) writeFileSync(join(ws, 'm', '' + i), ''); const c = await done(await talk('跑：echo 新 > README.md')); assert.equal(last(c).part, 1); const d = await done(await talk('你好')); assert.equal(last(d).part, undefined) })
  it('上次崩掉留下的文件状态，启动时清掉', async ({ open, root }) => { mkdirSync(join(root, 'data/snaps/s-old/objects'), { recursive: true }); writeFileSync(join(root, 'data/snaps/s-old/x'), 'x'); open(); assert.ok(!existsSync(join(root, 'data/snaps/s-old'))); assert.ok(existsSync(join(root, 'data/snaps'))) })
  it('Claude Code 自己的笔记不算改动', async ({ app, talk, done, last }) => { const c = await talk('记笔记', { perm: 'free' }); await done(c); assert.deepEqual(last(c).files, []); assert.equal(last(c).parts.find((p) => p.kind).kind, 'note'); assert.equal(c.items.at(-1).k, 'ag') })
  it('过程里去掉多余的 cd，审批卡上照原样', async ({ app, ws, talk, done, ask, last }) => { const cmd = `cd "${ws}" && rm old/a.txt`, c = await talk('跑：' + cmd), a = await ask(c); assert.equal(a.code, cmd); await app.do({ c: 'answer', id: c.id, ask: a.id, ok: false }); await done(c); assert.equal(last(c).parts.find((p) => p.kind === 'run').x, 'rm old/a.txt') })
  it('存不下来时说一声，好了再补存', async ({ app, root, talk, done, until }) => {
    const c = await done(await talk('你好')), d = join(root, 'data/chats'); chmodSync(d, 0o500); app.store.now(c); assert.ok(app.ev.some((m) => m.e === 'disk' && m.why)); chmodSync(d, 0o700); app.store.now(c); assert.equal(app.ev.filter((m) => m.e === 'disk').at(-1).why, '')
  })
  it('图片存不进去：不留半段对话', async ({ app, root, ws }) => { writeFileSync(join(root, 'data/pics'), ''); await assert.rejects(app.do({ c: 'send', ws, text: '看图', att: [{ n: 'a.png', type: 'image/png', data: 'AAAA' }] })); assert.equal(app.chats.size, 0); assert.ok(!app.ev.some((m) => m.e === 'made')) })
  it('两段对话同时进行', async ({ talk, done, last, said }) => { const [a, b] = [await talk('帮我修好'), await talk('你好')]; await Promise.all([done(a), done(b)]); assert.match(said(last(a)), /修好了/); assert.equal(said(last(b)), '收到：你好') })
  it('工作区搬走了', async ({ ws, talk, last }) => { rmSync(ws, { recursive: true }); const c = await talk('你好'); assert.match(last(c).err.x, /找不到工作区/) })
  it('对话存成一个文件', async ({ app, root, talk, done }) => { const c = await done(await talk('你好')); app.quit(); assert.equal(JSON.parse(readFileSync(join(root, 'data/chats', c.id + '.json'))).items.length, 2) })
  it('会员额度用完、开始另外扣费：马上停', async ({ app, model, talk, done, last }) => {
    const u = 'anthropic-ratelimit-unified-', on = { [u + 'reset']: String(Math.floor(Date.now() / 1000) + 3600), [u + 'overage-status']: 'allowed' }; app.env = { ...app.env, CLAUDE_CODE_OAUTH_TOKEN: 'fake' }; delete app.env.ANTHROPIC_AUTH_TOKEN
    model.state.head = { ...on, [u + 'status']: 'allowed', [u + 'representative-claim']: 'five_hour' }; const c = await done(await talk('你好')); assert.equal(last(c).err, undefined, '只是开着额外付费，照常做')
    for (const h of [{ [u + 'status']: 'rejected', [u + 'representative-claim']: 'five_hour' }, { [u + 'status']: 'allowed', [u + 'representative-claim']: 'overage', [u + 'overage-in-use']: 'true' }]) { model.state.head = { ...on, ...h }; await talk('你好', { id: c.id }); await done(c); assert.equal(last(c).err?.kind, 'limit'); assert.equal(last(c).err.paid, 1) }
  })
})

test('标题不写叫谁来做，只提到名字的不动', () => {
  for (const [say, expected] of [
    ['Claude Code 来改首屏，改完给 Codex 检查', '改首屏'],
    ['让 Codex 看看首屏为什么空', '看看首屏为什么空'],
    ['claude code 帮我写个测试', '写个测试'],
    ['给 Codex 检查一下，然后改首屏', '改首屏'],
    ['先让 Codex 检查，再让 Claude Code 负责改首屏', '改首屏'],
    ['Codex 来复查，接着改首屏', '改首屏'],
    ['Codex 看看首屏为什么空', '看看首屏为什么空'],
    ['改完给 Codex 检查，再改首屏', '改首屏'],
    ['让 Codex 去看看首屏', '看看首屏'],
    ['让 Codex 去掉首屏空白', '去掉首屏空白'],
    ['让 Claude Code 的名字加粗', '让 Claude Code 的名…'],
    ['帮我修好首屏，谢谢', '帮我修好首屏'],
    ['修复 index.html 的空白。然后提交', '修复 index.html 的空…'],
    ['Fix the blank area in index.html. Then test it', 'Fix the blank area in index.html'],
    ['Refactor the settings page so it loads faster', 'Refactor the settings page so it…']
  ]) assert.equal(title(say), expected, say)
  for (const say of ['把 Codex 改成大写', 'Claude Code 来源在哪', '让 Codex 的名字加粗', '给 Codex 加个图标', '让 CodexX 改名', '然后改首屏', '让 Codex 检查']) {
    assert.equal(title(say), say)
  }
})
