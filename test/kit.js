// 测试共用的台子：真的 claude 和 codex 程序 + 假模型。每个测试用自己的文件夹，互不影响，也碰不到你的登录和对话。
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
import { App } from '../core/app.js'
import { Plugs } from '../core/plug.js'
import { Store } from '../core/store.js'
import { locate } from '../core/agents.js'
import { cleanEnv } from '../core/util.js'
import { memory, purse } from '../core/vault.js'
import { codexHome, fakeModel } from './fake-model.js'

export const PATH = process.env.PATH + ":/opt/homebrew/bin:" + process.env.HOME + "/.local/bin", bins = { ...await locate(PATH, process.env), ...(process.env.TEST_CODEX ? { codex: process.env.TEST_CODEX } : {}) } // TEST_CODEX 指定用哪个 codex，新旧两版都要过
/** 那条一直跑的命令还在不在 */
export const running = (ws) => { try { return execFileSync('pgrep', ['-f', ws + '/never']).length > 0 } catch { return false } }
export const it = (name, fn) => test(name, { concurrency: true, skip: bins.claude && bins.codex ? false : '没有装 claude 或 codex' }, async (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'moyyi-'))), ws = join(root, 'ws'); mkdirSync(join(ws, 'old'), { recursive: true }); writeFileSync(join(ws, 'old/a.txt'), 'a'); writeFileSync(join(ws, 'README.md'), 'hi\n')
  const apps = []; let model; t.after(async () => { apps.forEach((a) => a.quit()); model?.close(); await new Promise((r) => setTimeout(r, 250)); rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) })
  model = await fakeModel(ws, join(root, 'cfg')); codexHome(join(root, 'codex'), model.url)
  const env = cleanEnv(PATH, { CLAUDE_CONFIG_DIR: join(root, 'cfg'), CODEX_HOME: join(root, 'codex'), ANTHROPIC_BASE_URL: model.url, CLAUDE_CODE_OAUTH_TOKEN: 'fake', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' })
  const keys = purse(memory()), open = () => { const ev = [], a = new App({ store: new Store(join(root, 'data')), emit: (m) => ev.push(m), bins, env, plugs: new Plugs(join(root, 'data/plugins')), web: (u) => { ev.push({ e: 'web', u }); a.opens?.(u) }, logins: keys }); a.ev = ev; apps.push(a); return a }
  const until = async (f, ms = 20000) => { const t0 = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('等不到：' + f); await new Promise((r) => setTimeout(r, 20)) } }
  const app = open(); app.folder(ws)
  const talk = async (text, o = {}) => { const a = o.app ?? app; await a.do({ c: 'send', ws, text, ...o }); const c = o.id ? a.chats.get(o.id) : [...a.chats.values()].at(-1); return c }
  const done = (c, a = app) => until(() => !a.runs.has(c.id) && c), ask = (c) => until(() => c.items.at(-1).asks?.[0]), last = (c) => c.items.filter((z) => z.k === 'ag').at(-1), said = (z) => z.parts.filter((p) => !p.kind).at(-1)?.x
  await fn({ app, open, ws, root, model, talk, done, ask, last, said, until })
})
/** 不经过 Agent，直接放一个插件进去，试过，打开 */
export const plug = async (app, t, code, on = true, page) => { const p = app.plugs.make(t); writeFileSync(app.plugs.at(p, 'draft/index.mjs'), code); if (page) writeFileSync(app.plugs.at(p, 'draft/page.html'), page); await app.plugs.try(p); if (on) app.plugs.use(p); return p }
export const cx = (t, o = {}) => [t, { to: 'codex', ...o }], team = { to: 'claude', team: ['claude', 'codex'] }, who = (c) => c.items.map((z) => z.k === 'ag' ? z.a : z.k)
