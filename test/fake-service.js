// 测试用：在这台电脑上装成一个按量计费的服务（OpenAI 兼容）。不联网，不花钱。它听到了什么都记在 seen 里
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'

/** key 是它认的密钥；list 不给就是没有模型列表；state 里可以随时换：broke 没钱，loop 一直要跑命令，big 这句话用了多少 */
export async function fakeService({ key = 'sk-good-1234', list = [{ id: 'kimi-k3.1-pro', context_length: 200000 }, { id: 'glm-5.2' }, { id: 'text-embedding-3' }] } = {}) {
  const seen = [], tries = [], state = { key, broke: false, loop: false, big: 900 }
  const s = createServer((q, r) => {
    let b = ''; q.on('data', (d) => { b += d }).on('end', () => {
      const say = (n, o) => { r.writeHead(n, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)) }; tries.push(`${q.method} ${q.url}`)
      if (!q.url.startsWith('/v1/')) return say(404, { error: { message: 'no such path' } }); if (q.headers.authorization !== `Bearer ${state.key}`) return say(401, { error: { message: 'invalid api key' } })
      if (q.url === '/v1/models') return list ? say(200, { object: 'list', data: list }) : say(404, { error: { message: 'not found' } })
      const m = JSON.parse(b || '{}'); if (!m.model) return say(400, { error: { message: 'model is required' } }); seen.push(m); if (state.broke) return say(402, { error: { message: 'Insufficient Balance' } })
      const last = m.messages.findLast((x) => x.role === 'user')?.content, said = typeof last === 'string' ? last : (last ?? []).map((x) => x.text ?? '').join('\n'), base = { id: 'x', object: 'chat.completion.chunk', model: m.model }, send = (o) => r.write(`data: ${JSON.stringify({ ...base, ...o })}\n\n`)
      r.writeHead(200, { 'content-type': 'text/event-stream' })
      if (state.loop && m.tools?.length && m.tool_choice !== 'none') { send({ choices: [{ index: 0, delta: { role: 'assistant', tool_calls: [{ index: 0, id: `c${seen.length}`, type: 'function', function: { name: 'list', arguments: '{"path":"."}' } }] }, finish_reason: null }] }); send({ choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }] }) }
      else { send({ choices: [{ index: 0, delta: { role: 'assistant', content: `收到：${said.split('\n')[0].slice(0, 40)}` }, finish_reason: null }] }); send({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] }) }
      send({ choices: [], usage: { prompt_tokens: state.big, completion_tokens: 20, total_tokens: state.big + 20 } }); r.end('data: [DONE]\n\n')
    })
  })
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); return { url: `http://127.0.0.1:${s.address().port}`, seen, tries, state, close: () => s.close() }
}

/** 在这台电脑上装成一个要登录的连接器。reg 是它的登录服务支不支持程序自动登记：dcr、cimd，空的是都不支持（GitHub 就是这样），none 是什么都问不到 */
export async function fakeLogin(reg = '') {
  const hits = [], s = createServer((q, r) => {
    const at = `http://127.0.0.1:${s.address().port}`, say = (code, o, head = {}) => { r.writeHead(code, { 'content-type': 'application/json', ...head }); r.end(JSON.stringify(o)) }; hits.push(`${q.method} ${q.url}`); q.resume()
    if (q.url === '/mcp') return say(401, {}, { 'www-authenticate': reg === 'none' ? 'Bearer' : `Bearer error="invalid_request", resource_metadata="${at}/.well-known/oauth-protected-resource/mcp"` })
    if (reg !== 'none' && q.url === '/.well-known/oauth-protected-resource/mcp') return say(200, { resource: `${at}/mcp`, authorization_servers: [`${at}/login/oauth`] })
    if (reg !== 'none' && q.url === '/.well-known/oauth-authorization-server/login/oauth') return say(200, { issuer: `${at}/login/oauth`, authorization_endpoint: `${at}/a`, token_endpoint: `${at}/t`, response_types_supported: ['code'], ...(reg === 'dcr' && { registration_endpoint: `${at}/r` }), ...(reg === 'cimd' && { client_id_metadata_document_supported: true }) })
    say(404, {})
  })
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); return { url: `http://127.0.0.1:${s.address().port}/mcp`, hits, close: () => s.close() }
}

/**
 * 在这台电脑上装成一个要登录、登录好了真能用的连接器：登记、同意、换令牌、续期、收发工具都照规矩来。
 * n 记着每样发生了几次；state 里可以随时换：life 令牌还能用几次，dead 不再续期，down 连不上，no 点了拒绝，shut 不让登记，lose 会话都作废，json 不用事件流回话。
 * open 代替浏览器：打开登录页，跟着跳转走到头，返回最后那一页写了什么
 */
export async function fakeHub(o = {}) {
  const n = { ask: 0, reg: 0, renew: 0, calls: [], open: 0, bye: 0 }, state = { life: 1e9, dead: false, down: false, no: false, shut: false, json: false, secret: false, ...o }, codes = new Map(), live = new Set(), now = new Map(); let k = 1, sid = 0 // now：每个登记过的身份，现在算数的是第几份令牌
  const body = (q) => new Promise((ok) => { let b = ''; q.on('data', (d) => { b += d }).on('end', () => ok(b)) }), tools = [['find', { readOnlyHint: true }], ['make', { readOnlyHint: false, destructiveHint: false }], ['poke', undefined]].map(([name, annotations]) => ({ name, description: `${name} 的说明`, inputSchema: { type: 'object', properties: { title: { type: 'string' } } }, ...(annotations && { annotations }) }))
  const s = createServer(async (q, r) => {
    const at = `http://127.0.0.1:${s.address().port}`, u = new URL(q.url, at), p = u.pathname, say = (c, x, h = {}) => { r.writeHead(c, { 'content-type': 'application/json', ...h }); r.end(JSON.stringify(x)) }; if (state.down) return say(503, {})
    if (p === '/.well-known/oauth-protected-resource/mcp') return say(200, { resource: `${at}/mcp`, authorization_servers: [at], scopes_supported: ['read', 'write'] })
    if (p === '/.well-known/oauth-authorization-server') return say(200, { issuer: at, authorization_endpoint: `${at}/authorize`, token_endpoint: `${at}/token`, response_types_supported: ['code'], code_challenge_methods_supported: ['S256'], ...(!state.none && { registration_endpoint: `${at}/register` }) })
    if (p === '/register') { const m = JSON.parse(await body(q)); if (state.shut && !state.shut.test?.(m.client_name)) return say(403, { error: 'access_denied' }); n.reg++; n.who = m.client_name; return say(201, { ...m, client_id: `c${n.reg}`, ...(state.secret && { client_secret: 'hush', token_endpoint_auth_method: 'client_secret_basic' }) }) }
    if (p === '/authorize') { n.ask++; n.scope = u.searchParams.get('scope'); const t = new URL(u.searchParams.get('redirect_uri')), c = `k${n.ask}`; codes.set(c, { c: u.searchParams.get('code_challenge'), b: t.href }); t.searchParams.set('state', u.searchParams.get('state')); if (state.no) t.searchParams.set('error', 'access_denied'); else t.searchParams.set('code', c); r.writeHead(302, { location: t.href }); return r.end() }
    if (p === '/token') {
      const b = new URLSearchParams(await body(q)), good = !state.secret || q.headers.authorization === `Basic ${Buffer.from(`${b.get('client_id') ?? 'c' + n.reg}:hush`).toString('base64')}`; const me = b.get('client_id') ?? 'c' + n.reg; if (!good) return say(401, { error: 'invalid_client' })
      if (b.get('grant_type') === 'refresh_token') { if (state.dead || b.get('refresh_token') !== `r${now.get(me)}`) return say(400, { error: 'invalid_grant' }); n.renew++; now.set(me, ++k); state.life = state.next ?? 1e9 }
      else { const c = codes.get(b.get('code')); codes.delete(b.get('code')); if (!c || c.b !== b.get('redirect_uri') || createHash('sha256').update(b.get('code_verifier') ?? '').digest('base64url') !== c.c) return say(400, { error: 'invalid_grant' }); now.set(me, ++k); state.life = state.next ?? 1e9; state.dead = false }
      return say(200, { access_token: `a${k}`, token_type: 'Bearer', expires_in: state.lasts ?? 3600, refresh_token: `r${k}` })
    }
    if (p !== '/mcp') return say(404, {}); if (![...now.values()].some((x) => q.headers.authorization === `Bearer a${x}`) || state.life-- <= 0) return say(401, {}, { 'www-authenticate': `Bearer resource_metadata="${at}/.well-known/oauth-protected-resource/mcp"` })
    const id = q.headers['mcp-session-id']; if (q.method === 'DELETE') { n.bye++; live.delete(id); return say(200, {}) } if (q.method !== 'POST') return say(405, {}); const m = JSON.parse(await body(q)); if (state.lose) { live.clear(); state.lose = false }
    if (m.method === 'initialize') { n.open++; live.add(`s${++sid}`) } else if (!live.has(id)) return say(404, {}); if (m.id === undefined || !m.method) { r.writeHead(202); return r.end() } if (m.method === 'tools/call') n.calls.push(m.params.name)
    const x = { jsonrpc: '2.0', id: m.id, result: m.method === 'initialize' ? { protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'demo', version: '1' } } : m.method === 'tools/list' ? { tools } : m.method === 'tools/call' ? { content: [{ type: 'text', text: `做好了 ${m.params.name}` }] } : {} }, h = m.method === 'initialize' ? { 'mcp-session-id': `s${sid}` } : {}
    if (state.json) return say(200, x, h); r.writeHead(200, { 'content-type': 'text/event-stream', ...h }); r.end(`event: message\r\ndata: ${JSON.stringify(x)}\r\n\r\n`)
  })
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); return { url: `http://127.0.0.1:${s.address().port}/mcp`, n, state, open: async (u) => (await fetch(u)).text(), close: () => { s.closeAllConnections(); s.close() } }
}
