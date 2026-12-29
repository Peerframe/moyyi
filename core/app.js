import { randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { existsSync, lstatSync, readFileSync, statSync } from 'node:fs'
import { basename, isAbsolute, join } from 'node:path'
import { AG, FREE } from './agents.js'
import { desk } from './desk.js'
import { risk } from './risk.js'
import { room } from './room.js'
import { inside } from './safe.js'
import { hand, HELD, NAME, NO, PLUG, relay } from './say.js'
import { Snap } from './snap.js'
import { Space } from './space.js'
import { why } from './util.js'
import { kind, reader, shows, view } from './view.js'

const MOST = 8, LONG = 48000, DIFF = 12000 // 最多来回交几次；带过去的对话和逐行改动最多多长
// 标题里不写叫谁来做：“Claude Code 来改…”“让 Codex 看看…”去掉开头的点名，“改完给 Codex 检查”这种整句交代不要；“把 Codex 改成大写”只是提到名字，不动
const LEAD = /^(?:(?:然后|之后|最后|先|再|完了|[改做写弄]完(?:了|之后|以后)?)\s*)*(?<call>让|叫|请|由|交给|给|麻烦|@)?\s*(?:claude(?:\s*code)?|codex)(?![\w-]|\s*(?:的|code|cli\b))\s*(?<colon>[:：])?\s*/i
const PASS = /^(?:检查|看看|看一下|看一眼|看|审|审查|复查|review|测试|测|验收|过一遍)\s*(?:一下|一遍|下)?$/i
const ACTION = /^(?:检查|复查|核对|看|修|做|查|审|写|改|测|优化|分析|处理|解决|去掉|去除|去重)(?!的|过|成|为|到)/
export const title = (text) => {
  text = text.replace(/@harness\s*[，,：:]?\s*(?=\S)/i, '')
  const parts = text.trim().split(/[，。！？,.!?\n]/).map((part) => part.trim()).filter(Boolean)
  for (const [index, part] of parts.entries()) {
    const clause = index ? part.replace(/^(?:(?:然后|接着|之后|最后|再(?!现|次))\s*)+/, '') : part
    if (!clause) continue
    const lead = LEAD.exec(clause)
    if (!lead) return short(clause, 16)
    const { call, colon } = lead.groups
    const rest = clause.slice(lead[0].length)
    let task = rest.replace(/^(?:(?:先(?!前)|再(?!现|次)|来(?!源|自)|帮我|帮忙|负责(?!人|的|什么|哪些))\s*)+/, '')
    const afterGo = task.replace(/^去\s*/, '')
    if (ACTION.test(afterGo)) task = afterGo
    if (!task || PASS.test(task)) continue
    if (call === '给' && !/^(?:检查|复查|看|审|测|验收|review)/i.test(task)) return short(clause, 16)
    if (!call && !colon && task === rest && !ACTION.test(task)) return short(clause, 16)
    return short(task, 16)
  }
  return short(parts[0] || text.trim(), 16)
}
const dir = (p) => { try { return statSync(p).isDirectory() } catch { return false } }, PERM = ['view', 'work', 'free']
/** 设置里能选的。别的一概不收 */
const SET = { perm: PERM, to: FREE, paid: ['off', 'on'], look: ['auto', 'dark', 'light'], size: ['s', 'm', 'l'], send: ['enter', 'cmd'], limit: ['ask', 'swap', 'later'] }, TELL = { need: true, bad: true, plug: true, sound: false, dock: true }
const V = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version
const PIC = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' }, TYPE = Object.fromEntries(Object.entries(PIC).map(([t, e]) => [e, t]))

const main = (z) => z.parts.filter((p) => !p.kind && p.x.trim()).at(-1)?.x.trim() ?? ''
const did = { draw: '画', run: '跑', read: '读', edit: '改', find: '找', web: '上网看', help: '派帮手', note: '记', app: '用插件', other: '用' }
const short = (x, n) => x.length > n ? x.slice(0, n) + '…' : x
const over = (a, b) => a === b || a.startsWith(b + '/') || b.startsWith(a + '/') // 两个文件夹是同一个，或者一个套着另一个
/** 对改动的意见：哪个文件，第几行或者页面上的哪一处，你说了什么 */
const cut = (x, n) => typeof x === 'string' ? x.slice(0, n) : '', noted = (l) => (Array.isArray(l) ? l : []).filter((n) => n && cut(n.p, 1) && cut(n.x, 9).trim()).slice(0, 40).map((n) => ({ p: cut(n.p, 400), ...(Number.isInteger(n.l) && { l: n.l }), ...(n.old && { old: 1 }), ...(n.q && { q: cut(n.q, 300) }), ...(n.e && { e: cut(n.e, 120) }), ...(n.s && { s: cut(n.s, 300) }), x: cut(n.x, 2000).trim() }))
const notes = (l) => `对改动的意见，请逐条处理：\n${l.map((n, i) => `${i + 1}. ${n.p}${n.e ? ` 页面上的${n.e}${n.s ? `（选择器 ${n.s}）` : ''}` : n.l ? ` ${n.old ? '修改前的' : ''}第 ${n.l} 行` : ''}${n.q ? `，原文：${n.q}` : ''}\n   ${n.x}`).join('\n')}`
const count = (f) => f.gone ? `${f.p}，删了` : [f.p, f.add && `加 ${f.add} 行`, f.del && `删 ${f.del} 行`].filter(Boolean).join('，')

/** 全部状态都在这里。界面只管显示和传话，关掉重开都不影响。 */
export class App {
  constructor({ store, emit, bins, env, plugs, keep }) {
    Object.assign(this, { store, emit, bins, env, plugs, keep, since: new Map(), agents: {}, out: {}, left: {}, runs: new Map(), snaps: new Map(), dirty: new Map(), n: 0 })
    store.told = (why) => emit({ e: 'disk', why }); this.space = new Space(store, emit)
    this.set = { ws: [], perm: 'work', to: 'claude', model: '', look: 'auto', size: 'm', send: 'enter', limit: 'ask', paid: 'off', ...store.read('settings.json', {}) }; this.set.tell = { ...TELL, ...this.set.tell }
    this.here = store.read('here.json', {}); this.chats = new Map(store.chats().sort((a, b) => b.at - a.at).map((c) => [c.id, c]))
    // 只有 Claude Code 那时存的对话，换成现在的写法
    for (const c of this.chats.values()) { if (c.sid) c.who = { claude: { sid: c.sid, at: c.items.findLast((z) => z.k === 'ag')?.id, model: c.model } }; c.who ??= {}; delete c.sid; delete c.model }
    // 每一段是为哪件事做的，以前没记，按你说的话补上
    for (const c of this.chats.values()) { let j; for (const z of c.items) if (z.k === 'me') j = z.id; else if (z.k === 'ag') z.job ??= j }
    // 上次没做完就关掉的，收好，说一句能接着做
    for (const c of this.chats.values()) for (const z of c.items) if (z.live) Object.assign(z, { live: false, asks: [], cut: '上次运行被中断，改动已保留。发送消息即可继续。' })
    if (plugs) { plugs.ws = () => [...new Set([...this.set.ws, ...[...this.chats.values()].map((c) => c.ws)])]; plugs.seen = () => emit({ e: 'plugs', plugs: plugs.view(), goods: plugs.goods() }); plugs.say = (p, x) => emit({ e: 'tip', t: p.t, x, ...(!this.set.tell.plug && { q: 1 }), ...this.loud() }); plugs.did = (p) => emit({ e: 'did', p: p.id }); plugs.sure = (k, f) => store.sure(k, f) }
    if (keep) { keep.seen = () => this.seen(); keep.put = (a, bin) => { this.bins[a] = bin } }
    this.beat = setInterval(() => this.tick(), 20000).unref()
    const next = () => { this.mins = setTimeout(() => { this.minute(); next() }, 60200 - Date.now() % 60000).unref() }; next()
  }

  /* 往界面送 */
  brief(c) { const z = c.items.at(-1), need = z?.asks?.length ? 'ask' : z?.k === 'end' && !z.ok ? 'end' : z?.err && !z.err.wait ? 'err' : undefined; return { id: c.id, ws: c.ws, t: c.t, at: c.at, run: this.runs.has(c.id), perm: this.runs.get(c.id)?.perm ?? c.perm, a: this.runs.get(c.id)?.a, to: c.to ?? 'claude', team: c.team, yes: c.yes, plug: c.plug, later: z?.err?.wait?.at, back: this.backs(c, 1), redo: !!(z?.k === 'back' && c.back?.some((x) => x.job === z.job && x.off)), wait: !!need, need, say: need && this.want(c, z, need), began: this.runs.get(c.id)?.began } }
  /** 在等你什么，一句话 */
  want(c, z, need) { if (need === 'ask') return z.asks[0].t; if (need === 'err') return z.err.x; if (z.plug) return '插件已通过测试'; const n = new Set(this.job(c).flatMap((x) => x.files ?? []).map((f) => f.p)).size; return `已完成，修改 ${n} 个文件` }
  all() { this.emit({ e: 'all', v: V, set: this.set, agents: this.crew(), chats: [...this.chats.values()].map((c) => this.brief(c)), plugs: this.plugs?.view() ?? [], goods: this.plugs?.goods() ?? [], here: this.here, miss: this.miss() }) }
  /** 哪几个工作区的文件夹找不到了 */
  miss() { return this.lost = this.set.ws.filter((p) => !dir(p)) }
  /** 喊你一声：哪段对话，什么事 */
  ring(c, x, k = 'need') { if (this.set.tell[k]) this.emit({ e: 'call', id: c.id, t: c.t, x, ...this.loud() }) }
  loud() { return this.set.tell.sound ? { s: 1 } : {} }
  list(c) { const b = this.brief(c); if (!b.wait) this.since.delete(c.id); else if (!this.since.has(c.id)) this.since.set(c.id, Date.now()); this.emit({ e: 'chat', chat: b }) }
  whole(c) { this.emit({ e: 'open', id: c.id, items: c.items, model: Object.fromEntries(Object.entries(c.who ?? {}).map(([a, w]) => [a, w.model])) }) }
  /** 同一条改得很密时，60 毫秒送一次 */
  item(c, z) { this.store.later(c); const k = c.id + z.id; if (this.dirty.has(k)) return; this.dirty.set(k, setTimeout(() => { this.dirty.delete(k); if (c.items.includes(z)) this.emit({ e: 'item', id: c.id, item: z }) }, 60)) }
  add(c, z) { z.id = `${Date.now().toString(36)}${this.n++}`; c.items.push(z); c.at = Date.now(); this.item(c, z); return z }
  /** 拿掉一段，界面整段重画 */
  drop(c, z) { c.items = c.items.filter((x) => x !== z); this.whole(c) }

  /* 界面说的话 */
  async do(m) {
    const c = m.id && this.chats.get(m.id)
    switch (m.c) {
      case 'hello': this.all(); return this.look()
      case 'look': { const was = `${this.lost}`; if (`${this.miss()}` !== was) this.emit({ e: 'miss', list: this.lost }) } return m.back && FREE.every((a) => !this.agents[a]?.found || this.agents[a].login) ? this.fresh() : this.look()
      case 'open': return c && this.whole(c)
      case 'send': return this.send(m)
      case 'again': return c && this.again(c)
      case 'swap': return c && this.swap(c)
      case 'later': return c && this.later(c, !!m.on)
      case 'perm': if (c && !this.runs.has(c.id) && PERM.includes(m.perm)) { c.perm = m.perm; this.store.later(c); this.list(c) } return
      case 'answer': return c && this.answer(c, m.ask, !!m.ok, undefined, !!m.all)
      case 'asks': if (c?.yes) { c.yes = c.yes.filter((k) => k !== m.k); this.store.later(c); this.list(c) } return
      case 'stop': return this.runs.get(m.id)?.stop()
      case 'fine': return c && this.fine(c)
      case 'undo': return c && this.undo(c, !!m.own)
      case 'redo': return c && this.redo(c)
      case 'name': { const t = String(m.t ?? '').replace(/\s+/g, ' ').trim().slice(0, 60); if (c && t) { c.t = t; this.store.later(c); this.list(c); const p = c.plug && this.plugs?.get(c.plug); if (p) { p.t = t; this.plugs.save(p) } } return }
      case 'room': if (m.do === 'clear') this.clear(); return this.emit({ e: 'room', ...await room(this.store.dir), n: { chat: this.chats.size, plug: this.plugs?.all.length ?? 0 } })
      case 'views': return c && this.emit({ e: 'views', id: c.id, job: m.job, l: shows(this.changes(c, m.job), c.ws) })
      case 'view': return c && this.view(c, m)
      case 'space': return this.space.do(m, [...this.chats.values()])
      case 'del': return c && this.del(c)
      case 'pic': { const d = c && this.store.seePic(c.id, basename(String(m.f))); return d && this.emit({ e: 'pic', id: c.id, f: m.f, url: `data:${TYPE[m.f.split('.').at(-1)]};base64,${d.toString('base64')}` }) }
      case 'folder': return this.folder(m.path)
      case 'ws': return this.place(m)
      case 'forget': this.set.ws = this.set.ws.filter((p) => p !== m.path); this.keepSet(); return this.all()
      case 'find': return this.find(m.q)
      // 开着哪段、话写到哪，下次打开还在
      case 'here': { const shut = (Array.isArray(m.shut) ? m.shut : []).filter((p) => typeof p === 'string').slice(0, 200); this.here = { id: c?.id, ws: m.ws, draft: Object.fromEntries(Object.entries(m.draft ?? {}).filter(([k, x]) => x && typeof x === 'string' && (k === 'new' || this.chats.has(k))).map(([k, x]) => [k, x.slice(0, 20000)])), ...shut.length && { shut } }; return this.store.sure('here', () => this.store.write('here.json', this.here)) }
      case 'turn': { const bin = m.to === 'new' ? this.keep?.swap(m.a) : this.keep?.back(m.a); if (bin) { this.bins[m.a] = bin; return this.look() } return }
      case 'plug': return this.plugs && this.plug(m)
      case 'page': return this.plugs && this.page(m)
      case 'set': for (const k of [...Object.keys(SET), 'model']) if (typeof m[k] === 'string' && (SET[k]?.includes(m[k]) ?? true)) this.set[k] = m[k]
        for (const k of Object.keys(TELL)) if (typeof m.tell?.[k] === 'boolean') this.set.tell = { ...this.set.tell, [k]: m.tell[k] }
        this.keepSet(); return this.all()
    }
  }
  /** 一件事里改过、还在的文件 */
  changes(c, job) { const out = new Map(); for (const z of c.items) if (z.k === 'ag' && z.job === job) for (const f of z.files) if (!z.off?.includes(f.p)) out.set(f.p, f); return [...out.values()] }
  /** 给一个改过的页面或图片画样子。was 是这件事动手之前的。只认这件事里有的，别的文件不看也不开 */
  view(c, m) {
    const say = (o) => this.emit({ e: 'view', id: c.id, job: m.job, p: m.p, was: !!m.was, s: m.s, ...o }); if (!shows(this.changes(c, m.job), c.ws).includes(m.p)) return say({})
    if (m.do === 'open') return kind(m.p) && inside(join(c.ws, m.p), c.ws) && execFile('/usr/bin/open', [join(c.ws, m.p)], () => {})
    if (!m.was) return say(view(m.p, reader(c.ws)))
    const j = c.back?.find((x) => x.job === m.job); if (!j || j.f.some((f) => f.b === undefined && f.p === m.p)) return say({}); const at = (b) => b && join(this.store.back.dir, c.id, b.slice(0, 40)), old = new Map(j.f.filter((f) => f.b !== undefined).map((f) => [f.p, at(f.b)]))
    return say(view(m.p, reader(c.ws, old)))
  }
  /** 修改前的副本全清掉。正在做的那几段不动 */
  clear() { for (const c of this.chats.values()) if (c.back?.length && !this.runs.has(c.id)) { delete c.back; this.store.back.remove(c.id); this.store.now(c); this.list(c) } }
  async look() { await Promise.all(Object.entries(AG).map(async ([a, g]) => { this.agents[a] = await g.look(this.bins[a], this.env); this.seen() })); this.fresh() }
  /** 隔一阵看一次有没有新版；插件变了也要重新试 */
  fresh() { if (!this.keep || this.off || (Date.now() - (this.peeked ?? 0) < 6e5 && this.mark === this.plugs.stamp())) return; this.peeked = Date.now(); this.mark = this.plugs.stamp(); return this.keep.check() }
  /** 找对话。每个词都要出现过，标题里就有的排前面；x 是正文里提到的那一处 */
  find(q) {
    const words = String(q ?? '').toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8), hit = []
    if (words.length) for (const c of [...this.chats.values()].sort((a, b) => b.at - a.at)) {
      const t = c.t.toLowerCase(), more = words.filter((w) => !t.includes(w)); if (!more.length) { hit.push({ id: c.id, top: 1 }); continue }
      const all = c.items.flatMap((z) => z.k === 'me' ? [z.x] : z.k === 'ag' ? [...z.parts.filter((p) => !p.kind).map((p) => p.x), ...z.files.map((f) => f.p)] : []), low = all.map((x) => x.toLowerCase()); if (!more.every((w) => low.some((x) => x.includes(w)))) continue
      const i = low.findLastIndex((x) => x.includes(more[0])), at = Math.max(0, low[i].indexOf(more[0]) - 14); hit.push({ id: c.id, x: (at ? '…' : '') + all[i].slice(at, at + 90).replace(/\s+/g, ' ') })
    }
    this.emit({ e: 'found', q, list: hit.sort((a, b) => (b.top ?? 0) - (a.top ?? 0)).slice(0, 40) })
  }
  /** 各家现在怎么样，加上额度用完到什么时候、上次看到还剩多少 */
  crew() { return Object.fromEntries(Object.entries(this.agents).map(([a, g]) => [a, { ...g, out: this.out[a], left: this.left[a], ...this.keep?.view(a) }])) }
  seen() { this.emit({ e: 'agents', agents: this.crew() }) }
  /** 你说可以了，这件事就完了，接力也到此为止 */
  fine(c) { const z = c.items.at(-1); if (z?.k !== 'end') return; z.ok = 1; delete c.team; const p = z.plug && this.plugs?.get(c.plug); if (p) this.plugs.use(p); this.item(c, z); this.list(c) }
  keepSet() { this.store.sure('set', () => this.store.write('settings.json', this.set)) }
  folder(path) {
    if (!dir(path)) return
    this.set.ws = [path, ...this.set.ws.filter((p) => p !== path)]; this.keepSet(); this.plugs?.moved(); this.all(); this.emit({ e: 'ws', ws: path })
  }

  /** 工作区改名字、换文件夹。换了文件夹，里面的对话一起过去；那个文件夹已经在列表里，就归到一起 */
  place({ path, t, to }) {
    const mine = [...this.chats.values()].filter((c) => c.ws === path && !c.plug), S = this.set; if (typeof path !== 'string' || (!S.ws.includes(path) && !mine.length)) return; const go = typeof to === 'string' && to !== path ? to : undefined
    if (go) {
      const no = !isAbsolute(go) || !dir(go) ? '找不到文件夹' : mine.some((c) => this.runs.has(c.id)) ? '有对话正在运行，停止后才能更换' : undefined; if (no) return this.emit({ e: 'tip', t: S.names?.[path] ?? basename(path), x: no })
      for (const c of mine) { c.ws = go; delete c.yes; this.store.now(c) } // 换了文件夹，说过“不再问”的重新问
      S.ws = S.ws.includes(go) ? S.ws.filter((p) => p !== path) : S.ws.includes(path) ? S.ws.map((p) => p === path ? go : p) : [go, ...S.ws]
    }
    const p = go ?? path, n = String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, 40), names = { ...S.names }; if (go) delete names[path]; if (!n || n === basename(p)) delete names[p]; else names[p] = n; S.names = names
    this.keepSet(); this.plugs?.moved(); if (go) { this.space.moved(path, go); this.emit({ e: 'moved', from: path, to: go }) } this.all()
  }
  /** 删掉一段对话。是写插件的，插件和它存的东西一起进废纸篓 */
  del(c) { if (this.runs.has(c.id)) return; this.space.keep(c, [...this.chats.values()]); this.chats.delete(c.id); this.store.remove(c.id); this.emit({ e: 'gone', id: c.id }); const p = c.plug && this.plugs?.get(c.plug); if (p) this.emit({ e: 'trash', path: this.plugs.remove(p) }) }

  /* 插件 */
  /** 插件页：说一句就加上、开关、让它改好、删掉 */
  plug(m) {
    const P = this.plugs, p = P.get(m.p), c = p && this.chats.get(p.chat), z = c?.items.at(-1)
    if (m.do === 'make') {
      const t = String(m.t ?? '').replace(/\s+/g, ' ').trim().replace(/[。.]$/, '').slice(0, 400); if (!t) return
      const n = P.make(short(t, 80)), k = this.talk(n); this.emit({ e: 'plug', p: n.id }); return this.send({ id: k.id, text: t, to: m.to })
    }
    if (m.do === 'take') return P.take(String(m.k)).then((n) => n && this.emit({ e: 'plug', p: n.id }))
    if (!p) return
    if (m.do === 'edit' && !c) { const k = this.first(p); this.add(k, { k: 'no', x: '请描述需要修改的内容。新版本会先自动测试，由你决定是否更新。' }); return }
    if (m.do === 'off') return P.off(p)
    if (m.do === 'del') return c ? this.del(c) : this.emit({ e: 'trash', path: P.remove(p) })
    if (m.do === 'see') return P.kept(p).then((k) => this.emit({ e: 'kept', p: p.id, ...k }))
    if (m.do === 'on') { if (P.use(p) && z?.k === 'end' && z.plug && !z.ok) { z.ok = 1; this.item(c, z); this.list(c) } return }
    if (m.do === 'fix') return this.send({ id: (c ?? this.first(p)).id, text: `这个插件出错了：${String(m.why ?? p.bad?.x ?? p.why ?? '').slice(0, 600)}。改好它。` })
  }
  /** 写这个插件的对话。现成的没有，要改时才开一段 */
  talk(p) { const k = { id: randomUUID(), ws: this.plugs.at(p, 'draft'), t: p.t, at: Date.now(), items: [], who: {}, plug: p.id }; this.chats.set(k.id, k); p.chat = k.id; this.plugs.save(p); return k }
  /** 开一段，界面跟着过去 */
  first(p) { const k = this.talk(p); this.list(k); this.emit({ e: 'made', id: k.id }); return k }
  /** 插件自己的那一页：先把页面给界面，页面再来要东西，就转给插件 */
  async page(m) {
    const p = this.plugs.get(m.p); if (!p?.on || !p.pg) return; if (m.n === undefined) return this.emit({ e: 'page', p: p.id, html: this.plugs.code(p, 'live.html') ?? '' })
    const r = await this.plugs.call(p, 'page', m.ask); this.emit({ e: 'said', p: p.id, n: m.n, v: r.v, bad: r.bad })
  }
  /** 写完了就试一遍。没通过先让它自己改，改两次还不行再叫你 */
  async tryPlug(c, a, z) {
    const P = this.plugs, p = P.get(c.plug), no = await P.try(p).then(() => undefined, why); if (no) { p.st = 'cut'; P.save(p) } if (this.off || !this.chats.has(c.id) || this.runs.has(c.id) || c.items.at(-1) !== z) return
    if (no) { z.err = { kind: 'other', x: '无法测试插件', more: no }; this.item(c, z) } // 不是插件的错，别让它改
    else if (p.st === 'ok') { c.tries = 0; if (!p.next.x) { p.next.x = short(main(z), 300); P.save(p) } this.add(c, { k: 'end', plug: P.code(p, 'live.mjs') === undefined ? 1 : 2 }) }
    else if ((c.tries = (c.tries ?? 0) + 1) <= 2) { this.add(c, { k: 'no', x: `测试未通过：${p.why}。正在继续修改。` }); return this.go(c, a, 'work', `moyyi 试了一下这个插件，没有通过：${p.why}。照 说明.md 改好。`, false, a) }
    else { c.tries = 0; z.err = { kind: 'plug', x: '插件多次修改后仍未通过测试', more: p.why }; this.item(c, z) }
    this.store.now(c); this.list(c); this.ring(c, z.err?.x ?? '插件已通过测试')
  }
  /** 动手前先过一遍插件。返回一句话就是不做这一步 */
  async gate(c, run, s, tool) {
    run.gated.add(tool); const step = { agent: run.a, ws: c.ws, chat: c.t, ...s }, code = s.command ?? s.files.join('\n')
    for (const p of this.plugs.live('before')) {
      if (run.skip.has(p.id)) continue
      const r = await this.plugs.call(p, 'before', step)
      // 它要先问你：你点了头，这一步就不再问第二遍
      if (r.v?.ask) { const ok = await this.poll(c, run, tool, { t: `插件“${p.t}”请求确认`, note: r.v.ask, code, risk: s.command && risk(s.command) }); if (ok === true) { run.nod.set(tool, code); continue } run.held.set(tool, { t: p.t, x: '已拒绝' }); return NO + (ok ? `他说：${ok}` : '') }
      if (r.v) { run.held.set(tool, { t: p.t, x: r.v }); return HELD(p.t, r.v) } if (!r.bad) continue
      // 它没跑成，就不知道这一步该不该做，问你。你说做，这一轮就先不用它
      const ok = await this.poll(c, run, tool, { t: `插件“${p.t}”运行出错，是否继续？`, note: '允许后，本轮会跳过此插件。', code: `${code}\n\n${r.bad}` })
      if (ok !== true) { run.held.set(tool, { t: p.t, x: '已拒绝' }); return `插件“${p.t}”没有跑成，用户决定先不做这一步。${ok || ''}` } run.skip.add(p.id)
    }
  }
  /** 把插件的工具递给 Agent。要先问你的，你点了头才做；完全放手就不问 */
  tools(c, perm, get) {
    const P = this.plugs, D = desk(() => P.offer(perm === 'view'), async (n, a) => {
      const run = get(), t = (await D.all).find((x) => x.n === n); if (!t?.p.on) return { bad: '插件已停用' }
      if (t.ask && perm !== 'free') {
        const q = await P.call(t.p, 'nod', { k: t.k, a }); if (q.bad) return q
        if (q.v) { const ok = await this.poll(c, run, [...run.steps].findLast(([, { p }]) => p.on && p.app === n)?.[0], q.v); if (ok !== true) return { bad: NO + (ok ? `他说：${ok}` : '') } }
      }
      const me = c.items.findLast((z) => z.k === 'me' && z.att?.some((x) => x.f)), r = await P.call(t.p, 'tool', { k: t.k, a, c: { pics: (me?.att ?? []).filter((x) => x.f).map((x) => this.store.picAt(c.id, x.f)), ws: c.ws, agent: run.a, chat: c.t } }); if (r.bad) return r
      const g = r.v.go, z = run.cur; if (g && t.p.pg) { const o = (z.go ??= []).find((x) => x.p === t.p.id && x.id === g.id); if (o) { o.t = g.t; o.n += g.n } else z.go.push({ p: t.p.id, ...g }); this.item(c, z) } return r.v.text
    }); return D
  }
  /** 替插件问你一句，等你点头。返回 true、false，或者你打的字 */
  poll(c, run, tool, a) { const id = `plug${this.n++}`, z = run.cur; return new Promise((ok) => { run.mine.set(id, ok); this.rest(z, true); z.asks.push({ id, tool, ...a }); this.item(c, z); this.list(c); this.ring(c, a.t) }) }
  /** 每分钟告诉插件一次：谁在等你，谁在做 */
  minute(now = Date.now()) {
    if (!this.plugs?.live('minute').length) return; const mins = (t) => Math.max(0, Math.floor((now - t) / 6e4)), l = [...this.chats.values()]
    this.plugs.tell('minute', { now, waiting: l.filter((c) => this.brief(c).wait).map((c) => ({ chat: c.t, ws: c.ws, minutes: mins(this.since.get(c.id) ?? c.at) })), running: l.filter((c) => this.runs.has(c.id)).map((c) => ({ chat: c.t, ws: c.ws, agent: this.runs.get(c.id).a, minutes: mins(this.runs.get(c.id).began) })) })
  }

  /* 说话 */
  /** to 是谁先来，team 是点了名一起接力的几个。界面上显示的是谁，送来的就是谁 */
  async send({ id, ws, text, perm, att, to, team, same, notes: said }) {
    text = String(text ?? '').trim(); att = (Array.isArray(att) ? att : []).filter((a) => a.path ? isAbsolute(a.path) && existsSync(a.path) : PIC[a.type] && /^[\w+/]+=*$/.test(a.data)).slice(0, 10); said = noted(said); if (!text && !att.length && !said.length) return
    await this.runs.get(id)?.closing
    let c = this.chats.get(id); to = AG[to] ? to : c?.to ?? this.set.to; team = Array.isArray(team) ? [...new Set([to, ...team])].filter((a) => AG[a] && (!AG[a].paid || this.set.paid === 'on')) : []
    const made = !c; if (made) { if (id || !this.set.ws.includes(ws)) return; c = { id: randomUUID(), ws, t: title(text || att[0]?.n || '图片'), at: Date.now(), items: [], who: {} } }
    // 图片存不进去就到这里为止，别的都还没动
    const me = { k: 'me', x: text, ...(said.length && { notes: said }) }; if (att.length) me.att = att.map((a, i) => { if (a.path) return { n: basename(a.path), path: a.path }; const f = `${Date.now().toString(36)}${this.n++}-${i}.${PIC[a.type]}`; this.store.pic(c.id, f, Buffer.from(a.data, 'base64')); return { n: String(a.n || '图片').slice(0, 80), f } })
    if (made) { this.chats.set(c.id, c); this.emit({ e: 'made', id: c.id }) }
    const z = c.items.at(-1); if (z?.k === 'end' && !z.ok) { if (!att.length && !said.length && /^(确认|可以|好|行|没问题|ok)[了的啦。.！!]*$/i.test(text)) return this.fine(c); z.ok = 2; this.item(c, z) } if (z?.err) { z.err.gone = 1; this.item(c, z) }
    if (PERM.includes(perm) && !this.runs.has(c.id)) c.perm = perm; const run = this.runs.get(c.id)
    if (run) {
      // 正在做的那个先听着；这时点了别人的名字，就是做完交给他
      if (team.length > 1 || to !== run.a) c.team = [...new Set([...c.team ?? [], run.a, to, ...team])]
      const o = run.cur, asks = o.asks.map((a) => a.id), put = this.put(c, me); for (const a of asks) this.answer(c, a, false, put.text)
      if ((asks.length && !put.pics.length && run.hears) || run.say([put.text, c.team && relay(run.a, c.team)].filter(Boolean).join('\n\n'), put.pics)) { this.rest(o); if (o.parts.length) this.item(c, o); else this.drop(c, o); this.add(c, me); run.cur = this.turn(c, run.a); return this.list(c) }
    }
    if (team.length > 1) c.team = team; else delete c.team
    this.add(c, me); if (!same) { c.job = me.id; this.tidy(c) } Object.assign(c, { to, hops: 0 }); this.go(c, to)
  }
  /** 这段对话用什么权限：在它里面选过的，没选过就是新对话默认的。写插件固定只在它的文件夹里改 */
  perm(c) { return c.plug ? 'work' : c.perm ?? this.set.perm }
  /** 你说的一句 → 送给 Agent 的样子。图片直接送，文件只送位置，要看它自己去读。 */
  put(c, me) {
    const files = (me.att ?? []).filter((a) => a.path), pics = (me.att ?? []).filter((a) => a.f).map((a) => ({ type: TYPE[a.f.split('.').at(-1)], data: this.store.seePic(c.id, a.f)?.toString('base64') })).filter((p) => p.data)
    return { text: [me.x, me.notes ? notes(me.notes) : '', files.length ? `附上的文件：\n${files.map((a) => a.path).join('\n')}` : ''].filter(Boolean).join('\n\n'), pics }
  }
  /** 再试一次：什么都没做成就原样重来，做到一半的就接着做 */
  async again(c, perm) {
    await this.runs.get(c.id)?.closing; const z = c.items.at(-1); if (!z?.err || this.runs.has(c.id)) return
    if (z.parts.length) return this.send({ id: c.id, text: '接着做', perm, to: z.a, team: c.team, same: !!c.job })
    c.items.pop(); const h = c.items.at(-1); if (h?.k === 'ho') c.items.pop(); this.whole(c); this.go(c, z.a, perm, h?.ask, false, h?.out, c.items.find((x) => x.id === h?.half))
  }

  /* 额度用完 */
  /** 还有谁能接着做：装好了、登录了、走会员，而且自己也没用完 */
  spare(a) { return FREE.find((x) => x !== a && this.bins[x] && this.agents[x]?.login !== false && this.agents[x]?.how !== 'key' && !(this.out[x] > Date.now() / 1000)) }
  /** 换一个接着做。做到哪了、改过什么一起带过去，原本归它的后面几步也换人 */
  async swap(c, perm) {
    await this.runs.get(c.id)?.closing; const z = c.items.at(-1); if (z?.err?.kind !== 'limit' || this.runs.has(c.id)) return
    const to = this.spare(z.a), n = NAME[z.a], i = c.items.length - 1, h = c.items[i - 1]?.k === 'ho' ? c.items[i - 1] : undefined, half = z.parts.length > 0; if (!to) return
    const more = c.team ? `后面原本轮到 ${n} 的步骤，也由你来做。` : '', left = c.team?.filter((x) => x !== z.a); if (left?.length > 1) c.team = left; else delete c.team
    c.to = to; z.err.gone = 1; delete z.err.wait; if (half) this.item(c, z); else { c.items.splice(h ? i - 1 : i); this.whole(c) }
    const ask = [`${n} 的会员额度用完了，换你接着做。`, h?.ask && `这一步是：${h.ask}`, half ? '它做到一半，先看清已经改了什么，从那里接着做完，不要重来。' : h ? '' : '照用户的原话做。', more].filter(Boolean).join('')
    this.go(c, to, perm, ask, false, z.a, half ? z : undefined)
  }
  /** 等到恢复的时候自己接着做。这段时间 moyyi 要开着；关掉过，就下次打开时接着做 */
  later(c, on, perm = this.perm(c)) { const z = c.items.at(-1); if (z?.err?.kind !== 'limit' || !z.err.at) return; if (on) z.err.wait = { at: z.err.at, perm }; else delete z.err.wait; this.item(c, z); this.list(c) }
  /** 照设置里选的办：换另一个接着做，或者等恢复。办不了的返回 false，来问你 */
  limited(c, z, perm) { if (this.set.limit === 'swap' && this.spare(z.a)) { this.swap(c, perm); return true } if (this.set.limit === 'later' && z.err.at) { this.later(c, true, perm); return true } return false }
  /** 看看有没有到点的。晚一分钟再动，免得那边还没算过来 */
  tick(now = Date.now()) {
    for (const c of this.chats.values()) {
      const z = c.items.at(-1), w = z?.err?.wait, perm = c.plug ? 'work' : c.perm ?? w?.perm; if (!w || this.runs.has(c.id) || now < (w.at + 60) * 1000) continue
      delete z.err.wait; delete this.out[z.a]; if (!z.parts.length) { this.again(c, perm); continue }
      z.err.gone = 1; this.item(c, z); this.add(c, { k: 'no', x: '额度已恢复，继续运行。' }); this.go(c, z.a, perm, '你的会员额度恢复了。接着把刚才没做完的做完，不要重来。', false, z.a)
    }
  }

  /**
   * 轮到 who 了。它没看过的部分一起带过去；里面有别人做的，就留一行交接条，条上写的就是真正送过去的。
   * ask 是上一个 Agent 请它做的事，没有就是你直接跟它说。out 是额度用完、换下来的那个，half 是它做到一半的那一段。
   */
  go(c, who, perm, ask, lost, out, half) {
    const k = this.carry(c, who, ask, lost, out, half); if (k.from && k.from !== who) this.add(c, { k: 'ho', a: k.from, b: who, x: k.x, l: k.l, ask, ...(out ? { out, half: half?.id } : {}) }); this.start(c, who, perm, k, lost)
  }
  carry(c, who, ask, lost, out, half) {
    const w = c.who[who], seen = w?.sid && !lost ? c.items.findIndex((z) => z.id === w.at) : -1, me = c.items.findLast((z) => z.k === 'me')
    const rows = c.items.slice(seen + 1).filter((z) => z.k === 'back' || (z.k === 'me' && (z !== me || ask !== undefined)) || (z.k === 'ag' && (main(z) || z.files.length || z === half))), from = out ?? rows.findLast((z) => z.k === 'ag' && z.a !== who)?.a
    let room = DIFF, diff = false; const kinds = new Set(), l = [], say = []
    for (const z of rows) {
      if (z.k === 'back') { const t = z.p.join('、'), x = z.left.map((f) => f.p).join('、'); kinds.add('已撤销的文件'); l.push(['已撤销', t]); say.push(`用户没有要${z.old ? `“${z.old}”那次的` : '刚才的'}改动，已经放回去了。这些文件现在是改之前的样子：${t}${x ? `\n这几个没有放回去，还是现在的样子：${x}` : ''}`); continue }
      const n = z.a === who ? '你' : NAME[z.a]
      if (z.k === 'me') { const t = this.put(c, z).text, p = z.att?.filter((a) => a.f).length; kinds.add('你的原话'); l.push(['你的原话', t + (p ? `（附 ${p} 张图）` : '')]); say.push(`用户：${t}${p ? '（附了图片）' : ''}`); continue }
      if (z === half) { const t = [main(z), z.parts.filter((p) => p.kind).slice(-15).map((p) => `${did[p.kind]} ${short(p.x.split('\n')[0], 120)}${p.said === 2 ? '（用户没有同意）' : p.bad ? '（没成）' : ''}`).join('\n')].filter(Boolean).join('\n\n'); if (t) { kinds.add('当前进度'); l.push(['当前进度', t]); say.push(`${n} 做到这里停下了：${t}`) } }
      const t = z !== half && main(z); if (t) { kinds.add(`${NAME[z.a]} 的回复`); l.push([`${NAME[z.a]} 说`, t]); say.push(`${n}：${t}`) }
      if (z.files.length) {
        const f = z.files.map((x) => { const h = x.h.map(([m, t]) => m === '@' ? `@@ ${t}` : m + t).join('\n'); if (!h || h.length > room) return `- ${count(x)}`; room -= h.length; diff = true; return `- ${count(x)}\n\`\`\`diff\n${h}\n\`\`\`` })
        kinds.add('改动'); l.push(['改动', z.files.map(count).join('\n')]); say.push(`${n} 改了这些文件：\n${f.join('\n')}`)
      }
    }
    // 太长时留住最早的一句和最近的
    let size = 0, i = say.length; while (i > 1 && size + say[i - 1].length < LONG - 6000) size += say[--i].length
    const left = i > 1 ? i - 1 : 0, early = left ? [short(say[0], 6000), `（中间略去 ${left} 段）`, ...say.slice(i)] : say.map((x) => short(x, LONG))
    const mine = ask === undefined && me ? this.put(c, me) : { text: '', pics: [] }, pics = [...rows.filter((z) => z.k === 'me').flatMap((z) => this.put(c, z).pics), ...mine.pics].slice(-10)
    const pre = lost ? '下面是之前的对话，当前目录里就是最新的样子。接着往下做，不用复述。' : '下面是同一段对话里你还没看到的部分，当前目录里就是最新的样子，不用复述。'
    const show = l.map(([k, v]) => [k, short(v, 1200)]), brief = show.length > 12 ? [show[0], ['', `前面还有 ${show.length - 11} 段对话，已一并附上`], ...show.slice(-10)] : show
    if (left) brief.push(['', `对话过长，中间 ${left} 段未附上`]); if (diff) brief.push(['', '已附上逐行改动']); if (ask) brief.push(['交接任务', ask])
    return { from, x: [...kinds].join('、'), l: brief, pics, text: [early.length ? `${pre}\n\n<earlier>\n${early.join('\n\n')}\n</earlier>` : '', ask ? out ? ask : `现在轮到你。${from ? NAME[from] : '上一步'}请你做：${ask}` : '', mine.text, c.plug && PLUG, c.team && relay(who, c.team)].filter(Boolean).join('\n\n') }
  }

  turn(c, a) { return this.add(c, { k: 'ag', a, job: c.job, parts: [], asks: [], files: [], live: true, ms: 0, since: Date.now() }) }
  /** 停表：做完了，或者在等你点头 */
  rest(z, live = false) { if (z.since) z.ms += Date.now() - z.since; z.since = 0; z.live = live }
  fail(c, a, err) { const z = this.turn(c, a); this.rest(z); z.err = err; this.item(c, z); this.list(c); this.ring(c, err.x, 'bad') }

  start(c, who, perm = this.perm(c), { text, pics }, lost = false) {
    const n = NAME[who]
    if (!dir(c.ws)) return this.fail(c, who, { kind: 'ws', x: '找不到工作区', more: `${c.ws}\n文件夹可能已移动或重命名。` })
    if (AG[who].paid && this.set.paid !== 'on') return this.fail(c, who, { kind: 'none', x: `${n} 未启用`, more: '它按量计费，可以在设置的 Agent 中启用。' })
    if (!this.bins[who]) return this.fail(c, who, { kind: 'none', x: `未安装 ${n}`, more: '安装后请重新打开 moyyi。' })
    if (this.agents[who]?.how === 'key') return this.fail(c, who, { kind: 'login', x: `${n} 当前使用按量计费的密钥`, key: 1 })
    const steps = new Map(), snap = perm === 'view' ? undefined : this.snap(c.ws), ready = snap?.before(), segs = new Set(), w = c.who[who] ??= {}; if (lost) { delete w.sid; delete w.at }
    // 它有了动静，才算看过前面这些
    const seen = () => { w.at = run.cur.id }
    const before = perm !== 'view' && this.plugs?.live('before').length ? (s, tool) => this.gate(c, run, s, tool) : undefined, tools = this.plugs?.live('tools').length ? this.tools(c, perm, () => run) : undefined
    const run = AG[who].run({ bin: this.bins[who], cwd: c.ws, env: this.env, text, pics, heard: c.items.findLast((z) => z.k === 'me')?.x, resume: w.sid, perm, model: this.set.model, ready, before, desk: tools?.at }, {
      quota: (l) => { this.left[who] = { at: Date.now(), l: l.map((x) => ({ ...x, p: Math.max(0, Math.round(x.p)) })) }; this.seen() },
      sid: (s) => { w.sid = s }, model: (m) => { w.model = m; this.emit({ e: 'model', id: c.id, a: who, model: m }) },
      // 按量计费的，记下这一段请求了几次
      used: (n, max) => { const z = run.cur, rest = [...run.bill].reduce((s, [y, k]) => y === z ? s : s + k, 0); run.bill.set(z, n - rest); z.use = { n: n - rest, max }; this.item(c, z) },
      block: () => { seen(); run.cur.parts.push({ x: '' }); this.item(c, run.cur) },
      text: (d) => { const l = run.cur.parts; if (l.at(-1)?.x === undefined || l.at(-1).kind) l.push({ x: '' }); l.at(-1).x += d; this.item(c, run.cur) },
      step: (id, s) => { if (steps.has(id)) return; seen(); const p = { ...s, on: 1, at: Date.now() }; if (s.kind === 'app') { p.app = s.x; tools?.all.then((l) => { p.x = l.find((t) => t.n === s.x)?.t ?? s.x; this.item(c, run.cur) }) } steps.set(id, { p, z: run.cur }); run.cur.parts.push(p); this.item(c, run.cur) },
      result: (id, r) => {
        const s = steps.get(id); if (!s) return; delete s.p.on; s.p.ms = Date.now() - s.p.at; delete s.p.at; s.p.out = r.out; if (r.bad) s.p.bad = 1; const own = id.split(':')[0], held = run.held.get(own); if (held) { s.p.said = 3; s.p.by = held.t; s.p.out = held.x }
        // 改了文件却没先来问，说明插件被绕过去了，得让你知道
        if (before && s.p.kind === 'edit' && !r.bad && !run.gated.has(own)) for (const p of this.plugs.live('before')) this.plugs.hurt(p, `${NAME[who]} 有一次修改文件时未通知插件`)
        for (const o of r.files) { segs.add(s.z); const f = s.z.files.find((x) => x.p === o.p); if (f) { f.add += o.add; f.del += o.del; f.gone = o.gone; f.h.push(['@', '', ...(o.n ?? [])], ...o.h) } else s.z.files.push(o) }
        this.item(c, s.z)
      },
      ask: (id, tool, a) => {
        if (run.nod.get(tool) === a.code && !(who === 'codex' && a.note)) return run.answer(id, true) // 插件刚替它问过，问的就是这一条。要出沙箱的照样再问
        if (this.known(c, a)) { const s = steps.get(tool); if (s) s.p.said = 4; return run.answer(id, true) }
        this.rest(run.cur, true); run.cur.asks.push({ id, tool, ...a }); this.item(c, run.cur); this.list(c); this.ring(c, `${n} ${a.t}`)
      },
      unask: (id) => { run.cur.asks = run.cur.asks.filter((a) => a.id !== id); if (!run.cur.asks.length) run.cur.since ||= Date.now(); this.item(c, run.cur); this.list(c) },
      end: (err) => {
        const z = run.cur; tools?.close(); segs.add(z); for (const { p } of steps.values()) { delete p.on; delete p.at }
        this.rest(z); z.asks = []; this.item(c, z); run.closing = this.changed(c, [...segs], snap, ready, steps, run.began).then(() => this.finish(c, run, z, perm, lost, err))
      },
    })
    const stop = run.stop; Object.assign(run, { a: who, tools, steps, perm, snap, began: Date.now(), bill: new Map(), gated: new Set(), skip: new Set(), held: new Map(), mine: new Map(), nod: new Map(), stop: () => { run.stopped = true; stop() } })
    this.runs.set(c.id, run); run.cur = this.turn(c, who); this.list(c)
  }
  /** 每个文件夹留一份文件状态反复用；两段对话同时在一个文件夹里做时，后来的另开一份 */
  snap(ws) { const s = this.snaps.get(ws); if (s && !s.busy) return s; const n = new Snap(ws, this.env, this.store.snaps); if (!s) this.snaps.set(ws, n); return n }
  /** 收尾：把这一轮的改动换成前后真正比出来的，命令改的也算。比不了就留着编辑工具报的。 */
  async changed(c, segs, snap, ready, steps, began) {
    // 一步都没做就不用比，也不用等
    const free = () => { if (snap && this.snaps.get(c.ws) !== snap) snap.done() }; if (!steps.size) { ready?.then(() => { snap.rest(); free() }); return }
    await ready; const told = segs.flatMap((z) => z.files), net = await snap?.after(told.filter((f) => !isAbsolute(f.p)).map((f) => f.p), !c.plug), kept = snap?.kept ?? []
    const mine = new Set(told.map((f) => f.p)), ran = [...steps.values()].some(({ p }) => ['run', 'help', 'other'].includes(p.kind)); if (!net) { free(); if (snap && ran) segs.at(-1).part = 1; return }
    const seen = new Set(net.map((f) => f.p))
    // 没跑过命令，却有别的文件变了，那是你自己或别的程序改的，不算在它头上
    const list = [...net.filter((f) => mine.has(f.p) || ran).map((f) => mine.has(f.p) ? f : { ...f, by: 1 }), ...told.filter((f) => !seen.has(f.p) && (isAbsolute(f.p) || snap.skip?.has(f.p)))]
    if (!c.plug) try { this.keep1(c, kept, list, began) } catch (e) { process.stderr.write(e.stack + '\n') } free()
    for (const z of segs) { z.files = z === segs.at(-1) ? list : []; if (c.items.includes(z)) this.item(c, z) }
  }

  /* 放回去 */
  /** 记下每个文件这一轮前后的样子。一件事里有好几轮就接起来；中间别人动过、接不上的，就不能放回去 */
  keep1(c, kept, list, at) {
    let j = c.back?.at(-1); if (j?.job !== c.job) j = undefined; const born = (p) => { try { return lstatSync(join(c.ws, p)).birthtimeMs } catch { return Infinity } }
    const B = this.store.back, seen = new Map(list.map((f) => [f.p, f])), old = new Set(list.map((f) => f.was).filter(Boolean)), now = kept.filter((k) => seen.has(k.p) || old.has(k.p)).map(({ p, f }) => ({ p, b: f ? B.look(f, c.id) : f, a: B.look(join(c.ws, p)), ...(f === '' && !seen.get(p)?.was && born(p) < (j?.at ?? at) && { no: '不是这次新建的' }), ...(seen.get(p)?.by && { by: 1 }), ...(old.has(p) && !seen.has(p) && { via: 1 }) }))
    for (const f of list) if (!kept.some((k) => k.p === f.p)) now.push({ p: f.p }) // 工作区外面的、.gitignore 挡住的，没有留底
    // 只改了名字大小写的，在苹果的磁盘上是同一个文件，不动它
    const low = (p) => p.normalize('NFC').toLowerCase(), n = new Map(); for (const f of now) n.set(low(f.p), (n.get(low(f.p)) ?? 0) + 1); for (const f of now) if (f.no || n.get(low(f.p)) > 1) delete f.b // 这件事之前就有的文件，不管怎么来的，都不能删
    if (!now.length) return; if (!j) (c.back ??= []).push(j = { job: c.job, at, f: [] })
    for (const f of now) { const o = j.f.find((x) => x.p === f.p); if (!o) j.f.push(f); else { o.b = o.a !== undefined && o.a === f.b ? o.b : undefined; o.a = f.a; if (!f.by) delete o.by } }
    j.f = j.f.filter((f) => f.b === undefined || f.b !== f.a)
  }
  /** 下一次能放回去的是哪件事。view 是给界面看的：几个文件，几个是跑命令期间变的，是不是刚做完的这件 */
  backs(c, view) {
    const j = c.back?.findLast((x) => !x.off), ok = j?.f.filter((f) => f.b !== undefined && f.a !== undefined) ?? []; if (!ok.length || this.runs.has(c.id)) return
    const n = (l) => l.filter((f) => !f.via).length; return view ? { n: n(ok), by: n(ok.filter((f) => f.by)), job: j.job } : { j, ok }
  }
  /** 别的对话正在同一个文件夹里改东西，这时换文件会打架 */
  clash(c, x) { const b = [...this.runs].some(([id, r]) => id !== c.id && r.perm !== 'view' && over(this.chats.get(id).ws, c.ws)); if (b) this.emit({ e: 'tip', t: c.t, x: `另一个对话正在此文件夹中运行，停止后才能${x}` }); return b }
  /** 把最近一件事的改动放回去。own 是只放回它亲手改的，跑命令期间变的不动 */
  undo(c, own) {
    const x = this.backs(c); if (!x || this.clash(c, '撤销')) return; x.j.t = Date.now(); const { j } = x, z = c.items.at(-1), go = own ? x.ok.filter((f) => !f.by) : x.ok, name = (l) => l.filter((p) => !j.f.find((f) => f.p === p)?.via)
    const r = this.store.back.turn(c.id, c.ws, go.map((f) => ({ p: f.p, from: f.a, to: f.b })), j.at); if (!r.ok.length) return this.emit({ e: 'tip', t: c.t, x: `未能撤销：${r.left[0] ? `${r.left[0].p} ${r.left[0].x}` : '没有可撤销的改动'}` })
    j.off = r.ok; const left = [...j.f.filter((f) => !go.includes(f)).map((f) => ({ p: f.p, x: x.ok.includes(f) ? '在运行命令期间变化' : f.no ?? '没有备份' })), ...r.left].filter((f) => name([f.p]).length)
    const was = z.k === 'end' && !z.ok ? { id: z.id } : z.err && !z.err.gone ? { id: z.id, err: 1 } : undefined; if (was?.err) { z.err.gone = 1; delete z.err.wait } else if (was) z.ok = 2
    const l = c.items.filter((y) => y.k === 'ag' && y.job === j.job), old = j.job !== c.job && c.items.find((y) => y.id === j.job)?.x; for (const y of l) if (y.files.length) y.off = r.ok // 按文件记，没放回去的照样算改动
    this.add(c, { k: 'back', job: j.job, p: name(r.ok).length ? name(r.ok) : r.ok, left, was, ...(old && { old: short(old.replace(/\s+/g, ' '), 40) }), ...(l.some((y) => y.part) && { part: 1 }) }); this.store.now(c); this.whole(c); this.list(c)
  }
  /** 又想要了，再放上来 */
  redo(c) {
    const z = c.items.at(-1), j = z?.k === 'back' && c.back?.find((x) => x.job === z.job); if (!j?.off || this.runs.has(c.id) || this.clash(c, '恢复')) return
    const r = this.store.back.turn(c.id, c.ws, j.f.filter((f) => j.off.includes(f.p)).map((f) => ({ p: f.p, from: f.b, to: f.a })), j.t); if (r.left.length) this.emit({ e: 'tip', t: c.t, x: `${r.ok.length ? '部分改动未恢复' : '未能恢复'}：${r.left[0].p} ${r.left[0].x}` }); if (!r.ok.length) return
    const rest = j.off.filter((p) => !r.ok.includes(p)); delete j.off; c.items.pop(); const w = z.was && c.items.find((y) => y.id === z.was.id); if (w && z.was.err) delete w.err.gone; else if (w) delete w.ok
    for (const y of c.items) if (y.job === j.job && y.off) { if (rest.length) y.off = rest; else delete y.off } this.store.now(c); this.whole(c); this.list(c)
  }
  /** 又说了新的事：放回去的不能再放上来了；太早的也不留 */
  tidy(c) { if (!c.back) return; c.back = c.back.filter((x) => !x.off).slice(-10); this.store.back.sweep(c.id, c.back.flatMap((x) => x.f)) }

  finish(c, run, z, perm, lost, err) {
    if (this.off) return
    this.runs.delete(c.id); if (z.files.length) z.at = Date.now(); if (run.stopped) z.cut = '已停止，改动已保留。发送消息即可继续。'
    // 它那边的记录没了：把这段对话整理一下，重新开始，不用你再说一遍
    if (err?.kind === 'lost' && !lost) { this.drop(c, z); const h = c.items.at(-1); if (h?.k === 'ho') this.drop(c, h); return this.go(c, run.a, perm, h?.ask, true, h?.out, c.items.find((x) => x.id === h?.half)) }
    if (err) z.err = err; if (err?.kind === 'login') this.look()
    if (err?.kind === 'limit') { this.out[run.a] = err.at ?? Date.now() / 1000 + 3600; this.seen() } else if (!err && !run.stopped && this.out[run.a]) { delete this.out[run.a]; this.seen() }
    const n = this.next(c, run.a, z); this.item(c, z)
    this.plugs?.tell('after', { agent: run.a, ws: c.ws, chat: c.t, how: err ? 'error' : run.stopped ? 'stopped' : 'done', said: main(z), files: z.files.map((f) => ({ path: isAbsolute(f.p) ? f.p : join(c.ws, f.p), add: f.add, del: f.del, gone: !!f.gone })), next: err || run.stopped ? undefined : n?.to })
    if (n && !err && !run.stopped) { if (++c.hops <= MOST) return this.go(c, n.to, perm, n.ask); z.err = { kind: 'many', x: `已交接 ${MOST} 次，仍未完成`, more: '接力已暂停。请说明接下来怎么做，发送后继续。' } }
    const p = c.plug && this.plugs?.get(c.plug)
    if (p && !z.err && !run.stopped && this.plugs.fresh(p)) { this.store.now(c); this.list(c); return this.tryPlug(c, run.a, z) }
    if (p?.st === 'bad' && c.tries && !z.err && !run.stopped) { c.tries = 0; z.err = { kind: 'plug', x: '插件仍未通过测试', more: p.why }; this.item(c, z) }
    if (p?.st === 'make') { p.st = 'cut'; this.plugs.save(p) }
    if (!p && !z.err && !run.stopped && this.job(c).some((x) => x.files?.length)) this.add(c, { k: 'end' })
    this.store.now(c); if (z.err?.kind === 'limit' && !run.stopped && this.limited(c, z, perm)) return; this.list(c); if (!run.stopped) this.ring(c, z.err?.x ?? (c.items.at(-1).k === 'end' ? '已完成，请确认改动' : `${NAME[run.a]} 已回复`), z.err ? 'bad' : 'need')
  }
  /** 这件事从你说的哪一句开始 */
  job(c) { const i = c.items.findIndex((x) => x.id === c.job); return c.items.slice(i < 0 ? Math.max(0, c.items.findLastIndex((x) => x.k === 'me')) : i) }
  /** 接力时，看它最后那行交给谁。收走那一行，返回 { to, ask }；叫你看，或者不是接力，返回空 */
  next(c, who, z) {
    if (!c.team) return
    const p = z.parts.findLast((x) => !x.kind), m = p && hand(p.x)
    if (m) { p.x = m.rest; if (!p.x) z.parts.splice(z.parts.indexOf(p), 1); return m.to && m.to !== who && c.team.includes(m.to) && m.ask ? { to: m.to, ask: m.ask } : undefined }
    // 它忘了写。在问你话就等你；不然点了名还没出场的接着来
    if (/[?？]\s*$/.test(p?.x ?? '')) return
    const came = new Set(this.job(c).filter((x) => x.k === 'ag').map((x) => x.a)), to = c.team.find((a) => !came.has(a)); return to && { to, ask: '照用户的原话，做轮到你的那一步。' }
  }
  /** 你说过这段对话里不用再问的 */
  known(c, a) { return !!a.may && a.may.every((k) => c.yes?.includes(k)) }
  answer(c, id, ok, why, all) {
    const run = this.runs.get(c.id), z = run?.cur, a = z?.asks.find((x) => x.id === id); if (!a) return
    const mine = run.mine.get(id); if (mine) { run.mine.delete(id); mine(ok || why || false) } else run.answer(id, ok, why); const s = run.steps.get(a.tool); if (s) s.p.said = ok ? 1 : 2
    z.asks = z.asks.filter((x) => x !== a); if (!z.asks.length) z.since = Date.now(); this.item(c, z); this.list(c)
    if (ok && all && a.may) { c.yes = [...new Set([...c.yes ?? [], ...a.may])]; for (const o of [...z.asks]) if (this.known(c, o)) this.answer(c, o.id, true); this.store.later(c); this.list(c) }
  }
  quit() { this.off = true; this.space.quit(); clearInterval(this.beat); clearTimeout(this.mins); this.plugs?.quit(); for (const s of this.snaps.values()) s.done(); for (const [id, r] of this.runs) { r.kill(); r.tools?.close(); r.snap?.done(); const c = this.chats.get(id); this.rest(r.cur, true); this.store.later(c) } this.store.flush() }
}
