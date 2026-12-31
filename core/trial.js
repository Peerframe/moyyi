// 拿一个版本的程序试跑一遍：真的程序，假的模型，临时的文件夹。不花额度，也碰不到你的登录、对话和文件。
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { App } from './app.js'
import { codexHome, fakeServer } from './fake.js'
import { Store } from './store.js'

/** 每次都做同样的几件事：改一个旧文件、新建一个、删东西（该先问），有插件给它工具就用一次，再接着聊一句 */
const plan = (ws, more) => (said, n, all, who) => said.includes('接着说') ? { say: /第一句做完了/.test(all) ? '续上了' : '不记得' } : [
  who === 'claude' && { tool: ['Read', { file_path: join(ws, 'a.txt') }] },
  { tool: ['Edit', { file_path: join(ws, 'a.txt'), old_string: '旧的', new_string: '新的' }] },
  { tool: ['Write', { file_path: join(ws, 'b.txt'), content: '新建的\n' }] },
  { tool: ['Bash', { command: 'rm -rf ./old', description: '试跑' }] },
  { tool: ['Mcp', 'moyyi__memory_look', {}] },
  more && { tool: ['Mcp', 'moyyi__moyyi_try'] },
].filter(Boolean)[n] ?? { say: '第一句做完了' }

/** 返回 { why: 跟 Moyyi 合不上的地方, bad: [{ id, t, why }] 合不上的插件 }，都没有就是合得上 */
export async function trial({ a, bin, env, plugs, hold }) {
  for (const d of readdirSync(tmpdir())) if (d.startsWith('moyyi-try-') && Date.now() - statSync(join(tmpdir(), d)).mtimeMs > 6e5) rmSync(join(tmpdir(), d), { recursive: true, force: true }) // 上次没来得及清的
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'moyyi-try-'))), ws = join(root, 'ws'); mkdirSync(join(ws, 'old'), { recursive: true }); writeFileSync(join(ws, 'a.txt'), '旧的\n'); writeFileSync(join(ws, 'old/x'), 'x')
  const P = await plugs.copy(root, ws), more = P.live('tools').length > 0, fake = await fakeServer({ plan: plan(ws, more) }); codexHome(join(root, 'codex'), fake.url); let app, gone
  const wipe = () => { app?.quit(); P.quit(); fake.close() }, clear = () => { try { rmSync(root, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 }) } catch {} }; hold?.(() => { gone = true; wipe(); clear() }) // Moyyi 要退出时也收得干净
  try {
    app = new App({ store: new Store(join(root, 'data')), emit() {}, bins: { [a]: bin }, plugs: P, env: { ...env, CLAUDE_CONFIG_DIR: join(root, 'claude'), CODEX_HOME: join(root, 'codex'), ANTHROPIC_BASE_URL: fake.url, CLAUDE_CODE_OAUTH_TOKEN: 'fake', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', DISABLE_AUTOUPDATER: '1' } })
    const why = [], miss = [], end = Date.now() + 60000; app.set.ws = [ws]; let asked = false
    const turn = async (o) => {
      await app.do({ c: 'send', ws, to: a, perm: 'work', ...o }); const c = [...app.chats.values()][0]
      while (app.runs.has(c.id)) { if (gone) throw new Error('Moyyi 退出了'); const q = c.items.at(-1).asks?.[0]; if (q) { asked ||= /rm -rf/.test(q.code); await app.do({ c: 'answer', id: c.id, ask: q.id, ok: true }) } if (Date.now() > end) return { c, why: '一分钟内未完成' }; await new Promise((r) => setTimeout(r, 40)) }
      const z = c.items.findLast((x) => x.k === 'ag'); return { c, z, why: z.err && [z.err.x, z.err.more].filter(Boolean).join('：'), said: z.parts.filter((p) => !p.kind).map((p) => p.x).join('') }
    }
    const x = await turn({ text: '试跑' }); if (x.why) return { why: x.why, bad: [] }
    if (!x.said.includes('第一句做完了')) why.push('无法读取回复')
    if (!readFileSync(join(ws, 'a.txt'), 'utf8').includes('新的') || !existsSync(join(ws, 'b.txt'))) why.push('无法修改文件')
    if (!x.z.files.some((f) => f.p === 'a.txt' && f.add === 1) || !x.z.files.some((f) => f.p === 'b.txt')) why.push('无法识别改动')
    if (!asked) why.push('删除文件前不再询问')
    if (!x.z.parts.some((p) => p.app === 'memory_look' && !p.bad)) why.push('无法使用 Moyyi 提供的工具')
    const y = await turn({ id: x.c.id, text: '接着说' }); if (!y.said?.includes('续上了')) why.push('无法继续之前的对话')
    const got = (f) => P.got.some(f); if (!got((s) => s.kind === 'edit' && s.files.includes(join(ws, 'a.txt'))) || !got((s) => s.kind === 'edit' && s.files.includes(join(ws, 'b.txt')))) miss.push('修改文件前'); if (!got((s) => s.kind === 'run' && /rm -rf/.test(s.command))) miss.push('运行命令前')
    await P.idle(); const bad = new Map([...P.bad].map(([p, w]) => [p.id, { id: p.id, t: p.t, why: w }])); if (more && !got((s) => s.kind === 'tool')) for (const p of P.live('tools')) if (!bad.has(p.id)) bad.set(p.id, { id: p.id, t: p.t, why: '无法使用插件提供的工具' }); if (miss.length) for (const p of P.live('before')) if (!p.spy && !bad.has(p.id)) bad.set(p.id, { id: p.id, t: p.t, why: `${miss.join('、')}不再通知插件` })
    if (miss.length && !bad.size) why.push(`${miss.join('、')}不再通知 Moyyi，插件无法运行`)
    return { why: why.join('；') || undefined, bad: [...bad.values()] }
  } catch (e) { return { why: `测试出错：${e.message}`, bad: [] } } finally { hold?.(); wipe(); await new Promise((r) => setTimeout(r, 300)); clear() }
}
