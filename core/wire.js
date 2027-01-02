// 连接器：连接一次，所有 Agent 都能用。名单和开关存在 links.json，登录信息只在钥匙串里。
// Agent 自己设置里的也列出来；和 Moyyi 连接的是同一个服务时，这一轮只用 Moyyi 的，不会重复带两份。Moyyi 不改 Agent 的设置，除非你点移除，或者连接只认它们的服务。
// 这项功能是一个内置插件：设置里的 link 不是 on，就当没有这回事，Agent 自己的照旧。
import { createHash, randomUUID } from 'node:crypto'
import { basename } from 'node:path'
import { FREE } from './agents.js'
import { NC } from './desk.js'
import { Line, NOLOG, peek, Pipe, relay, spoken } from './line.js'
import { guess, LINK, linkOf, NOSIGN } from './link.js'
import { NAME } from './say.js'
import { meet, renew, signIn, SignError } from './sign.js'
import { memory, purse } from './vault.js'

/** 常用的服务：名称、官方地址。two 是登录服务只认 Claude Code 和 Codex 的，要各同意一次 */
export const KNOWN = {
  notion: ['Notion', 'https://mcp.notion.com/mcp'], linear: ['Linear', 'https://mcp.linear.app/mcp'], figma: ['Figma', 'https://mcp.figma.com/mcp', 'two'], sentry: ['Sentry', 'https://mcp.sentry.dev/mcp'], canva: ['Canva', 'https://mcp.canva.com/mcp', 'two'],
  airtable: ['Airtable', 'https://mcp.airtable.com/mcp'], supabase: ['Supabase', 'https://mcp.supabase.com/mcp'], vercel: ['Vercel', 'https://mcp.vercel.com', 'two'], cloudflare: ['Cloudflare', 'https://bindings.mcp.cloudflare.com/mcp'],
}
const UNDO = 9000, MINE = 'moyyi_' // 移除以后留着多久能恢复；交给 Agent 时名字前面加上它，不和它自己设置里的重名
const host = (u) => { try { return new URL(u).hostname } catch { return '' } }, norm = (to) => { if (!to.url) return JSON.stringify(to.cmd ?? []); try { const u = new URL(to.url); return u.origin + u.pathname.replace(/\/$/, '') + u.search } catch { return to.url } }
const hash = (to) => createHash('sha1').update(norm(to)).digest('hex').slice(0, 16), kin = (to, n = '') => Object.keys(KNOWN).find((k) => to.url && host(to.url) === host(KNOWN[k][1])) ?? Object.keys(KNOWN).find((k) => new RegExp(`^claude\\.ai ${KNOWN[k][0]}$`, 'i').test(n))
const spot = (to) => to.url ? host(to.url) : basename(to.cmd?.[0] ?? ''), word = (n) => n.replace(/^claude\.ai /, '').split(':').at(-1), nice = (n) => n[0].toUpperCase() + n.slice(1), same = (a, b) => a.replace(/[^\w-]/g, '_') === b.replace(/[^\w-]/g, '_')
/** Agent 设置里的一条，只留认得出它的几样。完整的地址和命令不存，也不送到界面 */
const strip = (x) => ({ n: x.n, h: hash(x.to), k: kin(x.to, x.n), at: spot(x.to), kind: x.to.url ? 'url' : 'cmd', st: x.st, ...(x.own && { own: 1 }), ...(x.acc && { acc: 1 }), ...(x.key && { key: 1 }), ...(x.why && { why: x.why }) })

export class Wires {
  /** app 是整个后台。logins 存登录信息，web 打开浏览器，*/
  constructor(app, { logins = purse(memory()), web = () => {} } = {}) {
    Object.assign(this, { app, logins, web, keys: new Map(), ill: new Map(), fresh1: new Map(), two: new Set(), draft: new Map(), timers: new Map(), signs: new Set() })
    const s = app.store.read('links.json', {}); this.l = s.l ?? []; this.seen = s.seen ?? {}; this.mute = { claude: [], codex: [], ...s.mute }; this.gone = s.gone ?? []; this.tools = app.store.read('tools.json', {})
    if (app.set.mute) { this.mute.claude = [...new Set([...this.mute.claude, ...app.set.mute])]; delete app.set.mute; if (this.mute.claude.length) this.save() } // 以前只有 Claude Code 的开关记在设置里
    // 上次移除以后没等到时间就退出的，接着移除
    for (const e of this.l.filter((e) => e.gone)) this.bury(e); if (this.gone.length) this.late = setTimeout(() => this.sweep(), 5000).unref()
  }
  get on() { return this.app.set.link === 'on' }
  get all() { return FREE.filter((a) => this.app.bins[a]) }
  save() { this.app.store.sure('links', () => this.app.store.write('links.json', { l: this.l, seen: this.seen, mute: this.mute, ...(this.gone.length && { gone: this.gone }) })) }
  saveTools() { this.app.store.sure('tools', () => this.app.store.write('tools.json', this.tools)) }
  quit() { clearTimeout(this.late); for (const t of this.timers.values()) clearTimeout(t); this.flow?.stop.abort() }

  /* 名单 */
  /** 合成一张单子：Moyyi 连接的、Agent 设置里的、还没连接的常用服务 */
  rows() {
    const all = this.all, out = [], used = new Set(), own = new Map()
    for (const a of all) for (const x of this.seen[a] ?? []) { if (this.gone.some((g) => g.a === a && g.n === x.n) || (!x.own && x.st === 'login')) continue; const g = x.k ?? x.h, m = own.get(g) ?? {}; m[a] ??= x; own.set(g, m) }
    const face = (e, m) => ({ n: e.n, t: e.t, k: e.k, x: spot(e), kind: e.url ? 'url' : 'cmd', on: true, st: e.st ?? (this.ill.has(e.n) ? 'bad' : 'ok'), why: this.ill.get(e.n), off: !!e.off, ask: !!e.ask, held: true, ...(m && { own: all.filter((a) => m[a]?.own) }) })
    for (const e of this.l) { const g = [e.k, hash(e)].find((y) => y && own.has(y)); used.add(g); if (!e.gone) { out.push(face(e, own.get(g))); if (e.k) used.add(e.k) } else if (g) used.add(g) }
    for (const [g, m] of own) {
      if (used.has(g)) continue; used.add(g); const who = all.filter((a) => m[a]), x = m[who[0]], k = x.k, every = who.length === all.length, st = who.map((a) => m[a].st); let n = k ?? (/^[\w-]+$/.test(x.n) ? x.n : word(x.n)); while (out.some((r) => r.n === n)) n += '-2'
      out.push({ n, t: k ? KNOWN[k][0] : nice(word(x.n)), k, x: x.at, kind: x.kind, on: true, st: st.includes('login') ? 'login' : st.includes('bad') ? 'bad' : 'ok', why: who.map((a) => m[a].why).find(Boolean), off: who.every((a) => m[a].st === 'off' || this.mute[a]?.includes(m[a].n)), own: who.filter((a) => m[a].own),
        ...(!every && { from: { a: who[0], k: x.own ? 'set' : x.acc ? 'account' : 'in' } }), ...(!every && (k || (x.own && !x.key)) && { join: 1 }), ...(m.codex && !m.codex.own && { fix: 1 }), m })
    }
    for (const e of this.draft.values()) if (!out.some((r) => r.n === e.n)) out.push({ n: e.n, t: e.t, k: e.k, x: spot(e), kind: 'url', on: false, st: 'none' })
    for (const [k, [t, u]] of Object.entries(KNOWN)) if (!used.has(k) && !out.some((r) => r.n === k)) out.push({ n: k, t, k, x: host(u), kind: 'url', on: false, st: 'none' })
    return out.map((r) => ({ ...r, ...((this.two.has(r.n) || (r.k && KNOWN[r.k][2])) && !r.held && { two: 1 }) }))
  }
  view() { return { l: this.rows().map(({ m, ...r }) => r), log: this.flow && { n: this.flow.n, i: this.flow.i, of: this.flow.of } } }
  /** 刚打开：先给上次看到的，不去打扰别的程序；从没看过才看一遍 */
  greet() { return Object.keys(this.seen).length ? this.tell() : this.look() }
  tell(o) { if (!this.app.off) this.app.emit({ e: 'links', ...this.view(), ...o }) }
  get(n) { return this.l.find((e) => e.n === n && !e.gone) }
  row(n) { return this.rows().find((r) => r.n === n) }
  /** 看一遍：Moyyi 连接的都试一次，再问两家各自接了什么。要几秒，先送上次的 */
  async look() {
    const k = this.eye = (this.eye ?? 0) + 1; this.tell({ busy: true }); await Promise.all([...this.l.filter((e) => !e.gone && !e.off).map((e) => this.check(e)), this.peer()]); if (k === this.eye) this.tell()
  }
  /** 两家自己的设置里有什么 */
  async peer() { const l = this.all, got = await Promise.all(l.map((a) => LINK[a].list(this.app.bins[a], this.app.env))); if (this.app.off) return; l.forEach((a, i) => { if (got[i]) { this.seen[a] = got[i].map(strip); (this.full ??= {})[a] = got[i] } }); this.save() }

  /* 登录信息 */
  key(e) { return e.sign ? { get: async () => { if (e.st === 'login') throw new SignError('gone'); const c = await this.login(e); return c.x && c.x < Date.now() + 60000 && c.r ? this.fresh(e, c.a) : c.a }, renew: (old) => this.fresh(e, old) } : undefined }
  async login(e) { const c = this.keys.get(e.id) ?? await this.logins.get(`link-${e.id}`); if (!c) { this.mark(e, 'login'); throw new SignError('gone') } this.keys.set(e.id, c); return c }
  /** 换一份新的。几处同时发现过期，只换一次 */
  async fresh(e, old) {
    const c = await this.login(e); if (c.a !== old) return c.a
    if (!this.fresh1.has(e.id)) this.fresh1.set(e.id, renew(c).then(async (d) => { this.keys.set(e.id, d); await this.logins.put(`link-${e.id}`, d); return d.a }).catch((x) => { if (x.kind === 'gone') this.mark(e, 'login'); throw x }).finally(() => this.fresh1.delete(e.id)))
    return this.fresh1.get(e.id)
  }
  /** 现在怎么样。要登录的记下来，下次打开还知道；连不上的只记到下次连上为止 */
  mark(e, st, why) {
    const was = `${e.st}${this.ill.get(e.n)}`; if (st === 'login') { e.st = 'login'; this.keys.delete(e.id) } else delete e.st; if (st === 'bad') this.ill.set(e.n, why || '没有回应'); else this.ill.delete(e.n)
    if (was !== `${e.st}${this.ill.get(e.n)}`) { this.save(); this.tell() }
  }
  fault(e, x) { this.mark(e, x.kind === 'gone' ? 'login' : 'bad', x.message) }
  make(e) { return e.url ? new Line(e.url, this.key(e)) : new Pipe(e.cmd, this.app.env) }
  keep(e, tools, init) { const o = this.tools[e.id]; this.tools[e.id] = { init: init ?? o?.init, tools }; if (JSON.stringify(o) !== JSON.stringify(this.tools[e.id])) this.saveTools() }
  async check(e) { const l = this.make(e); try { const { init, tools } = await peek(l); this.keep(e, tools, init); this.mark(e, 'ok') } catch (x) { this.fault(e, x) } finally { l.close() } }

  /* 你点的 */
  async do(m) {
    const n = String(m.n ?? ''), e = this.get(n), r = this.row(n)
    switch (m.do) {
      case 'look': return this.look()
      case 'add': return this.add(String(m.x ?? '').trim().slice(0, 2000))
      case 'link': return r && this.link(r, !!m.again)
      case 'stop': return this.flow?.stop.abort()
      case 'again': if (e) await this.check(e); else if (r) await this.peer(); return this.tell()
      case 'turn': return r && this.turn(r, e, !!m.on)
      case 'ask': if (e) { if (m.on) e.ask = true; else delete e.ask; this.save(); this.tell() } return
      case 'drop': return r?.on && this.drop(r, e)
      case 'keep': return this.back(n)
    }
  }
  say(what, o) { if (!this.app.off) this.app.emit({ e: 'link', do: what, ...o }) }
  put(o) { const e = { id: randomUUID().slice(0, 8), ...o }; this.l.push(e); this.draft.delete(e.n); this.save(); return e }
  /** 一个网址或一条命令。已经有的就指给你看；要登录的先放着，登录好了才算连接 */
  async add(x) {
    const no = (bad) => this.say('add', { bad }), k = Object.keys(KNOWN).find((y) => KNOWN[y][0].toLowerCase() === x.toLowerCase()); if (k) return this.say('add', { n: k }); if (!x) return no('请填写网址或命令'); if (!/[\s./]/.test(x)) return no('请填写网址或命令')
    const rows = this.rows(), g = guess(x, [...rows.map((r) => r.n), ...this.l.map((e) => e.n)]), { to, bad } = linkOf(g); if (bad) return no(bad)
    const had = [...this.l, ...this.draft.values()].find((e) => !e.gone && hash(e) === hash(to)) ?? rows.find((r) => r.m ? Object.values(r.m).some((y) => y.h === hash(to)) : r.k && !r.on && hash(to) === hash({ url: KNOWN[r.k][1] })); if (had) return this.say('add', { n: had.n })
    const at = kin(to), o = { n: at && !rows.some((r) => r.n === at && r.on) ? at : g.n, t: at ? KNOWN[at][0] : nice(g.n), ...(at && { k: at }), ...to }
    if (to.cmd) { const e = this.put({ ...o, t: g.n }); await this.check(e); this.tell(); return this.say('add', { n: e.n }) }
    let m; try { m = await meet(to.url) } catch (y) { return no(`无法连接 ${host(to.url)}：${y.message}`) }
    if (m.none) return no(NOSIGN); if (m.open) { const e = this.put(o); await this.check(e) } else this.draft.set(o.n, o); this.tell(); this.say('add', { n: o.n })
  }
  /** 连接：打开浏览器登录。again 是浏览器关掉了，再打开一次 */
  async link(r, again) {
    if (again && this.flow?.n === r.n) return this.flow.url && this.web(this.flow.url)
    this.flow?.stop.abort(); const f = this.flow = { n: r.n, i: 1, of: 1, stop: new AbortController() }, now = () => this.flow === f && !this.app.off, open = (u) => { let x; try { x = new URL(u) } catch { return } if (!now() || !/^https?:$/.test(x.protocol)) return; f.url = x.href; this.web(x.href) }
    const step = (i, of) => { Object.assign(f, { i, of }); if (now()) this.say('step', { n: r.n, i, of }) }; let bad = ''; step(1, r.two ? this.all.length : 1)
    try { bad = r.two ? await this.theirs(r, f, open, step) : await this.ours(r, f, open) } catch (x) { bad = x.kind === 'stop' ? 'stop' : x.kind === 'deny' ? '没有完成登录' : x.kind === 'net' ? `无法连接 ${r.x}：${x.message}` : x.message }
    if (!now()) return; this.flow = undefined; this.tell(); this.say('link', { n: r.n, ...(bad ? bad === 'stop' ? { stop: 1 } : { bad } : { ok: 1 }) }); if (bad) return
    for (const s of [...this.signs]) if (s.n === r.n) s.done(true)
  }
  /** Moyyi 登录一次，交给所有 Agent */
  async ours(r, f, open) {
    const had = this.get(r.n), to = had ?? this.draft.get(r.n) ?? (r.m && Object.keys(r.m).map((a) => this.full?.[a]?.find((x) => x.n === r.m[a].n && x.own)?.to).find(Boolean)) ?? (r.k && { url: KNOWN[r.k][1] })
    if (!to) { if (f.again) return '无法读取它的地址'; f.again = 1; await this.peer(); return this.ours(this.row(r.n) ?? r, f, open) }
    const base = { n: r.n, t: r.t, ...(r.k && { k: r.k }), ...(to.url ? { url: to.url } : { cmd: to.cmd }) }; if (to.cmd) { await this.check(had ?? this.put(base)); return '' }
    const m = await meet(to.url); let c; if (m.none) { if (r.k) this.two.add(r.n); return r.k ? '这个服务不让 Moyyi 登录，可以改用 Claude Code 和 Codex 登录' : NOSIGN }
    if (!m.open) try { c = await signIn(m, { open, signal: f.stop.signal, words: this.app.pages() }) } catch (x) { if (x.kind !== 'none') throw x; if (r.k) this.two.add(r.n); return r.k ? '这个服务不让 Moyyi 登录，可以改用 Claude Code 和 Codex 登录' : NOSIGN }
    if (f.stop.signal.aborted) return 'stop'; const e = this.get(r.n) ?? this.put(base); if (c) { if (!await this.logins.put(`link-${e.id}`, c)) { if (!had) this.forget(e); return '无法保存到钥匙串，请重试。' } this.keys.set(e.id, c); e.sign = true } else delete e.sign
    delete e.st; delete e.off; this.save(); await this.check(e); return e.st === 'login' ? '登录后仍然无法使用，请重试' : ''
  }
  /** 只认 Claude Code 和 Codex 的：由它们各自登录，各同意一次。已经能用的那家不用再来 */
  async theirs(r, f, open, step) {
    await this.peer(); const now = this.rows().find((x) => x.k === r.k), todo = this.all.filter((a) => !(now?.m?.[a]?.own && now.m[a].st === 'ok')); let i = 0
    for (const a of todo) {
      if (f.stop.signal.aborted) return 'stop'; step(++i, todo.length); const x = now?.m?.[a], bin = this.app.bins[a]; let n = x?.own && x.n
      if (!n) { n = r.k; while (this.seen[a]?.some((y) => y.n === n)) n += '-2'; const bad = await LINK[a].add(bin, this.app.env, n, { url: KNOWN[r.k][1] }); if (bad) return `无法添加到 ${NAME[a]}：${bad}` } else this.mute[a] = this.mute[a].filter((y) => y !== n)
      const bad = await LINK[a].login(bin, this.app.env, n, open, f.stop.signal); if (bad) { await this.peer(); return ['stop', '没有完成登录'].includes(bad) ? bad : `${NAME[a]} 无法登录：${bad}` }
    }
    await this.peer(); return ''
  }
  /** 开关只在 Moyyi 里有效。Codex 自己的设置里就关着的，打开时才去改那边 */
  async turn(r, e, on) {
    if (e) { if (on) delete e.off; else e.off = true; this.save(); this.tell(); return on ? this.check(e) : undefined } if (!r.m || r.fix) return this.tell()
    for (const [a, x] of Object.entries(r.m)) { this.mute[a] = this.mute[a].filter((n) => n !== x.n); if (!on) this.mute[a].push(x.n); else if (a === 'codex' && x.st === 'off' && x.own) { const bad = await LINK.codex.turn(this.app.bins.codex, this.app.env, x.n, true); if (bad) this.app.emit({ e: 'tip', t: r.t, x: `无法更改：${bad}` }); await this.peer() } } this.save(); this.tell()
  }
  /** 移除。先收起来，过了能恢复的时间才真的删掉登录信息、改 Agent 的设置 */
  drop(r, e) {
    if (e) e.gone = Date.now(); const g = [...this.all.flatMap((a) => (this.seen[a] ?? []).filter((x) => x.own && r.own?.includes(a) && (e ? x.h === hash(e) || (e.k && x.k === e.k) : r.m?.[a]?.n === x.n)).map((x) => ({ a, n: x.n, r: r.n })))]
    this.gone.push(...g); this.save(); this.tell(); this.timers.set(r.n, setTimeout(() => { this.timers.delete(r.n); if (e) this.bury(e); this.sweep(r.n) }, this.undo ?? UNDO).unref())
  }
  back(n) { clearTimeout(this.timers.get(n)); this.timers.delete(n); const e = this.l.find((x) => x.n === n && x.gone); if (e) delete e.gone; this.gone = this.gone.filter((g) => g.r !== n); this.save(); this.tell() }
  forget(e) { this.l = this.l.filter((x) => x !== e); delete this.tools[e.id]; this.keys.delete(e.id); this.ill.delete(e.n); this.save(); this.saveTools() }
  bury(e) { this.forget(e); if (e.sign) this.logins.drop(`link-${e.id}`) }
  async sweep(r) { const l = this.gone.filter((g) => !r || g.r === r); if (!l.length) return; for (const g of l) { const bad = await LINK[g.a].drop(this.app.bins[g.a], this.app.env, g.n); if (bad && !this.app.off) this.app.emit({ e: 'tip', t: g.n, x: `无法从 ${NAME[g.a]} 移除：${bad}` }) } if (this.app.off) return; await this.peer(); this.gone = this.gone.filter((g) => !l.includes(g)); this.save(); this.tell() }

  /* 对话里 */
  get live() { return this.on ? this.l.filter((e) => !e.off && !e.gone) : [] }
  /** 这一轮要让这个 Agent 先不带的：你停用的，和 Moyyi 已经连接的同一个服务 */
  hush(a) { const l = this.on ? this.l.filter((e) => !e.gone) : [], k = new Set(l.flatMap((e) => [hash(e), e.k].filter(Boolean))); return [...new Set([...this.mute[a] ?? [], ...(this.seen[a] ?? []).filter((x) => k.has(x.h) || k.has(x.k)).map((x) => x.n)])] }
  /** 工具标没标只读。没标的当作会改东西 */
  reads(e, tool) { return this.tools[e.id]?.tools?.find((t) => same(t.name, tool))?.annotations?.readOnlyHint === true }
  deadly(e, tool) { return this.tools[e.id]?.tools?.find((t) => same(t.name, tool))?.annotations?.destructiveHint === true }
  /** 交给这一轮的 Agent。sign(e) 是对话里请你登录，登录好了返回 true。返回 { l, close } */
  use(sign) {
    const ends = [], l = this.live.map((e) => {
      const base = { name: MINE + e.n, ask: !!e.ask, reads: (tool) => this.reads(e, tool) }; if (e.cmd) return { ...base, command: e.cmd[0], args: e.cmd.slice(1) }
      const r = relay({ make: () => this.make(e), saw: (tools) => { this.keep(e, tools); this.mark(e, 'ok') }, old: () => this.tools[e.id], ill: (x) => this.fault(e, x), sign: () => sign(e) }); ends.push(r.close); return { ...base, ...NC(r.at) }
    }); return { l, close: () => ends.forEach((f) => f()) }
  }
  /** Harness 不会自己接，由 Moyyi 替它用。工具一个个列出来每次请求都要花钱，所以只给两个：看有哪些，用一个。card(服务, 工具, 参数) 返回要问你的，不用问就返回空 */
  kit(sign, card) {
    const live = this.live.filter((e) => this.tools[e.id]?.tools?.length), lines = new Map(), line = (e) => lines.get(e.id) ?? lines.set(e.id, this.make(e)).get(e.id), all = (e) => this.tools[e.id].tools, find = (n) => live.find((e) => e.n === n), close = () => { for (const x of lines.values()) x.close() }
    if (!live.length) return { l: [], close }; const service = { type: 'string', enum: live.map((e) => e.n), description: '服务' }, miss = { bad: '没有这个工具。先用 connector_tools 查看有哪些。' }
    const l = [
      { n: 'connector_tools', t: '查看连接器的工具', read: 1, about: `用户连接了这些外部服务：${live.map((e) => `${e.n}（${e.t}）`).join('、')}。要用到它们时，先用这个查看一个服务有哪些工具；给了 tool，返回这个工具的完整说明和参数。`, in: { type: 'object', properties: { service, tool: { type: 'string', description: '工具名，不写就列出全部' } }, required: ['service'] },
        run: (a) => { const e = find(a.service), t = e && a.tool && all(e).find((x) => x.name === a.tool); if (!e || (a.tool && !t)) return miss; return t ? JSON.stringify({ name: t.name, description: t.description, inputSchema: t.inputSchema }).slice(0, 30000) : all(e).map((x) => `${x.name}：${String(x.description ?? x.title ?? '').trim().split('\n')[0].slice(0, 200)}`).join('\n') } },
      { n: 'connector_use', t: '使用连接器', about: '使用一个外部服务的工具。参数按 connector_tools 给出的写。会改东西的，Moyyi 会先问用户。', in: { type: 'object', properties: { service, tool: { type: 'string' }, arguments: { type: 'object', additionalProperties: true } }, required: ['service', 'tool', 'arguments'] },
        ask: (a) => { const e = find(a.service); return e && all(e).some((x) => x.name === a.tool) ? card(e, a.tool, a.arguments) : undefined },
        run: async (a) => {
          const e = find(a.service); if (!e || !all(e).some((x) => x.name === a.tool)) return miss
          for (let k = 0; ; k++) try { return spoken(await line(e).ask('tools/call', { name: a.tool, arguments: a.arguments ?? {} })) } catch (x) { if (x.kind !== 'gone') return { bad: x.message }; this.fault(e, x); if (k > 2 || await sign(e) !== true) return { bad: NOLOG } }
        } },
    ]
    return { l, close }
  }
  name(e) { return MINE + e.n }
  /** 一直等到登录好，或者你说不。done 由登录那边来叫 */
  wait(n, done) { const s = { n, done: (v) => { this.signs.delete(s); done(v) } }; s.end = () => this.signs.delete(s); this.signs.add(s); return s }
  /** 过程里的一步用的是哪个服务：界面认的编号和名称 */
  face(a, name) {
    const n = name.startsWith(MINE) ? name.slice(MINE.length) : undefined, e = n && this.l.find((x) => same(x.n, n)); if (e) return { n: e.n, t: e.t, e }; const x = this.seen[a]?.find((y) => same(y.n, name)); return x ? { n: x.k ?? x.n, t: x.k ? KNOWN[x.k][0] : nice(word(x.n)) } : { n: n ?? name, t: nice((n ?? name).replace(/^claude_ai_|^plugin_[^_]+_/, '')) }
  }
}
