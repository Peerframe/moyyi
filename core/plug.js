// 插件：你自己的小改动。单独放在 Moyyi 的数据文件夹里，谁更新都冲不掉。
// 每个插件一个文件夹：draft/ 是 Agent 在写的，live.mjs 和 live.html 是你点了头、真正在用的，data/ 是它自己存的东西。
import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { cp, readdir, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Script } from 'node:vm'
import { lines, why } from './util.js'

const ME = dirname(fileURLToPath(import.meta.url)), HOST = join(ME, 'plug-host.js'), WAIT = { load: 10000, before: 10000, after: 20000, minute: 30000, ideas: 10000, idea: 10000, day: 40000, page: 20000, tools: 5000, nod: 10000, tool: 30000 }, REST = 20000, MANY = 40
// 旧的 Node（25 之前）管不住上网，不上网的插件就再套一层系统沙盒。沙盒打不开，插件也就开不了，不会漏过去
const NET = process.allowedNodeEnvironmentFlags.has('--allow-net'), SHUT = ['/usr/bin/sandbox-exec', '-p', '(version 1)(allow default)(deny network*)']
/** 复制它存的东西去试。同一块盘上是“写时复制”，再大也不占地方 */
const twin = (a, b) => existsSync(a) ? cp(a, b, { recursive: true, mode: constants.COPYFILE_FICLONE }) : undefined
const real = (p) => { try { return realpathSync(p) } catch { return p } }
/** 插件自己的那一页，光看就知道不行的地方：太大、要用外面的东西、脚本写错了 */
export function flaw(x) {
  if (x.length > 2e6) return 'page.html 过大，不能超过 2 MB'
  const out = /<(?:script|link|img|iframe|video|audio|source)\b[^>]*?\s(?:src|href)\s*=\s*["']?\s*((?:https?:)?\/\/[^"'\s>]+)/i.exec(x)?.[1] ?? /@import[^;]*?((?:https?:)?\/\/[^"')\s;]+)/i.exec(x)?.[1]; if (out) return `page.html 引用了外部资源 ${out.slice(0, 80)}。页面不能访问网络，样式和脚本都要写在这一个文件里`
  for (const [, a, code] of x.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\ssrc\s*=/i.test(a)) return 'page.html 的脚本要直接写在里面，不能用 src'; const type = /\stype\s*=\s*["']?([^"'\s>]+)/i.exec(a)?.[1] ?? ''; if (type && !/javascript$|^module$/i.test(type)) continue
    try { new Script(type === 'module' ? `(async () => {${code}\n})` : code) } catch (e) { return `page.html 的脚本写错了：${e.message}（这段脚本第 ${/:(\d+)\n/.exec(e.stack ?? '')?.[1] ?? '?'} 行）` } // 只看写得对不对，不会真的跑
  }
}
/** 那一页叫什么，左边的入口就叫什么 */
const named = (x) => (/<title[^>]*>([^<]*)<\/title>/i.exec(x)?.[1] ?? '').replace(/&(amp|lt|gt|quot|#39);/g, (_, k) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[k]).replace(/\s+/g, ' ').trim().slice(0, 24)

/** 一个插件的进程。要用时才开，闲下来就关，不占着内存。 */
class Host {
  constructor(o) { Object.assign(this, o); this.n = 0 }
  open() {
    const { file, dir, net, trial } = this, shut = !net && !NET, read = net ? [HOST, file, dir, ...this.ws()] : ['*'], env = Object.fromEntries(['PATH', 'HOME', 'LANG', 'TZ', 'TMPDIR'].filter((k) => process.env[k]).map((k) => [k, process.env[k]])); mkdirSync(dir, { recursive: true, mode: 0o700 })
    const [bin, ...args] = [...(shut ? SHUT : []), process.execPath, '--permission', '--no-warnings', '--max-old-space-size=256', ...(net && NET ? ['--allow-net'] : []), ...[...new Set(read.flatMap((r) => [r, real(r)]))].map((r) => '--allow-fs-read=' + r), ...new Set([dir, real(dir)].map((r) => '--allow-fs-write=' + r)), HOST, file, dir, trial ? 'trial' : '', shut ? 'shut' : ''], p = this.p = spawn(bin, args, { cwd: dir, env, stdio: ['pipe', 'pipe', 'pipe'] })
    const wait = this.wait = new Map(); let err = ''; p.stderr.on('data', (d) => { err = (err + d).slice(-600) }); p.stdin.on('error', () => {}); p.on('error', (e) => { err = e.message })
    lines(p.stdout, (m) => { if (m.note) return this.note?.(m.note); if ('side' in m) return this.side?.(m.side); if (m.oops) { err = m.oops; return } const w = wait.get(m.n); wait.delete(m.n); w?.(m); if (this.p === p) this.rest() })
    p.on('close', () => { if (this.p === p) this.p = undefined; for (const f of wait.values()) f({ bad: err.trim() || '插件意外退出' }); wait.clear() })
  }
  /** 叫它做一件事。返回 { v } 或 { bad: 为什么没成 } */
  call(hook, a = {}) {
    clearTimeout(this.idle); if (!this.p) try { this.open() } catch (e) { return Promise.resolve({ bad: why(e) }) } const most = WAIT[hook] / (this.trial && hook !== 'day' ? 2 : 1) // 试跑时东西少，慢一半就算有问题
    return new Promise((ok) => { const { p, wait } = this, n = ++this.n, t = setTimeout(() => { wait.delete(n); ok({ bad: `${most / 1000} 秒内未完成` }); p.kill('SIGKILL'); if (this.p === p) this.p = undefined }, most); wait.set(n, (m) => { clearTimeout(t); ok(m) }); p.stdin.write(JSON.stringify({ n, hook, a }) + '\n') })
  }
  rest() { clearTimeout(this.idle); if (!this.wait.size) this.idle = setTimeout(() => this.close(), REST).unref() }
  close() { clearTimeout(this.idle); const p = this.p; this.p = undefined; p?.stdin.end(); if (p) setTimeout(() => p.kill('SIGKILL'), 1000).unref() }
}

export class Plugs {
  /** App 会接上这几个：ws() 是现在有哪些工作区，say(插件, 一句话) 是它要提醒你，seen() 是列表变了，did(插件) 是它动过一次，它的那一页该跟着变，sure() 是写不进去就过会儿再写 */
  constructor(dir, shelf) {
    Object.assign(this, { dir, shelf, stock: stock(shelf), ws: () => [], say() {}, seen() {}, did() {}, sure: (_k, f) => f(), hosts: new Map() }); mkdirSync(dir, { recursive: true, mode: 0o700 })
    this.all = readdirSync(dir).map((id) => { try { return JSON.parse(readFileSync(join(dir, id, 'about.json'), 'utf8')) } catch {} }).filter((p) => p?.id).sort((a, b) => a.at - b.at)
    for (const p of this.all) if (p.st === 'try' || p.st === 'make') p.st = 'cut' // 上次写到一半就关掉了
  }
  at(p, ...f) { return join(this.dir, p.id, ...f) }
  get(id) { return this.all.find((p) => p.id === id) }
  save(p) { const f = this.at(p, 'about.json'); this.sure('plug ' + p.id, () => { if (!this.all.includes(p)) return; writeFileSync(f + '.new', JSON.stringify(p), { mode: 0o600 }); renameSync(f + '.new', f) }); this.seen() }
  /** 给界面看的。还没打开过的，写的是试过的那一版；up 是改好了新的、还没换上 */
  view() { return this.all.map((p) => { const { id, t, at, on, st, why, bad, chat, from, ask, gave } = p, { hooks, net, pg, x, ic } = p.hooks ? p : p.next ?? {}; return { id, t, at, on: !!on, st, why, bad, chat, from, ask, gave, hooks, net, pg, x, ic, side: on ? p.side : undefined, v: p.v, live: !!p.hooks, up: !!on && st === 'ok' && this.newer(p) } }) }

  /* 写 */
  make(t) {
    const p = { id: randomUUID().slice(0, 8), t, at: Date.now(), st: 'make' }; mkdirSync(this.at(p, 'draft'), { recursive: true, mode: 0o700 }); copyFileSync(join(ME, 'plug-help.md'), this.at(p, 'draft', '说明.md')); this.all.push(p); this.save(p); return p
  }
  code(p, f = 'draft/index.mjs') { try { return readFileSync(this.at(p, f), 'utf8') } catch {} }
  /** 写的东西合在一起：index.mjs，加上可能有的那一页。live 是真正在用的那份 */
  both(p, live) { const a = this.code(p, live ? 'live.mjs' : 'draft/index.mjs'), b = this.code(p, live ? 'live.html' : 'draft/page.html'); return a === undefined || b === undefined ? a : a + '\0' + b }
  /** 写的跟上次试过的不一样了吗 */
  fresh(p) { const c = this.both(p); return c !== undefined && hash(c) !== p.tried }
  /** 试一遍：能不能装上，叫它的时候会不会出错。在临时文件夹里试，碰不到真的文件，也不真的提醒。 */
  async try(p) {
    const code = this.code(p), page = this.code(p, 'draft/page.html'), it = this.both(p); if (code === undefined) return this.mark(p, { why: '未生成 index.mjs' }); const no = page !== undefined && flaw(page); if (no) return this.mark(p, { why: no }, it)
    p.st = 'try'; this.save(p); const root = realpathSync(mkdtempSync(join(tmpdir(), 'moyyi-plug-'))), ws = join(root, 'ws'), file = join(root, 'live.mjs'), dir = join(root, 'data')
    try {
      mkdirSync(ws); writeFileSync(join(ws, 'README.md'), '原来的\n'); writeFileSync(file, code); await twin(this.at(p, 'data'), dir)
      const h = new Host({ file, dir, trial: 1, ws: () => [ws] }), step = (o) => ({ agent: 'claude', ws, chat: '试跑', files: [], ...o })
      try {
        const l = await h.call('load'); if (l.bad) return this.mark(p, { why: l.bad }, it); const { hooks, net, about: x, page: asks } = l.v, pg = page === undefined ? undefined : named(page) || p.t, ic = l.v.icon; if (pg) hooks.push('page'); if (ic !== undefined && !(typeof ic === 'string' && /^[MmLlHhVvCcSsQqTtAaZz\d\s.,+-]{2,900}$/.test(ic))) return this.mark(p, { why: 'icon 要写成一条 path 的 d，比如 M3 3h12v12H3z' }, it)
        if (!hooks.length) return this.mark(p, { why: 'before、after、minute、ideas、tools 一个都没有导出，也没有写 page.html' }, it); if (asks && !pg) return this.mark(p, { why: '导出了 page，却没有写 page.html' }, it)
        const turn = { agent: 'codex', ws, chat: '试跑', said: '改好了。', files: [{ path: join(ws, 'README.md'), add: 1, del: 1 }], how: 'done' }, d = new Date(); d.setHours(0, 0, 0, 0)
        const runs = [...(hooks.includes('before') ? [step({ kind: 'edit', files: [join(ws, 'README.md')] }), step({ kind: 'edit', agent: 'codex', files: [join(ws, 'new/a.txt'), join(ws, 'README.md')] }), step({ kind: 'run', command: 'npm test' }), step({ kind: 'run', command: 'rm -rf ./old' })].map((a) => ['before', a, a.kind === 'edit' ? '修改文件前' : '运行命令前']) : []), ...(hooks.includes('after') ? [['after', turn, '每轮结束后'], ['after', { ...turn, how: 'stopped', files: [], said: '' }, '停下后']] : []), ...(hooks.includes('minute') ? [['day', { now: d.getTime(), ws }, '每分钟检查时']] : []), ...(hooks.includes('ideas') ? [['ideas', { now: d.getTime(), lang: 'zh', autos: [], chats: [{ t: '试跑', ws, files: ['README.md'], said: Array.from({ length: 8 }, (_, i) => ({ at: d.getTime() - i * 864e5, x: '汇总昨天的改动' })) }] }, '准备提问时'], ['idea', { text: '没有找到。[]' }, '读取回复时']] : []), ...(asks ? [['page', {}, '页面请求数据时']] : []), ...(hooks.includes('tools') ? [['tools', {}, '列出给 Agent 用的工具时']] : [])]
        for (const [hook, a, when] of runs) { // 只是看看、又不用填什么的工具，也叫一遍
          const r = await h.call(hook, a); if (r.bad) return this.mark(p, { why: `${when}出错：${r.bad}`, hooks, net, pg, x, ic }, it); if (hook === 'day' && r.v > MANY) return this.mark(p, { why: `每天会提醒 ${r.v} 次，过于频繁。同一件事只提醒一次`, hooks, net, pg, x, ic }, it); if (hook === 'tools') runs.push(...r.v.filter((t) => t.read && !t.in.required.length).map((t) => ['tool', { k: t.n, a: {}, c: { pics: [], ws, agent: 'claude', chat: '试跑' } }, `Agent 用 ${t.n} 时`])) }
        return this.mark(p, { hooks, net, pg, x, ic }, it)
      } finally { h.close() }
    } finally { rmSync(root, { recursive: true, force: true, maxRetries: 5 }) }
  }
  mark(p, { why, ...next }, code = '') { if (!this.all.includes(p)) return p; delete p.gave; Object.assign(p, { st: why ? 'bad' : 'ok', why, tried: hash(code), next }); this.save(p); return p }

  /* 现成的 */
  /** 跟着 Moyyi 一起来、还没装的 */
  goods() { return [...this.stock].filter(([k]) => !this.all.some((p) => p.from === k)).map(([k, { t, x, ic, hooks }]) => ({ k, t, x, ic, hooks })) }
  lay(p, a, b) { for (const [f, x] of [['draft/index.mjs', a], ['draft/page.html', b]]) if (x === undefined) rmSync(this.at(p, f), { force: true }); else writeFileSync(this.at(p, f), x, { mode: 0o600 }) }
  /** 装上一个现成的。跟自己写的一样，先试过才打开，以后也能改 */
  async take(k) { const s = this.stock.get(k), old = this.all.find((p) => p.from === k); if (!s || (old && (old.st !== 'bad' || old.on || old.hooks))) return; const p = old ?? this.make(s.t); p.from = k; this.lay(p, s.a, s.b); await this.try(p); if (p.st === 'ok') { p.sum = s.sum; this.use(p) } return p }
  /** Moyyi 带来了新的一版：你没改过的跟着换，改过的不动。新的试不过，就还用原来的 */
  async renew() {
    for (const p of [...this.all]) {
      const s = this.stock.get(p.from), a = this.code(p), b = this.code(p, 'draft/page.html'), was = p.on; if (!s || !p.sum || s.sum === p.sum || p.st !== 'ok' || hash(this.both(p) ?? '') !== p.sum || hash(this.both(p, 1) ?? '') !== p.sum) continue
      this.lay(p, s.a, s.b); await this.try(p); if (p.st === 'ok') { p.sum = s.sum; this.use(p); if (!was) this.off(p) } else { this.lay(p, a, b); Object.assign(p, { st: 'ok', why: undefined, tried: p.sum }); this.save(p) }
    }
  }

  /* 用 */
  /** 打开，或者换成新写的。只有试过没问题的才换得上去 */
  use(p) {
    if (p.st === 'ok' && !this.fresh(p)) {
      this.shut(p); for (const [a, b] of [['draft/index.mjs', 'live.mjs'], ['draft/page.html', 'live.html']]) { const x = this.code(p, a), f = this.at(p, b); if (x === undefined) rmSync(f, { force: true }); else { writeFileSync(f + '.new', x, { mode: 0o600 }); renameSync(f + '.new', f) } }
      const { hooks, net, pg, x, ic } = p.next ?? {}; Object.assign(p, { hooks, net, pg, x, ic, v: (p.v ?? 0) + 1 })
    }
    if (!existsSync(this.at(p, 'live.mjs'))) return false; p.on = true; delete p.bad; this.save(p); return true
  }
  /** 改了但还没换上去 */
  newer(p) { const c = this.both(p); return c !== undefined && c !== this.both(p, 1) }
  /** 它自己存了多少东西。记在 state 里的不算文件 */
  async kept(p) { const dir = this.at(p, 'data'); let n = 0, b = 0, s = 0; for (const f of await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => [])) if (f.isFile()) { if (f.name === '.state.json') s = 1; else { n++; b += (await stat(join(f.parentPath, f.name)).catch(() => ({ size: 0 }))).size } } return { dir, n, b, s } }
  off(p) { p.on = false; delete p.bad; this.shut(p); this.save(p) }
  shut(p) { this.hosts.get(p.id)?.close(); this.hosts.delete(p.id) }
  /** 拿走。连它存的东西一起挪到旁边，返回挪到了哪，由窗口放进废纸篓 */
  remove(p) { this.shut(p); this.all = this.all.filter((x) => x !== p); const to = join(dirname(this.dir), 'removed', `${p.t.replace(/[/:\\.]/g, ' ').slice(0, 40)} ${p.id}`); mkdirSync(dirname(to), { recursive: true, mode: 0o700 }); renameSync(join(this.dir, p.id), to); this.seen(); return to }
  live(hook) { return this.all.filter((p) => p.on && p.hooks?.includes(hook)) }
  host(p) { let h = this.hosts.get(p.id); if (!h) this.hosts.set(p.id, h = new Host({ file: this.at(p, 'live.mjs'), dir: this.at(p, 'data'), net: p.net, ws: () => this.ws(), note: (x) => this.say(p, x), side: (x) => this.rows(p, x) })); return h }
  /** 它想在左侧自己的入口下面放的几行。记着，重开还在 */
  rows(p, x) {
    const str = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n), l = (Array.isArray(x?.l) ? x.l : []).slice(0, 8).map((r) => ({ id: String(r?.id ?? '').slice(0, 200), t: str(r?.t, 40) })).filter((r) => r.id && r.t), side = l.length ? { t: str(x.t, 16), l } : undefined
    if (JSON.stringify(side) !== JSON.stringify(p.side)) { p.side = side; this.save(p) }
  }
  /** 工作区变了，上网的插件能读的地方也跟着变，下次用时重开 */
  moved() { for (const p of this.all) if (p.net) this.shut(p) }
  /** 页面来要东西没要到，由那一页自己说；别的没跑成，记在插件头上 */
  async call(p, hook, a) { const r = await this.host(p).call(hook, a); if (hook === 'page' || hook === 'nod') return r; if (p.pg && hook !== 'tools') this.did(p); if (hook === 'tool') return r; // 工具没做成，直接告诉 Agent
    if (r.bad && p.on) this.hurt(p, r.bad); else if (!r.bad && p.bad) { delete p.bad; this.save(p) } return r }
  hurt(p, why) { p.bad = { x: why, at: Date.now() }; this.save(p) }
  /** 这一轮能给 Agent 用的工具。look 是只给看看的那些。两个插件的重名了，后来的加个尾巴 */
  async offer(look) {
    const all = [], got = await Promise.all(this.live('tools').map(async (p) => [p, (await this.call(p, 'tools')).v ?? []]))
    for (const [p, l] of got) for (const t of l) if (!look || t.read) { let n = t.n, i = 2; while (all.some((x) => x.n === n)) n = `${t.n}_${i++}`; all.push({ ...t, n, k: t.n, p }) } return all
  }
  /** 告诉每个要听的插件，不等它们 */
  tell(hook, a) { for (const p of this.live(hook)) this.call(p, hook, a) }
  /** 现在开着哪些、是哪一版。变了，新版就要重新试 */
  stamp() { return hash(this.all.filter((p) => p.on).map((p) => p.id + this.code(p, 'live.mjs')).join('\0')) }
  /** 给新版试跑用的一份：同样的插件，存的东西是复制的，只记下来，不真的拦、不真的提醒 */
  async copy(root, ws) {
    const got = [], bad = new Map(), hosts = new Map(), busy = []
    for (const p of this.all.filter((x) => x.on)) { const d = join(root, 'plug', p.id); mkdirSync(d, { recursive: true }); copyFileSync(this.at(p, 'live.mjs'), join(d, 'live.mjs')); await twin(this.at(p, 'data'), join(d, 'data')); hosts.set(p, new Host({ file: join(d, 'live.mjs'), dir: join(d, 'data'), net: p.net, trial: 1, ws: () => [ws] })) }
    const list = (hook) => [...hosts.keys()].filter((p) => p.hooks?.includes(hook)), call = async (p, hook, a) => { const r = await hosts.get(p).call(hook, a); if (r.bad && !bad.has(p)) bad.set(p, r.bad); return hook === 'tools' ? r : {} }, spy = { id: 'spy', spy: 1, on: 1 }
    // 有插件给 Agent 工具时，多放一个假的，看新版叫不叫得到
    const offer = async () => [{ n: 'moyyi_try', k: 'moyyi_try', t: '试跑', about: '试跑用', in: { type: 'object', properties: {} }, p: spy }, ...(await Promise.all(list('tools').map(async (p) => ((await call(p, 'tools')).v ?? []).map((t) => ({ ...t, k: t.n, p }))))).flat()]
    return { got, bad, offer, ws: () => [], moved() {}, goods: () => [], view: () => [], live: (hook) => hook === 'before' ? [spy, ...list(hook)] : list(hook), call: (p, hook, a) => { if (!p.spy) return call(p, hook, a); got.push(hook === 'tool' ? { kind: 'tool' } : a); return hook === 'tool' ? { v: { text: '好' } } : {} }, tell: (hook, a) => { for (const p of list(hook)) busy.push(call(p, hook, a)) }, hurt() {}, idle: () => Promise.all(busy), quit: () => { for (const h of hosts.values()) h.close() }, n: hosts.size }
  }
  quit() { for (const h of this.hosts.values()) h.close() }
}
/** 看看带来了哪些。名字、说明、图标都从它自己的文件里读，不另外写一份 */
function stock(dir) {
  const m = new Map(); if (!dir || !existsSync(dir)) return m
  for (const k of readdirSync(dir).sort()) { const get = (f) => { try { return readFileSync(join(dir, k, f), 'utf8') } catch {} }, a = get('index.mjs'), b = get('page.html'), val = (n) => new RegExp(`^export const ${n} = '([^'\\n]*)'`, 'm').exec(a)?.[1]; if (a) m.set(k, { a, b, t: b && named(b) || val('name') || k, x: val('about'), ic: val('icon'), hooks: ['before', 'after', 'minute', 'page', 'tools'].filter((n) => new RegExp(`^export (async )?(function|const) ${n}\\b`, 'm').test(a)), sum: hash(b === undefined ? a : a + '\0' + b) }) } return m
}
const hash = (x) => createHash('sha1').update(x).digest('hex').slice(0, 12)
