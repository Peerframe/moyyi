// 超越版里新加的：命令会碰到什么、修改前后的样子、写在页面和代码上的意见、设置、占用空间
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { page, reader, shows } from '../core/view.js'
import { risk } from '../core/risk.js'
import { room } from '../core/room.js'
import { it, who } from './kit.js'

const say = (x) => risk(x)?.l.map((y) => y[1]) ?? [], last1 = (app, e) => app.ev.findLast((x) => x.e === e)
test('命令会碰到什么：说得对，不乱说', () => {
  assert.deepEqual(say('ls -la && cat README.md'), []); assert.deepEqual(say('echo https://a.com > x.txt'), []); assert.deepEqual(say('cat a@b.txt'), []); assert.deepEqual(say('git commit -m "rm old"').includes('会发布到外部'), false)
  assert.deepEqual(say('curl -s https://api.example.com/x'), ['连接 api.example.com']); assert.deepEqual(say('npm install left-pad'), ['会连接网络']); assert.deepEqual(say('rm -rf ./old'), ['会删除内容']); assert.deepEqual(risk('rm -rf ./old').hot, ['rm -rf'])
  assert.deepEqual(say('git push origin main'), ['会连接网络', '会发布到外部']); assert.deepEqual(say('git reset --hard HEAD~1'), ['会丢弃未提交的改动']); assert.deepEqual(say('sudo rm x'), ['会删除内容', '使用管理员权限']); assert.equal(risk(undefined), undefined)
})
it('预览：样式和图片带上，脚本和外面的东西去掉，出不了工作区', async ({ ws, root }) => {
  mkdirSync(join(ws, 'css')); writeFileSync(join(root, '密码.css'), '.secret{}'); writeFileSync(join(ws, 'css/a.css'), '@import "b.css"; h1{color:red;background:url(../p.png)}'); writeFileSync(join(ws, 'css/b.css'), '.b{}'); writeFileSync(join(ws, 'p.png'), 'x')
  writeFileSync(join(ws, 'index.html'), '<link rel="stylesheet" href="css/a.css?v=2"><link rel="stylesheet" href="../密码.css"><link rel=stylesheet href="https://x.com/a.css"><meta http-equiv="refresh" content="0;url=https://x.com"><script src="a.js"></script><h1>你好</h1><img src="p.png"><img src="https://x.com/t.gif"><iframe src="https://x.com"></iframe>')
  const h = page('index.html', reader(ws)).html; assert.match(h, /h1\{color:red;background:url\("data:image\/png;base64,/); assert.ok(h.includes('.b{}')); assert.ok(!/secret|<script|<iframe|x\.com|http-equiv/i.test(h), h); assert.match(h, /<img src="data:image\/png/)
  writeFileSync(join(ws, 'app.html'), '<div id="root"></div><script src="main.js"></script>'); assert.deepEqual(page('app.html', reader(ws)), { blank: 1 }); assert.deepEqual(shows([{ p: 'css/a.css' }, { p: 'x.js' }], ws), ['index.html'], '只改了样式，看首页')
})
it('修改前、修改后：两份都看得到，清除副本以后只剩现在的', async ({ app, ws, talk, done, last }) => {
  writeFileSync(join(ws, 'index.html'), '<h1>原来的样子</h1>'); const c = await done(await talk('换掉：index.html=新的样子')), job = last(c).job
  await app.do({ c: 'views', id: c.id, job }); assert.deepEqual(last1(app, 'views').l, ['index.html']); const see = async (old) => { await app.do({ c: 'view', id: c.id, job, p: 'index.html', was: old }); return last1(app, 'view') }
  assert.match((await see(false)).html, /新的样子/); assert.match((await see(true)).html, /原来的样子/); const n = app.ev.length; await app.do({ c: 'view', id: c.id, job, p: '../data/settings.json' }); assert.ok(!JSON.stringify(app.ev.slice(n)).includes('perm'), '没改过的文件不给看')
  const f = last(c).files[0]; assert.deepEqual(f.n, [1, 1], '行号')
  const r = await room(app.store.dir); assert.ok(r.back > 0 && r.chat > 0); await app.do({ c: 'room', do: 'clear' }); assert.equal(last1(app, 'room').back, 0); assert.ok(!app.brief(c).back, '不能再撤销'); assert.ok(existsSync(join(ws, 'index.html')), '工作区的文件不动')
})
it('正在运行的对话，清除时留着它的副本', async ({ app, ws, talk, done, until }) => {
  writeFileSync(join(ws, 'a.css'), '原来的样子\n'); const a = await done(await talk('换掉：a.css=新的样子')); const b = await talk('慢慢来'); await until(() => app.runs.has(b.id)); await app.do({ c: 'room', do: 'clear' }); assert.ok(app.runs.has(b.id)); assert.ok(!app.brief(a).back); await app.do({ c: 'stop', id: b.id }); await done(b); assert.ok(readdirSync(ws).includes('a.css'))
})
it('意见：跟着这句话发出去，在哪一行、哪个元素都写清楚；没用的不收', async ({ app, model, talk, done }) => {
  const c = await done(await talk('', { notes: [{ p: 'index.html', l: 12, q: '<h1>你好</h1>', x: '短一点' }, { p: 'index.html', e: '按钮', q: '看作品', s: 'header > a.button', x: '高一点' }, { p: 'a.css', x: '  ' }, null, { x: '没有文件' }] })); assert.equal(c.items[0].notes.length, 2)
  const t = model.seen.find((x) => /短一点/.test(x.said)).said; assert.match(t, /index\.html 第 12 行/); assert.ok(t.includes('<h1>你好</h1>')); assert.ok(t.includes('header > a.button') && t.includes('高一点'))
})
it('设置：认得的才存，重开还在', async ({ app, open }) => {
  await app.do({ c: 'set', size: 'l', send: 'cmd', limit: 'swap', tell: { sound: true, bad: false, 别的: true } }); await app.do({ c: 'set', size: '巨大', limit: 1, send: null, tell: { need: '是' } })
  const ok = (s) => { assert.deepEqual([s.size, s.send, s.limit], ['l', 'cmd', 'swap']); assert.deepEqual(s.tell, { need: true, bad: false, plug: true, sound: true, dock: true }) }; ok(app.set); app.quit(); ok(open().set)
})
it('通知：关掉的不发，声音跟着设置', async ({ app, model, talk, done }) => {
  await done(await talk('你好')); assert.equal(app.ev.filter((x) => x.e === 'call').length, 1); assert.equal(last1(app, 'call').s, undefined); await app.do({ c: 'set', tell: { sound: true } }); await done(await talk('你好')); assert.equal(last1(app, 'call').s, 1)
  const n = app.ev.length; await app.do({ c: 'set', tell: { need: false } }); await done(await talk('你好')); assert.ok(!app.ev.slice(n).some((x) => x.e === 'call')); model.state.down = 'limit'; await done(await talk('帮我修好')); assert.equal(app.ev.slice(n).filter((x) => x.e === 'call').length, 1, '失败的另算')
})
it('额度用完时：由另一个 Agent 继续；两个都用完就问你', async ({ app, model, talk, done, until }) => {
  await app.do({ c: 'set', limit: 'swap' }); model.state.down = 'limit'; const c = await talk('帮我修好'); await until(() => c.items.some((z) => z.k === 'ho')); await done(c); assert.deepEqual(who(c).slice(0, 3), ['me', 'ho', 'codex'])
  app.out.codex = Date.now() / 1000 + 999; delete app.out.claude; const d = await done(await talk('帮我修好')); assert.equal(d.items.at(-1).err.kind, 'limit'); assert.equal(app.brief(d).wait, true)
})
it('额度用完时：恢复后继续', async ({ app, model, talk, done }) => { await app.do({ c: 'set', limit: 'later' }); model.state.after = 2; const c = await done(await talk('帮我修好')); assert.ok(app.brief(c).later); assert.equal(app.brief(c).wait, false); model.state.after = 0; app.tick(app.brief(c).later * 1000 + 61000); assert.ok(app.runs.has(c.id)); await done(c); assert.equal(c.items.at(-1).k, 'end') })
