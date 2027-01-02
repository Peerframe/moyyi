// 按量计费的服务：DeepSeek、Kimi，或者任何兼容的地址（中转站也算）。地址和模型记在设置里，密钥只在钥匙串里，用的时候才取。
// 真正去连服务、跑模型的是 Harness；这里只管加、改、删，和告诉界面哪里不对。
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { isKey } from './vault.js'
import { lines } from './util.js'

/** 问一下这个地址能不能用、有哪些模型。只读模型列表，不发消息，不花钱 */
export const probe = (bin, env, q, ms = 75000) => new Promise((done) => {
  let p, t; const ok = (r) => { clearTimeout(t); done(r); try { process.kill(-p.pid, 'SIGTERM') } catch {} }
  try { p = spawn(bin, ['probe'], { env, stdio: ['pipe', 'pipe', 'ignore'], detached: true }) } catch { return done({ ok: false }) }
  t = setTimeout(() => ok({ ok: false, reason: 'unreachable' }), ms); lines(p.stdout, ok); p.on('error', () => ok({ ok: false })); p.on('close', () => ok({ ok: false })); p.stdin.on('error', () => {}); p.stdin.end(JSON.stringify(q) + '\n')
})
/** 问完不行，是哪一栏的事，怎么说 */
const WHY = { address: ['url', '接口地址需要以 https:// 开头。'], unreachable: ['url', '无法连接这个地址，请检查网络和地址。'], missing: ['url', '这个地址没有提供模型接口，请检查地址。'], key: ['key', '密钥无效，请重新填写。'], balance: ['key', '账户余额不足，充值后再试。'], busy: ['', '服务繁忙，请稍后再试。'] }
/** 加好以后才不行的，记成哪一种 */
const ILL = { key: 'key', balance: 'pay' }
const text = (x, n) => typeof x === 'string' ? x.trim().slice(0, n) : '', model = (x) => typeof x === 'string' && /^[^\p{C}\s]{1,200}$/u.test(x)
const host = (u) => { try { return new URL(u).host } catch { return '' } }, rows = (l) => l.slice(0, 1000).map((x) => ({ v: x.id, ...(x.name && { t: x.name }), ...(x.context && { c: x.context }), ...(x.output && { o: x.output }) }))

export class Services {
  /** app 是整个后台：从它那里拿设置、程序和往界面送话的口子 */
  constructor(app, vault) { this.app = app; this.vault = vault; this.trying = new Set() }
  get list() { return this.app.set.svcs ?? [] }
  get(id) { return this.list.find((s) => s.id === id) }
  /** 装着的 Harness 认不认得服务。旧的会不理会，改用它自己设置里的账户，所以不能给它 */
  get able() { return !!this.app.bins.harness && this.app.agents.harness?.proto >= 2 }
  put(l) { this.app.set.svcs = l; this.app.keepSet(); this.app.all() }
  save(s, o) { if (this.get(s.id)) this.put(this.list.map((x) => x.id === s.id ? { ...x, ...o } : x)) }
  /** 跑的时候发现密钥失效、没钱、连不上，在设置里标出来；跑成了就去掉 */
  mark(id, bad) { const s = this.get(id); if (s && s.bad !== bad) this.save(s, { bad }) }

  async do(m) {
    const s = this.get(m.id), say = (o) => this.app.emit({ e: 'svc', do: m.do, ...(m.id && { id: m.id }), ...o }), k = m.id ?? 'new'
    if (m.do !== 'add' && !s) return
    switch (m.do) {
      case 'name': { const n = text(m.n, 40); if (!n) return; this.save(s, { n }); return say() }
      case 'on': this.save(s, { on: !!m.on }); return say()
      case 'show': return Array.isArray(m.show) && this.save(s, { show: s.l.map((x) => x.v).filter((v) => m.show.includes(v)) })
      case 'model': if (!model(m.model)) return say({ bad: { at: 'model', x: '模型名称不能有空格。' } }); if (s.l.some((x) => x.v === m.model)) return say({ bad: { at: 'model', x: '已经添加过这个模型。' } }); this.save(s, { l: [...s.l, { v: m.model }], show: [...s.show, m.model] }); return say()
      case 'drop': this.put(this.list.filter((x) => x !== s)); await this.vault.drop(s.id); return say()
      case 'add': case 'edit': case 'url': case 'key': case 'look': if (this.trying.has(k)) return; this.trying.add(k); try { return await this.link(m, s, say) } finally { this.trying.delete(k) }
    }
  }
  /** 连一次：新加的，换了地址或密钥的，或者只是再读一遍模型列表。edit 是名称、地址、密钥一起改，只改了名称就不用连 */
  async link(m, s, say) {
    const add = m.do === 'add', edit = m.do === 'edit', fresh = add || m.do === 'key' || (edit && !!text(m.key, 4000)), no = (at, x) => say({ bad: { at, x } }); let url = m.do === 'look' || m.do === 'key' ? s.url : text(m.url, 500), key
    if (url && !/^[a-z]+:\/\//i.test(url)) url = 'https://' + url; if (!host(url)) return no('url', '接口地址需要以 https:// 开头。')
    if ((add || edit) && this.list.some((x) => x !== s && (x.from === url || x.url === url))) return no('url', '已经添加过这个服务。')
    const n = edit ? { n: text(m.n, 40) || s.n } : {}, same = edit && url === s.url; if (same && !fresh) { this.save(s, n); return say() }
    if (fresh) { key = text(m.key, 4000); if (key && !isKey(key)) return no('key', '密钥无效，请重新填写。') } else key = await this.vault.get(s.id) ?? ''
    if (!this.able) { if (!add) return no('', 'Harness 需要更新，请在“运行”中更新。'); say({ step: 'get' }); const e = await this.app.kitGet(); if (e) return no(e.at, e.x) }
    say({ step: 'try' }); const r = await probe(this.app.bins.harness, this.app.env, { url, key, ...(m.wire && ['openai', 'anthropic'].includes(m.wire) ? { wire: m.wire } : m.do === 'look' || m.do === 'key' || same ? { wire: s.wire } : {}) }); if (this.app.off || (s && !this.get(s.id))) return
    if (!r.ok) {
      if (m.do === 'look') { this.save(s, { bad: ILL[r.reason] ?? 'net' }); return say() }
      if (add && r.reason === 'missing' && !m.wire) return say({ ask: 'wire' }); return no(...WHY[r.reason] ?? ['', '无法运行 Harness，请重新下载。'])
    }
    const l = r.models?.length ? rows(r.models) : undefined
    if (add) {
      if (!l && !model(m.model)) return say({ ask: 'model' }); const id = randomUUID().slice(0, 8), v = l ?? [{ v: m.model }]
      if (key && !await this.vault.put(id, key)) return no('key', '无法保存到钥匙串，请重试。'); if (this.app.off) return
      this.put([...this.list, { id, n: text(m.n, 40) || host(r.url), from: url, url: r.url, wire: r.wire, l: v, show: v.slice(0, v.length > 5 ? 3 : 5).map((x) => x.v), on: true, ...(!l && { hand: 1 }) }]); return say({ id })
    }
    if (fresh && !await this.vault.put(s.id, key)) return no('key', '无法保存到钥匙串，请重试。')
    // 没给列表的，留着自己填的那几个；给了的以它为准
    const now = this.get(s.id), v = l ?? now.l, on = now.show.filter((x) => v.some((y) => y.v === x)); this.save(s, { bad: undefined, url: r.url, wire: r.wire, ...n, ...((m.do === 'url' || edit) && { from: url }), l: v, show: on.length ? on : v.slice(0, 3).map((x) => x.v), hand: l ? undefined : 1 }); return say()
  }

  /** 这段对话用哪个服务、哪个模型。s 是空的，就是用 Harness 自己设置文件里的那一个。返回 { n, m, no } */
  of(c) {
    const { s: id = '', m = '' } = (c?.mod ?? this.app.set.mod).harness ?? {}; if (!id) return { n: 'Harness', no: this.app.set.paid === 'on' ? undefined : ['Harness 未启用', '它按量计费，可以在设置的“模型”中启用。'] }
    const s = this.get(id); if (!s) return { n: 'Harness', no: ['这个服务已删除', '请在输入框的菜单中选择其他模型。'] }
    const x = s.l.find((y) => y.v === m) ?? s.l.find((y) => s.show.includes(y.v)) ?? s.l[0]
    return { s, n: s.n, m: x?.v, no: !s.on ? [`${s.n} 已停用`, '可以在设置的“模型”中启用。'] : !x ? [`${s.n} 没有可用的模型`] : this.app.agents.harness && !this.able ? ['需要更新 Harness', '可以在设置的“运行”中更新。'] : undefined,
      take: async () => { const key = await this.vault.get(id) ?? ''; if (!key && !/^http:/.test(s.url)) throw new Error('无法从钥匙串读取密钥'); return { url: s.url, wire: s.wire, model: x.v, key, ...(x.c && { context: x.c }), ...(x.o && { output: x.o }) } } }
  }
  /** 有没有能用的 */
  get any() { return this.app.set.paid === 'on' || this.list.some((s) => s.on) }
}
