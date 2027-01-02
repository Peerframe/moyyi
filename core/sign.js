// 连接器的登录：在浏览器里同意一次，Moyyi 留着登录信息，过期了自己续。走的是 MCP 规定的 OAuth，密码只在浏览器里填，这里看不到。
// 没有依赖包。对方给的网址只认 https；测试用的本机地址只认它自己那一个。
import { createHash, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'

const b64 = (x) => x.toString('base64url'), KNOWN = '/.well-known/', JSONS = { accept: 'application/json' }, path = (u) => u.pathname.replace(/\/$/, '')
/** kind：none 是不能用浏览器登录，deny 是没有同意，gone 是登录已失效，stop 是取消了，net 是连不上 */
export class SignError extends Error { constructor(kind, x) { super(x ?? kind); this.kind = kind } }
/** 去这个网址安不安全。home 是服务自己的网址 */
const safe = (x, home) => { try { const u = new URL(x), h = new URL(home); return !u.username && !u.password && (u.protocol === 'https:' || (h.protocol === 'http:' && u.origin === h.origin)) ? u : undefined } catch {} }
/** 第一句话：看它要不要登录，也用来开始一次会话 */
export const HELLO = (v = '2025-06-18') => ({ protocolVersion: v, capabilities: {}, clientInfo: { name: 'moyyi', title: 'Moyyi', version: '1.0.0' } })

/**
 * 看一个服务要不要登录、能不能让 Moyyi 登录。
 * 返回 { open } 不用登录，{ at, res, scope } 可以登录，{ none } 登录服务不让程序自己登记。连不上就抛 net
 */
export async function meet(url, ms = 10000) {
  const signal = AbortSignal.timeout(ms), here = new URL(url)
  const json = async (x) => { const u = safe(x, url); if (!u) return; try { const r = await fetch(u, { signal, headers: JSONS, redirect: 'follow' }); return r.ok ? await r.json() : void await r.body?.cancel() } catch {} }
  const first = async (l, ok) => { for (const x of l) { const v = x && await json(x); if (v && ok(v)) return v } }
  let r; try { r = await fetch(here, { method: 'POST', signal, headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: HELLO() }) }); await r.body?.cancel() } catch (e) { throw new SignError('net', String(e.cause?.code ?? e.message)) }
  if (r.ok) return { open: true }; if (r.status !== 401 && r.status !== 403) throw new SignError('net', `HTTP ${r.status}`)
  const told = r.headers.get('www-authenticate') ?? '', part = (k) => new RegExp(`${k}="([^"]+)"`).exec(told)?.[1]
  const own = await first([part('resource_metadata'), `${here.origin}${KNOWN}oauth-protected-resource${path(here)}`, `${here.origin}${KNOWN}oauth-protected-resource`], (v) => Array.isArray(v.authorization_servers) && v.authorization_servers.length)
  const as = safe(own?.authorization_servers[0] ?? here.origin, url); if (!as) return { none: true }
  const at = await first([`${as.origin}${KNOWN}oauth-authorization-server${path(as)}`, `${as.origin}${KNOWN}openid-configuration${path(as)}`, `${as.origin}${path(as)}${KNOWN}openid-configuration`], (v) => v.authorization_endpoint && v.token_endpoint)
  if (!at?.registration_endpoint || ![at.authorization_endpoint, at.token_endpoint, at.registration_endpoint].every((x) => safe(x, url)) || (at.code_challenge_methods_supported && !at.code_challenge_methods_supported.includes('S256'))) return { none: true }
  // 它写的资源名要真的是这个服务的，不然用网址本身
  const res = safe(own?.resource, url)?.origin === here.origin ? own.resource : here.href, want = part('scope')?.split(' ') ?? (Array.isArray(own?.scopes_supported) ? own.scopes_supported : []), more = at.scopes_supported?.includes('offline_access') && !want.includes('offline_access') ? ['offline_access'] : []
  return { at, res, scope: [...want, ...(want.length ? more : [])].join(' ') }
}
async function token(at, me, o, signal) {
  const h = { 'content-type': 'application/x-www-form-urlencoded', ...JSONS }, b = { ...o, client_id: me.id }; if (me.s && me.m === 'client_secret_basic') { const q = encodeURIComponent; h.authorization = `Basic ${Buffer.from(`${q(me.id)}:${q(me.s)}`).toString('base64')}` } else if (me.s) b.client_secret = me.s
  let r, v; try { r = await fetch(at, { method: 'POST', redirect: 'error', headers: h, body: new URLSearchParams(b), signal: AbortSignal.any([AbortSignal.timeout(20000), ...(signal ? [signal] : [])]) }); v = await r.json().catch(() => ({})) } catch (e) { throw new SignError('net', String(e.cause?.code ?? e.message)) }
  if (!r.ok || !v.access_token) throw new SignError(r.status >= 500 || r.status === 429 ? 'net' : 'gone', String(v.error ?? `HTTP ${r.status}`)); return { a: v.access_token, r: v.refresh_token ?? o.refresh_token, ...(v.expires_in > 0 && { x: Date.now() + v.expires_in * 1000 }) }
}
const PAGE = (t, x) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light dark"><title>Moyyi</title><body style="margin:0;min-height:100vh;display:grid;place-content:center;gap:6px;text-align:center;font:15px/1.6 -apple-system,sans-serif"><b style="font-size:20px;font-weight:600">${t}</b><span style="opacity:.65">${x}</span>`

/**
 * 登录一次。open(网址) 去打开浏览器，words 是浏览器最后那一页写的字 { ok: [标题, 说明], no: [标题, 说明] }，signal 用来取消。
 * 返回要存起来的登录信息：{ a 访问用的, r 续期用的, x 到期时间, t 换令牌的地址, id, s, m 登记到的身份, res 是哪个服务 }
 */
export async function signIn(m, { open, words, signal, ms = 600000 }) {
  const gate = Promise.withResolvers(), state = b64(randomBytes(24)), secret = b64(randomBytes(48)); gate.promise.catch(() => {})
  const srv = createServer((q, r) => {
    const u = new URL(q.url, 'http://127.0.0.1'), p = u.searchParams; if (q.method !== 'GET' || u.pathname !== '/callback' || p.get('state') !== state) return r.writeHead(404).end()
    const code = p.get('code'), good = !!code && !p.get('error') && (!p.get('iss') || !m.at.issuer || p.get('iss') === m.at.issuer); r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' }).end(PAGE(...good ? words.ok : words.no)); good ? gate.resolve(code) : gate.reject(new SignError('deny', p.get('error') ?? 'denied'))
  })
  const off = () => gate.reject(new SignError('stop')), late = setTimeout(() => gate.reject(new SignError('deny', 'timeout')), ms).unref(); signal?.addEventListener('abort', off)
  try {
    if (signal?.aborted) throw new SignError('stop'); await new Promise((ok, no) => { srv.on('error', no); srv.listen(0, '127.0.0.1', ok) }); const back = `http://127.0.0.1:${srv.address().port}/callback`
    let r, me; try { r = await fetch(m.at.registration_endpoint, { method: 'POST', headers: { 'content-type': 'application/json', ...JSONS }, signal: AbortSignal.timeout(20000), body: JSON.stringify({ client_name: 'Moyyi', redirect_uris: [back], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none', application_type: 'native' }) }); me = await r.json().catch(() => ({})) } catch (e) { throw new SignError('net', String(e.cause?.code ?? e.message)) }
    if (r.status >= 500) throw new SignError('net', `HTTP ${r.status}`); if (!r.ok || !me.client_id) throw new SignError('none', String(me.error ?? `HTTP ${r.status}`))
    const id = { id: me.client_id, ...(me.client_secret && { s: me.client_secret, m: me.token_endpoint_auth_method }) }, a = new URL(m.at.authorization_endpoint)
    for (const [k, v] of Object.entries({ response_type: 'code', client_id: id.id, redirect_uri: back, state, code_challenge: b64(createHash('sha256').update(secret).digest()), code_challenge_method: 'S256', resource: m.res, ...(m.scope && { scope: m.scope }) })) a.searchParams.set(k, v)
    if (signal?.aborted) throw new SignError('stop'); open(a.href); const code = await gate.promise
    return { ...await token(m.at.token_endpoint, id, { grant_type: 'authorization_code', code, redirect_uri: back, code_verifier: secret, resource: m.res }, signal), t: m.at.token_endpoint, ...id, res: m.res }
  } finally { clearTimeout(late); signal?.removeEventListener('abort', off); srv.close(); setTimeout(() => srv.closeAllConnections(), 1000).unref() }
}
/** 续期。对方说这份登录不算数了抛 gone，一时连不上抛 net */
export async function renew(c) { if (!c.r) throw new SignError('gone', 'no refresh token'); return { ...c, ...await token(c.t, c, { grant_type: 'refresh_token', refresh_token: c.r, resource: c.res }) } }
