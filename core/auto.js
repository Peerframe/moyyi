// 自动化任务：到时间由 Agent 自己做的事。每运行一次就是一段对话，审批、撤销、额度都和平常一样，只是不出现在左侧；点了“继续对话”才放过去。
// 任务和每次的结果存在 autos.json，过程和改动留在那段对话里。只用会员的 Agent，不给完全权限。
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { isAbsolute } from 'node:path'
import { FREE } from './agents.js'
import '../ui/when.js'

const { nextAt } = globalThis.When, KEEP = 50, PERM = ['view', 'work', 'auto'], LINES = 3000, IDEA = 'ideas' // 一个任务最多留最近 50 次
const text = (x, n) => typeof x === 'string' ? x.trim().slice(0, n) : '', whole = (n, a, b) => Number.isInteger(n) && n >= a && n <= b, hm = (h) => typeof h === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(h)
/** 什么时候运行，只收这三种：每天的哪几天、每月几号、每几小时 */
const timed = (w) => w?.k === 'gap' ? whole(w.n, 1, 24) && { k: 'gap', n: w.n } : !hm(w?.h) ? undefined : w.k === 'month' ? whole(w.n, 1, 31) && { k: 'month', n: w.n, h: w.h } : w.k === 'day' && Array.isArray(w.d) && w.d.length && w.d.every((d) => whole(d, 1, 7)) ? { k: 'day', d: [...new Set(w.d)].sort(), h: w.h } : undefined
/** 每家用哪个模型、几档强度 */
const models = (m) => Object.fromEntries(FREE.flatMap((a) => { const o = Object.fromEntries(['m', 'e'].flatMap((k) => typeof m?.[a]?.[k] === 'string' && /^[\w.:[\]/-]{0,80}$/.test(m[a][k]) ? [[k, m[a][k]]] : [])); return Object.keys(o).length ? [[a, o]] : [] }))
const said = (z) => z.parts.filter((p) => !p.kind && p.x.trim()).at(-1)?.x.trim() ?? ''
/** 回复的第一句，列表里显示的就是它。去掉 Markdown 的记号 */
export const first = (x) => { const s = (x.split('\n').find((l) => /[^\s#>*\-|`]/.test(l) && !/^\s*```/.test(l)) ?? '').replace(/^[\s#>*\-]+|^\s*\d+[.)]\s+/, '').replace(/\*\*|__|`/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim(); return s.length > 120 ? s.slice(0, 120) + '…' : s }

export { IDEA }

export class Autos {
  constructor(app) {
    this.app = app; const o = app.store.read('autos.json', {}); this.l = Array.isArray(o.l) ? o.l : []; this.gone = Array.isArray(o.gone) ? o.gone : []; this.wait = new Map(); this.idea = o.idea ?? {}
    for (const x of this.l) for (const r of x.runs) if (r.st === 'run' && !app.chats.get(r.c)?.items.at(-1)?.err?.wait) this.settle(x, r, { off: 1 }) // 上次运行到一半就关掉了
    for (const c of [...app.chats.values()]) if (this.gone.includes(c.auto) || c.auto === IDEA) app.del(c); this.gone = []; this.late(); this.save()
  }
  get(id) { return this.l.find((x) => x.id === id) }
  /** 这段对话是哪个任务的哪一次 */
  of(c) { const x = this.get(c?.auto ?? c?.made), r = x?.runs.find((y) => y.c === c.id); return r ? [x, r] : [] }
  save() { this.app.store.sure('autos', () => this.app.store.write('autos.json', { l: this.l, gone: this.gone, idea: this.idea })) }
  chat(r) { return r?.c && this.app.chats.get(r.c) }
  on(x) { return x.runs[0]?.st === 'run' }

  /* 往界面送 */
  view() { return this.l.map((x) => this.one(x)) }
  one(x) { const { id, t, x: say, ws, a, perm, mod, w, on, next, nu } = x; return { id, t, x: say, ws, a, perm, mod, w, on, next, nu, asker: 1, runs: x.runs.map((r, i) => this.run(r, i)) } }
  /** 一次运行现在怎么样。正在做的看那段对话，做完的看记下来的 */
  run(r, i) {
    const c = this.chat(r), z = c?.items.at(-1), o = { id: r.id, at: r.at, st: r.st, say: r.say, x: r.x, f: r.f, c: r.c }; if (r.st !== 'run') {
      if (r.f?.length && c) { if (c.items.some((y) => y.k === 'back' && y.job === r.job)) o.off = 1; if (i === 0) { if (o.off) o.redo = z.k === 'back' && z.job === r.job && !!c.back?.some((j) => j.job === r.job && j.off); else if (this.app.backs(c, 1)?.job === r.job) o.undo = 1 } } else if (r.f?.length) o.lost = 1 // 那段对话删掉了，看不到改了哪几行
      return o
    }
    const q = z?.asks?.[0]; if (q) return { ...o, st: 'ask', ask: q.id, say: q.t, x: q.note || q.t, code: q.code, risk: q.risk, ...(q.f && { f: q.f }), ...(q.link && { link: q.link }), ...(q.sign && { sign: q.sign }), ...(q.qs && { q: 1 }) }
    if (z?.err?.wait) return { ...o, later: z.err.wait.at }
    return { ...o, steps: [...(c?.items ?? []).filter((y) => y.k === 'ag').flatMap((y) => y.parts).filter((p) => p.kind ? p.kind !== 'quiet' : p.x.trim()).slice(-5).map((p) => p.kind ? { kind: p.kind, x: p.x.slice(0, 200), ...(p.note && { note: p.note }), ...(p.app && { app: p.app }) } : { x: first(p.x) }), ...(z?.tip ? [{ x: z.tip, tip: 1 }] : [])] }
  }
  all(made) { this.app.emit({ e: 'autos', l: this.view(), ...(made && { made }) }) }
  show(x) { clearTimeout(this.wait.get(x.id)); this.wait.delete(x.id); if (this.l.includes(x)) this.app.emit({ e: 'auto', x: this.one(x) }) }
  /** 运行中变得很密，0.3 秒送一次 */
  soon(c) { const [x, r] = this.of(c); if (r?.st === 'run' && !this.wait.has(x.id)) this.wait.set(x.id, setTimeout(() => this.show(x), 300)) }

  /* 运行 */
  start(x) {
    if (this.on(x)) return; const A = this.app, c = { id: randomUUID(), ws: x.ws, t: x.t, at: Date.now(), items: [], who: {}, mod: structuredClone(x.mod), perm: x.perm, to: x.a, auto: x.id, hops: 0 }, r = { id: c.id.slice(0, 8), c: c.id, at: Date.now(), st: 'run' }
    const was = x.runs.find((y) => y.st === 'ok' || y.st === 'none'); if (was) c.was = { at: was.at, x: was.say, ...(this.run(was).off && { off: 1 }) } // 你撤销过的要说明，不然它以为有别的程序在改文件
    A.chats.set(c.id, c); const me = A.add(c, { k: 'me', x: x.x }); c.job = r.job = me.id; x.runs.unshift(r); x.nu = 0
    for (const y of x.runs.splice(KEEP)) { const k = this.chat(y); if (k?.auto) A.del(k) } this.save(); A.go(c, x.a)
  }
  /** 那段对话有变化：还在做就送过去看，停下来了就记下结果 */
  sync(c) {
    if (c.auto === IDEA) return this.thought(c)
    const [x, r] = this.of(c); if (!x) return; if (r.st !== 'run' || this.app.busy(c) || c.items.at(-1)?.err?.wait) return this.show(x)
    this.settle(x, r); this.save(); this.show(x)
  }
  settle(x, r, { off } = {}) {
    const c = this.chat(r), z = c?.items.at(-1), x1 = (c?.items ?? []).filter((y) => y.k === 'ag').map(said).findLast(Boolean) ?? '', f = this.files(c, r.job).map(({ h, ...y }) => y), stop = r.stop; delete r.stop
    if (stop && !x1 && !f.length) { x.runs = x.runs.filter((y) => y !== r); if (c?.auto) setImmediate(() => this.app.del(c)); return } // 什么都还没做就停了，不留记录
    Object.assign(r, z?.err ? { st: 'bad', say: z.err.x, x: [z.err.x, z.err.more].filter(Boolean).join('\n') } : stop ? { st: f.length ? 'ok' : 'none', say: '已停止', x: x1 || '已停止' } : off || !c ? { st: 'bad', say: '运行被中断', x: '运行时 Moyyi 被关闭，已修改的文件会保留。' } : { st: f.length ? 'ok' : 'none', say: first(x1) || '已完成', x: x1 || '已完成' }, f.length && { f }); if (!stop) x.nu = 1
  }
  /** 这一次改了哪些文件。同一个文件改过几段的合在一起 */
  files(c, job) {
    const out = new Map(); for (const z of c?.items ?? []) if (z.k === 'ag' && z.job === job) for (const f of z.files) { const o = out.get(f.p); if (o) { o.add += f.add; o.del += f.del; o.gone = f.gone; o.h = [...o.h, ...f.h ?? []] } else out.set(f.p, { p: f.p, add: f.add ?? 0, del: f.del ?? 0, ...(f.gone && { gone: f.gone }), h: f.h ?? [] }) }
    return [...out.values()]
  }
  /** 到点的就运行。上一次还没结束的，这一次跳过。电脑睡过去的，醒来补一次 */
  tick(now = Date.now()) { for (const x of this.l) if (x.on && x.next <= now) { x.next = nextAt(x.w, now); if (this.on(x)) { this.save(); this.show(x) } else this.start(x) } this.think(now) }
  /** “每日思路”：一天一次，让会员的 Agent 看一遍最近两周说过的话，只看不改。这一次没成，明天再来 */
  async think(now = Date.now()) {
    const A = this.app, p = A.plugs?.live('ideas')[0], day = new Date(now).toLocaleDateString('sv'), ok = (a) => A.bins[a] && A.agents[a]?.login && A.agents[a].how !== 'key' && !(A.out[a] > now / 1000), a = [A.set.to, ...FREE].find((x) => FREE.includes(x) && ok(x)), ws = A.set.ws.find((d) => existsSync(d)); if (!p || !a || !ws || this.idea.day === day || this.asked) return
    this.asked = p; const at = (z, c) => { const t = parseInt(String(z.id).slice(0, 8), 36); return t > 1.6e12 && t <= now ? t : c.at }, near = (z, c) => now - at(z, c) < 14 * 864e5
    const chats = [...A.chats.values()].filter((c) => !c.plug && !c.auto).sort((x, y) => y.at - x.at).map((c) => ({ t: c.t, ws: c.ws, said: c.items.filter((z) => z.k === 'me' && z.x && near(z, c)).map((z) => ({ at: at(z, c), x: z.x.slice(0, 400) })), files: [...new Set(c.items.filter((z) => z.k === 'ag' && near(z, c)).flatMap((z) => z.files.map((f) => f.p)))] })).filter((c) => c.said.length).slice(0, 80)
    const r = await A.plugs.call(p, 'ideas', { now, lang: A.lang(), autos: this.l.map((x) => x.x), chats }); if (A.off) return; this.idea = { day, l: this.idea.l }; this.save(); if (!r.v) { this.asked = undefined; return }
    const c = { id: randomUUID(), ws, t: p.t, at: now, items: [], who: {}, mod: {}, perm: 'view', to: a, auto: IDEA, hops: 0 }; A.chats.set(c.id, c); c.job = A.add(c, { k: 'me', x: r.v }).id; A.go(c, a)
  }
  async thought(c) {
    const A = this.app, z = c.items.at(-1), q = z?.asks?.[0]; if (q) return A.answer(c, q.id, false); if (A.busy(c) || !this.asked) return
    const p = this.asked; this.asked = undefined; const r = z?.k === 'ag' && !z.err && !z.cut ? await A.plugs.call(p, 'idea', { text: said(z) }) : {}; if (A.off) return; A.del(c)
    if (r.v) { this.idea.l = r.v.filter((x) => globalThis.When.readWhen(x[1])); this.save(); A.emit({ e: 'ideas', l: this.idea.l }) }
  }
  /** 没有打开 Moyyi 时错过的，记一条，不补 */
  late(now = Date.now()) { for (const x of this.l) if (x.on && x.next <= now) { if (this.on(x)) { x.next = nextAt(x.w, now); continue } let at = x.next; for (let i = 0, n; i < 5000 && (n = nextAt(x.w, at)) <= now; i++) at = n; x.runs.unshift({ id: randomUUID().slice(0, 8), at, st: 'miss' }); x.runs.splice(KEEP); x.next = nextAt(x.w, now) } }
  stop(x) { const r = x.runs[0], c = this.chat(r); if (r?.st !== 'run') return; r.stop = 1; if (this.app.runs.has(c?.id)) return this.app.runs.get(c.id).stop(); if (c?.items.at(-1)?.err?.wait) { delete r.stop; this.app.later(c, false) } }

  /* 界面说的话 */
  /** 新建和修改时收下的几项，不对的一概不要 */
  read(o) { const x = text(o?.x, 4000), w = timed(o?.w); return x && w && typeof o.ws === 'string' && isAbsolute(o.ws) && FREE.includes(o.a) ? { t: text(o.t, 60) || globalThis.When.titleOf(x), x, w, ws: o.ws, a: o.a, perm: PERM.includes(o.perm) ? o.perm : 'work', mod: models(o.mod) } : undefined }
  async do(m) {
    const A = this.app, x = this.get(m.id), r = x?.runs[0], c = this.chat(r)
    if (m.do === 'new') { const o = this.read(m.x); if (!o) return; const y = { id: randomUUID().slice(0, 8), ...o, on: true, next: nextAt(o.w), runs: [] }; this.l = [y, ...this.l]; this.save(); return this.all(y.id) }
    if (m.do === 'keep') { const g = this.cut?.get(m.id); if (!g) return; clearTimeout(g.t); this.cut.delete(m.id); this.gone = this.gone.filter((i) => i !== m.id); this.l.splice(Math.min(g.i, this.l.length), 0, g.x); if (g.x.on) g.x.next = nextAt(g.x.w); this.save(); return this.all() }
    if (!x) return
    switch (m.do) {
      case 'set': { const o = this.read({ ...x, ...m.x }); if (!o) return this.show(x); const was = JSON.stringify(x.w); Object.assign(x, o); if (JSON.stringify(x.w) !== was) x.next = nextAt(x.w); this.save(); return this.show(x) }
      case 'on': x.on = !!m.on; x.next = nextAt(x.w); this.save(); return this.show(x)
      case 'seen': x.nu = 0; return this.save()
      case 'run': return this.start(x)
      case 'stop': return this.stop(x)
      case 'yes': case 'no': return c?.items.at(-1)?.asks?.[0]?.id === m.ask && A.answer(c, m.ask, m.do === 'yes')
      case 'undo': return c && A.undo(c)
      case 'redo': return c && A.redo(c)
      // 先从列表里拿掉，八秒里能恢复。过一会儿再删那几段对话；还没删就关掉的，下次打开时删
      case 'del': { this.stop(x); const i = this.l.indexOf(x), t = setTimeout(() => { this.cut.delete(x.id); const mine = () => [...A.chats.values()].filter((k) => k.auto === x.id); for (const k of mine()) A.del(k); if (!mine().length) this.gone = this.gone.filter((y) => y !== x.id); this.save() }, 15000).unref(); (this.cut ??= new Map()).set(x.id, { x, i, t }); this.l = this.l.filter((y) => y !== x); this.gone.push(x.id); this.save(); return this.all() }
      case 'see': { const y = x.runs.find((k) => k.id === m.r), k = this.chat(y); let n = LINES; return A.emit({ e: 'ran', id: x.id, r: m.r, f: y && k ? this.files(k, y.job).map((f) => { const h = f.h.slice(0, n); n -= h.length; return { ...f, h } }) : [] }) }
      // 接着聊：那段对话放到左侧，这一次的结果还留在任务里
      case 'talk': { const k = this.chat(x.runs.find((y) => y.id === m.r)); if (!k) return A.emit({ e: 'tip', t: x.t, x: '这次运行的对话已删除' }); if (k.auto) { k.made = k.auto; delete k.auto; delete k.was; k.at = Date.now(); A.store.later(k); A.list(k) } return A.emit({ e: 'go', id: k.id }) }
    }
  }
  /** 工作区换了文件夹，任务跟着过去 */
  moved(from, to) { let n; for (const x of this.l) if (x.ws === from) { x.ws = to; n = 1 } if (n) { this.save(); this.all() } }
}
