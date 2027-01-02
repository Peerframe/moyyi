// 连接器：两个 Agent 各自设置里的 MCP 服务。看、加、移除都交给它们自己的程序，Moyyi 不读也不存密钥和登录信息。
import { execFile } from 'node:child_process'
import { basename } from 'node:path'
import { lex } from './safe.js'
import { cap, lines, talk } from './util.js'

const NAME = /^[A-Za-z0-9][\w-]{0,63}$/
const run = (bin, args, env) => new Promise((ok) => execFile(bin, args, { env, timeout: 20000 }, (e, o, x) => ok(e ? cap(String(x || o || e.message).trim(), 300) : '')))
/** 出错的话里可能带着网址，后面的参数去掉 */
const clean = (s) => s ? cap(String(s).replace(/(https?:\/\/[^\s?#"']+)[?#][^\s"']*/g, '$1').trim(), 300) : undefined
/** 它连到哪里，或者跑的是什么 */
const spot = (to) => { if (to.url) try { return new URL(to.url).host } catch { return '' } return basename(to.cmd?.[0] ?? '') }

/** Claude Code 的。连着的要等一下才有结果 */
const claude = (bin, env) => talk(bin, ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--settings', '{"disableAllHooks":true}'], env, (p, ok) => {
  let n = 0; const q = (request_id, subtype) => p.stdin.write(JSON.stringify({ type: 'control_request', request_id, request: { subtype } }) + '\n')
  lines(p.stdout, (m) => {
    if (m.type !== 'control_response') return; if (m.response?.request_id === 'hi') return q('mcp', 'mcp_status')
    const l = m.response?.response?.mcpServers; if (!Array.isArray(l)) return ok(); if (l.some((x) => x.status === 'pending') && ++n < 30) return void setTimeout(q, 500, 'mcp', 'mcp_status')
    ok(l.map((x) => ({ n: x.name, st: { connected: 'ok', 'needs-auth': 'login', disabled: 'off' }[x.status] ?? 'bad', tools: x.tools?.length ?? 0, why: x.status === 'pending' ? '连接超时' : clean(x.error), own: x.scope === 'user', to: x.config?.url ? { url: x.config.url } : { cmd: [x.config?.command, ...x.config?.args ?? []].filter(Boolean) } })))
  }); q('hi', 'initialize')
}, 30000)

/** 和 Codex 的程序说几句。f(call) 里问，返回什么就是什么 */
const codex = (bin, env, f, ms = 30000) => talk(bin, ['app-server'], env, (p, ok) => {
  let n = 0; const wait = new Map(), post = (o) => p.stdin.write(JSON.stringify(o) + '\n'), call = (method, params) => new Promise((yes, no) => { wait.set(++n, (m) => m.error ? no(new Error(m.error.message)) : yes(m.result)); post({ id: n, method, params }) })
  lines(p.stdout, (m) => { if (!m.method) wait.get(m.id)?.(m) })
  call('initialize', { clientInfo: { name: 'moyyi', title: 'Moyyi', version: '1.0.0' }, capabilities: { experimentalApi: true } }).then(() => { post({ method: 'initialized' }); return f(call) }).then(ok, (e) => ok({ bad: cap(e.message, 300) }))
}, ms)
const codexList = async (bin, env) => {
  const r = await codex(bin, env, async (call) => { const [c, l] = await Promise.all([call('config/read', { includeLayers: false }), call('mcpServerStatus/list', { detail: 'toolsAndAuthOnly' })]); return { c: c.config?.mcp_servers ?? {}, l: l.data } }); if (!r?.l) return
  const has = new Map(r.l.map((x) => [x.name, x]))
  return [...new Set([...Object.keys(r.c), ...has.keys()])].filter((n) => n !== 'codex_apps').map((n) => {
    const c = r.c[n], x = has.get(n), on = c?.enabled !== false
    return { n, st: !on ? 'off' : x?.authStatus === 'notLoggedIn' ? 'login' : !x || x.toolsError ? 'bad' : 'ok', tools: Object.keys(x?.tools ?? {}).length, why: clean(x?.toolsError), own: !!c, to: c?.url ? { url: c.url } : { cmd: [c?.command, ...c?.args ?? []].filter(Boolean) } }
  })
}

export const LINK = {
  claude: {
    list: claude,
    add: (bin, env, n, to) => run(bin, ['mcp', 'add', '-s', 'user', ...(to.url ? ['-t', 'http', n, to.url] : [n, '--', ...to.cmd])], env),
    drop: (bin, env, n) => run(bin, ['mcp', 'remove', '-s', 'user', n], env),
  },
  codex: {
    list: codexList,
    // 它自己的 add 命令会马上打开登录页，这里只写设置，登录另外点
    add: async (bin, env, n, to) => (await codex(bin, env, (call) => call('config/value/write', { keyPath: `mcp_servers.${n}`, value: to.url ? { url: to.url } : { command: to.cmd[0], args: to.cmd.slice(1) }, mergeStrategy: 'upsert' })))?.bad ?? '',
    drop: (bin, env, n) => run(bin, ['mcp', 'remove', n], env),
    turn: async (bin, env, n, on) => (await codex(bin, env, (call) => call('config/value/write', { keyPath: `mcp_servers.${n}.enabled`, value: on, mergeStrategy: 'upsert' })))?.bad ?? '',
  },
}

/** 你填的名称和地址能不能用。返回 { to } 或者 { bad: 原因 } */
export function linkOf({ n, url, cmd }) {
  if (!NAME.test(n ?? '') || n === 'moyyi') return { bad: '名称只能使用字母、数字、短横线和下划线' }
  if (cmd !== undefined) { const l = lex(String(cmd).trim()); if (l?.length !== 1 || !l[0].length) return { bad: '请输入一条完整的命令，不要包含变量或管道' }; if (/^\w+=/.test(l[0][0])) return { bad: '需要环境变量时，请使用 Agent 自己的命令添加' }; return { to: { cmd: l[0] } } }
  let u; try { u = new URL(String(url).trim()) } catch { return { bad: '请输入完整的网址' } }
  if (u.username || u.password) return { bad: '网址中不能包含账号或密码' }
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname))) return { bad: '请使用 https 网址' }
  return { to: { url: u.href } }
}
/**
 * 要登录的服务，能不能在浏览器里登录。两家都靠它的登录服务让程序自己登记；不支持的（比如 GitHub）点了登录也只会失败。
 * 只有明确不支持才返回 false，不用登录、连不上、问不清楚的都当作能
 */
export async function signs(url, ms = 6000) {
  const signal = AbortSignal.timeout(ms), here = new URL(url), local = here.protocol === 'http:'
  const json = async (x) => { try { const u = new URL(x); if (u.protocol !== 'https:' && !(local && u.origin === here.origin)) return; const r = await fetch(u, { signal, headers: { accept: 'application/json' } }); return r.ok ? await r.json() : void await r.body?.cancel() } catch {} }
  const first = async (l, ok) => { for (const x of l) { const v = await json(x); if (v && ok(v)) return v } }, path = (u) => u.pathname.replace(/\/$/, '')
  try {
    const r = await fetch(here, { method: 'POST', signal, headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'moyyi', version: '1.0.0' } } }) }); await r.body?.cancel(); if (r.status !== 401) return true
    const k = '/.well-known/', told = /resource_metadata="([^"]+)"/.exec(r.headers.get('www-authenticate') ?? '')?.[1], own = await first([told, `${here.origin}${k}oauth-protected-resource${path(here)}`, `${here.origin}${k}oauth-protected-resource`].filter(Boolean), (v) => Array.isArray(v.authorization_servers) && v.authorization_servers.length)
    const u = new URL(own?.authorization_servers[0] ?? here.origin), at = await first([`${u.origin}${k}oauth-authorization-server${path(u)}`, `${u.origin}${k}openid-configuration${path(u)}`, `${u.origin}${path(u)}${k}openid-configuration`], (v) => v.authorization_endpoint)
    return !at || !!(at.registration_endpoint || at.client_id_metadata_document_supported)
  } catch { return true }
}
/** 只填了一个网址或一条命令：认出是哪一种，再从里面取个名字。重名的后面加数字 */
export function guess(x, taken = []) {
  x = String(x ?? '').trim(); const site = /^https?:\/\//i.test(x) ? x : /^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(x) && !/\.(m?js|py|sh)$/.test(x) ? `https://${x}` : undefined; let n = ''
  if (site) try { const l = new URL(site).hostname.split('.').filter((y) => !/^(www|mcp|api|\d+)$/.test(y)); n = l.length > 1 ? l.at(-2).length > 3 || l.length < 3 ? l.at(-2) : l.at(-3) : l[0] ?? '' } catch {}
  else { const w = lex(x)?.[0] ?? x.split(/\s+/), run = /^(npx|bunx|uvx|pnpx|node|bun|deno|python3?|uv|docker)$/.test(basename(w[0] ?? '')), y = (run ? w.slice(1).find((z) => !z.startsWith('-') && !/^(run|exec|dlx|x)$/.test(z)) : w[0]) ?? w[0] ?? ''; n = basename(y.replace(/(.)@[\w.^~-]+$/, '$1')).replace(/\.\w+$/, '').replace(/^(mcp-server|server|mcp)-|-(mcp-server|server|mcp)$/g, '') }
  n = n.replace(/[^\w-]+/g, '-').replace(/^[-_]+|-+$/g, '').slice(0, 40) || 'connector'; let at = n; for (let i = 2; taken.includes(at) || at === 'moyyi'; i++) at = `${n}-${i}`
  return { n: at, ...(site ? { url: site } : { cmd: x }) }
}
/** 能不能照着加到另一个 Agent。网址里带参数的可能是密钥，不替你搬 */
export const copyable = (x) => NAME.test(x?.n ?? '') && (x.to.url ? !new URL(x.to.url).search : x.to.cmd.length > 0)
/** 送到界面上的样子，不带完整的地址和命令 */
export const shown = (x) => ({ st: x.st, tools: x.tools, why: x.why, own: x.own, at: spot(x.to), kind: x.to.url ? 'url' : 'cmd' })
export const NOSIGN = '这个服务不能用浏览器登录，请使用 Agent 自己的命令添加'
/** 名字能放进登录命令里吗 */
export const plain = (n) => NAME.test(n)
