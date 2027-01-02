// 两个 Agent 自己设置里的连接器（MCP）。看、加、移除、登录都交给它们自己的程序，那边的密钥和登录信息 Moyyi 不读也不存。
// Moyyi 自己连接的在 wire.js。
import { execFile } from 'node:child_process'
import { basename } from 'node:path'
import { clean } from './line.js'
import { lex } from './safe.js'
import { cap, lines, talk } from './util.js'

const NAME = /^[A-Za-z0-9][\w-]{0,63}$/
const run = (bin, args, env) => new Promise((ok) => execFile(bin, args, { env, timeout: 20000 }, (e, o, x) => ok(e ? cap(String(x || o || e.message).trim(), 300) : '')))
/** 设置里带着密钥或环境变量的，照搬地址也用不了 */
const has = (o) => !!o && Object.keys(o).length > 0

/** Claude Code 的。连着的要等一下才有结果 */
const claude = (bin, env) => talk(bin, ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--settings', '{"disableAllHooks":true}'], env, (p, ok) => {
  let n = 0; const q = (request_id, subtype) => p.stdin.write(JSON.stringify({ type: 'control_request', request_id, request: { subtype } }) + '\n')
  lines(p.stdout, (m) => {
    if (m.type !== 'control_response') return; if (m.response?.request_id === 'hi') return q('mcp', 'mcp_status')
    const l = m.response?.response?.mcpServers; if (!Array.isArray(l)) return ok(); if (l.some((x) => x.status === 'pending') && ++n < 30) return void setTimeout(q, 500, 'mcp', 'mcp_status')
    ok(l.map((x) => ({ n: x.name, st: { connected: 'ok', 'needs-auth': 'login', disabled: 'off' }[x.status] ?? 'bad', tools: x.tools?.length ?? 0, why: x.status === 'pending' ? '连接超时' : clean(x.error), own: x.scope === 'user', ...(x.scope === 'claudeai' && { acc: 1 }), ...((has(x.config?.headers) || has(x.config?.env)) && { key: 1 }), to: x.config?.url ? { url: x.config.url } : { cmd: [x.config?.command, ...x.config?.args ?? []].filter(Boolean) } })))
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
  const live = new Map(r.l.map((x) => [x.name, x]))
  return [...new Set([...Object.keys(r.c), ...live.keys()])].filter((n) => n !== 'codex_apps').map((n) => {
    const c = r.c[n], x = live.get(n), on = c?.enabled !== false
    return { n, st: !on ? 'off' : x?.authStatus === 'notLoggedIn' ? 'login' : !x || x.toolsError ? 'bad' : 'ok', tools: Object.keys(x?.tools ?? {}).length, why: clean(x?.toolsError), own: !!c, ...((has(c?.env) || has(c?.http_headers) || has(c?.env_http_headers) || c?.bearer_token_env_var) && { key: 1 }), to: c?.url ? { url: c.url } : { cmd: [c?.command, ...c?.args ?? []].filter(Boolean) } }
  })
}

/** 程序没说完就退了，也算没登录成 */
const held = async (p) => await p ?? '没有完成登录'

export const LINK = {
  claude: {
    list: claude,
    add: (bin, env, n, to) => run(bin, ['mcp', 'add', '-s', 'user', ...(to.url ? ['-t', 'http', n, to.url] : [n, '--', ...to.cmd])], env),
    drop: (bin, env, n) => run(bin, ['mcp', 'remove', '-s', 'user', n], env),
    // 登录由它自己做，Moyyi 只替它打开浏览器。返回空就是登录好了，不然是原因
    login: (bin, env, n, open, signal) => held(talk(bin, ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--settings', '{"disableAllHooks":true}'], env, (p, ok) => {
      signal.addEventListener('abort', () => ok('stop')); let went = false; const q = (request_id, o) => p.stdin.write(JSON.stringify({ type: 'control_request', request_id, request: o }) + '\n'), look = () => q('mcp', { subtype: 'mcp_status' })
      lines(p.stdout, (m) => {
        if (m.type !== 'control_response') return; const r = m.response, v = r?.response ?? {}; if (r?.request_id === 'hi') return q('go', { subtype: 'mcp_authenticate', serverName: n })
        if (r?.request_id === 'go') { if (r.subtype !== 'success') return ok(clean(r.error) || '无法开始登录'); if (v.authUrl) { went = true; open(v.authUrl) } return void setTimeout(look, 300) }
        const x = v.mcpServers?.find((y) => y.name === n); x?.status === 'connected' ? ok('') : !went && x?.status === 'failed' ? ok(clean(x.error) || '无法开始登录') : setTimeout(look, 700)
      }); q('hi', { subtype: 'initialize' })
    }, 600000)),
  },
  codex: {
    list: codexList,
    // 它自己的 add 命令会马上打开登录页，这里只写设置，登录另外点
    add: async (bin, env, n, to) => (await codex(bin, env, (call) => call('config/value/write', { keyPath: `mcp_servers.${n}`, value: to.url ? { url: to.url } : { command: to.cmd[0], args: to.cmd.slice(1) }, mergeStrategy: 'upsert' })))?.bad ?? '',
    drop: (bin, env, n) => run(bin, ['mcp', 'remove', n], env),
    login: (bin, env, n, open, signal) => held(talk(bin, ['app-server'], env, (p, ok) => {
      signal.addEventListener('abort', () => ok('stop')); const post = (o) => p.stdin.write(JSON.stringify(o) + '\n')
      lines(p.stdout, (m) => {
        if (m.id === 1) { post({ method: 'initialized' }); post({ id: 2, method: 'mcpServer/oauth/login', params: { name: n, timeoutSecs: 600 } }) } if (m.id === 2) m.error ? ok(clean(m.error.message) || '无法开始登录') : open(m.result.authorizationUrl)
        if (m.method === 'mcpServer/oauthLogin/completed' && m.params?.name === n) ok(m.params.success ? '' : clean(m.params.error) || '没有完成登录')
      }); post({ id: 1, method: 'initialize', params: { clientInfo: { name: 'moyyi', title: 'Moyyi', version: '1.0.0' }, capabilities: { experimentalApi: true } } })
    }, 600000)),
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
/** 只填了一个网址或一条命令：认出是哪一种，再从里面取个名字。重名的后面加数字 */
export function guess(x, taken = []) {
  x = String(x ?? '').trim(); const site = /^https?:\/\//i.test(x) ? x : /^[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/.test(x) && !/\.(m?js|py|sh)$/.test(x) ? `https://${x}` : undefined; let n = ''
  if (site) try { const l = new URL(site).hostname.split('.').filter((y) => !/^(www|mcp|api|\d+)$/.test(y)); n = l.length > 1 ? l.at(-2).length > 3 || l.length < 3 ? l.at(-2) : l.at(-3) : l[0] ?? '' } catch {}
  else { const w = lex(x)?.[0] ?? x.split(/\s+/), run = /^(npx|bunx|uvx|pnpx|node|bun|deno|python3?|uv|docker)$/.test(basename(w[0] ?? '')), y = (run ? w.slice(1).find((z) => !z.startsWith('-') && !/^(run|exec|dlx|x)$/.test(z)) : w[0]) ?? w[0] ?? ''; n = basename(y.replace(/(.)@[\w.^~-]+$/, '$1')).replace(/\.\w+$/, '').replace(/^(mcp-server|server|mcp)-|-(mcp-server|server|mcp)$/g, '') }
  n = n.replace(/[^\w-]+/g, '-').replace(/_+/g, '_').replace(/^[-_]+|[-_]+$/g, '').slice(0, 40) || 'connector'; let at = n; for (let i = 2; taken.includes(at) || at === 'moyyi'; i++) at = `${n}-${i}`
  return { n: at, ...(site ? { url: site } : { cmd: x }) }
}
export const NOSIGN = '这个服务不能用浏览器登录，请使用 Agent 自己的命令添加'
