// 插件在这里面跑：每个插件单独一个进程，出错、卡住都碰不到 Moyyi。能读什么、写什么由 plug.js 用 Node 自带的权限开关定死。
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'

const [file, dir, trial, shut] = process.argv.slice(2), HOOKS = ['before', 'after', 'minute'], out = (o) => process.stdout.write(JSON.stringify(o) + '\n')
console.log = console.info = console.debug = console.error // 标准输出是跟 Moyyi 说话用的
const ACT = { FileSystemWrite: '写', FileSystemRead: '读', ChildProcess: '启动其他程序', Net: '访问网络', WorkerThreads: '创建线程' }
/** 出的错，说成一句人话，带上在第几行 */
function plain(e) {
  for (let c = e; c; c = c.cause) if (c.code === 'ERR_ACCESS_DENIED') return `插件不能${ACT[c.permission] ?? (/connect|getaddrinfo|allow-net/.test(c.message) ? '访问网络' : '执行此操作')}${c.resource && c.permission?.startsWith('File') ? '：' + c.resource : ''}`
  if (shut) for (let c = e; c; c = c.cause) if ((c.code === 'EPERM' && /^(connect|bind|listen|send)/.test(c.syscall)) || /^(getaddrinfo|getnameinfo|query)/.test(c.syscall)) return '插件不能访问网络' // 系统沙盒拦下的
  const at = String(e?.stack ?? '').split('\n').map((l) => l.includes(file) && /:(\d+):\d+\)?$/.exec(l)?.[1]).find(Boolean); return `${e?.message ?? e}${at ? `（第 ${at} 行）` : ''}`.slice(0, 400)
}
process.on('uncaughtException', (e) => { out({ oops: plain(e) }); process.exit(1) })

let told = 0; const store = join(dir, '.state.json'); let kept = '{}'; try { kept = readFileSync(store, 'utf8') } catch {}
const moyyi = { dir, state: JSON.parse(kept), notify: (x) => { told++; if (!trial) out({ note: String(x).slice(0, 300) }) }, side: (x) => { if (!trial) out({ side: x ?? null }) } }
const keep = () => { const s = JSON.stringify(moyyi.state ?? {}); if (s !== kept) { mkdirSync(dir, { recursive: true }); writeFileSync(store + '.new', s); renameSync(store + '.new', store); kept = s } } // 先写旁边再换上去，写到一半被停掉也不坏
const mod = import(pathToFileURL(file).href); mod.catch(() => {})
if (trial) globalThis.fetch = async () => { if (!(await mod).net) throw new Error('访问网络前需要声明 export const net = true'); return new Response('ok') }

/** 工具要的参数：光写一句说明就是一段文字，名字后面带问号就是可以不写 */
function shape(o) {
  const properties = {}, required = []; for (const [k, v] of Object.entries(o ?? {})) { const n = k.replace(/\?$/, ''); properties[n] = typeof v === 'string' ? { type: 'string', description: v } : v; if (n === k) required.push(n) }
  return { type: 'object', properties, required }
}
const tool = (m, k) => { const t = m.tools; if (!t || !Object.hasOwn(t, k)) throw new Error(`没有 ${k} 这个工具`); return t[k] }

const DO = {
  load: async (m) => ({ hooks: [...HOOKS.filter((h) => typeof m[h] === 'function'), ...(typeof m.ideas?.ask === 'function' && typeof m.ideas.read === 'function' ? ['ideas'] : []), ...(Object.keys(m.tools ?? {}).length ? ['tools'] : [])], net: m.net === true, page: typeof m.page === 'function', about: typeof m.about === 'string' ? m.about.trim().slice(0, 300) : undefined, icon: m.icon }),
  before: async (m, a) => {
    const v = await m.before(a, moyyi); if (v == null) return; if (typeof v === 'string') return v.trim() || undefined
    if (typeof v.ask !== 'string' || !v.ask.trim()) throw new Error('before 要么什么都不返回，要么返回一句话，要么返回 { ask: 一句话 }'); return { ask: v.ask.trim().slice(0, 600) }
  },
  after: async (m, a) => { await m.after(a, moyyi) },
  minute: async (m, a) => { await m.minute({ ...a, now: new Date(a.now) }, moyyi) },
  // 每天问 Agent 一次：先要问什么，再从回复里取出建议。不返回话就不问
  ideas: async (m, a) => { const v = await m.ideas.ask(a, moyyi); if (v == null) return; if (typeof v !== 'string') throw new Error('ideas.ask 要返回一段话'); return v.trim().slice(0, 40000) || undefined },
  idea: async (m, a) => {
    const l = await m.ideas.read(a.text, moyyi) ?? []; if (!Array.isArray(l)) throw new Error('ideas.read 要返回一个数组')
    return l.slice(0, 3).map((o) => { const r = ['name', 'when', 'task', 'why'].map((k) => String(o?.[k] ?? '').replace(/\s+/g, ' ').trim().slice(0, 300)); if (r.some((x) => !x)) throw new Error('每条建议都要有 name、when、task、why'); return r })
  },
  page: async (m, a) => { if (typeof m.page !== 'function') throw new Error('index.mjs 没有导出 page'); const v = await m.page(a, moyyi); if (JSON.stringify(v ?? null).length > 5e6) throw new Error('给页面的东西太多了，要在 5 MB 以内'); return v },
  // 给 Agent 用的工具：有哪些，要不要先问你，去做
  tools: async (m) => Object.entries(m.tools ?? {}).map(([n, t]) => {
    if (!/^[a-z][a-z0-9_]{1,40}$/.test(n)) throw new Error(`工具的名字 ${n} 只能用小写字母、数字和下划线`); if (typeof t?.run !== 'function') throw new Error(`工具 ${n} 没有写 run`)
    const about = typeof t.about === 'function' ? t.about(moyyi) : t.about; if (typeof about !== 'string' || !about.trim()) throw new Error(`工具 ${n} 没有写 about`)
    return { n, t: String(t.t ?? n).slice(0, 40), about: about.slice(0, 4000), in: shape(t.in), read: t.read === true, ask: typeof t.ask === 'function' }
  }),
  nod: async (m, { k, a }) => { const v = await tool(m, k).ask(a, moyyi); if (v == null) return; if (typeof v.t !== 'string') throw new Error(`工具 ${k} 的 ask 要返回 { t: 想做什么, code: 具体是哪些 }`); return { t: v.t.slice(0, 80), code: String(v.code ?? '').slice(0, 2000) } },
  tool: async (m, { k, a, c }) => {
    const v = await tool(m, k).run(a, moyyi, c), o = typeof v === 'string' ? { text: v } : v; if (typeof o?.text !== 'string') throw new Error(`工具 ${k} 没有返回一段话`); const g = o.go
    return { text: o.text.slice(0, 1e5), go: g?.t ? { id: String(g.id ?? '').slice(0, 200), t: String(g.t).slice(0, 40), n: Number(g.n) || 0 } : undefined }
  },
  // 试跑用：一分钟一分钟走完一天，看它会不会出错，会提醒几次
  day: async (m, a) => { told = 0; for (let i = 0; i < 1440; i++) await m.minute({ now: new Date(a.now + i * 6e4), waiting: i < 480 ? [] : [{ chat: '试跑', ws: a.ws, minutes: i - 480 }], running: [{ chat: '试跑', ws: a.ws, agent: 'Codex', minutes: i % 90 }] }, moyyi); return told },
}
const run = async (n, hook, a) => { try { const v = await DO[hook](await mod, a); keep(); out({ n, v }) } catch (e) { out({ n, bad: plain(e) }) } }
let line = Promise.resolve()
createInterface({ input: process.stdin }).on('line', (l) => {
  const { n, hook, a } = JSON.parse(l); if (hook === 'page') run(n, hook, a); else line = line.then(() => run(n, hook, a)) // 页面要东西不排队，免得挡住 Agent 要做的那一步
}).on('close', () => process.exit())
