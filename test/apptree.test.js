// 工作树接进对话以后：三家共用的那一层。真的 claude、codex 程序 + 假模型 + 假的 gh，不连 GitHub
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe } from 'node:test'
import { cx, it, team } from './kit.js'

const sh = (cwd, ...a) => execFileSync('git', a, { cwd, stdio: 'pipe', timeout: 20000 }).toString().trim(), get = (d, f) => readFileSync(join(d, f), 'utf8')
const repo = (ws) => { sh(ws, 'init', '-q', '-b', 'main'); sh(ws, 'config', 'user.name', 't'); sh(ws, 'config', 'user.email', 't@example.com'); sh(ws, 'config', 'commit.gpgsign', 'false'); sh(ws, 'add', '-A'); sh(ws, 'commit', '-qm', '开始') }
const tree = { perm: 'free', tree: { from: 'main' } }, no = (c) => c.items.filter((z) => z.k === 'no').map((z) => z.x)
/** 假的 gh：开过的 PR 记在文件里，检查和意见照 state.json 说 */
const gh = (app, root, ws) => {
  const bin = join(root, 'bin'), hub = join(root, 'github.git'); mkdirSync(bin); sh(root, 'init', '-q', '--bare', hub); sh(ws, 'remote', 'add', 'origin', hub); sh(ws, 'push', '-q', 'origin', 'main'); app.trees.env.PATH = `${bin}:${app.trees.env.PATH}`
  const say = (o) => writeFileSync(join(bin, 'state.json'), JSON.stringify({ state: 'OPEN', runs: [], notes: [], ...o })); say({})
  writeFileSync(join(bin, 'gh'), `#!${process.execPath}\nconst fs = require('fs'), a = process.argv.slice(2), d = ${JSON.stringify(bin)}; fs.appendFileSync(d + '/log', JSON.stringify(a) + '\\n'); if (fs.existsSync(d + '/out')) { console.error('To get started with GitHub CLI, please run:  gh auth login'); process.exit(4) }
if (a[1] === 'list') console.log(fs.existsSync(d + '/pr') ? '[{"number":12,"url":"https://github.com/me/site/pull/12"}]' : '[]'); else if (a[1] === 'create') { fs.writeFileSync(d + '/pr', ''); console.log('https://github.com/me/site/pull/12') }
else { const s = JSON.parse(fs.readFileSync(d + '/state.json')); console.log(JSON.stringify({ data: { repository: { pullRequest: { state: s.state, reviewThreads: { nodes: s.notes }, commits: { nodes: [{ commit: { statusCheckRollup: { contexts: { nodes: s.runs } } } }] } } } } })) }\n`, { mode: 0o755 }); return { bin, hub, say, log: () => get(bin, 'log').trim().split('\n').map((l) => JSON.parse(l)) }
}

describe('对话里的工作树', { concurrency: 4 }, () => {
  it('新对话在工作树里做，撤销、恢复、合并都对；当前文件夹先不变', async ({ app, ws, talk, done, until }) => {
    repo(ws); const c = await done(await talk('补丁：hero.css=.a{}\n', tree)); assert.match(c.tree.br, /^moyyi\//); assert.ok(existsSync(join(c.tree.dir, 'hero.css'))); assert.ok(!existsSync(join(ws, 'hero.css'))); assert.equal(sh(ws, 'status', '--porcelain'), ''); assert.match(no(c)[0], /^新建工作树 moyyi\/.*，起始分支 main$/); assert.equal(c.items.at(-1).k, 'end')
    await until(() => c.tree.n === 1); app.undo(c); assert.ok(!existsSync(join(c.tree.dir, 'hero.css'))); app.redo(c); assert.ok(existsSync(join(c.tree.dir, 'hero.css')))
    await app.do({ c: 'tree', do: 'merge', id: c.id }); assert.ok(existsSync(join(ws, 'hero.css'))); assert.equal(no(c).at(-1), '已合并到 main'); assert.equal(c.tree.n, 0); assert.equal(app.brief(c).wait, false); assert.equal(sh(ws, 'status', '--porcelain'), '')
  })
  it('Codex 也在工作树里做；接力时两家在同一份里', async ({ ws, talk, done }) => {
    repo(ws); const c = await done(await talk(...cx('补丁：b.txt=1', tree))); assert.ok(existsSync(join(c.tree.dir, 'b.txt'))); assert.ok(!existsSync(join(ws, 'b.txt')))
    const d = await done(await talk('接力做首屏', { ...tree, ...team })); assert.ok(d.tree.dir !== c.tree.dir); assert.deepEqual(d.items.filter((z) => z.k === 'ag').map((z) => z.a).slice(0, 2), ['claude', 'codex']); for (const f of ['hero.css', 'nav.css']) assert.ok(existsSync(join(d.tree.dir, f)), f); assert.equal(sh(ws, 'status', '--porcelain'), '')
  })
  it('接着说还在同一份；重新打开也记得；工作区不是 git 就说明白，不改到当前文件夹去做', async ({ app, open, ws, root, talk, done, last }) => {
    const p = join(root, '普通'); mkdirSync(p); app.folder(p); const a = await done(await talk('补丁：x.txt=1', { ...tree, ws: p })); assert.equal(last(a).err.kind, 'tree'); assert.match(last(a).err.more, /不是 git/); assert.ok(!existsSync(join(p, 'x.txt'))); app.folder(ws)
    repo(ws); await app.do({ c: 'again', id: a.id }); await done(a); assert.equal(last(a).err.kind, 'tree')
    const c = await done(await talk('记住，暗号是海豚，', tree)), dir = c.tree.dir; app.quit(); const b = open(), k = b.chats.get(c.id); await talk('刚才的暗号是什么', { app: b, id: c.id }); await done(k, b); assert.equal(k.tree.dir, dir); assert.match(last(k).parts.filter((x) => !x.kind).at(-1).x, /海豚/)
  })
  it('冲突：不动 main；交给 Agent 改好再合', async ({ app, ws, talk, done }) => {
    repo(ws); const c = await done(await talk('补丁：README.md=树', tree)); writeFileSync(join(ws, 'README.md'), '主\n'); sh(ws, 'commit', '-qam', '主线也改'); const old = sh(ws, 'rev-parse', 'HEAD')
    await app.do({ c: 'tree', do: 'merge', id: c.id }); assert.deepEqual(c.tree.clash, [{ p: 'README.md', by: '主线也改' }]); assert.equal(sh(ws, 'rev-parse', 'HEAD'), old); assert.equal(get(ws, 'README.md'), '主\n'); assert.equal(app.brief(c).need, 'tree')
    await app.do({ c: 'tree', do: 'fix', id: c.id }); await done(c); assert.match(c.items.findLast((z) => z.k === 'me').x, /README\.md，main 上的“主线也改”/); assert.equal(c.tree.clash, undefined); assert.match(get(c.tree.dir, 'README.md'), /<<<<<<</)
    await app.do({ c: 'tree', do: 'merge', id: c.id }); assert.match(c.tree.bad.more, /仍有冲突标记/); writeFileSync(join(c.tree.dir, 'README.md'), '都要\n'); await app.do({ c: 'tree', do: 'merge', id: c.id }); assert.equal(get(ws, 'README.md'), '都要\n'); assert.equal(c.tree.n, 0)
  })
  it('删对话：没合并的留着，在设置里能找到，删它要再点一次；合并了的一起删', async ({ app, ws, talk, done, until }) => {
    repo(ws); const c = await done(await talk('补丁：n.txt=1', tree)), d = await done(await talk('补丁：m.txt=1', tree)); await app.do({ c: 'tree', do: 'merge', id: d.id }); const { dir } = c.tree, gone = d.tree.dir; await app.do({ c: 'del', id: c.id }); await app.do({ c: 'del', id: d.id }); await until(() => !existsSync(gone) && app.lone.length === 1); assert.ok(existsSync(join(dir, 'n.txt')))
    await app.do({ c: 'room' }); const r = app.ev.findLast((e) => e.e === 'room').trees; assert.equal(r.length, 1); assert.equal(r[0].n, 1); await app.do({ c: 'tree', do: 'wipe', dir }); assert.ok(existsSync(dir), '没确认不能删'); await app.do({ c: 'tree', do: 'wipe', dir, sure: true }); assert.ok(!existsSync(dir)); assert.equal(app.lone.length, 0); assert.equal(sh(ws, 'branch', '--list', 'moyyi/*'), '')
  })
  it('在设置里删掉以后接着说：重新建一份，不会改到当前文件夹', async ({ app, ws, talk, done }) => { repo(ws); const c = await done(await talk('补丁：n.txt=1', tree)); await app.do({ c: 'tree', do: 'merge', id: c.id }); await app.do({ c: 'tree', do: 'wipe', dir: c.tree.dir }); assert.equal(c.tree.dir, undefined); await talk('补丁：o.txt=1', { id: c.id }); await done(c); assert.ok(existsSync(join(c.tree.dir, 'o.txt'))); assert.ok(!existsSync(join(ws, 'o.txt'))) })
  it('别的对话在当前文件夹里做时不能合并；在工作树里做的互不影响', async ({ app, ws, talk, done, until }) => { repo(ws); const c = await done(await talk('补丁：n.txt=1', tree)), d = await talk('慢慢来', { perm: 'free' }); await until(() => app.runs.has(d.id)); await app.do({ c: 'tree', do: 'merge', id: c.id }); assert.ok(!existsSync(join(ws, 'n.txt'))); assert.match(app.ev.findLast((e) => e.e === 'tip').x, /停止后才能合并/); app.undo(c); assert.ok(!existsSync(join(c.tree.dir, 'n.txt'))); await app.do({ c: 'stop', id: d.id }); await done(d) })
  it('PR：点了才推送；检查没过和评审意见送回来，修好再推；合并后收尾', async ({ app, ws, root, talk, done, until }) => {
    repo(ws); const g = gh(app, root, ws), c = await done(await talk('补丁：n.txt=1', tree)); await until(() => c.tree.hub); assert.equal(sh(g.hub, 'branch', '--list', 'moyyi/*'), ''); writeFileSync(join(g.bin, 'out'), ''); await app.do({ c: 'tree', do: 'pr', id: c.id }); assert.match(c.tree.bad.more, /尚未登录/); assert.equal(sh(g.hub, 'branch', '--list', 'moyyi/*'), '', '没登录就不推'); execFileSync('rm', [join(g.bin, 'out')])
    g.say({ runs: [{ __typename: 'CheckRun', name: '构建', status: 'COMPLETED', conclusion: 'SUCCESS', startedAt: '2026-12-29T00:00:00Z', completedAt: '2026-12-29T00:00:48Z' }, { __typename: 'StatusContext', context: '测试', state: 'FAILURE', description: '按钮超出屏幕' }], notes: [{ path: 'n.txt', line: 1, isResolved: false, isOutdated: false, comments: { nodes: [{ body: '这里用变量', author: { login: 'li' } }] } }, { path: 'n.txt', line: 1, isResolved: true, comments: { nodes: [{ body: '好了的' }] } }] })
    await app.do({ c: 'tree', do: 'pr', id: c.id }); assert.equal(c.tree.pr.n, 12); assert.match(sh(g.hub, 'branch', '--list', 'moyyi/*'), /moyyi/); assert.match(no(c).at(-1), /创建 PR #12/); const b = app.brief(c); assert.equal(b.need, 'tree'); assert.equal(b.say, 'PR #12 检查未通过，1 条未处理的评审意见'); assert.deepEqual(b.tree.pr.runs.map((r) => [r.t, r.ok]), [['测试', -1], ['构建', 1]]); assert.ok(app.ev.some((e) => e.e === 'call' && /检查未通过/.test(e.x)))
    const body = g.log().find((a) => a[1] === 'create'); assert.equal(body[body.indexOf('--base') + 1], 'main'); assert.ok(!body.join().includes(root), '不能带上本机路径')
    await app.do({ c: 'tree', do: 'fix', id: c.id }); await done(c); assert.match(c.items.findLast((z) => z.k === 'me').x, /检查“测试”未通过，按钮超出屏幕\n- n\.txt 第 1 行：这里用变量/); writeFileSync(join(c.tree.dir, 'n.txt'), '2'); await app.weigh(c); assert.ok(app.brief(c).tree.push); await app.do({ c: 'tree', do: 'pr', id: c.id }); assert.match(no(c).at(-1), /更新 PR #12/); assert.equal(sh(g.hub, 'show', `${c.tree.br}:n.txt`), '2')
    g.say({ state: 'MERGED' }); c.tree.pr.at = 0; app.tick(); await until(() => no(c).at(-1) === 'PR #12 已合并' && c.tree.n === 0); assert.equal(app.brief(c).wait, false)
  })
})
