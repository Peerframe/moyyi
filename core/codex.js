import { spawn } from 'node:child_process'
import { homedir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { NC } from './desk.js'
import { risk } from './risk.js'
import { inside, justReads, kin, lex } from './safe.js'
import { cmdTitle, NOTE } from './say.js'
import { ask, cap, lines, version } from './util.js'

/**
 * Codex 自己的“工作区内修改”删文件不问，所以用“每条命令都先问”，由 moyyi 决定要不要打扰你。
 * 你以前在 Codex 里存过的“以后都允许”，在这个模式下也照样会问。
 */
const PERMS = {
  view: { approvalPolicy: 'never', sandbox: 'read-only' },
  work: { approvalPolicy: 'untrusted', sandbox: 'workspace-write' },
  // 它在“从不问”时会自己拦下 rm -rf，所以还是让它问，由 moyyi 直接点头
  free: { approvalPolicy: 'on-request', sandbox: 'danger-full-access' },
}
const TELL = NOTE + '\n用户点“拒绝”，是他看过以后的决定，不是系统拦截。不要用别的办法做同一件事，也不用建议他自己去跑；跳过这一步，需要的话问他想怎么做。要问用户，直接写在回复里。'

/** `/bin/zsh -lc '……'` 里真正要跑的那句 */
const bare = (c) => { const [w, ...more] = lex(c) ?? []; return !more.length && w?.length === 3 && /(^|\/)(ba|z)?sh$/.test(w[0]) && /^-l?c$/.test(w[1]) ? w[2] : c }
const near = (p, cwd) => { const r = relative(cwd, resolve(cwd, p)); return r.startsWith('..') ? p : r || '.' }

/** Codex 做的一件事 → 几行人能看懂的话 */
export function toSteps(i, cwd) {
  switch (i.type) {
    case 'commandExecution': {
      const l = i.commandActions ?? [], x = bare(i.command), all = (...t) => l.length && l.every((a) => t.includes(a.type))
      if (all('read')) return [{ kind: 'read', x: [...new Set(l.map((a) => near(a.path || a.name, cwd)))].join('、') }]
      if (all('read', 'search', 'listFiles') && !all('search', 'listFiles')) return [{ kind: 'find', x }]
      if (all('search', 'listFiles')) return [{ kind: 'find', x: l.map((a) => a.query || a.path || a.command).join('、') }]
      return [{ kind: 'run', x }]
    }
    case 'fileChange': return i.changes.map((c) => ({ kind: 'edit', x: near(c.path, cwd) }))
    case 'mcpToolCall': return [i.server === 'moyyi' ? { kind: 'app', x: i.tool } : { kind: 'other', x: `${i.server} ${i.tool}` }]
    case 'webSearch': return [{ kind: 'web', x: i.query || i.action?.query || i.action?.url || '' }]
    case 'imageGeneration': return [{ kind: 'draw', x: '一张图' }]
    case 'imageView': return [{ kind: 'read', x: near(i.path, cwd) }]
    case 'collabAgentToolCall': return i.tool === 'spawnAgent' ? [{ kind: 'help', x: (i.prompt ?? '').split('\n')[0].slice(0, 80) }] : []
    default: return []
  }
}
/** 一个文件的改动 → 一段段加减行。整个新建或删掉的，给的是全文 */
function toFile(c, cwd) {
  const t = c.kind?.type, body = c.diff.replace(/\n$/, '').split('\n'), h = []
  if (t !== 'update' && !c.diff.startsWith('@@')) { if (c.diff) for (const l of body) h.push([t === 'delete' ? '-' : '+', l]) } else for (const l of body) { if (l.startsWith('@@')) { if (h.length) h.push(['@', '']) } else if (/^[-+ ]/.test(l)) h.push([l[0], l.slice(1)]) }
  const n = (k) => h.filter((l) => l[0] === k).length; return { p: near(c.kind?.move_path || c.path, cwd), add: n('+'), del: n('-'), h: h.slice(0, 600), ...(t === 'delete' ? { gone: 1 } : t === 'add' ? { made: 1 } : {}) }
}

function toError(e, at) {
  const s = [e?.message, e?.additionalDetails].filter(Boolean).join('\n'), k = e?.codexErrorInfo
  if (k === 'unauthorized' || /not logged in|unauthorized|\b401\b|sign in again|token.*(expired|revoked)/i.test(s)) return { kind: 'login', x: 'Codex 未登录' }
  if (k === 'usageLimitExceeded' || /usage limit|quota/i.test(s)) return { kind: 'limit', x: 'Codex 会员额度已用完', at, more: at ? undefined : /try again at ([^.]+)\./i.exec(s)?.[1]?.replace(/^/, '恢复时间：') }
  if (/model_not_found|model is not supported/i.test(s)) return { kind: 'other', x: 'Codex 不支持当前设置的模型', more: '可能是 Codex 版本过旧。请先更新 Codex，再到“设置”中更新。\n' + (/The '[^']+' model[^"]*/.exec(s)?.[0] ?? '') }
  if (/no rollout found|thread not found|not found.*thread/i.test(s)) return { kind: 'lost', x: '找不到之前的对话' }
  return { kind: 'other', x: 'Codex 未能完成', more: cap(s.trim(), 1200) }
}

/** 让 Codex 干一轮活。用法和 runClaude 一样，里面走的是 codex app-server：一行一条 JSON 来回说。 */
export function runCodex({ bin, cwd, env, text, pics, resume, perm, ready, before, desk }, on) {
  const p = spawn(bin, ['app-server'], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], detached: true }), home = env.CODEX_HOME || join(homedir(), '.codex')
  let n = 0, err = '', error, over = false, stopped = false, sent = false, done = false, more = 0, tid, turn, last, told, resetsAt
  const wait = new Map(), asks = new Map(), items = new Map(), heard = new Set(), passed = new Set()
  const post = (o) => { if (!over) p.stdin.write(JSON.stringify(o) + '\n') }, kill = (sig) => { try { process.kill(-p.pid, sig) } catch {} }
  const call = (method, params, ms = 60000) => new Promise((ok, no) => { const id = ++n, t = setTimeout(() => { wait.delete(id); no(new Error(`${method} 没有回应`)) }, ms).unref(); wait.set(id, (m) => { clearTimeout(t); m.error ? no(new Error(m.error.message)) : ok(m.result) }); post({ id, method, params }) })
  const end = () => { if (over) return; on.end(stopped ? undefined : error); over = true; p.stdin.end(); setTimeout(kill, 1500, 'SIGTERM').unref(); setTimeout(kill, 4000, 'SIGKILL').unref() }
  const fail = (e) => { if (over) return; error = e; end(); kill('SIGTERM') }

  const input = (t, pics = []) => [...pics.map((x) => ({ type: 'image', url: `data:${x.type};base64,${x.data}` })), ...(t ? [{ type: 'text', text: t, text_elements: [] }] : [])]
  // 正在做时再送一句会并进这一轮，刚好做完了就另起一轮
  const say = async (t, pics) => { const r = await call('turn/start', { threadId: tid, input: input(t, pics) }); turn = r.turn.id; if (turn !== last) done = false }
  let go = (async () => {
    await call('initialize', { clientInfo: { name: 'moyyi', title: 'moyyi', version: '1.0.0' }, capabilities: null }); post({ method: 'initialized' })
    const base = { cwd, approvalsReviewer: 'user', developerInstructions: TELL, ...PERMS[perm] ?? PERMS.work, ...(before && perm === 'free' ? { approvalPolicy: 'untrusted' } : {}) } // 有插件要听时，放手也让它先说一声
    // 文件夹里只有 CLAUDE.md 时，规矩也照它的来，两家看到的就一样
    const c = await call('config/read', { includeLayers: false }).catch(() => null); base.config = { project_doc_fallback_filenames: [...new Set([...c?.config?.project_doc_fallback_filenames ?? [], 'CLAUDE.md'])] }
    // 只看不改时，插件和外接工具整个关掉
    if (perm === 'view') { Object.assign(base.config, { 'features.plugins': false, 'features.apps': false, ...Object.fromEntries(Object.keys(c?.config?.mcp_servers ?? {}).filter((k) => /^[\w-]+$/.test(k)).map((k) => [`mcp_servers.${k}.enabled`, false])) }) }
    if (desk) Object.assign(base.config, Object.fromEntries(Object.entries({ ...NC(desk), enabled: true, default_tools_approval_mode: 'approve', tool_timeout_sec: 86400 }).map(([k, v]) => [`mcp_servers.moyyi.${k}`, v]))) // 要不要问你由 moyyi 管，它自己不用再问；等你点头可能要很久
    const r = resume ? await call('thread/resume', { threadId: resume, excludeTurns: true, ...base }) : await call('thread/start', base)
    if (over) return; tid = r.thread.id; on.sid(tid); on.model(r.model); await ready; if (over || stopped) return; sent = true; await say(text, pics)
  })().catch((e) => fail(toError({ message: e.message }, resetsAt)))

  /** 它要点头的事。返回 undefined 是替你放行了，不然就是卡片上的字 */
  function toAsk(m, a) {
    if (perm === 'free') return
    if (m === 'item/commandExecution/requestApproval') { const x = bare(a.command ?? ''); if (a.kind !== 'stdin' && !a.networkApprovalContext && justReads(x, a.cwd ?? cwd, cwd, home)) return; return { t: cmdTitle(x), note: a.reason ?? undefined, code: x || '（没有给出命令）', risk: risk(x), may: a.kind === 'stdin' || a.reason || a.networkApprovalContext || a.additionalPermissions ? undefined : kin(x, a.cwd ?? cwd, cwd) } }
    const l = items.get(a.itemId)?.changes ?? [], all = l.flatMap((c) => [c.path, c.kind?.move_path]).filter(Boolean).map((x) => resolve(cwd, x)), out = all.some((x) => !inside(x, cwd)), gone = l.some((c) => c.kind?.type === 'delete')
    if (all.length && !out && !gone && !a.grantRoot && !all.some((x) => /^\.(git|codex|agents|claude)(\/|$)/.test(relative(cwd, x)))) return
    return { t: out ? '请求修改工作区外的文件' : gone ? '请求删除文件' : '请求修改文件', note: a.reason ?? undefined, code: l.map((c) => `${{ add: '新建', delete: '删除' }[c.kind?.type] ?? '修改'} ${near(c.path, cwd)}${c.kind?.move_path ? ` → ${near(c.kind.move_path, cwd)}` : ''}`).join('\n') || a.grantRoot || '（未指明文件）' }
  }
  async function asked({ id, method: m, params: a }) {
    const reply = (result) => post({ id, result }), run = m === 'item/commandExecution/requestApproval'
    if (before && (run || m === 'item/fileChange/requestApproval') && a.kind !== 'stdin' && !passed.has(a.itemId)) {
      const no = await before({ kind: run ? 'run' : 'edit', files: run ? [] : (items.get(a.itemId)?.changes ?? []).flatMap((c) => [c.path, c.kind?.move_path]).filter(Boolean).map((x) => resolve(cwd, x)), command: run ? bare(a.command ?? '') : undefined }, a.itemId); if (over) return
      if (no) { reply({ decision: 'decline' }); return void api.say(no, []) } passed.add(a.itemId)
    }
    if (run || m === 'item/fileChange/requestApproval') { const x = toAsk(m, a); if (!x) return reply({ decision: 'accept' }); asks.set(String(id), (ok) => reply({ decision: ok ? 'accept' : 'decline' })); return on.ask(String(id), a.itemId, x) }
    if (m === 'mcpServer/elicitation/request') {
      const no = { action: 'decline', content: null, _meta: null }; if (a.mode === 'url' || Object.keys(a.requestedSchema?.properties ?? {}).length) return reply(no)
      if (perm === 'free') return reply({ action: 'accept', content: {}, _meta: null })
      asks.set(String(id), (ok) => reply(ok ? { action: 'accept', content: {}, _meta: null } : no)); return on.ask(String(id), undefined, { t: `请求使用 ${a.serverName}`, note: a._meta?.tool_description, code: `${a.message}\n${JSON.stringify(a._meta?.tool_params ?? {}, null, 1)}`.slice(0, 2000) })
    }
    if (m === 'item/permissions/requestApproval') return reply({ permissions: {}, scope: 'turn' })
    if (m === 'item/tool/requestUserInput') return reply({ answers: {} })
    post({ id, error: { code: -32601, message: 'unsupported' } })
  }
  function got(m) {
    if (over) return
    if (m.id !== undefined && !m.method) { const f = wait.get(m.id); wait.delete(m.id); return f?.(m) }
    if (m.id !== undefined) return asked(m)
    const a = m.params ?? {}, i = a.item
    if (m.method === 'account/rateLimits/updated') {
      const r = a.rateLimits ?? {}, full = [r.primary, r.secondary].find((w) => w?.usedPercent >= 100); resetsAt = full?.resetsAt ?? resetsAt; on.quota?.([r.primary, r.secondary].filter((w) => w?.windowDurationMins).map((w) => ({ m: w.windowDurationMins, p: 100 - w.usedPercent, at: w.resetsAt })))
      // 额度用完后它会接着扣你买的点数。moyyi 只走会员额度，到这里就停
      if (full && r.credits?.hasCredits) fail({ kind: 'limit', x: 'Codex 会员额度已用完', at: full.resetsAt, paid: 1 }); return
    }
    if (m.method === 'serverRequest/resolved') { if (asks.delete(String(a.requestId))) on.unask(String(a.requestId)); return }
    if (a.threadId && a.threadId !== tid) return
    switch (m.method) {
      case 'turn/started': turn = a.turn.id; break
      case 'item/agentMessage/delta': if (told !== a.itemId) { told = a.itemId; heard.add(told); on.block() } on.text(a.delta); break
      case 'item/started': case 'item/completed': {
        if (i.type === 'agentMessage') { if (m.method === 'item/completed' && !heard.has(i.id) && i.text) { told = i.id; heard.add(i.id); on.block(); on.text(i.text) } break }
        items.set(i.id, i); const l = toSteps(i, cwd), key = (k) => k ? `${i.id}:${k}` : i.id; l.forEach((s, k) => on.step(key(k), s)); if (m.method === 'item/started') break
        const bad = i.status === 'failed' || i.status === 'declined' || !!i.exitCode || !!i.failure, drew = i.type === 'imageGeneration' && !bad && i.savedPath, out = i.type === 'commandExecution' ? i.aggregatedOutput ?? '' : i.type === 'imageGeneration' ? i.revisedPrompt ?? '' : i.error?.message ?? (i.result?.content ?? []).map((c) => c.text ?? '').join('\n')
        l.forEach((_, k) => on.result(key(k), { out: cap(out, 4000), bad, files: i.type === 'fileChange' && !bad ? [toFile(i.changes[k], cwd)] : drew ? [{ p: near(drew, cwd), made: 1, bin: 1, drew: 1, add: 0, del: 0, h: [] }] : [] })); break
      }
      case 'error': if (a.error?.codexErrorInfo === 'unauthorized') fail(toError(a.error)); else if (!a.willRetry) error = toError(a.error, resetsAt); break
      case 'turn/completed': last = a.turn.id; done = true; error = a.turn.status === 'failed' ? toError(a.turn.error, resetsAt) : undefined; if (!more || error || stopped) end(); break
    }
  }
  lines(p.stdout, got); p.stderr.on('data', (d) => { err = (err + d).slice(-4000) }); p.stdin.on('error', () => {})
  p.on('error', (e) => fail({ kind: 'other', x: '无法启动 Codex', more: e.message })); p.on('exit', (c) => { if (!over) fail(error ?? toError({ message: err || `程序意外退出（${c}）` }, resetsAt)) })

  const api = {
    say: (t, l) => { if (over || stopped) return false; more++; go = go.then(async () => { if (!over && !stopped) await say(t, l) }).catch((e) => fail(toError({ message: e.message }, resetsAt))).then(() => { more--; if (done && !more) end() }); return true },
    answer: (id, ok) => { const f = asks.get(id); asks.delete(id); f?.(ok) },
    stop: () => { if (over || stopped) return; stopped = true; if (!sent || !turn) { end(); return kill('SIGTERM') } call('turn/interrupt', { threadId: tid, turnId: turn }).catch(() => {}); setTimeout(() => { if (!over) { end(); kill('SIGTERM') } }, 2500) },
    kill: () => { over = true; kill('SIGTERM') },
  }
  return api
}

/** 装没装、哪个版本、登没登录、是不是会员登录 */
export async function lookCodex(bin, env) {
  if (!bin) return { found: false }
  const [v, a] = await Promise.all([ask(bin, ['--version'], env), ask(bin, ['login', 'status'], env)])
  return { found: true, version: version(v), login: /not logged in/i.test(a) ? false : /logged in/i.test(a) ? true : undefined, how: /chatgpt/i.test(a) ? 'member' : /api key/i.test(a) ? 'key' : undefined }
}
