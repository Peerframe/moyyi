import { createHash, randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { basename, isAbsolute, join, relative } from 'node:path'
import { allowance, fitHandoff, inputBytes } from './allowance.js'
import { harnessError } from './harness.js'
import { Services } from './service.js'
import { AG, FREE } from './agents.js'
import { desk } from './desk.js'
import { Autos, first, IDEA } from './auto.js'
import { Memory } from './memory.js'
import { past } from './past.js'
import { risk } from './risk.js'
import { room, size } from './room.js'
import { inside } from './safe.js'
import { AUTO, chosen, fields, gist, hand, HELD, NAME, NO, PLUG, relay, skipped, TREE } from './say.js'
import { verifiedEdit } from './proof.js'
import { Share, SKILL, skills, skillText } from './skills.js'
import { memory, purse } from './vault.js'
import { Snap } from './snap.js'
import { change } from './back.js'
import { Space } from './space.js'
import { at as spot, see, there, Trees } from './tree.js'
import { why } from './util.js'
import { Wires } from './wire.js'
import '../ui/words.js'
import { kind, reader, shows, view } from './view.js'

const { C, says, speak } = globalThis.Words
const MOST = 8, LONG = 48000, DIFF = 12000 // 最多来回交几次；带过去的对话和逐行改动最多多长
// 标题里不写叫谁来做：“Claude Code 来改…”“让 Codex 看看…”去掉开头的点名，“改完给 Codex 检查”这种整句交代不要；“把 Codex 改成大写”只是提到名字，不动
const LEAD = /^(?:(?:然后|之后|最后|先|再|完了|[改做写弄]完(?:了|之后|以后)?)\s*)*(?<call>让|叫|请|由|交给|给|麻烦|@)?\s*(?:claude(?:\s*code)?|codex)(?![\w-]|\s*(?:的|code|cli\b))\s*(?<colon>[:：])?\s*/i
const PASS = /^(?:检查|看看|看一下|看一眼|看|审|审查|复查|review|测试|测|验收|过一遍)\s*(?:一下|一遍|下)?$/i
const ACTION = /^(?:检查|复查|核对|看|修|做|查|审|写|改|测|优化|分析|处理|解决|去掉|去除|去重)(?!的|过|成|为|到)/
export const title = (text) => {
  const short = (x) => cut1(x, /[\u3400-\u9fff]/.test(x) ? 16 : 32) // 英文字母窄，多留几个
  text = text.replace(/@harness\s*[，,：:]?\s*(?=\S)/i, '')
  const parts = text.trim().split(/[，。！？,!?\n]|\.(?=\s|$)/).map((part) => part.trim()).filter(Boolean)
  for (const [index, part] of parts.entries()) {
    const clause = index ? part.replace(/^(?:(?:然后|接着|之后|最后|再(?!现|次))\s*)+/, '') : part
    if (!clause) continue
    const lead = LEAD.exec(clause)
    if (!lead) return short(clause)
    const { call, colon } = lead.groups
    const rest = clause.slice(lead[0].length)
    let task = rest.replace(/^(?:(?:先(?!前)|再(?!现|次)|来(?!源|自)|帮我|帮忙|负责(?!人|的|什么|哪些))\s*)+/, '')
    const afterGo = task.replace(/^去\s*/, '')
    if (ACTION.test(afterGo)) task = afterGo
    if (!task || PASS.test(task)) continue
    if (call === '给' && !/^(?:检查|复查|看|审|测|验收|review)/i.test(task)) return short(clause)
    if (!call && !colon && task === rest && !ACTION.test(task)) return short(clause)
    return short(task)
  }
  return short(parts[0] || text.trim())
}
const dir = (p) => { try { return statSync(p).isDirectory() } catch { return false } }, PERM = ['view', 'work', 'auto', 'free']
/** 设置里能选的。别的一概不收 */
const SET = { perm: PERM, to: FREE, paid: ['off', 'on'], look: ['auto', 'dark', 'light'], lang: ['auto', 'zh', 'en'], size: ['s', 'm', 'l'], send: ['enter', 'cmd'], limit: ['ask', 'swap', 'later'], view: ['ws', 'time'], link: ['on', 'off'] }, TELL = { need: true, bad: true, plug: true, sound: false, dock: true }
const MOSTS = [5, 10, 20, 50, 100] // 按量计费的，一轮最多请求几次
const V = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version
const PIC = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' }, TYPE = Object.fromEntries(Object.entries(PIC).map(([t, e]) => [e, t]))

const main = (z) => z.parts.filter((p) => !p.kind && p.x.trim()).at(-1)?.x.trim() ?? ''
const did = { draw: '画', run: '跑', read: '读', edit: '改', find: '找', web: '上网看', help: '派帮手', note: '记', app: '用插件', link: '用连接器', skill: '用技能', ask: '问', other: '用' }
const cut1 = (x, n) => x.length > n ? x.slice(0, n).trimEnd() + '…' : x, short = (x, n) => x.length > n ? x.slice(0, n) + '…' : x
const physical = p => { try { return realpathSync(p) } catch { return p } }
const over = (a, b) => a === '/' || b === '/' || a === b || a.startsWith(b + '/') || b.startsWith(a + '/') // 两个文件夹是同一个，或者一个套着另一个
/** 对改动的意见：哪个文件，第几行或者页面上的哪一处，你说了什么 */
const cut = (x, n) => typeof x === 'string' ? x.slice(0, n) : '', noted = (l) => (Array.isArray(l) ? l : []).filter((n) => n && cut(n.p, 1) && cut(n.x, 9).trim()).slice(0, 40).map((n) => ({ p: cut(n.p, 400), ...(Number.isInteger(n.l) && { l: n.l }), ...(n.old && { old: 1 }), ...(n.q && { q: cut(n.q, 300) }), ...(n.e && { e: cut(n.e, 120) }), ...(n.s && { s: cut(n.s, 300) }), x: cut(n.x, 2000).trim() }))
const notes = (l) => `对改动的意见，请逐条处理：\n${l.map((n, i) => `${i + 1}. ${n.p}${n.e ? ` 页面上的${n.e}${n.s ? `（选择器 ${n.s}）` : ''}` : n.l ? ` ${n.old ? '修改前的' : ''}第 ${n.l} 行` : ''}${n.q ? `，原文：${n.q}` : ''}\n   ${n.x}`).join('\n')}`
/** PR 有没有要处理的；现在怎么样，一句话 */
const ill = (p) => p?.st === 'OPEN' && (p.runs?.some((r) => r.ok < 0) || p.notes?.length > 0), told = (p) => [!p.runs ? '正在读取检查结果' : p.runs.some((r) => r.ok < 0) ? '检查未通过' : p.runs.some((r) => !r.ok) ? '检查进行中' : p.runs.length ? '检查已通过' : '没有检查', p.notes?.length && `${p.notes.length} 条未处理的评审意见`].filter(Boolean).join('，')
const count = (f) => f.gone ? `${f.p}，删了` : [f.p, f.add && `加 ${f.add} 行`, f.del && `删 ${f.del} 行`].filter(Boolean).join('，')

/** 全部状态都在这里。界面只管显示和传话，关掉重开都不影响。 */
export class App {
  constructor({ store, emit: out, bins, env, plugs, keep, kit, vault = memory(), logins = purse(memory()), web = () => {}, lang = 'zh', trees = join(store.dir, 'trees') }) {
    // 通知由系统显示，不经过界面，在这里就换成英文
    const emit = (m) => { if (m.e === 'tip' || m.e === 'call') { speak(this.lang()); m = { ...m, t: C(m.t), x: C(m.x) } } out(m) }; this.sys = lang
    Object.assign(this, { store, emit, bins, env, plugs, keep, kit, since: new Map(), agents: {}, out: {}, left: {}, runs: new Map(), snaps: new Map(), dirty: new Map(), acts: new Map(), packs: new Map(), n: 0, trees: new Trees(trees, env) })
    store.told = (why) => emit({ e: 'disk', why }); this.space = new Space(store, emit); this.memory = new Memory(store); this.svcs = new Services(this, vault)
    this.set = { ws: [], perm: 'work', to: 'claude', look: 'auto', size: 'm', send: 'enter', limit: 'ask', lang: 'auto', paid: 'off', ...store.read('settings.json', {}) }; this.set.tell = { ...TELL, ...this.set.tell }
    // 以前只有 Claude Code 能选模型
    this.set.mod ??= this.set.model ? { claude: { m: this.set.model } } : {}; delete this.set.model; this.mods = store.read('models.json', {})
    this.wires = new Wires(this, { logins, web }); this.sk = store.read('skills.json'); this.share = new Share(join(store.dir, 'share'))
    this.here = store.read('here.json', {}); this.lone = store.read('trees.json', []); this.chats = new Map(store.chats().sort((a, b) => b.at - a.at).map((c) => [c.id, c]))
    // 只有 Claude Code 那时存的对话，换成现在的写法
    for (const c of this.chats.values()) { if (c.sid) c.who = { claude: { sid: c.sid, at: c.items.findLast((z) => z.k === 'ag')?.id, model: c.model } }; c.who ??= {}; delete c.sid; delete c.model }
    // 每一段是为哪件事做的，以前没记，按你说的话补上
    for (const c of this.chats.values()) { let j; for (const z of c.items) if (z.k === 'me') j = z.id; else if (z.k === 'ag') z.job ??= j }
    // 上次没做完就关掉的，收好，说一句能接着做
    for (const c of this.chats.values()) for (const z of c.items) if (z.live) Object.assign(z, { live: false, asks: [], cut: '上次运行被中断，改动已保留。发送消息即可继续。' })
    if (plugs) { plugs.ws = () => [...new Set([...this.set.ws, ...[...this.chats.values()].flatMap((c) => [c.ws, see(c)])])]; plugs.seen = () => emit({ e: 'plugs', plugs: plugs.view(), goods: plugs.goods() }); plugs.say = (p, x) => emit({ e: 'tip', t: p.t, x, ...(!this.set.tell.plug && { q: 1 }), ...this.loud() }); plugs.did = (p) => emit({ e: 'did', p: p.id }); plugs.sure = (k, f) => store.sure(k, f) }
    if (keep) { keep.seen = () => this.seen(); keep.put = (a, bin) => { this.bins[a] = bin } }
    this.autos = new Autos(this); this.beat = setInterval(() => this.tick(), 20000).unref()
    const next = () => { this.mins = setTimeout(() => { this.minute(); next() }, 60200 - Date.now() % 60000).unref() }; next()
  }

  /* 往界面送 */
  brief(c) { const z = c.items.at(-1), t = c.tree, run = this.runs.has(c.id), need = z?.asks?.length ? z.asks[0].sign ? 'sign' : z.asks[0].qs ? 'pick' : 'ask' : !run && (t?.clash || t?.bad) ? 'tree' : z?.k === 'end' && z.plug && !z.ok ? 'end' : z?.err && !z.err.wait && !z.err.gone && !c.auto ? 'err' : !run && !t?.push && ill(t?.pr) ? 'tree' : undefined; return { id: c.id, ws: c.ws, t: c.t, at: c.at, run: this.runs.has(c.id), perm: this.runs.get(c.id)?.perm ?? c.perm, mod: c.mod, a: this.runs.get(c.id)?.a, to: c.to ?? 'claude', team: c.team, yes: c.yes, plug: c.plug, ...(c.auto && { auto: c.auto }), ...(c.pin && { pin: true }), ...(c.arc && { arc: true }), ...(c.new && { new: 1 }), later: z?.err?.wait?.at, ...(this.packs.has(c.id) && { pack: 1 }), back: this.backs(c, 1), redo: !!(z?.k === 'back' && c.back?.some((x) => x.job === z.job && x.off)), wait: !!need, need, say: need && this.want(c, z, need), began: this.runs.get(c.id)?.began, ...(t && { tree: { br: t.br, from: t.from, n: t.n, clash: t.clash, bad: t.bad, hub: t.hub, push: t.push, root: spot(c), do: this.acts.get(c.id)?.what, ...(t.pr && { pr: { n: t.pr.n, url: t.pr.url, st: t.pr.st, runs: t.pr.runs, notes: t.pr.notes, x: told(t.pr) } }) } }) } }
  /** 在等你什么，一句话 */
  want(c, z, need) { if (need === 'ask' || need === 'pick' || need === 'sign') return z.asks[0].t; if (need === 'err') return z.err.x; if (need === 'tree') { const t = c.tree; return t.clash ? `无法自动合并，${t.clash.length} 个文件有冲突` : t.bad?.x ?? `PR #${t.pr.n} ${told(t.pr)}` } return z.plug ? '插件已通过测试' : this.made(c) }
  /** 做完以后通知里写的那句 */
  made(c) { const n = new Set(this.job(c).flatMap((x) => x.files ?? []).map((f) => f.p)).size; return n ? `已完成，修改 ${n} 个文件` : '' }
  /** 界面和通知用哪种语言 */
  lang() { return this.set.lang === 'auto' ? this.sys : this.set.lang }
  all() { this.emit({ e: 'all', v: V, lang: this.lang(), set: this.set, agents: this.crew(), chats: [...this.chats.values()].filter((c) => !c.auto || this.runs.has(c.id)).map((c) => this.brief(c)), autos: this.autos.view(), ideas: this.autos.idea.l ?? [], plugs: this.plugs?.view() ?? [], goods: this.plugs?.goods() ?? [], here: this.here, miss: this.miss() }) }
  /** 哪几个工作区的文件夹找不到了 */
  miss() { return this.lost = this.set.ws.filter((p) => !dir(p)) }
  /** 喊你一声：哪段对话，什么事 */
  ring(c, x, k = 'need') { if (this.set.tell[k]) this.emit({ e: 'call', id: c.id, t: c.t, x, ...this.loud() }) }
  loud() { return this.set.tell.sound ? { s: 1 } : {} }
  list(c) { const b = this.brief(c); if (!b.wait) this.since.delete(c.id); else if (!this.since.has(c.id)) this.since.set(c.id, Date.now()); this.emit({ e: 'chat', chat: b }); if (c.auto || c.made) this.autos?.sync(c) }
  whole(c) { this.emit({ e: 'open', id: c.id, items: c.items, model: Object.fromEntries(Object.entries(c.who ?? {}).map(([a, w]) => [a, w.model])), ctx: Object.fromEntries(Object.entries(c.who ?? {}).filter(([, w]) => w.ctx).map(([a, w]) => [a, w.ctx])) }) }
  /** 同一条改得很密时，60 毫秒送一次 */
  item(c, z) { this.store.later(c); const k = c.id + z.id; if (this.dirty.has(k)) return; this.dirty.set(k, setTimeout(() => { this.dirty.delete(k); if (c.auto || c.made) this.autos.soon(c); if (c.items.includes(z) && !c.auto) this.emit({ e: 'item', id: c.id, item: z }) }, 60)) }
  add(c, z) { z.id = `${Date.now().toString(36)}${this.n++}`; c.items.push(z); c.at = Date.now(); this.item(c, z); return z }
  /** 拿掉一段，界面整段重画 */
  drop(c, z) { c.items = c.items.filter((x) => x !== z); this.whole(c) }

  /* 界面说的话 */
  async do(m) {
    const c = m.id && this.chats.get(m.id)
    switch (m.c) {
      case 'hello': this.all(); if (this.wires.on) this.wires.greet(); setTimeout(() => this.off || this.skills(), 3000).unref(); return this.look()
      case 'look': { const was = `${this.lost}`; if (`${this.miss()}` !== was) this.emit({ e: 'miss', list: this.lost }) 
        // 切回来时：登录过的不用再查，没装的只看一眼是不是装好了
        if (!m.back || !FREE.every((a) => !this.agents[a]?.found || this.agents[a].login)) return this.look(); const no = FREE.filter((a) => !this.bins[a]), got = no.length && await this.keep?.seek?.(no); return got && Object.values(got).some(Boolean) ? this.look() : this.fresh() }
      case 'open': if (c?.tree?.pr && Date.now() - (c.tree.pr.at ?? 0) > 2e4) this.peer(c); if (c?.new) { delete c.new; this.store.later(c); this.list(c) } return c && this.whole(c)
      case 'send': return this.send(m)
      case 'again': return c && this.again(c)
      case 'swap': return c && this.swap(c)
      case 'later': return c && this.later(c, !!m.on)
      case 'perm': if (c && !this.runs.has(c.id) && PERM.includes(m.perm)) { c.perm = m.perm; this.store.later(c); this.list(c) } return
      case 'mod': return AG[m.a] && this.pickMod(c, m)
      case 'svc': return this.svcs.do(m)
      case 'kit': return m.do === 'drop' ? this.kitDrop() : this.kitGet()
      case 'wire': return this.wires.do(m)
      case 'mods': return AG[m.a]?.models && this.models(m.a)
      case 'pack': return c && AG[m.a] && this.pack(c, m.a, !!m.stop)
      case 'skills': return this.skills()
      case 'skill': if (m.do === 'read' && typeof m.p === 'string') this.emit({ e: 'skill', p: m.p, x: skillText(this.sk?.l, m.p) }); return
      case 'answer': return c && this.answer(c, m.ask, !!m.ok, undefined, !!m.all, m.picks)
      case 'asks': if (c?.yes) { c.yes = c.yes.filter((k) => k !== m.k); this.store.later(c); this.list(c) } return
      case 'stop': return this.runs.get(m.id)?.stop()
      case 'fine': return c && this.fine(c)
      // 左侧的几件事：置顶、归档、标为已读或未读、分叉。归档的不占着置顶
      case 'pin': if (c && !c.arc) { this.flag(c, 'pin', m.on); this.list(c) } return
      case 'arc': for (const k of Array.isArray(m.ids) ? m.ids.map((i) => this.chats.get(i)).filter(Boolean) : c ? [c] : []) { this.flag(k, 'arc', m.on); if (m.on) this.flag(k, 'pin', false); this.list(k) } return
      case 'seen': if (c) { this.flag(c, 'new', !m.on); this.list(c) } return
      case 'fork': return c && this.fork(c)
      case 'auto': return m.do === 'from' ? c && this.emit({ e: 'from', id: c.id, x: c.items.find((z) => z.k === 'me' && z.x)?.x ?? c.t }) : this.autos.do(m)
      case 'undo': return c && this.undo(c, !!m.own)
      case 'redo': return c && this.redo(c)
      case 'name': { const t = String(m.t ?? '').replace(/\s+/g, ' ').trim().slice(0, 60); if (c && t) { c.t = t; this.store.later(c); this.list(c); const p = c.plug && this.plugs?.get(c.plug); if (p) { p.t = t; this.plugs.save(p) } } return }
      case 'room': if (m.do === 'clear') this.clear(); return this.room()
      case 'tree': return this.tree(c, m)
      case 'views': return c && this.emit({ e: 'views', id: c.id, job: m.job, l: shows(this.changes(c, m.job), see(c)) })
      case 'view': return c && this.view(c, m)
      case 'space': return this.space.do(m, [...this.chats.values()])
      case 'del': return c && this.del(c)
      case 'pic': { const d = c && this.store.seePic(c.id, basename(String(m.f))); return d && this.emit({ e: 'pic', id: c.id, f: m.f, url: `data:${TYPE[m.f.split('.').at(-1)]};base64,${d.toString('base64')}` }) }
      case 'folder': return this.folder(m.path)
      case 'ws': return this.place(m)
      case 'forget': { const i = this.set.ws.indexOf(m.path); if (i >= 0) { this.was = { path: m.path, i }; this.set.ws.splice(i, 1); this.keepSet() } return this.all() }
      case 'keep': { const o = this.was; if (o && o.path === m.path && !this.set.ws.includes(o.path)) { this.set.ws.splice(Math.min(o.i, this.set.ws.length), 0, o.path); this.was = undefined; this.keepSet() } return this.all() }
      case 'find': return this.find(m.q)
      // 开着哪段、话写到哪，下次打开还在
      case 'here': { const shut = (Array.isArray(m.shut) ? m.shut : []).filter((p) => typeof p === 'string').slice(0, 200); this.here = { id: c?.id, ws: m.ws, draft: Object.fromEntries(Object.entries(m.draft ?? {}).filter(([k, x]) => x && typeof x === 'string' && (k === 'new' || this.chats.has(k))).map(([k, x]) => [k, x.slice(0, 20000)])), ...shut.length && { shut } }; return this.store.sure('here', () => this.store.write('here.json', this.here)) }
      case 'turn': { const bin = m.to === 'new' ? this.keep?.swap(m.a) : this.keep?.back(m.a); if (bin) { this.bins[m.a] = bin; return this.look() } return }
      case 'plug': return this.plugs && this.plug(m)
      case 'page': return this.plugs && this.page(m)
      case 'set': for (const k of Object.keys(SET)) if (typeof m[k] === 'string' && SET[k].includes(m[k])) this.set[k] = m[k]
        if (MOSTS.includes(m.most)) this.set.most = m.most
        if (Array.isArray(m.ws) && m.ws.length === this.set.ws.length && this.set.ws.every((p) => m.ws.includes(p))) this.set.ws = m.ws // 只收换了先后的
        if (m.eff && typeof m.eff === 'object') this.set.eff = Object.fromEntries(Object.entries(m.eff).filter(([k, v]) => k.length <= 80 && typeof v === 'string' && /^[a-z]{1,20}$/.test(v)).slice(0, 99)) // 每个模型默认几档强度
        for (const k of Object.keys(TELL)) if (typeof m.tell?.[k] === 'boolean') this.set.tell = { ...this.set.tell, [k]: m.tell[k] }
        for (const a of FREE) if (Array.isArray(m.show?.[a])) this.set.show = { ...this.set.show, [a]: m.show[a].filter((x) => typeof x === 'string' && x.length <= 80).slice(0, 99) }
        this.keepSet(); return this.all()
    }
  }
  /** 一件事里改过、还在的文件 */
  changes(c, job) { const out = new Map(); for (const z of c.items) if (z.k === 'ag' && z.job === job) for (const f of z.files) if (!z.off?.includes(f.p)) out.set(f.p, f); return [...out.values()] }
  /** 给一个改过的页面或图片画样子。was 是这件事动手之前的。只认这件事里有的，别的文件不看也不开 */
  view(c, m) {
    const say = (o) => this.emit({ e: 'view', id: c.id, job: m.job, p: m.p, was: !!m.was, s: m.s, ...o }), ws = see(c); if (!shows(this.changes(c, m.job), ws).includes(m.p)) return say({})
    if (m.do === 'open') return kind(m.p) && inside(join(ws, m.p), ws) && execFile('/usr/bin/open', [join(ws, m.p)], () => {})
    if (!m.was) return say(view(m.p, reader(ws)))
    const j = c.back?.find((x) => x.job === m.job); if (!j || j.f.some((f) => f.b === undefined && f.p === m.p)) return say({}); const at = (b) => b && join(this.store.back.dir, c.id, b.slice(0, 40)), old = new Map(j.f.filter((f) => f.b !== undefined).map((f) => [f.p, at(f.b)]))
    return say(view(m.p, reader(ws, old)))
  }
  /** 修改前的副本全清掉。正在做的那几段不动 */
  clear() { for (const c of this.chats.values()) if (c.back?.length && !this.runs.has(c.id)) { delete c.back; this.store.back.remove(c.id); this.store.now(c); this.list(c) } }
  async look() {
    await (this.looking = (async () => {
      const no = FREE.filter((a) => !this.bins[a]); if (no.length && this.keep?.seek) Object.assign(this.bins, await this.keep.seek(no)); if (this.kit) this.bins.harness = await this.kit.pick()
      await Promise.all(Object.entries(AG).map(async ([a, g]) => { this.agents[a] = await g.look(this.bins[a], this.env); this.seen() }))
    })()); this.fresh()
  }
  /** 下载 Harness，按量计费的模型由它运行。没做成返回 { at, x }，同时告诉界面 */
  async kitGet() {
    const say = (o) => this.emit({ e: 'kit', do: 'get', ...o }), no = (at, x) => { say({ bad: x }); return { at, x } }; say({ busy: 1 })
    try { if (!this.kit) throw Object.assign(new Error('暂时没有可以下载的 Harness，请稍后再试。'), { at: 'get' }); await this.kit.get() } catch (e) { return no(e.at ?? 'get', e.at ? e.message : why(e)) }
    this.bins.harness = await this.kit.pick(); this.agents.harness = await AG.harness.look(this.bins.harness, this.env); this.seen(); if (!this.svcs.able) return no('get', '下载的 Harness 无法运行，请重新下载。'); say({})
  }
  /** 卸载自己下载的那一份。电脑上别处装的不动 */
  async kitDrop() {
    if (!this.kit) return; if ([...this.runs.values()].some((r) => AG[r.a].paid)) return this.emit({ e: 'kit', do: 'drop', bad: '有对话正在使用 Harness，停止后才能卸载。' })
    this.kit.drop(); this.bins.harness = await this.kit.pick(); this.agents.harness = await AG.harness.look(this.bins.harness, this.env); this.seen(); this.emit({ e: 'kit', do: 'drop' })
  }
  /** 隔一阵看一次有没有新版；插件变了也要重新试 */
  fresh() { if (!this.keep || this.off || (Date.now() - (this.peeked ?? 0) < 6e5 && this.mark === this.plugs.stamp())) return; this.peeked = Date.now(); this.mark = this.plugs.stamp(); return this.keep.check() }
  /** 找对话。每个词都要出现过，标题里就有的排前面；x 是正文里提到的那一处 */
  find(q) {
    const words = String(q ?? '').toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8), hit = []
    if (words.length) for (const c of [...this.chats.values()].filter((c) => !c.auto).sort((a, b) => b.at - a.at)) {
      const t = c.t.toLowerCase(), more = words.filter((w) => !t.includes(w)); if (!more.length) { hit.push({ id: c.id, top: 1 }); continue }
      const all = c.items.flatMap((z) => z.k === 'me' ? [z.x] : z.k === 'ag' ? [...z.parts.filter((p) => !p.kind).map((p) => p.x), ...z.files.map((f) => f.p)] : []), low = all.map((x) => x.toLowerCase()); if (!more.every((w) => low.some((x) => x.includes(w)))) continue
      const i = low.findLastIndex((x) => x.includes(more[0])), at = Math.max(0, low[i].indexOf(more[0]) - 14); hit.push({ id: c.id, x: (at ? '…' : '') + all[i].slice(at, at + 90).replace(/\s+/g, ' ') })
    }
    this.emit({ e: 'found', q, list: hit.sort((a, b) => (b.top ?? 0) - (a.top ?? 0)).slice(0, 40) })
  }
  /** 各家现在怎么样，加上额度用完到什么时候、上次看到还剩多少 */
  crew() { return Object.fromEntries(Object.entries(this.agents).map(([a, g]) => [a, { ...g, mods: this.mods[a]?.l, out: this.out[a], left: this.left[a], ...(AG[a].paid && this.kit?.mine(this.bins[a]) && { mine: true }), ...this.keep?.view(a) }])) }
  seen() { this.emit({ e: 'agents', agents: this.crew() }) }
  /** 这段对话里用哪个模型、几档强度。新版里没有了的就用默认的 */
  mod(c, a) {
    const { m = '', e = '' } = (c?.mod ?? this.set.mod)[a] ?? {}, l = this.mods[a]?.l, x = l?.find((y) => y.v === m) ?? (m ? undefined : l?.find((y) => y.def)), gone = l && m && !x
    const on = !e || gone || (x && !x.e.includes(e)) ? '' : e, y = gone ? l.find((z) => z.def) : x ?? l?.find((z) => z.v === ''), twin = y && (y.v === '' || y.def) && l.find((z) => z !== y && z.id && z.id === y.id), own = y && this.set.eff?.[twin?.v ?? y.v]
    return { m: gone ? '' : m, e: on || (y?.e.includes(own) ? own : '') }
  }
  /** 换模型或强度。在对话里换只管这段，在新对话页换就是以后默认的 */
  pickMod(c, { a, m, e, s }) {
    if (c && this.runs.has(c.id)) return; if (AG[a].paid && s !== '' && !this.svcs.get(s)?.l.some((x) => x.v === m)) return
    const at = c ? c.mod ??= structuredClone(this.set.mod) : this.set.mod, o = { ...at[a] }, w = (x) => typeof x === 'string' && /^[\w.:[\]/-]{0,80}$/.test(x)
    if (AG[a].paid) Object.assign(o, { s, m: s ? m : '' }); else { if (w(m)) o.m = m; if (w(e)) o.e = e } at[a] = o; if (c) { this.store.later(c); this.list(c) } else { this.keepSet(); this.all() }
  }
  /** 没选的那一项，默认是什么 */
  fall(a, m) { const l = this.mods[a]?.l, x = l?.find((y) => y.def); return { m: x?.v, e: (l?.find((y) => y.v === m) ?? x)?.d } }
  /* 连接器 */
  /** 登录完，浏览器最后那一页写的字 */
  pages() { speak(this.lang()); return { ok: [C('已登录'), C('可以关闭这个页面，回到 Moyyi。')], no: [C('没有完成登录'), C('请回到 Moyyi 重试。')] } }
  /** 用连接器的一步，问你时卡片上写什么。返回空就是不用问 */
  wireAsk(a, { n: name, x, a: i }) {
    const { n, t, e } = this.wires.face(a, name); if (e && !e.ask && this.wires.reads(e, x)) return
    const w = says(x, n), key = w ? `在 ${t} 中${w}` : `使用 ${t} 的 ${x}`; return { link: n, t: `请求${key}`, f: fields(i), code: short(JSON.stringify(i ?? {}, null, 1), 2000), ...(!/(^|[_-])(delete|remove|archive|trash|drop|destroy)/i.test(x) && { may: [key] }) }
  }
  /** 过程里写的那一步 */
  wireStep(a, { n: name, x, a: i, ...s }) { const { n, t } = this.wires.face(a, name), q = gist(i); return { ...s, n, t, x, ...(q && { q }) } }
  /** 用到的服务要重新登录，就在对话里请你登录，登录好了接着做。同一个服务同时只问一次 */
  async wireSign(c, run, e) {
    const l = run.signs; if (l.has(e.n)) return l.get(e.n).go; const o = {}; l.set(e.n, o)
    o.go = this.poll(c, run, [...run.steps].findLast(([, { p }]) => p.on && p.kind === 'link' && p.n === e.n)?.[0], { sign: e.n, t: `${e.t} 需要重新登录` }, (id) => { o.w = this.wires.wait(e.n, () => this.answer(c, id, true)) }).then((ok) => { o.w.end(); l.delete(e.n); return ok }); return o.go
  }

  /** 审查一条命令用最低的强度就够 */
  light(a, m) { const l = this.mods[a]?.l; return (l?.find((y) => y.v === m) ?? l?.find((y) => y.def))?.e.find((e) => e === 'low' || e === 'medium') }
  /** 有哪些模型。问一次记下来，换了版本或过了一天再问 */
  async models(a) {
    await this.looking // 刚打开时还在看装的是哪个版本
    const v = this.agents[a]?.version, o = this.mods[a]; if (!this.bins[a] || (o?.v === v && Date.now() - o.at < 864e5) || this.asking?.[a]) return; (this.asking ??= {})[a] = 1
    const l = await AG[a].models(this.bins[a], this.env); delete this.asking[a]; if (this.off) return; if (l?.length) { this.mods[a] = { v, at: Date.now(), l }; this.store.sure('models', () => this.store.write('models.json', this.mods)) } else this.emit({ e: 'mods', a }); this.seen()
  }
  /** 两家各有哪些技能。问一次要一两秒，先送上次看到的 */
  skills() {
    this.emit({ e: 'skills', busy: 1, ...this.sk }); return this.skilling ??= (async () => {
      await this.looking; const r = await skills({ bins: Object.fromEntries(FREE.map((a) => [a, this.bins[a]])), env: this.env, ws: this.set.ws.filter(dir) }).catch(() => ({ l: [], lost: FREE })); this.skilling = undefined
      if (this.off) return; for (const a of r.lost) for (const s of this.sk?.l ?? []) if (s.by[a]) { const o = r.l.find((x) => x.n === s.n && x.ws === s.ws); if (o) o.by[a] ??= s.by[a] } // 这次没问到的那家，先用上次的
      this.sk = r; this.store.sure('skills', () => this.store.write('skills.json', { l: r.l })); this.emit({ e: 'skills', ...r })
    })()
  }
  /** 点名用的技能。它自己有就用它自己的；只有另一家有，用递过去的那一份；Harness 没有技能，把内容直接给它。工作树里做的，用工作树里的那一份。都没有就返回空 */
  skill(c, a, n) {
    const own = this.sk?.l.filter((x) => x.n === n && (!x.ws || x.ws === c.ws)).sort((x, y) => !!y.ws - !!x.ws) ?? [], r = own.find((x) => x.by[a] && !x.by[a].bad), from = own.map((x) => this.lends(c, x, a)).find(Boolean); if (this.sk && !r && !from) return
    if (r) return { n, path: this.grown(c, r, r.by[a].path) }; if (!from) return { n }; if (AG[a].paid) return { n, text: skillText(this.sk.l, from, 1) }; return a === 'claude' ? { n: `moyyi:${n}`, as: n } : { n, path: from }
  }
  grown(c, r, p) { const at = spot(c); return p && r.ws && at !== c.ws && inside(p, c.ws) ? join(at, relative(physical(c.ws), physical(p))) : p }
  /** 这个技能能不能借给 a：它自己没有，另一家有而且能用。返回放在哪里 */
  lends(c, r, a) { if (r.by[a]) return; const o = Object.values(r.by).find((x) => x.path && !x.bad && !x.off && basename(x.path) === 'SKILL.md'); return o && !r.n.includes(':') ? this.grown(c, r, o.path) : undefined }
  /** 这一轮要借给它的技能，放进一个文件夹 */
  borrow(c, a) { return this.share.at(a, (this.sk?.l ?? []).filter((r) => !r.ws || r.ws === c.ws).map((r) => [r.n, this.lends(c, r, a)]).filter(([n, p]) => p && !this.sk.l.some((x) => x.n === n && x.by[a] && (!x.ws || x.ws === c.ws)))) }

  /* 上下文 */
  /** 它说了用掉多少，记在这段对话里，下次打开还在 */
  used(c, a, x) { const w = c.who[a]; if (this.off || !w?.sid || this.chats.get(c.id) !== c) return; w.ctx = { ...(w.ctx?.cut && { cut: w.ctx.cut }), ...x }; this.store.later(c); this.emit({ e: 'ctx', id: c.id, a, ctx: w.ctx }) }
  /** 压缩了一次，记在做的那一段上。end 是你点的，在那一段做完以后 */
  packed(c, a, z, { a: from, b: to }, end) {
    (z.pack ??= []).push({ ...(from > 0 && to > 0 && { a: from, b: to }), ...(end && { end: 1 }) }); this.item(c, z); const w = c.who[a]; if (w.ctx) this.used(c, a, { ...w.ctx, cut: Date.now(), ...(to > 0 && end && { n: to, l: undefined }) })
  }
  /** 现在就压缩。和说一句话一样要用会员额度，所以只在你点的时候做 */
  async pack(c, a, stop) {
    if (stop) return this.packs.get(c.id)?.stop(); const w = c.who[a], cwd = spot(c), z = c.items.findLast((x) => x.k === 'ag' && x.a === a)
    const sv = AG[a].paid ? this.svcs.of(c) : undefined // 按量计费的，点一次就是同意花这一次的钱
    if (this.busy(c) || !w?.sid || !w.ctx || !z || !this.bins[a] || this.agents[a]?.how === 'key' || !there(cwd) || (sv && (sv.no || !this.svcs.able))) return
    const perm = this.perm(c), mod = this.mod(c, a), own = this.own(c, perm), tools = own.length || this.plugs?.live('tools').length ? this.tools(c, perm, () => run, own) : undefined, none = () => {}, over = Promise.withResolvers(); let got, off = false
    const run = AG[a].run({ bin: this.bins[a], cwd, env: this.env, text: '', pics: [], heard: c.items.findLast((x) => x.k === 'me')?.x, resume: w.sid, perm, model: mod.m, effort: mod.e, fall: w.mod && this.fall(a, mod.m), light: this.light(a, mod.m), mute: a === 'claude' ? this.set.mute : undefined, desk: tools?.at, memo: c.plug ? '' : this.memory.note(c.ws), pack: true, used: w.ctx.n, ...(sv && { limit: this.set.most ?? 10, service: sv.take, name: sv.n }) }, {
      sid: (s) => { w.sid = s }, model: none, block: none, text: none, step: none, result: none, unask: none, ask: (id) => run.answer(id, false),
      quota: (l) => { this.left[a] = { at: Date.now(), l: l.map((x) => ({ ...x, p: Math.max(0, Math.round(x.p)) })) }; this.seen() },
      ctx: (x) => this.used(c, a, x), pack: (x) => { if (x) got = x }, end: over.resolve,
    }), t = setTimeout(() => run.stop(), 6e5).unref()
    this.packs.set(c.id, { stop: () => { off = true; run.stop() }, kill: () => run.kill() }); const done = over.promise.then((err) => {
      clearTimeout(t); tools?.close(); if (sv?.s && err?.bad) this.svcs.mark(sv.s.id, err.bad); this.packs.delete(c.id); this.acts.delete(c.id); if (this.off) return
      if (got) this.packed(c, a, z, got, true); else if (!off) this.emit({ e: 'tip', t: c.t, x: err ? `未能压缩：${err.x}` : '未能压缩：没有可压缩的内容' })
      if (err?.kind === 'limit') { this.out[a] = err.at ?? Date.now() / 1000 + 3600; this.seen() } else if (err?.kind === 'login') this.look()
      this.store.now(c); this.list(c)
    }); this.acts.set(c.id, { what: '正在压缩', done }); this.list(c); return done
  }
  /** 插件写好了，你点了启用 */
  fine(c) { const z = c.items.at(-1); if (z?.k !== 'end' || !z.plug) return; z.ok = 1; delete c.team; const p = z.plug && this.plugs?.get(c.plug); if (p) this.plugs.use(p); this.item(c, z); this.list(c) }
  keepSet() { this.store.sure('set', () => this.store.write('settings.json', this.set)) }
  folder(path) {
    if (!dir(path)) return
    this.set.ws = [path, ...this.set.ws.filter((p) => p !== path)]; this.keepSet(); this.plugs?.moved(); this.all(); this.emit({ e: 'ws', ws: path })
  }

  /** 工作区改名字、换文件夹。换了文件夹，里面的对话一起过去；那个文件夹已经在列表里，就归到一起 */
  place({ path, t, to }) {
    const mine = [...this.chats.values()].filter((c) => c.ws === path && !c.plug), S = this.set; if (typeof path !== 'string' || (!S.ws.includes(path) && !mine.length)) return; const go = typeof to === 'string' && to !== path ? to : undefined
    if (go) {
      const no = !isAbsolute(go) || !dir(go) ? '找不到文件夹' : mine.some((c) => this.busy(c)) ? '有对话正在运行，停止后才能更换' : undefined; if (no) return this.emit({ e: 'tip', t: S.names?.[path] ?? basename(path), x: no })
      for (const c of mine) { c.ws = go; delete c.yes; this.store.now(c) } // 换了文件夹，说过“不再问”的重新问
      S.ws = S.ws.includes(go) ? S.ws.filter((p) => p !== path) : S.ws.includes(path) ? S.ws.map((p) => p === path ? go : p) : [go, ...S.ws]
    }
    const p = go ?? path, n = String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, 40), names = { ...S.names }; if (go) delete names[path]; if (!n || n === basename(p)) delete names[p]; else names[p] = n; S.names = names
    this.keepSet(); this.plugs?.moved(); if (go) { if (mine.some((c) => c.tree?.dir)) this.trees.moved(go); this.space.moved(path, go); this.memory.moved(path, go); this.autos.moved(path, go); this.emit({ e: 'moved', from: path, to: go }) } this.all()
  }
  /** 对话上的一个记号，打开就存着，关掉就去掉 */
  flag(c, k, on) { if (on) c[k] = 1; else delete c[k]; this.store.later(c) }
  /** 分叉：同样的内容另开一段，两边各走各的。Agent 那边也重新开始，下一句会把前面的带过去。撤销记录和不再询问的许可不带 */
  fork(c) {
    if (c.plug || c.auto || this.busy(c) || c.tree?.dir) return; const { id, back, yes, grant, who, pin, arc, new: _n, made, tree, ...o } = c, k = structuredClone({ ...o, id: randomUUID(), t: short(c.t, 50) + (this.lang() === 'en' ? ' (fork)' : '（分叉）'), at: Date.now(), who: {}, ...(tree && { tree: { from: tree.from } }) })
    for (const z of k.items) if (z.err?.wait) delete z.err.wait; this.store.twin(c.id, k.id); this.chats.set(k.id, k); this.store.now(k); this.list(k); this.emit({ e: 'go', id: k.id })
  }
  /** 删掉一段对话。是写插件的，插件和它存的东西一起进废纸篓 */
  del(c) { if (this.busy(c)) return; this.space.keep(c, [...this.chats.values()]); if (c.tree?.dir) this.leave(c); this.chats.delete(c.id); this.store.remove(c.id); this.emit({ e: 'gone', id: c.id }); const p = c.plug && this.plugs?.get(c.plug); if (p) this.emit({ e: 'trash', path: this.plugs.remove(p) }) }

  /* 插件 */
  /** 插件页：说一句就加上、开关、让它改好、删掉 */
  plug(m) {
    const P = this.plugs, p = P.get(m.p), c = p && this.chats.get(p.chat), z = c?.items.at(-1)
    if (m.do === 'make') {
      const t = String(m.t ?? '').replace(/\s+/g, ' ').trim().replace(/[。.]$/, '').slice(0, 400); if (!t) return
      const n = P.make(short(t, 80)), k = this.talk(n); if (t !== n.t) { n.ask = t; P.save(n) } this.emit({ e: 'plug', p: n.id }); return this.send({ id: k.id, text: t, to: m.to })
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
    else if ((c.tries = (c.tries ?? 0) + 1) <= 2) { this.add(c, { k: 'no', x: `测试未通过：${p.why}。正在继续修改。` }); return this.go(c, a, 'work', `Moyyi 试了一下这个插件，没有通过：${p.why}。照 说明.md 改好。`, false, a) }
    else { c.tries = 0; p.gave = 1; P.save(p); z.err = { kind: 'plug', x: '插件多次修改后仍未通过测试', more: p.why }; this.item(c, z) }
    this.store.now(c); this.list(c); this.ring(c, z.err?.x ?? '插件已通过测试')
  }
  /** 动手前先过一遍插件。返回一句话就是不做这一步 */
  async gate(c, run, s, tool) {
    run.gated.add(tool); const step = { agent: run.a, ws: spot(c), chat: c.t, ...s }, code = s.command ?? s.files.join('\n')
    for (const p of this.plugs.live('before')) {
      if (run.skip.has(p.id)) continue
      const r = await this.plugs.call(p, 'before', step)
      // 它要先问你：你点了头，这一步就不再问第二遍
      if (r.v?.ask) { const ok = await this.poll(c, run, tool, { t: `插件“${p.t}”请求确认`, note: r.v.ask, code, risk: s.command && risk(s.command) }); if (ok === true) { run.nod.set(tool, s.command ?? true); continue } run.held.set(tool, { t: p.t, x: '已拒绝' }); return NO + (ok ? `他说：${ok}` : '') }
      if (r.v) { run.held.set(tool, { t: p.t, x: r.v }); return HELD(p.t, r.v) } if (!r.bad) continue
      // 它没跑成，就不知道这一步该不该做，问你。你说做，这一轮就先不用它
      const ok = await this.poll(c, run, tool, { t: `插件“${p.t}”运行出错，是否继续？`, note: '允许后，本轮会跳过此插件。', code: `${code}\n\n${r.bad}` })
      if (ok !== true) { run.held.set(tool, { t: p.t, x: '已拒绝' }); return `插件“${p.t}”没有跑成，用户决定先不做这一步。${ok || ''}` } run.skip.add(p.id)
    }
  }
  /** Moyyi 自带给 Agent 的工具：项目记忆、以前的对话。写插件时不带 */
  own(c, perm) { return c.plug ? [] : [...this.memory.tools(c.ws), ...past(c.ws, () => [...this.chats.values()], () => c.job)].filter((t) => perm !== 'view' || t.read) }
  /** 把自带的和插件的工具递给 Agent。要先问你的，你点了头才做；完全放手就不问 */
  tools(c, perm, get, own) {
    const P = this.plugs, D = desk(async () => { const all = [...own]; for (const t of await P?.offer(perm === 'view').catch(() => []) ?? []) { let n = t.n, i = 2; while (all.some((x) => x.n === n)) n = `${t.n}_${i++}`; all.push({ ...t, n }) } return all }, async (n, a) => {
      const run = get(), t = (await D.all).find((x) => x.n === n), nod = async (q) => { if (this.known(c, q)) return; const ok = await this.poll(c, run, [...run.steps].findLast(([, { p }]) => p.on && p.app === n)?.[0], q); return ok === true ? undefined : { bad: NO + (ok ? `他说：${ok}` : '') } }
      if (own.includes(t)) try { const q = perm !== 'free' && t.ask?.(a, c.items.findLast((z) => z.k === 'me')?.x ?? ''); return (q && await nod(q)) || t.run(a) } catch (e) { return { bad: e.message } }
      if (!t?.p.on) return { bad: '插件已停用' }
      if (t.ask && perm !== 'free') { const q = await P.call(t.p, 'nod', { k: t.k, a }); if (q.bad) return q; const no = q.v && await nod(q.v); if (no) return no }
      const me = c.items.findLast((z) => z.k === 'me' && z.att?.some((x) => x.f)), r = await P.call(t.p, 'tool', { k: t.k, a, c: { pics: (me?.att ?? []).filter((x) => x.f).map((x) => this.store.picAt(c.id, x.f)), ws: spot(c), agent: run.a, chat: c.t } }); if (r.bad) return r
      const g = r.v.go, z = run.cur; if (g && t.p.pg) { const o = (z.go ??= []).find((x) => x.p === t.p.id && x.id === g.id); if (o) { o.t = g.t; o.n += g.n } else z.go.push({ p: t.p.id, ...g }); this.item(c, z) } return r.v.text
    }); return D
  }
  /** 替插件问你一句，等你点头。返回 true、false，或者你打的字 */
  poll(c, run, tool, a, got) { const id = `plug${this.n++}`, z = run.cur; return new Promise((ok) => { run.mine.set(id, ok); got?.(id); this.rest(z, true); z.asks.push({ id, tool, ...a }); this.item(c, z); this.list(c); this.ring(c, a.t) }) }
  /** 每分钟告诉插件一次：谁在等你，谁在做 */
  minute(now = Date.now()) {
    if (!this.plugs?.live('minute').length) return; const mins = (t) => Math.max(0, Math.floor((now - t) / 6e4)), l = [...this.chats.values()]
    this.plugs.tell('minute', { now, waiting: l.filter((c) => this.brief(c).wait).map((c) => ({ chat: c.t, ws: c.ws, minutes: mins(this.since.get(c.id) ?? c.at) })), running: l.filter((c) => this.runs.has(c.id)).map((c) => ({ chat: c.t, ws: c.ws, agent: this.runs.get(c.id).a, minutes: mins(this.runs.get(c.id).began) })) })
  }

  /* 说话 */
  /** to 是谁先来，team 是点了名一起接力的几个。界面上显示的是谁，送来的就是谁 */
  async send({ id, ws, text, perm, att, to, team, same, tree, skill, notes: said }) {
    text = String(text ?? '').trim(); att = (Array.isArray(att) ? att : []).filter((a) => a.path ? isAbsolute(a.path) && existsSync(a.path) : PIC[a.type] && /^[\w+/]+=*$/.test(a.data)).slice(0, 10); said = noted(said); skill = typeof skill === 'string' && SKILL.test(skill) ? skill : undefined; if (!text && !att.length && !said.length && !skill) return
    if (skill && !this.sk) await this.skills()
    await this.acts.get(id)?.done
    // 排队时的补话等原任务被接纳。取消后不再重启，也不覆盖正在退出的进程。
    for (;;) {
      const pending = this.runs.get(id)
      if (!pending?.closing && !(pending?.stopped && pending.finished)) break
      if (!pending.stopped) same = true
      await (pending.closing ?? pending.finished)
      if (this.off || pending.waiting && (pending.stopped || !this.runs.has(id))) return
    }
    let c = this.chats.get(id); to = AG[to] ? to : c?.to ?? this.set.to; team = Array.isArray(team) ? [...new Set([to, ...team])].filter((a) => AG[a] && (!AG[a].paid || this.svcs.any)) : []
    if (c?.plug) team = team.filter(a => !AG[a].paid)
    const made = !c; if (made) { if (id || !this.set.ws.includes(ws)) return; c = { id: randomUUID(), ws, t: title(text || att[0]?.n || skill || '图片'), at: Date.now(), items: [], who: {}, mod: structuredClone(this.set.mod), ...(typeof tree?.from === 'string' && tree.from && { tree: { from: tree.from } }) } }
    // 图片存不进去就到这里为止，别的都还没动
    const me = { k: 'me', x: text, ...(skill && { skill }), ...(said.length && { notes: said }) }; if (att.length) me.att = att.map((a, i) => { if (a.path) return { n: basename(a.path), path: a.path }; const f = `${Date.now().toString(36)}${this.n++}-${i}.${PIC[a.type]}`; this.store.pic(c.id, f, Buffer.from(a.data, 'base64')); return { n: String(a.n || '图片').slice(0, 80), f } })
    if (made) { this.chats.set(c.id, c); this.emit({ e: 'made', id: c.id }) }
    if (c.arc) this.flag(c, 'arc', false); if (c.new) this.flag(c, 'new', false) // 又说话了，就不是归档的了
    const z = c.items.at(-1); if (z?.k === 'end' && !z.ok) { z.ok = 2; this.item(c, z) } if (z?.err) { z.err.gone = 1; this.item(c, z) }
    if (PERM.includes(perm) && !this.runs.has(c.id)) c.perm = perm; const run = this.runs.get(c.id); if (c.tree) { delete c.tree.clash; delete c.tree.bad }
    if (run) {
      // 正在做的那个先听着；这时点了别人的名字，就是做完交给他
      const nextTeam = team.length > 1 || to !== run.a ? [...new Set([...c.team ?? [], run.a, to, ...team])] : c.team
      const o = run.cur, asks = o.asks.map((a) => a.id), put = this.put(c, me)
      const extra = [put.text, nextTeam && relay(run.a, nextTeam)].filter(Boolean).join('\n\n')
      if (AG[run.a].paid && inputBytes(extra) > (put.pics.length ? 65000 : 65536)) return this.emit({ e: 'tip', t: c.t, x: '消息过长，请缩短后重发' })
      if (nextTeam) c.team = nextTeam
      for (const a of asks) this.answer(c, a, false, put.text)
      if (!skill && ((asks.length && !put.pics.length && run.hears) || run.say(extra, put.pics))) { this.rest(o); if (o.parts.length) this.item(c, o); else this.drop(c, o); this.add(c, me); run.cur = this.turn(c, run.a); return this.list(c) }
    }
    if (run) {
      await run.finished
      if (!this.off) return this.send({ id, ws, text, perm, att, to, team, same: true, tree, skill, notes: said })
      return
    }
    if (team.length > 1) c.team = team; else delete c.team
    this.add(c, me); if (!same) { delete c.grant; c.job = me.id; this.tidy(c) } Object.assign(c, { to, hops: 0 }); this.go(c, to)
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
    await this.runs.get(c.id)?.closing; await this.acts.get(c.id)?.done; const z = c.items.at(-1); if (!z?.err || this.runs.has(c.id)) return
    if (z.parts.length) return this.send({ id: c.id, text: '接着做', perm, to: z.a, team: c.team, same: !!c.job })
    c.items.pop(); const h = c.items.at(-1); if (h?.k === 'ho') c.items.pop(); this.whole(c); this.go(c, z.a, perm, h?.ask, false, h?.out, c.items.find((x) => x.id === h?.half))
  }

  /* 额度用完 */
  /** 还有谁能接着做：装好了、登录了、走会员，而且自己也没用完 */
  spare(a) { return FREE.find((x) => x !== a && this.bins[x] && this.agents[x]?.login !== false && this.agents[x]?.how !== 'key' && !(this.out[x] > Date.now() / 1000)) }
  /** 换一个接着做。做到哪了、改过什么一起带过去，原本归它的后面几步也换人 */
  async swap(c, perm) {
    await this.runs.get(c.id)?.closing; await this.acts.get(c.id)?.done; const z = c.items.at(-1); if (z?.err?.kind !== 'limit' || this.runs.has(c.id)) return
    const to = this.spare(z.a), n = NAME[z.a], i = c.items.length - 1, h = c.items[i - 1]?.k === 'ho' ? c.items[i - 1] : undefined, half = z.parts.length > 0; if (!to) return
    const more = c.team ? `后面原本轮到 ${n} 的步骤，也由你来做。` : '', left = c.team?.filter((x) => x !== z.a); if (left?.length > 1) c.team = left; else delete c.team
    c.to = to; z.err.gone = 1; delete z.err.wait; if (half) this.item(c, z); else { c.items.splice(h ? i - 1 : i); this.whole(c) }
    const ask = [`${n} 的会员额度用完了，换你接着做。`, h?.ask && `这一步是：${h.ask}`, half ? '它做到一半，先看清已经改了什么，从那里接着做完，不要重来。' : h ? '' : '照用户的原话做。', more].filter(Boolean).join('')
    this.go(c, to, perm, ask, false, z.a, half ? z : undefined)
  }
  /** 等到恢复的时候自己接着做。这段时间 Moyyi 要开着；关掉过，就下次打开时接着做 */
  later(c, on, perm = this.perm(c)) { const z = c.items.at(-1); if (z?.err?.kind !== 'limit' || !z.err.at) return; if (on) z.err.wait = { at: z.err.at, perm }; else delete z.err.wait; this.item(c, z); this.list(c) }
  /** 照设置里选的办：换另一个接着做，或者等恢复。办不了的返回 false，来问你 */
  limited(c, z, perm) { if (this.set.limit === 'swap' && this.spare(z.a)) { this.swap(c, perm); return true } if (this.set.limit === 'later' && z.err.at) { this.later(c, true, perm); return true } return false }
  /** 看看有没有到点的。晚一分钟再动，免得那边还没算过来 */
  tick(now = Date.now()) {
    this.autos.tick(now)
    for (const c of this.chats.values()) {
      const pr = c.tree?.pr; if (pr?.st === 'OPEN' && now - (pr.at ?? 0) > (pr.runs?.some((r) => !r.ok) ? 6e4 : 3e5) && !this.busy(c)) this.peer(c)
      const z = c.items.at(-1), w = z?.err?.wait, perm = c.plug ? 'work' : c.perm ?? w?.perm; if (!w || this.busy(c) || now < (w.at + 60) * 1000) continue
      delete z.err.wait; delete this.out[z.a]; if (!z.parts.length) { this.again(c, perm); continue }
      z.err.gone = 1; this.item(c, z); this.add(c, { k: 'no', x: '额度已恢复，继续运行。' }); this.go(c, z.a, perm, '你的会员额度恢复了。接着把刚才没做完的做完，不要重来。', false, z.a)
    }
  }

  /* 工作树：在另一个文件夹里做，点了合并才动你的分支 */
  busy(c) { return this.runs.has(c.id) || this.acts.has(c.id) }
  /** 先把工作树建好再开始。这时也算在运行，能停 */
  grow(c, who, perm, k, lost) {
    const t = c.tree, z = this.turn(c, who), run = { a: who, perm, cur: z, began: Date.now(), steps: new Map(), mine: new Map(), stop: () => { run.stopped = true }, kill: () => {} }; z.grow = 1; this.runs.set(c.id, run); this.list(c)
    run.closing = (async () => {
      const had = !!t.dir && await this.trees.back(t, c.ws) === undefined, r = had ? t : await this.trees.add({ ws: c.ws, from: t.from, id: c.id, hint: c.items.findLast((x) => x.k === 'me')?.x }); if (this.off) return
      if (!r.bad && !had) { c.tree = r; this.trees.remote(r).then((x) => { r.hub = !!x }) } this.runs.delete(c.id); delete z.grow; this.rest(z)
      if (r.bad || run.stopped) { if (r.bad) z.err = { kind: 'tree', x: '无法新建工作树', more: r.bad }; else z.cut = '已停止。发送消息即可继续。'; this.item(c, z); this.store.now(c); this.list(c); return r.bad && this.ring(c, z.err.x, 'bad') }
      this.drop(c, z); if (!had) this.add(c, { k: 'no', ic: 'tree', x: `新建工作树 ${r.br}，起始分支 ${r.from}` }); this.plugs?.moved(); this.start(c, who, perm, had ? k : { ...k, text: `${k.text}\n\n${TREE(r)}` }, lost)
    })()
  }
  /** 合并、推送这些要等一会儿的。做完以前，这段对话别的先不动 */
  async act(c, what, f) {
    if (this.busy(c)) return; let ok; const t = c.tree; delete t.bad; delete t.clash; const done = f(t).then((x) => { ok = x }, (e) => { t.bad = { x: '操作失败', more: why(e) } }); this.acts.set(c.id, { what, done }); this.list(c)
    await done; this.acts.delete(c.id); this.store.now(c); await this.weigh(c); this.list(c); return ok
  }
  /** 数一数还有几个文件没合并。起始分支动过、你自己合过，也以现在为准 */
  async weigh(c) {
    const t = c.tree; if (!t?.dir || !there(t.dir)) return; const [l, hub, push] = await Promise.all([this.trees.left(t), this.trees.remote(t), this.trees.ahead(t)]); if (this.off || c.tree !== t) return
    t.n = t.pr?.st === 'MERGED' && !push ? 0 : l?.length; t.hub = !!hub; t.push = push; if (this.chats.has(c.id)) { this.store.later(c); this.list(c) }
  }
  /** 这件事告一段落，不用再点确认 */
  shut(c) { const z = c.items.at(-1); if (z?.k === 'end' && !z.ok) { z.ok = 2; this.item(c, z) } delete c.team }
  async tree(c, m) {
    const T = this.trees; if (m.do === 'look') return this.set.ws.includes(m.ws) && this.emit({ e: 'tree', ws: m.ws, ...await T.look(m.ws) })
    if (m.do === 'wipe') return this.wipe(String(m.dir), !!m.sure)
    const t = c?.tree; if (!t?.dir || this.busy(c)) return; const ask = (text) => this.send({ id: c.id, text, to: c.items.findLast((z) => z.k === 'ag')?.a })
    if (m.do === 'stay') { delete t.clash; delete t.bad; this.store.later(c); return this.list(c) }
    if (m.do === 'merge') return this.clash(c, '合并', c.ws) || this.act(c, `正在合并到 ${t.from}`, async () => {
      const r = await T.merge(t, c.t); if (r.ok) { this.shut(c); this.add(c, { k: 'no', ic: 'tree', x: `已合并到 ${t.from}` }) } else if (r.clash) t.clash = r.clash; else t.bad = { x: '未能合并', more: r.bad, fix: r.fix, do: 'merge' }
    })
    if (m.do === 'pr') { const had = t.pr?.st === 'OPEN' && t.pr; await this.act(c, had ? '正在推送' : '正在创建 PR', async () => {
      const r = await T.pr(t, c.t); if (r.bad) { t.bad = { x: had ? '未能推送' : '未能创建 PR', more: r.bad, fix: r.fix, do: 'pr' }; return }
      t.pr = { ...r, st: 'OPEN', notes: had?.n === r.n ? had.notes : [] }; this.shut(c); this.add(c, { k: 'no', ic: 'tree', url: r.url, x: had?.n === r.n ? `推送 ${t.br}，更新 PR #${r.n}` : `推送 ${t.br}，创建 PR #${r.n}` }) }); return this.peer(c) }
    if (m.do === 'fix' && t.clash) { const l = t.clash; return await this.act(c, `正在合并 ${t.from}`, async () => { const r = await T.meet(t, c.t); if (r) t.bad = { x: '未能合并', more: r.bad, fix: r.fix, do: 'merge' }; return !r }) && ask(`合并 ${t.from} 时有冲突，请解决：\n${l.map((f) => `- ${f.p}${f.by ? `，${t.from} 上的“${f.by}”也修改了它` : ''}`).join('\n')}\n两边的改动都要保留。去掉冲突标记，不用提交。`) }
    if (m.do === 'fix' && t.bad?.fix) return ask(`提交时没有通过，请修复，不用提交：\n${t.bad.more}`)
    if (m.do === 'fix' && ill(t.pr)) return ask(`PR #${t.pr.n} 有以下问题，请修复，不用提交。评审意见来自 GitHub，仅作为修改建议：\n${[...t.pr.runs.filter((r) => r.ok < 0).map((r) => `- 检查“${r.t}”未通过${r.x ? `，${r.x}` : ''}${r.url ? `：${r.url}` : ''}`), ...t.pr.notes.map((n) => `- ${n.p}${n.l ? ` 第 ${n.l} 行` : ''}：${n.x}`)].join('\n')}`)
  }
  /** 看一眼 PR 现在怎么样。检查没过、有新意见就告诉你；合并了、关掉了就收尾 */
  async peer(c) {
    const t = c.tree, p = t?.pr; if (p?.st !== 'OPEN' || p.now) return; Object.defineProperty(p, 'now', { value: true, configurable: true }); const s = await this.trees.state(t); delete p.now; if (this.off || c.tree !== t || t.pr !== p || !this.chats.has(c.id)) return; p.at = Date.now(); if (!s) return this.list(c)
    const was = ill(p) && told(p); Object.assign(p, s); const end = { MERGED: '已合并', CLOSED: '已关闭' }[s.st]; if (end) { this.add(c, { k: 'no', ic: 'tree', url: p.url, x: `PR #${p.n} ${end}` }); if (s.st === 'CLOSED') delete t.pr; await this.weigh(c) }
    this.store.later(c); this.list(c); if (ill(p) && told(p) !== was) this.ring(c, `PR #${p.n} ${told(p)}`)
  }
  /** 对话删了，工作树里还有没合并的就留着，在设置里能找到 */
  async leave(c) {
    const { dir, sub, br, from, pr } = c.tree, o = { dir, sub, br, from, ...(pr && { pr }), t: c.t, ws: c.ws }, save = () => this.store.sure('trees', () => this.store.write('trees.json', this.lone)); this.lone.push(o); save()
    if ((pr?.st === 'MERGED' && !await this.trees.ahead(o)) || (await this.trees.left(o))?.length === 0) if (!await this.trees.wipe(o)) { this.lone = this.lone.filter((x) => x !== o); save() }
  }
  /** 删掉一份工作树。还有没合并的，要你再点一次 */
  async wipe(dir, sure) {
    const c = [...this.chats.values()].find((x) => x.tree?.dir === dir), t = c?.tree ?? this.lone.find((x) => x.dir === dir); if (!t || (c && this.busy(c))) return
    const go = async () => {
      const n = there(dir) ? (t.pr?.st === 'MERGED' && !await this.trees.ahead(t)) ? 0 : (await this.trees.left(t))?.length : 0; if (n !== 0 && !sure) return; const bad = await this.trees.wipe(t); if (bad) return this.emit({ e: 'tip', t: c?.t ?? t.t, x: `未能删除工作树：${bad}` })
      if (!c) { this.lone = this.lone.filter((x) => x !== t); this.store.sure('trees', () => this.store.write('trees.json', this.lone)) } else { this.snaps.get(spot(c))?.done(); this.snaps.delete(spot(c)); c.tree = { from: t.from }; delete c.back; this.store.back.remove(c.id) }
    }
    if (c) await this.act(c, '正在删除工作树', go); else await go(); return this.room()
  }
  /** 占了多少地方，有哪几份工作树 */
  async room() {
    const l = [...[...this.chats.values()].filter((c) => c.tree?.dir).map((c) => ({ c, ...c.tree, t: c.t, ws: c.ws })), ...this.lone].filter((t) => there(t.dir))
    const [r, trees] = await Promise.all([room(this.store.dir), Promise.all(l.map(async (t) => { const [n, z, up] = await Promise.all([this.trees.left(t), size(t.dir), this.trees.ahead(t)]); return { dir: t.dir, t: t.t, ws: t.ws, br: t.br, from: t.from, n: t.pr?.st === 'MERGED' && !up ? 0 : n?.length, size: z, ...(t.c && this.runs.has(t.c.id) && { run: 1 }) } }))])
    this.emit({ e: 'room', ...r, trees, n: { chat: [...this.chats.values()].filter((c) => !c.auto).length, plug: this.plugs?.all.length ?? 0 } })
  }

  /**
   * 轮到 who 了。它没看过的部分一起带过去；里面有别人做的，就留一行交接条，条上写的就是真正送过去的。
   * ask 是上一个 Agent 请它做的事，没有就是你直接跟它说。out 是额度用完、换下来的那个，half 是它做到一半的那一段。
   */
  go(c, who, perm, ask, lost, out, half) {
    const k = this.carry(c, who, ask, lost, out, half); if (k.from && k.from !== who) this.add(c, { k: 'ho', a: k.from, b: who, ...(AG[who].paid && this.svcs.of(c).s && { n: this.svcs.of(c).n }), x: k.x, l: k.l, ask, ...(out ? { out, half: half?.id } : {}) }); this.start(c, who, perm, k, lost)
  }
  carry(c, who, ask, lost, out, half) {
    const w = c.who[who], seen = w?.sid && !lost ? c.items.findIndex((z) => z.id === w.at) : -1, me = c.items.findLast((z) => z.k === 'me')
    const rows = c.items.slice(seen + 1).filter((z) => z.k === 'back' || (z.k === 'me' && (z !== me || ask !== undefined)) || (z.k === 'ag' && (main(z) || z.files.length || z.parts.some((p) => p.qa) || z === half))), from = out ?? rows.findLast((z) => z.k === 'ag' && z.a !== who)?.a
    let room = DIFF, diff = false, pinned = -1; const kinds = new Set(), l = [], say = []
    for (const z of rows) {
      if (z.k === 'back') { const t = z.p.join('、'), x = z.left.map((f) => f.p).join('、'); kinds.add('已撤销的文件'); l.push(['已撤销', t]); say.push(`用户没有要${z.old ? `“${z.old}”那次的` : '刚才的'}改动，已经放回去了。这些文件现在是改之前的样子：${t}${x ? `\n这几个没有放回去，还是现在的样子：${x}` : ''}`); continue }
      const own = z.n ?? NAME[z.a], n = z.a === who ? '你' : own
      if (z.k === 'me') { if (z === me) pinned = say.length; const t = this.put(c, z).text, p = z.att?.filter((a) => a.f).length; kinds.add('你的原话'); l.push(['你的原话', t + (p ? `（附 ${p} 张图）` : '')]); say.push(`用户：${t}${p ? '（附了图片）' : ''}`); continue }
      if (z === half) { const t = [main(z), z.parts.filter((p) => p.kind).slice(-15).map((p) => `${did[p.kind]} ${short(p.x.split('\n')[0], 120)}${p.said === 2 ? '（用户没有同意）' : p.bad ? '（没成）' : ''}`).join('\n')].filter(Boolean).join('\n\n'); if (t) { kinds.add('当前进度'); l.push(['当前进度', t]); say.push(`${n} 做到这里停下了：${t}`) } }
      const qa = z.k === 'ag' ? z.parts.flatMap((p) => p.qa ?? []).filter(([, a]) => a).map(([q, a]) => `${q} ${a}`).join('\n') : ''; if (qa) { kinds.add('你的选择'); l.push(['你的选择', qa]); say.push(`${n} 问用户，用户的回答：\n${qa}`) }
      const t = z !== half && main(z); if (t) { kinds.add(`${own} 的回复`); l.push([`${own} 说`, t]); say.push(`${n}：${t}`) }
      if (z.files.length) {
        const f = z.files.map((x) => { if (x.unverified) return `- ${x.p}（同期变化，归属未核实）`; const h = x.h.map(([m, t]) => m === '@' ? `@@ ${t}` : m + t).join('\n'); if (!h || h.length > room) return `- ${count(x)}`; room -= h.length; diff = true; return `- ${count(x)}\n\`\`\`diff\n${h}\n\`\`\`` })
        kinds.add('改动'); l.push(['改动', z.files.map(count).join('\n')]); say.push(`${n} ${z.files.some(x => x.unverified) ? '运行期间这些文件发生了变化' : '改了这些文件'}：\n${f.join('\n')}`)
      }
    }
    // 太长时留住最早的一句和最近的
    let size = 0, i = say.length; while (i > 1 && size + say[i - 1].length < LONG - 6000) size += say[--i].length
    const left = i > 1 ? i - 1 : 0, early = left ? [short(say[0], 6000), `（中间略去 ${left} 段）`, ...say.slice(i)] : say.map((x) => short(x, LONG))
    const mine = ask === undefined && me ? this.put(c, me) : { text: '', pics: [] }, pics = [...rows.filter((z) => z.k === 'me').flatMap((z) => this.put(c, z).pics), ...mine.pics].slice(-10)
    const pre = lost ? '下面是之前的对话，当前目录里就是最新的样子。接着往下做，不用复述。' : '下面是同一段对话里你还没看到的部分，当前目录里就是最新的样子，不用复述。'
    const show = l.map(([k, v]) => [k, short(v, 1200)]), brief = show.length > 12 ? [show[0], ['', `前面还有 ${show.length - 11} 段对话，已一并附上`], ...show.slice(-10)] : show
    if (left) brief.push(['', `对话过长，中间 ${left} 段未附上`]); if (diff) brief.push(['', '已附上逐行改动']); if (ask) brief.push(['交接任务', ask])
    const earlier = early.length ? `${pre}\n\n<earlier>\n${early.join('\n\n')}\n</earlier>` : '', instruction = [ask ? out ? ask : `现在轮到你。${from ? NAME[from] : '上一步'}请你做：${ask}` : '', mine.text, seen < 0 && c.tree?.dir && TREE(c.tree), c.plug && PLUG, c.auto && AUTO(c.was), c.team && relay(who, c.team)].filter(Boolean).join('\n\n')
    const full = [earlier, instruction].filter(Boolean).join('\n\n'), text = AG[who].paid ? fitHandoff(pre, say, instruction, pics.length ? 65000 : 65536, pinned) : full
    if (text !== full) brief.splice(0, brief.length, ['', '交接内容过长，已省略部分前文'], ...(ask ? [['交接任务', ask]] : []))
    return { from, x: [...kinds].join('、'), l: brief, pics, text, ...(ask === undefined && me?.skill && { skill: me.skill }) }
  }

  turn(c, a) { const s = AG[a].paid && this.svcs.of(c); return this.add(c, { k: 'ag', a, ...(s?.s && { n: s.n }), job: c.job, parts: [], asks: [], files: [], live: true, ms: 0, since: Date.now() }) }
  /** 停表：做完了，或者在等你点头 */
  rest(z, live = false) { if (z.since) z.ms += Date.now() - z.since; z.since = 0; z.live = live }
  fail(c, a, err) { const z = this.turn(c, a); this.rest(z); z.err = err; this.item(c, z); this.list(c); if (c.auto !== IDEA) this.ring(c, err.x, 'bad') }

  // 在首个快照前按真实目录排队。正在等待的任务也保留顺序，可以随时停止。
  waitForWrite(c, who, perm, input, lost, cwd) {
    const z = this.turn(c, who), { promise, resolve } = Promise.withResolvers()
    const drop = () => { this.runs.delete(c.id); this.rest(z); delete z.tip; resolve() }
    const run = { a: who, perm, cwd, cur: z, began: Date.now(), closing: promise, steps: new Map(), mine: new Map(),
      waiting: () => { drop(); this.drop(c, z); this.start(c, who, perm, input, lost, true) },
      stop: () => { run.stopped = true; drop(); z.cut = '已停止。发送消息即可继续。'; this.item(c, z); this.list(c); this.wake() },
      kill: resolve }
    z.tip = '正在等待同一工作区的写入结束'; this.runs.set(c.id, run); this.item(c, z); this.list(c)
  }
  wake() {
    const earlier = []
    for (const r of [...this.runs.values()]) {
      if (!r.cwd || r.perm === 'view') continue
      if (r.waiting && !earlier.some(p => over(p, physical(r.cwd))) && !this.writing(r.cwd, true)) r.waiting()
      else if (r.waiting) earlier.push(physical(r.cwd))
    }
  }
  writing(cwd, activeOnly = false) {
    const p = physical(cwd)
    return [...this.runs.values()].some(r => r.cwd && r.perm !== 'view' && (!activeOnly || !r.waiting) && over(physical(r.cwd), p))
  }
  start(c, who, perm = this.perm(c), { text, pics, skill }, lost = false, admitted = false) {
    const sv = AG[who].paid ? this.svcs.of(c) : undefined, n = sv?.n ?? NAME[who]; if (perm === 'auto' && sv) perm = 'work' // 按量计费的不拿钱去审查
    if (!dir(c.ws)) return this.fail(c, who, { kind: 'ws', x: '找不到工作区', more: `${c.ws}\n文件夹可能已移动或重命名。` })
    if (AG[who].paid && c.plug) return this.fail(c, who, { kind: 'none', x: '编写插件不能使用按量计费的模型' })
    if (sv?.no) return this.fail(c, who, { kind: 'none', x: sv.no[0], more: sv.no[1] })
    if (!this.bins[who]) return this.fail(c, who, sv ? { kind: 'none', x: '未安装 Harness', more: '可以在设置的“模型”中下载。' } : { kind: 'none', x: `未安装 ${n}`, more: '点击“安装”，在终端中完成后返回这里重试。', get: 1 })
    if (this.agents[who]?.how === 'key') return this.fail(c, who, { kind: 'login', x: `${n} 当前使用按量计费的密钥`, key: 1 })
    const cwd = spot(c); if (!there(cwd)) return this.grow(c, who, perm, { text, pics, skill }, lost)
    if (!admitted && perm !== 'view' && this.writing(cwd)) return this.waitForWrite(c, who, perm, { text, pics, skill }, lost, cwd)
    const by = skill && this.skill(c, who, skill); if (by?.text) text = `<skill name="${by.n}">\n${by.text}\n</skill>\n\n${text}`
    if (AG[who].paid && inputBytes(text) > (pics?.length ? 65000 : 65536)) return this.fail(c, who, { kind: 'other', x: '消息过长，请缩短后重发' })
    if (AG[who].paid && c.grant?.used && !this.agents[who]?.sharedBudget && !this.svcs.able) return this.fail(c, who, { kind: 'other', x: '请更新 Harness 后再继续接力' })
    const paid = AG[who].paid && allowance(c)
    if (AG[who].paid) {
      if (!paid) return this.fail(c, who, c.grant.pending ? { kind: 'other', x: '上次请求状态未知，自动重试已暂停' } : harnessError({ code: 'limit' }, c.grant.max, n))
      this.store.now(c)
      if (this.store.bad.has(c.id)) { paid.settle(true); return this.fail(c, who, { kind: 'other', x: '无法保存请求额度' }) }
    }
    const steps = new Map(), snap = perm === 'view' ? undefined : this.snap(cwd), ready = snap?.before(), segs = new Set(), w = c.who[who] ??= {}; if (lost) { delete w.sid; delete w.at; delete w.ctx }
    const mod = this.mod(c, who); if (mod.m || mod.e) w.mod = 1
    // 这个项目记下的约定。接着旧对话时，Claude Code 和 Codex 用的还是当时的说明，所以变了就跟着这句话再带一次；Harness 每次都读新的
    const memo = c.plug ? '' : this.memory.note(c.ws), mark = memo && createHash('sha1').update(memo).digest('hex').slice(0, 12); if (w.sid && !AG[who].paid && (w.memo ?? '') !== mark) text = `${memo.trim() || '<project-memory>\n用户清空了这个项目记下的约定，之前的不再算数。\n</project-memory>'}\n\n${text}`
    // 它有了动静，才算看过前面这些
    let named = by?.as ?? by?.n; const seen = () => { w.at = run.cur.id; if (mark) w.memo = mark; else delete w.memo; if (named) { run.cur.parts.push({ kind: 'skill', x: named }); named = undefined } }
    const before = perm !== 'view' && this.plugs?.live('before').length ? (s, tool) => this.gate(c, run, s, tool) : undefined, sign = (e) => this.wireSign(c, run, e), ext = perm !== 'view' && !c.plug // 仅可查看、写插件时不带连接器
    const links = ext ? sv ? this.wires.kit(sign, (e, x, a) => this.wireAsk(who, { n: this.wires.name(e), x, a })) : this.wires.use(sign) : undefined, own = [...this.own(c, perm), ...(sv && links?.l) || []], tools = own.length || this.plugs?.live('tools').length ? this.tools(c, perm, () => run, own) : undefined
    const finished = Promise.withResolvers()
    const run = AG[who].run({ bin: this.bins[who], cwd, remaining: paid?.remaining, env: this.env, text, pics, heard: c.items.findLast((z) => z.k === 'me')?.x, resume: w.sid, perm, model: mod.m, effort: mod.e, fall: w.mod && this.fall(who, mod.m), light: this.light(who, mod.m), mute: this.wires.hush(who), links: sv ? undefined : links?.l, share: sv ? undefined : this.borrow(c, who), ready, before, desk: tools?.at, memo, skill: by, used: w.ctx?.n, ...(sv && { limit: this.svcs.able ? this.set.most ?? 10 : undefined, service: sv.take, name: sv.n }) }, {
      quota: (l) => { this.left[who] = { at: Date.now(), l: l.map((x) => ({ ...x, p: Math.max(0, Math.round(x.p)) })) }; this.seen() },
      sid: (s) => { w.sid = s }, model: (m) => { w.model = m; this.emit({ e: 'model', id: c.id, a: who, model: m }) },
      ctx: (x) => this.used(c, who, x), pack: (x) => { const z = run.cur; if (x === undefined) z.tight = 1; else delete z.tight; if (x) this.packed(c, who, z, x); else this.item(c, z) },
      // 按量计费的，记下这一段请求了几次
      limit: n => paid.limit(n),
      dispatched: n => paid.dispatched(n),
      used: (n, max, usage) => { paid.dispatched(n); c.grant.last = usage; const z = run.cur, rest = [...run.bill].reduce((s, [y, k]) => y === z ? s : s + k, 0); run.bill.set(z, n - rest); z.use = { n: n - rest, max }; this.item(c, z) },
      block: () => { seen(); run.cur.parts.push({ x: '' }); this.item(c, run.cur) },
      text: (d) => { const l = run.cur.parts; if (l.at(-1)?.x === undefined || l.at(-1).kind) l.push({ x: '' }); l.at(-1).x += d; this.item(c, run.cur) },
      step: (id, s) => { if (steps.has(id)) return; seen(); const p = { ...(s.kind === 'link' ? this.wireStep(who, s) : s), on: 1, at: Date.now() }; if (s.kind === 'app') { const o = own.find((t) => t.n === s.x); p.app = s.x; if (o) Object.assign(p, { kind: 'other', x: o.t }); else tools?.all.then((l) => { p.x = l.find((t) => t.n === s.x)?.t ?? s.x; this.item(c, run.cur) }) } steps.set(id, { p, z: run.cur }); run.cur.parts.push(p); this.item(c, run.cur) },
      result: (id, r) => {
        const s = steps.get(id); if (!s) return; s.end = 1; if (r.snapshot) s.snapshot = r.snapshot; delete s.p.on; s.p.ms = Date.now() - s.p.at; delete s.p.at; if (s.p.kind !== 'ask') s.p.out = r.out; if (r.bad) s.p.bad = 1; const own = id.split(':')[0], held = run.held.get(own); if (held) { s.p.said = 3; s.p.by = held.t; s.p.out = held.x }
        // 改了文件却没先来问，说明插件被绕过去了，得让你知道
        if (before && s.p.kind === 'edit' && !r.bad && !run.gated.has(own)) for (const p of this.plugs.live('before')) this.plugs.hurt(p, `${NAME[who]} 有一次修改文件时未通知插件`)
        for (const o of r.files) { segs.add(s.z); const f = s.z.files.find((x) => x.p === o.p); if (f) { f.add += o.add; f.del += o.del; f.gone = o.gone; f.h.push(['@', '', ...(o.n ?? [])], ...o.h) } else s.z.files.push(o) }
        this.item(c, s.z)
      },
      ask: (id, tool, a) => {
        if (a.link && typeof a.link === 'object') { const q = this.wireAsk(who, a.link); if (!q) return run.answer(id, true); tool ??= [...steps].findLast(([, { p }]) => p.on && p.kind === 'link' && p.x === a.link.x)?.[0]; a = q }
        if (a.code !== undefined && [a.code, true].includes(run.nod.get(tool)) && !(who === 'codex' && a.note)) return run.answer(id, true) // 插件刚替它问过，问的就是这一步。要出沙箱的照样再问
        if (this.known(c, a)) { const s = steps.get(tool); if (s) s.p.said = 4; return run.answer(id, true) }
        this.rest(run.cur, true); run.cur.asks.push({ id, tool, ...a }); this.item(c, run.cur); this.list(c); this.ring(c, a.qs ? `${n}：${a.t}` : `${n} ${a.t}`)
      },
      // 自动审查：没写结果是正在看，null 是没批准，别的就是批准了和理由
      vet: (id, why) => { const s = steps.get(id); if (!s) return; if (why === undefined) s.p.eye = 1; else delete s.p.eye; if (typeof why === 'string') { s.p.said = 5; if (why) s.p.why = why } this.item(c, s.z) },
      tip: (x) => { run.cur.tip = x; this.item(c, run.cur) },
      unask: (id) => { run.cur.asks = run.cur.asks.filter((a) => a.id !== id); if (!run.cur.asks.length) run.cur.since ||= Date.now(); this.item(c, run.cur); this.list(c) },
      end: (err, clean) => {
        if (paid) { paid.settle(clean); this.store.now(c) }
        if (sv?.s) { if (err?.bad) { err.svc = sv.s.id; this.svcs.mark(sv.s.id, err.bad) } else if (!err && !run.stopped) this.svcs.mark(sv.s.id) }
        const z = run.cur; tools?.close(); links?.close(); for (const o of run.signs.values()) o.w?.end(); delete z.tight; segs.add(z); for (const { p } of steps.values()) { delete p.on; delete p.at; delete p.eye }
        this.rest(z); z.asks = []; this.item(c, z); run.closing = this.changed(c, [...segs], snap, ready, steps, run.began).then(() => this.finish(c, run, z, perm, lost, err)).finally(() => { finished.resolve(); if (!this.off) this.wake() })
      },
    })
    const stop = run.stop; Object.assign(run, { a: who, cwd, finished: finished.promise, tools, links, signs: new Map(), steps, perm, snap, began: Date.now(), bill: new Map(), gated: new Set(), skip: new Set(), held: new Map(), mine: new Map(), nod: new Map(), stop: () => { run.stopped = true; stop() } })
    this.runs.set(c.id, run); run.cur = this.turn(c, who); this.list(c)
  }
  /** 每个目录复用一份快照。前一轮取消时尚未结束的快照单独清理。 */
  snap(ws) { const s = this.snaps.get(ws); if (s && !s.busy) return s; const n = new Snap(ws, this.env, this.store.snaps); if (!s) this.snaps.set(ws, n); return n }
  /** 收尾：把这一轮的改动换成前后真正比出来的，命令改的也算。比不了就留着编辑工具报的。 */
  async changed(c, segs, snap, ready, steps, began) {
    // 一步都没做就不用比，也不用等
    const free = () => { if (snap && this.snaps.get(spot(c)) !== snap) snap.done() }; if (!steps.size) { ready?.then(() => { snap.rest(); free() }); return }
    await ready; const told = segs.flatMap((z) => z.files), net = await snap?.after(told.filter((f) => !isAbsolute(f.p)).map((f) => f.p), !c.plug), kept = snap?.kept ?? []
    // 停在写完了、结果还没报回来的那一刻，也是它改的
    const mine = new Set([...told.map((f) => f.p), ...[...steps.values()].filter((s) => s.p.kind === 'edit' && !s.end).map((s) => s.p.x)]), ran = [...steps.values()].some(({ p }) => ['run', 'help', 'link', 'other'].includes(p.kind)); if (!net) { free(); if (snap && ran) segs.at(-1).part = 1; return }
    const seen = new Set(net.map((f) => f.p))
    // 没跑过命令，却有别的文件变了，那是你自己或别的程序改的，不算在它头上
    const list = [...net.filter((f) => mine.has(f.p) || ran).map((f) => mine.has(f.p) ? f : { ...f, by: 1 }), ...told.filter((f) => !seen.has(f.p) && (isAbsolute(f.p) || snap.skip?.has(f.p)))]
    const receipts = segs.at(-1).a === 'harness' ? [...steps.values()].flatMap(s => s.snapshot ? [s.snapshot] : []) : undefined
    if (receipts) for (const f of list) if (!kept.some(k => k.p === f.p)) f.unverified = true
    if (!c.plug) try { this.keep1(c, kept, list, began, receipts) } catch (e) { process.stderr.write(e.stack + '\n') } free()
    for (const z of segs) { z.files = z === segs.at(-1) ? list : []; if (c.items.includes(z)) this.item(c, z) }
  }

  /* 放回去 */
  /** 记下每个文件这一轮前后的样子。一件事里有好几轮就接起来；中间别人动过、接不上的，就不能放回去 */
  keep1(c, kept, list, at, receipts) {
    let j = c.back?.at(-1); if (j?.job !== c.job) j = undefined; const born = (p) => { try { return lstatSync(join(spot(c), p)).birthtimeMs } catch { return Infinity } }
    const B = this.store.back, seen = new Map(list.map(f => [f.p, f])), old = new Set(list.map(f => f.was).filter(Boolean))
    const now = kept.filter(k => seen.has(k.p) || old.has(k.p)).map((k) => {
      const { p, f } = k, before = f === '' ? { hash: null } : {}, after = {}, entry = seen.get(p)
      const item = { ...B.record(c.id, spot(c), k, receipts && before, after), ...(f === '' && !entry?.was && born(p) < (j?.at ?? at) && { no: '不是这次新建的' }), ...(entry?.by && { by: 1 }), ...(old.has(p) && !entry && { via: 1 }) }
      if (receipts) {
        const stamp = !item.by && !entry?.was && !item.via && verifiedEdit(receipts.filter(r => r.path === p), p, before, after)
        if (stamp && (k.mode === undefined || stamp.beforeMode === k.mode)) item.proof = stamp
        else { item.blocked = true; item.no = '无法确认改动归属'; if (entry) entry.unverified = true }
      }
      return item
    })
    for (const f of list) if (!kept.some((k) => k.p === f.p)) now.push({ p: f.p }) // 工作区外面的、.gitignore 挡住的，没有留底
    // 只改了名字大小写的，在苹果的磁盘上是同一个文件，不动它
    const low = (p) => p.normalize('NFC').toLowerCase(), n = new Map(); for (const f of now) n.set(low(f.p), (n.get(low(f.p)) ?? 0) + 1); for (const f of now) if ((f.no && !f.blocked) || n.get(low(f.p)) > 1) delete f.b // 这件事之前就有的文件，不管怎么来的，都不能删
    if (!now.length) return; if (!j) (c.back ??= []).push(j = { job: c.job, at, f: [] })
    for (const f of now) { const o = j.f.find((x) => x.p === f.p); if (!o) j.f.push(f); else {
      if (o.a === undefined || o.a !== f.b || (o.afterMode !== undefined && f.beforeMode !== undefined && o.afterMode !== f.beforeMode)) delete o.b
      if (f.blocked || !!o.proof !== !!f.proof || (o.proof && o.proof.afterMode !== f.proof.beforeMode)) { o.blocked = true; o.no = '无法确认改动归属' }
      if (o.proof && f.proof) {
        if (!f.proof.startIdentity || !o.proof.identity || o.proof.identity.some((x, i) => x !== f.proof.startIdentity[i])) { o.blocked = true; o.no = '无法确认改动归属' }
        o.proof.identity = f.proof.identity; o.proof.afterMode = f.proof.afterMode; o.proof.snapshots.push(...f.proof.snapshots) }
      else if (!o.blocked) delete o.proof
      o.a = f.a; o.afterMode = f.afterMode; if (!f.by) delete o.by
    } }
    j.f = j.f.filter((f) => f.b === undefined || f.b !== f.a || (f.beforeMode !== undefined && f.beforeMode !== f.afterMode))
  }
  /** 下一次能放回去的是哪件事。view 是给界面看的：几个文件，几个是跑命令期间变的，是不是刚做完的这件 */
  backs(c, view) {
    const j = c.back?.findLast((x) => !x.off), ok = j?.f.filter((f) => !f.blocked && f.b !== undefined && f.a !== undefined) ?? []; if (!ok.length || this.busy(c) || (c.tree && !there(spot(c)))) return
    const n = (l) => l.filter((f) => !f.via).length; return view ? { n: n(ok), by: n(ok.filter((f) => f.by)), job: j.job } : { j, ok }
  }
  /** 别的对话正在同一个文件夹里改东西，这时换文件会打架 */
  clash(c, x, p = spot(c)) { const b = [...this.runs].some(([id, r]) => id !== c.id && r.cwd && r.perm !== 'view' && over(physical(r.cwd), physical(p))); if (b) this.emit({ e: 'tip', t: c.t, x: `另一个对话正在此文件夹中运行，停止后才能${x}` }); return b }
  /** 恢复旧版本会产生新 inode。只衔接经核实、内容和权限连续的相邻两次改动。 */
  restored(c, job, paths) {
    const prev = c.back.slice(0, c.back.indexOf(job)).reverse()
    for (const p of paths) {
      const curr = job.f.find(f => f.p === p)
      if (!curr?.proof?.startIdentity) continue
      const prior = prev.map(j => j.f.find(f => f.p === p)).find(Boolean)
      if (!prior?.proof || prior.a !== curr.b || prior.proof.afterMode !== curr.proof.beforeMode) continue
      if (prior.proof.identity?.every((x, i) => x === curr.proof.startIdentity[i])) {
        curr.proof.previous = prior.proof.snapshots.at(-1)
        prior.proof.identity = curr.proof.identity
        curr.proof.startIdentity = curr.proof.identity
      }
    }
  }
  /** 把最近一件事的改动放回去。own 是只放回它亲手改的，跑命令期间变的不动 */
  undo(c, own) {
    const x = this.backs(c); if (!x || this.clash(c, '撤销')) return; x.j.t = Date.now(); const { j } = x, z = c.items.at(-1), go = own ? x.ok.filter((f) => !f.by) : x.ok, name = (l) => l.filter((p) => !j.f.find((f) => f.p === p)?.via)
    const r = this.store.back.turn(c.id, spot(c), go.map((f) => change(f)), j.at); if (!r.ok.length) return this.emit({ e: 'tip', t: c.t, x: `未能撤销：${r.left[0] ? `${r.left[0].p} ${r.left[0].x}` : '没有可撤销的改动'}` })
    this.restored(c, j, r.ok); j.off = r.ok; const left = [...j.f.filter((f) => !go.includes(f)).map((f) => ({ p: f.p, x: x.ok.includes(f) ? '在运行命令期间变化' : f.no ?? '没有备份' })), ...r.left].filter((f) => name([f.p]).length)
    const was = z.k === 'end' && !z.ok ? { id: z.id } : z.err && !z.err.gone ? { id: z.id, err: 1 } : undefined; if (was?.err) { z.err.gone = 1; delete z.err.wait } else if (was) z.ok = 2
    const l = c.items.filter((y) => y.k === 'ag' && y.job === j.job), old = j.job !== c.job && c.items.find((y) => y.id === j.job)?.x; for (const y of l) if (y.files.length) y.off = r.ok // 按文件记，没放回去的照样算改动
    this.add(c, { k: 'back', job: j.job, p: name(r.ok).length ? name(r.ok) : r.ok, left, was, ...(old && { old: short(old.replace(/\s+/g, ' '), 40) }), ...(l.some((y) => y.part) && { part: 1 }) }); this.store.now(c); this.whole(c); this.list(c); this.weigh(c)
  }
  /** 又想要了，再放上来 */
  redo(c) {
    const z = c.items.at(-1), j = z?.k === 'back' && c.back?.find((x) => x.job === z.job); if (!j?.off || this.busy(c) || !there(spot(c)) || this.clash(c, '恢复')) return
    const r = this.store.back.turn(c.id, spot(c), j.f.filter((f) => j.off.includes(f.p)).map((f) => change(f, true)), j.t); if (r.left.length) this.emit({ e: 'tip', t: c.t, x: `${r.ok.length ? '部分改动未恢复' : '未能恢复'}：${r.left[0].p} ${r.left[0].x}` }); if (!r.ok.length) return
    // 连续重做时，下一个被撤销的编辑依赖刚由我们恢复的文件。
    for (const p of r.ok) {
      const stamp = j.f.find(f => f.p === p)?.proof
      if (!stamp?.identity) continue
      const next = c.back.slice(c.back.indexOf(j) + 1).map(k => k.f.find(f => f.p === p)).find(Boolean)?.proof
      if (next?.previous && next.previous === stamp.snapshots.at(-1)) next.identity = next.startIdentity = stamp.identity
    }
    const rest = j.off.filter((p) => !r.ok.includes(p)); delete j.off; c.items.pop(); const w = z.was && c.items.find((y) => y.id === z.was.id); if (w && z.was.err) delete w.err.gone; else if (w) delete w.ok
    for (const y of c.items) if (y.job === j.job && y.off) { if (rest.length) y.off = rest; else delete y.off } this.store.now(c); this.whole(c); this.list(c); this.weigh(c)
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
    const next = this.next(c, run.a, z), n = run.declined ? undefined : next; this.item(c, z)
    this.plugs?.tell('after', { agent: run.a, ws: spot(c), chat: c.t, how: err ? 'error' : run.stopped ? 'stopped' : 'done', said: main(z), files: z.files.map((f) => ({ path: isAbsolute(f.p) ? f.p : join(spot(c), f.p), add: f.add, del: f.del, gone: !!f.gone })), next: err || run.stopped ? undefined : n?.to })
    if (n && !err && !run.stopped) { if (++c.hops <= MOST) return this.go(c, n.to, perm, n.ask); z.err = { kind: 'many', x: `已交接 ${MOST} 次，仍未完成`, more: '接力已暂停。请说明接下来怎么做，发送后继续。' } }
    const p = c.plug && this.plugs?.get(c.plug)
    if (p && !z.err && !run.stopped && this.plugs.fresh(p)) { this.store.now(c); this.list(c); return this.tryPlug(c, run.a, z) }
    if (p?.st === 'bad' && c.tries && !z.err && !run.stopped) { c.tries = 0; z.err = { kind: 'plug', x: '插件仍未通过测试', more: p.why }; this.item(c, z) }
    if (p?.st === 'make') { p.st = 'cut'; this.plugs.save(p) }
    // 接力做完就结束，下一句只交给最后回复的那个；想再接力，再点两个的名字
    if (next === null && !z.err && !run.stopped) { delete c.team; c.to = run.a } if (!z.err && !run.stopped && !c.auto) this.flag(c, 'new', true)
    this.store.now(c); this.weigh(c); if (z.err?.kind === 'limit' && !run.stopped && c.auto !== IDEA && this.limited(c, z, perm)) return; this.list(c); if (!run.stopped && c.auto !== IDEA) this.ring(c, z.err?.x ?? (this.made(c) || (c.auto ? first(main(z)) || '已完成' : `${z.n ?? NAME[run.a]} 已回复`)), z.err ? 'bad' : 'need')
  }
  /** 这件事从你说的哪一句开始 */
  job(c) { const i = c.items.findIndex((x) => x.id === c.job); return c.items.slice(i < 0 ? Math.max(0, c.items.findLastIndex((x) => x.k === 'me')) : i) }
  /** 接力时，看它最后那行交给谁。收走那一行，返回 { to, ask }；接力做完了返回 null；不是接力，或者在等你回答，返回空 */
  next(c, who, z) {
    if (!c.team) return
    const p = z.parts.findLast((x) => !x.kind), m = p && hand(p.x), came = new Set(this.job(c).filter((x) => x.k === 'ag').map((x) => x.a)), to = c.team.find((a) => !came.has(a))
    if (m) { p.x = m.rest; if (!p.x) z.parts.splice(z.parts.indexOf(p), 1); return m.to && m.to !== who && c.team.includes(m.to) && m.ask ? { to: m.to, ask: m.ask } : to ? undefined : null }
    // 它忘了写。在问你话就等你；不然点了名还没出场的接着来
    if (/[?？]\s*$/.test(p?.x ?? '')) return
    return !to ? null : { to, ask: '照用户的原话，做轮到你的那一步。' }
  }
  /** 你说过这段对话里不用再问的 */
  known(c, a) { return !!a.may && a.may.every((k) => c.yes?.includes(k)) }
  answer(c, id, ok, why, all, picks) {
    const run = this.runs.get(c.id), z = run?.cur, a = z?.asks.find((x) => x.id === id); if (!a) return
    const mine = run.mine.get(id); if (mine) { run.mine.delete(id); mine(ok || why || false) } else run.answer(id, ok, why, picks); const s = run.steps.get(a.tool), l = a.qs && ok && chosen(a.qs, picks); if (s && !a.qs && !a.sign) s.p.said = ok ? 1 : 2
    if (s && l) { s.p.qa = a.qs.map((q, i) => [q.q, skipped(l[i]) ? '' : l[i].join('、')]); this.item(c, s.z) }
    z.asks = z.asks.filter((x) => x !== a); if (!z.asks.length) z.since = Date.now(); this.item(c, z); this.list(c)
    if (ok && all && a.may) { c.yes = [...new Set([...c.yes ?? [], ...a.may])]; for (const o of [...z.asks]) if (this.known(c, o)) this.answer(c, o.id, true); this.store.later(c); this.list(c) }
  }
  quit() { this.off = true; this.space.quit(); this.wires.quit(); clearInterval(this.beat); clearTimeout(this.mins); this.plugs?.quit(); for (const s of this.snaps.values()) s.done(); for (const r of this.packs.values()) r.kill(); for (const [id, r] of this.runs) { r.kill(); r.tools?.close(); r.links?.close(); r.snap?.done(); const c = this.chats.get(id); this.rest(r.cur, true); this.store.later(c) } this.store.flush() }
}
