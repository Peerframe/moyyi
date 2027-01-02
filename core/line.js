// 和一个连接器说话（MCP）：网址的走 HTTPS，带上登录信息；命令的在这台电脑上跑，一行一条 JSON。
// relay 把它递给 Agent：每一轮开一个本机套接字，Agent 用系统自带的 nc 接上，看不到登录信息，也不开网络端口。
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { HELLO, SignError } from './sign.js'
import { cap, lines } from './util.js'

const RPC = { jsonrpc: '2.0' }, QUICK = 10000, SOON = 1500 // 开始和列工具最多等多久；用工具不限，可能在等你点头
/** 出错的话里可能带着网址，后面的参数去掉 */
export const clean = (s) => s ? cap(String(s).replace(/(https?:\/\/[^\s?#"']+)[?#][^\s"']*/g, '$1').trim(), 300) : undefined
export const NOLOG = '用户没有登录这个服务，这一步没有做。不要换别的办法登录，跳过它，需要的话告诉用户。'
const lost = (x) => Object.assign(new Error(x), { kind: 'lost' }), fail = (e) => e.kind ? e : new Error(clean(e.cause?.code ?? e.message))

/** 网址的。key 管登录信息：get() 拿现在的，renew(旧的) 换一份新的；不用登录的没有 key */
export class Line {
  constructor(url, key) { this.url = url; this.key = key; this.off = new AbortController(); this.n = 0 }
  async post(m, ms) {
    const send = (a) => fetch(this.url, { method: 'POST', body: JSON.stringify(m), signal: AbortSignal.any([this.off.signal, ...(ms ? [AbortSignal.timeout(ms)] : [])]), headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(a && { authorization: `Bearer ${a}` }), ...(this.sid && { 'mcp-session-id': this.sid }), ...(this.ver && { 'mcp-protocol-version': this.ver }) } }).catch((e) => { throw fail(e) })
    let a = await this.key?.get(), r = await send(a); if (r.status === 401 && this.key) { await r.body?.cancel(); a = await this.key.renew(a); r = await send(a) }
    if (r.ok) { this.sid = r.headers.get('mcp-session-id') ?? this.sid; this.auth = a; return r } await r.body?.cancel()
    throw r.status === 401 ? new SignError('gone') : r.status === 404 && this.sid ? lost('HTTP 404') : new Error(`HTTP ${r.status}`)
  }
  /** 一条回话里可能有好几条：事件流的一段一段读，普通的一次读完 */
  async *read(r) {
    if (!/event-stream/.test(r.headers.get('content-type') ?? '')) { const v = await r.json(); yield* Array.isArray(v) ? v : [v]; return }
    let b = ''; const d = new TextDecoder()
    for await (const x of r.body) { b += d.decode(x, { stream: true }); let m; while ((m = /\r?\n\r?\n/.exec(b))) { const t = b.slice(0, m.index).split(/\r?\n/).filter((y) => y.startsWith('data:')).map((y) => y.slice(5).replace(/^ /, '')).join('\n'); b = b.slice(m.index + m[0].length); if (t) { let o; try { o = JSON.parse(t) } catch { continue } yield o } } }
  }
  /** 开始一次会话。断过、重新登录过，就照原来的样子再开一次 */
  open(p = this.p ?? HELLO()) {
    this.p = p; return this.up ??= (async () => {
      delete this.sid; delete this.ver; let v; for await (const x of this.read(await this.post({ ...RPC, id: 'open', method: 'initialize', params: p }, QUICK))) if (x.id === 'open') v = x; if (!v?.result) throw new Error(clean(v?.error?.message ?? '没有回应'))
      this.ver = v.result.protocolVersion; await (await this.post({ ...RPC, method: 'notifications/initialized' }, QUICK)).body?.cancel(); return v.result
    })().catch((e) => { this.up = undefined; throw fail(e) })
  }
  /** 送一条过去，它说的每一条交给 out */
  async send(m, out, ms) {
    for (let k = 0; ; k++) {
      await this.open()
      try {
        const r = await this.post(m, ms); if (r.status === 202 || r.status === 204 || m.id === undefined || !m.method) return void await r.body?.cancel(); let end = false
        for await (const x of this.read(r)) { if (x.id === m.id && !x.method) end = true; out(x) } if (!end) throw new Error('连接中断，没有收到结果'); return
      } catch (e) { if (e.kind === 'gone') this.up = undefined; if (e.kind !== 'lost' || k) throw fail(e); this.up = undefined }
    }
  }
  async ask(method, params, ms) { const id = `m${++this.n}`; let v; await this.send({ ...RPC, id, method, params }, (x) => { if (x.id === id) v = x }, ms); if (v.error) throw new Error(clean(v.error.message)); return v.result }
  close() { this.off.abort(); if (this.sid) fetch(this.url, { method: 'DELETE', signal: AbortSignal.timeout(3000), headers: { 'mcp-session-id': this.sid, ...(this.auth && { authorization: `Bearer ${this.auth}` }), ...(this.ver && { 'mcp-protocol-version': this.ver }) } }).then((r) => r.body?.cancel()).catch(() => {}) }
}

/** 命令的。Agent 用的时候自己会跑，这个是 Moyyi 看它能不能用，和替 Harness 跑的 */
export class Pipe {
  constructor(cmd, env) { this.cmd = cmd; this.env = env; this.n = 0; this.wait = new Map() }
  start() {
    if (this.p) return; let err = ''; const end = (x) => { this.dead ??= new Error(x); for (const f of this.wait.values()) f(null); this.wait.clear() }
    const p = this.p = spawn(this.cmd[0], this.cmd.slice(1), { cwd: tmpdir(), env: this.env, stdio: ['pipe', 'pipe', 'pipe'], detached: true }); p.stdin.on('error', () => {}); p.stderr.on('data', (d) => { err = (err + d).slice(-2000) })
    p.on('error', (e) => end(e.code === 'ENOENT' ? `找不到 ${basename(this.cmd[0])}` : e.message)); p.on('exit', (c) => end(clean(err) || `程序意外退出（${c}）`)); lines(p.stdout, (m) => { if (m.method) return; const f = this.wait.get(m.id); this.wait.delete(m.id); f?.(m) })
  }
  async raw(method, params, ms) {
    this.start(); if (this.dead) throw this.dead; const id = ++this.n; let t; const v = await new Promise((ok) => { this.wait.set(id, ok); if (ms) t = setTimeout(ok, ms, null); this.p.stdin.write(JSON.stringify({ ...RPC, id, method, params }) + '\n') }); clearTimeout(t); this.wait.delete(id)
    if (!v) throw this.dead ?? new Error('没有回应'); if (v.error) throw new Error(clean(v.error.message)); return v.result
  }
  open() { return this.up ??= this.raw('initialize', HELLO(), 60000).then((r) => { this.p.stdin.write(JSON.stringify({ ...RPC, method: 'notifications/initialized' }) + '\n'); return r }) } // 第一次用 npx 之类的要先下载
  async ask(method, params, ms) { await this.open(); return this.raw(method, params, ms) }
  close() { const kill = (s) => { try { process.kill(-this.p.pid, s) } catch {} }; if (this.p) { this.p.stdin.end(); kill('SIGTERM'); setTimeout(kill, 2000, 'SIGKILL').unref() } }
}
/** 看一遍能不能用、有哪些工具：{ init, tools } */
export async function peek(l) { const init = await l.open(), tools = []; let cursor, k = 0; do { const r = await l.ask('tools/list', cursor ? { cursor } : {}, QUICK); tools.push(...r.tools ?? []); cursor = r.nextCursor } while (cursor && ++k < 20); return { init, tools } }

/**
 * 递给 Agent 的转接口。make() 开一条新的线；saw(单子) 是看到了最新的工具；old() 是上次看到的 { init, tools }，连不上或登录过期时先拿来用；
 * sign() 请你登录，登录好了返回 true；ill(错) 是这次没连上。返回 { at, close }
 */
export function relay({ make, saw, old, sign, ill }) {
  const at = join(tmpdir(), `moyyi-${randomBytes(12).toString('hex')}.sock`), open = new Set()
  const srv = createServer((s) => {
    const l = make(); open.add(s); s.on('close', () => { open.delete(s); l.close() }).on('error', () => {}); const out = (o) => { if (!s.destroyed) s.write(JSON.stringify(o) + '\n') }
    lines(s, async (m) => {
      if (m.method === 'notifications/initialized') return; const say = (result) => out({ ...RPC, id: m.id, result }), no = (x) => { if (m.id !== undefined && m.method) out({ ...RPC, id: m.id, error: { code: -32000, message: x } }) }; if (m.method === 'ping') return say({})
      if (m.method === 'initialize') { let done = false; const end = (f) => { if (!done) { done = true; clearTimeout(t); f() } }, was = () => end(() => say({ ...old().init, protocolVersion: m.params?.protocolVersion ?? old().init.protocolVersion })), t = old()?.init && setTimeout(was, SOON); return l.open(m.params).then((r) => end(() => say(r)), (e) => { ill(e); old()?.init ? was() : end(() => no(e.kind === 'gone' ? '需要登录' : e.message)) }) }
      let late = false; const list = m.method === 'tools/list', pass = (x) => { if (list && x.id === m.id && x.result?.tools && !m.params?.cursor && !x.result.nextCursor) saw(x.result.tools); if (!late || x.id !== m.id) out(x) }
      for (let k = 0; ; k++) try { return await (list && old()?.tools && !m.params?.cursor ? Promise.race([l.send(m, pass, QUICK), new Promise((_, r) => setTimeout(r, SOON, new Error('慢')).unref())]) : l.send(m, pass, list ? QUICK : undefined)) } catch (e) {
        if (s.destroyed) return; if (list && old()?.tools) { late = true; return say({ tools: old().tools }) } if (e.kind !== 'gone') return m.method === 'tools/call' ? say({ content: [{ type: 'text', text: e.message }], isError: true }) : no(e.message)
        if (m.method !== 'tools/call') return no('需要登录'); if (k > 2 || await sign() !== true) return say({ content: [{ type: 'text', text: NOLOG }], isError: true })
      }
    })
  })
  srv.on('error', () => {}); srv.listen(at)
  return { at, close: () => { srv.close(); for (const s of open) s.destroy(); rmSync(at, { force: true }) } }
}
/** 工具做完说的话，只留文字 */
export const spoken = (r) => { const t = (r.content ?? []).map((c) => c.type === 'text' ? c.text : c.type === 'image' ? '（图片）' : c.resource?.text ?? '').filter(Boolean).join('\n') || (r.structuredContent ? JSON.stringify(r.structuredContent) : '好了'); return r.isError ? { bad: t } : t }
