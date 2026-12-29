import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { it, plug } from './kit.js'

test.describe('工作区', { concurrency: 4 }, () => {
  for (const to of ['claude', 'codex']) it(`${to}：文件夹搬走了，换成新位置，记得前面的话，在新文件夹里做`, async ({ app, ws, root, talk, done, last, said }) => {
    const c = await done(await talk('记住，暗号是海豚，', { to })), at = join(root, '新家'); renameSync(ws, at); await app.do({ c: 'look' }); assert.deepEqual(app.ev.findLast((m) => m.e === 'miss').list, [ws])
    await talk('你好', { id: c.id }); assert.equal(last(c).err.kind, 'ws'); await app.do({ c: 'ws', path: ws, t: '网站', to: at }); assert.deepEqual([app.set.ws, app.set.names, c.ws, app.lost], [[at], { [at]: '网站' }, at, []])
    await app.do({ c: 'again', id: c.id }); await done(c); assert.equal(last(c).err, undefined); await talk('刚才的暗号是什么', { id: c.id }); await done(c); assert.equal(said(last(c)), '暗号是海豚。')
    await talk('跑：pwd > 在哪.txt', { id: c.id, perm: 'free' }); await done(c); assert.equal(readFileSync(join(at, '在哪.txt'), 'utf8').trim(), at); assert.ok(!existsSync(ws))
  })
  it('只有 CLAUDE.md 时，两家都照它来', async ({ ws, talk, done, last, said }) => { writeFileSync(join(ws, 'CLAUDE.md'), '# 规矩\n\n暗号是鲸鱼，记住。\n'); for (const to of ['claude', 'codex']) assert.equal(said(last(await done(await talk('刚才的暗号是什么', { to })))), '暗号是鲸鱼。', to) })
  it('改名字：重开还在；空着就用文件夹的名字', async ({ app, ws, open }) => { await app.do({ c: 'ws', path: ws, t: '  个人  网站 ' }); assert.deepEqual(open().set.names, { [ws]: '个人 网站' }); await app.do({ c: 'ws', path: ws, t: '' }); assert.deepEqual(app.set.names, {}); assert.deepEqual(app.set.ws, [ws]) })
  it('换到已经在列表里的文件夹，对话归到一起；不再问的要重新问', async ({ app, ws, root, talk, done }) => {
    const b = join(root, 'b'), c = await done(await talk('你好')); c.yes = ['npm test']; mkdirSync(b); app.folder(b); const d = await done(await talk('你好', { ws: b })); await app.do({ c: 'ws', path: ws, t: 'ws', to: b }); assert.deepEqual([app.set.ws, c.ws, d.ws, c.yes], [[b], b, b, undefined]); assert.ok(app.ev.some((m) => m.e === 'moved' && m.from === ws && m.to === b))
  })
  it('正在做的时候不换；新文件夹不存在也不换', async ({ app, ws, root, talk, done, last, until }) => { const c = await talk('慢慢来'); await until(() => last(c)?.parts.some((p) => p.kind)); mkdirSync(join(root, 'b')); const tip = () => app.ev.findLast((m) => m.e === 'tip')?.x; await app.do({ c: 'ws', path: ws, t: 'x', to: join(root, 'b') }); assert.match(tip(), /停止后才能更换/); assert.equal(c.ws, ws); await app.do({ c: 'stop', id: c.id }); await done(c); await app.do({ c: 'ws', path: ws, t: 'x', to: join(root, '没有') }); assert.match(tip(), /找不到/); assert.deepEqual([c.ws, app.set.ws], [ws, [ws]]) })
  it('拿掉以后，对话还在，换个文件夹又回到列表里', async ({ app, ws, root, talk, done }) => { const c = await done(await talk('你好')), b = join(root, 'b'); await app.do({ c: 'forget', path: ws }); assert.deepEqual(app.set.ws, []); assert.ok(app.chats.has(c.id)); mkdirSync(b); await app.do({ c: 'ws', path: ws, t: 'b', to: b }); assert.deepEqual([app.set.ws, c.ws], [[b], b]) })
  it('写插件的对话不跟着工作区走', async ({ app, ws, root }) => { const p = await plug(app, 'x', 'export const before = async () => {}'), k = { id: 'k', ws: app.plugs.at(p, 'draft'), t: 'x', at: 1, items: [], who: {}, plug: p.id }; app.chats.set('k', k); mkdirSync(join(root, 'b')); await app.do({ c: 'ws', path: k.ws, to: join(root, 'b') }); assert.equal(k.ws, app.plugs.at(p, 'draft')) })
  it('收起来的工作区，重开还收着', async ({ app, ws, open }) => { await app.do({ c: 'here', draft: {}, shut: [ws, 3] }); assert.deepEqual(open().here.shut, [ws]) })
})
test.describe('每段对话自己的权限', { concurrency: 4 }, () => {
  it('在哪段里换的就只管哪段；重开还在', async ({ app, ws, open, talk, done }) => {
    const a = await done(await talk('你好', { perm: 'work' })), b = await done(await talk('你好', { perm: 'work' })); await app.do({ c: 'perm', id: a.id, perm: 'view' }); await app.do({ c: 'perm', id: b.id, perm: '乱写' }); assert.deepEqual([a.perm, b.perm, app.set.perm], ['view', 'work', 'work'])
    await talk('能改吗', { id: a.id }); await done(a); assert.ok(!existsSync(join(ws, 'nope.txt'))); await talk('能改吗', { id: b.id }); await done(b); assert.ok(existsSync(join(ws, 'nope.txt'))); app.store.flush(); assert.equal(open().chats.get(a.id).perm, 'view')
  })
  it('正在做的时候不能换', async ({ app, talk, done, last, until }) => { const c = await talk('慢慢来', { perm: 'work' }); await until(() => last(c)?.parts.some((p) => p.kind)); await app.do({ c: 'perm', id: c.id, perm: 'free' }); assert.equal(app.brief(c).perm, 'work'); await app.do({ c: 'stop', id: c.id }); await done(c) })
})
