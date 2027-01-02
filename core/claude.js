import { spawn } from 'node:child_process'
import { homedir } from 'node:os'
import { join, relative, resolve, sep } from 'node:path'
import { NC } from './desk.js'
import { keyed, must, refusal, risk } from './risk.js'
import { justReads, kin } from './safe.js'
import { chosen, cmdTitle, NO, NOTE } from './say.js'
import { ask, cap, lines, talk, version } from './util.js'

// 删东西一定先问。Claude Code 自己的“自动接受修改”会直接放行工作区里的 rm，所以要单独加。
const ASK = ['rm *', 'rmdir *', 'unlink *', 'trash *', 'git rm *', 'git clean *', 'find * -delete*'].map((c) => `Bash(${c})`)
// 这些要么得在终端里才能用，要么要等很久以后才触发，这里用不上
const OFF = ['EnterPlanMode', 'ExitPlanMode', 'EnterWorktree', 'ExitWorktree', 'CronCreate', 'CronDelete', 'CronList', 'ScheduleWakeup', 'Monitor']

export const PERMS = {
  view: ['--permission-mode', 'default', '--tools', 'Read,Grep,Glob,WebFetch,WebSearch,AskUserQuestion', '--strict-mcp-config'],
  work: ['--permission-mode', 'acceptEdits', '--disallowedTools', OFF.join(',')],
  auto: ['--permission-mode', 'auto', '--disallowedTools', OFF.join(',')],
  free: ['--permission-mode', 'bypassPermissions', '--allow-dangerously-skip-permissions', '--disallowedTools', OFF.join(',')],
}
/** 你说华文就让它用华文答，这是 Claude Code 自己的设置，比在话里提醒管用 */
const HOOK = 'Bash|Edit|Write|MultiEdit|NotebookEdit', GATED = new RegExp(`^(${HOOK})$`) // 动手前先经过插件的
const settings = (perm, text, mute = []) => ({ ...(mute.length && { deniedMcpServers: mute.filter((n) => /^[\w-]+$/.test(n)).map((serverName) => ({ serverName })) }), ...(/\p{Script=Han}/u.test(text) ? { language: '简体中文' } : {}), ...(perm === 'view' || perm === 'free' ? {} : { permissions: { ask: ASK } }) })
const TELL = NOTE + '跑命令时附的说明（description）会给用户看，用他说话的语言写，一句话讲清要做什么。'

const flat = (c) => typeof c === 'string' ? c : Array.isArray(c) ? c.map((x) => x.type === 'text' ? x.text : x.type === 'image' ? '（图片）' : '').join('\n') : ''

/** Claude Code 自己的笔记，不是你的文件，不算改动 */
const note = (p, home) => { const r = relative(join(home, 'projects'), p ?? '').split(sep); return r[0] !== '..' && r[1] === 'memory' }
/** 命令开头常带一句“先进到这个文件夹”，本来就在，过程里不显示。审批卡上仍是原样。 */
const trim = (s, cwd) => { for (const q of ['"', "'", '']) { const a = `cd ${q}${cwd}${q} && `; if (s.startsWith(a)) return s.slice(a.length) } return s }

/** 外接工具的名字：服务和工具，中间两道下划线 */
const MCP = /^mcp__(.+?)__(.+)$/
/** 一次工具调用 → 一行人能看懂的话 */
export function toStep(name, i, cwd, home = '') {
  const abs = i.file_path ?? i.notebook_path ?? i.path, p = abs ? relative(cwd, resolve(cwd, abs)) || '.' : '', show = p.startsWith('..') ? abs : p
  switch (name) {
    case 'Bash': return { kind: 'run', x: i.command ?? '', note: i.description }
    case 'Read': return { kind: 'read', x: show }
    case 'Write': case 'Edit': case 'MultiEdit': case 'NotebookEdit': return home && note(abs, home) ? { kind: 'note', x: p.split(sep).at(-1) } : { kind: 'edit', x: show }
    case 'Grep': case 'Glob': return { kind: 'find', x: i.pattern ?? show }
    case 'WebFetch': return { kind: 'web', x: i.url ?? '' }
    case 'WebSearch': return { kind: 'web', x: i.query ?? '' }
    case 'Task': case 'Agent': return { kind: 'help', x: i.description ?? '' }
    case 'Skill': return { kind: 'skill', x: (i.skill ?? i.command ?? '').replace(/^moyyi:/, '') }
    case 'AskUserQuestion': return { kind: 'ask', x: i.questions?.[0]?.question ?? '' }
    case 'TodoWrite': case 'ToolSearch': return { kind: 'quiet', x: '' }
    default: { if (name.startsWith('mcp__moyyi__')) return { kind: 'app', x: name.slice(12) }; const m = MCP.exec(name); return m ? { kind: 'link', n: m[1], x: m[2], a: i } : { kind: 'other', x: name } }
  }
}

function toAsk(r, cwd) {
  if (r.tool_name === 'AskUserQuestion') { const qs = (r.input?.questions ?? []).map((q) => ({ q: q.question, ...(q.multiSelect && { many: 1 }), l: (q.options ?? []).map((o) => ({ t: o.label, x: o.description, ...(o.preview && { v: cap(String(o.preview), 2000) }) })) })); return { t: qs[0]?.q ?? '', qs } }
  const s = toStep(r.tool_name, r.input ?? {}, cwd); if (s.kind === 'link') return { link: s } // 怎么写、要不要问，由 Moyyi 定
  const t = s.kind === 'run' ? cmdTitle(s.x) : s.kind === 'edit' ? r.decision_reason_type === 'workingDir' ? '请求修改工作区外的文件' : '请求修改文件' : s.kind === 'read' || s.kind === 'find' ? '请求读取工作区外的文件' : s.kind === 'web' ? '请求访问网页' : `请求使用 ${s.x}`
  // 只有它自己拿不准才来问的，才能选“不再问”；你在 Claude Code 里写过规矩的、碰到外面的，都照样问
  const may = s.kind === 'run' && !r.blocked_path && !r.input.dangerouslyDisableSandbox && /^(other|subcommandResults)$/.test(r.decision_reason_type ?? '') ? kin(s.x, cwd, cwd) : undefined
  return { t, note: s.note, code: s.kind === 'other' ? cap(JSON.stringify(r.input, null, 1), 2000) : s.x, may, risk: s.kind === 'run' ? risk(s.x) : undefined }
}

/** 上下文用在哪几处。没写归类的旧版本只有总数 */
const PART = { messages: 'talk', mcp_tools: 'link', mcp_instructions: 'link', memory_files: 'doc', skills: 'skill' }
function toUse(u) {
  if (!(u?.rawMaxTokens > 0) || !(u.totalTokens >= 0)) return; const l = (u.categories ?? []).filter((c) => c.kind === 'used' && c.tokens > 0), n = {}
  for (const c of l) { const k = PART[c.id] ?? 'sys'; n[k] = (n[k] ?? 0) + c.tokens }
  return { n: u.totalTokens, max: u.rawMaxTokens, at: u.isAutoCompactEnabled === false ? 0 : u.autoCompactThreshold, ...(l.length && { l: ['talk', 'sys', 'link', 'doc', 'skill'].filter((k) => n[k]).map((k) => [k, n[k]]) }) }
}

/** 改文件的结果 → 一段段加减行 */
function toFile(r, cwd) {
  if (!r?.filePath || !(r.structuredPatch || r.type === 'create')) return
  const h = r.structuredPatch?.length ? r.structuredPatch.flatMap((x, i) => [...(i ? [['@', '']] : []), ...x.lines.filter((l) => l[0] !== '\\').map((l) => [l[0], l.slice(1)])]) : (r.content ?? '').replace(/\n$/, '').split('\n').map((l) => ['+', l])
  const p = relative(cwd, r.filePath), n = (c) => h.filter((l) => l[0] === c).length
  return { p: p.startsWith('..') ? r.filePath : p, ...(r.type === 'create' && { made: 1 }), add: n('+'), del: n('-'), h: h.length > 600 ? [...h.slice(0, 600), ['@', `其余 ${h.length - 600} 行未显示`]] : h }
}

function toError(s, resetsAt) {
  if (/not logged in|\/login|authentication|oauth|invalid api key/i.test(s)) return { kind: 'login', x: 'Claude Code 未登录' }
  if (/(usage|session|weekly|rate|5-hour|opus|sonnet)[ -]?limit|hit your .*limit|limit reached|\(429\)/i.test(s)) return { kind: 'limit', x: 'Claude Code 会员额度已用完', at: resetsAt, more: s }
  if (/no conversation found/i.test(s)) return { kind: 'lost', x: '找不到之前的对话' }
  return { kind: 'other', x: 'Claude Code 未能完成', more: cap(s.trim(), 1200) }
}

/**
 * 让 Claude Code 干一轮活。直接用你电脑上的 claude 程序，一行一条 JSON 来回说。
 * heard 是你自己说的那句，用来看你说的是哪种语言。ready 好了才把话送过去，程序先启动着，不耽误时间。
 * before 是动手前先问一声的函数，返回一句话就不做这一步；没有插件要听就不传。
 * desk 是 Moyyi 和插件给它用的工具在哪个套接字上，没有就不传。memo 是这个项目记下的约定，跟着说明一起带上。要不要问你由 Moyyi 管，它自己不用再问。
 * links 是 Moyyi 连接的服务，share 是放着另一家的技能的文件夹。skill 是点名要用的技能。pack 是只压缩这段对话，不说话。
 * on 里的函数收到过程：sid、model、block、text、step、result、ask、unask、end。ctx 是用了多少上下文，做完以后还会再来一次；pack 是在压缩，给了数就是压缩好了。
 */
export function runClaude({ bin, cwd, env, text, pics, heard = text, resume, perm, model, effort, mute = [], ready, before, desk, links = [], share, memo = '', skill, pack }, on) {
  // 停用的、Moyyi 已经连接了同一个的，这一轮就不带
  const base = (PERMS[perm] ?? PERMS.work).map((x) => x === OFF.join(',') ? [...OFF, ...mute.map((n) => `mcp__${n.replace(/[^\w-]/g, '_')}`)].join(',') : x)
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--permission-prompt-tool', 'stdio', '--append-system-prompt', TELL + memo, ...base, '--settings', JSON.stringify(settings(perm, heard, mute)), ...(desk || links.length ? ['--mcp-config', JSON.stringify({ mcpServers: { ...(desk && { moyyi: { type: 'stdio', ...NC(desk), alwaysLoad: true } }), ...Object.fromEntries(links.map((l) => [l.name, { type: 'stdio', command: l.command, args: l.args }])) } })] : []), ...(desk ? ['--allowedTools', 'mcp__moyyi'] : []), ...(share ? ['--plugin-dir', share] : []), ...(model ? ['--model', model] : []), ...(effort ? ['--effort', effort] : []), ...(resume ? ['--resume', resume] : [])]
  const p = spawn(bin, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], detached: true })
  const home = env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')
  // 自动审查：yes 是你点过头、可以再来一次的，no 是你拒绝过的，acts 是它跑的命令，过了审查的记下来给你看
  // 连接器：只读的不问，会改东西的每次都先问，自动审查也一样
  const mine = (name) => { const m = MCP.exec(name), l = m && links.find((x) => x.name === m[1]); return l && { free: !l.ask && l.reads(m[2]) } }
  const auto = perm === 'auto', watch = perm !== 'view' && perm !== 'free', yes = new Set(), no1 = new Set(), acts = new Map(), same = (i) => i.tool_name + JSON.stringify(i.tool_input ?? {}); let plain = false
  let err = '', error, over = false, stopped = false, streamed = false, waiting = 0, idle, resetsAt, gone = false, peeked = Date.now(); const asks = new Map()
  const send = (o) => { if (!over) p.stdin.write(JSON.stringify(o) + '\n') }
  const kill = (sig) => { try { process.kill(-p.pid, sig) } catch {} }
  const bye = () => { if (gone) return; gone = true; p.stdin.end(); setTimeout(kill, 6000, 'SIGTERM').unref(); setTimeout(kill, 9000, 'SIGKILL').unref() }
  // 问它用了多少上下文，不花额度。做完了先告诉你，再等它答完才关；旧版本答不上来，等一会儿也就关了
  const peek = () => { peeked = Date.now(); send({ type: 'control_request', request_id: 'ctx', request: { subtype: 'get_context_usage', detail: 'summary' } }) }
  const end = () => { if (over) return; const more = sent && !error && on.ctx; if (more) peek(); over = true; clearTimeout(idle); on.end(stopped ? undefined : error); if (more) setTimeout(bye, 3000).unref(); else bye() }
  // 发布和密钥文件每次都要问，所以能动手的权限都先让它来说一声。它先答应会来问，再把话送过去；答应不了就停下
  let hooked; const hook = (before || watch) && new Promise((ok) => { hooked = ok; setTimeout(ok, 20000, false).unref() }).then((yes) => { if (!yes && !over) { error = before ? { kind: 'other', x: '插件与当前版本的 Claude Code 不兼容', more: '请停用插件，或在设置中更换版本。' } : { kind: 'other', x: auto ? '当前版本的 Claude Code 不支持自动审查' : '当前版本的 Claude Code 无法在操作前确认', more: '请更新 Claude Code，或更换权限。' }; end(); kill('SIGTERM') } })
  let line = Promise.all([ready, hook]), sent = false
  const say = (t, pics = []) => { waiting++; clearTimeout(idle); const content = [...pics.map((p) => ({ type: 'image', source: { type: 'base64', media_type: p.type, data: p.data } })), ...(t ? [{ type: 'text', text: t }] : [])]; line = line.then(() => { if (stopped || over) return; sent = true; send({ type: 'user', message: { role: 'user', content }, parent_tool_use_id: null, session_id: '' }) }) }

  function got(m) {
    if (m.type === 'control_response' && m.response?.request_id === 'ctx') { const u = m.response.subtype === 'success' && toUse(m.response.response); if (u) on.ctx?.(u); return over ? bye() : undefined }
    if (over) return
    if (m.type === 'control_request' && m.request?.subtype === 'can_use_tool') {
      const r = m.request, a = toAsk(r, cwd); acts.delete(r.tool_use_id); asks.set(m.request_id, r); if (a.link) return mine(r.tool_name)?.free ? api.answer(m.request_id, true) : on.ask(m.request_id, r.tool_use_id, a)
      const t = r.input ?? {}, f = t.file_path ?? t.notebook_path; if (watch && GATED.test(r.tool_name)) a.why = keyed(r.tool_name === 'Bash' ? { command: t.command } : { files: f ? [f] : [] })
      if (auto && !a.qs && !plain) { a.why = (r.tool_name === 'Bash' && must(t.command)) || a.why || (r.decision_reason_type === 'classifier' ? refusal(r.decision_reason) : undefined); delete a.may }
      return on.ask(m.request_id, r.tool_use_id, a)
    }
    if (m.type === 'control_request' && m.request?.subtype === 'hook_callback') {
      const i = m.request.input ?? {}, t = i.tool_input ?? {}, run = i.tool_name === 'Bash', f = t.file_path ?? t.notebook_path, key = same(i)
      const reply = (permissionDecision, permissionDecisionReason) => send({ type: 'control_response', response: { subtype: 'success', request_id: m.request_id, response: permissionDecision ? { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision, permissionDecisionReason } } : {} } })
      if (m.request.callback_id === 'denied') {
        acts.delete(i.tool_use_id); if (stopped) return reply(); if (no1.has(key)) return reply()
        asks.set(m.request_id, { back: key }); return on.ask(m.request_id, i.tool_use_id, { ...toAsk({ tool_name: i.tool_name, input: t }, cwd), may: undefined, why: refusal(i.reason) })
      }
      const then = (no) => {
        const vets = auto && !plain; if (no) return reply('deny', no); if (!watch) return reply()
        if (vets) { if (yes.delete(key)) return reply('allow', '用户已允许'); if (no1.has(key)) return reply('deny', NO) }
        const own = mine(i.tool_name); if (own) return own.free ? reply('allow', '只读取') : reply('ask', '用户要求每次都问')
        if (run ? justReads(t.command, cwd, cwd) : !GATED.test(i.tool_name)) return reply()
        if (run ? must(t.command) : keyed({ files: f ? [f] : [] })) return reply('ask', '用户要求每次都问'); if (vets && run && i.tool_use_id) acts.set(i.tool_use_id, 1); reply()
      }
      if (!before || !GATED.test(i.tool_name)) return then()
      before({ kind: run ? 'run' : 'edit', files: run || !f ? [] : [resolve(cwd, f)], command: run ? t.command : undefined }, i.tool_use_id).then(then); return
    }
    if (m.type === 'control_response' && m.response?.request_id === 'hooks') return hooked(m.response.subtype === 'success')
    if (m.type === 'control_cancel_request') { asks.delete(m.request_id); return on.unask(m.request_id) }
    if (m.type === 'rate_limit_event') { const i = m.rate_limit_info; resetsAt = i?.resetsAt ?? resetsAt; const w = i?.unifiedWindows; if (w) on.quota?.([['five_hour', 300], ['seven_day', 10080]].filter(([k]) => w[k]).map(([k, m]) => ({ m, p: 100 - w[k].utilization * 100, at: w[k].resetsAt }))); if (i?.isUsingOverage || i?.overageInUse) { error = { kind: 'limit', x: 'Claude Code 会员额度已用完', at: resetsAt, paid: 1 }; end(); kill('SIGTERM') } return }
    if (m.parent_tool_use_id) return
    if (m.type === 'system') {
      if (m.subtype === 'init') { clearTimeout(idle); on.sid(m.session_id); on.model(m.model)
        // 这个模型或账号用不了自动审查时，它会自己退成什么都问；改成工作区内修改，和你说一声
        if (auto && !plain && m.permissionMode !== 'auto') { plain = true; send({ type: 'control_request', request_id: 'plain', request: { subtype: 'set_permission_mode', mode: 'acceptEdits' } }); on.tip?.('当前模型或账号不支持自动审查，本轮按“工作区内修改”运行。') }
      }
      if (m.subtype === 'status' && m.status === 'compacting') on.pack?.()
      if (m.subtype === 'status' && m.compact_result && m.compact_result !== 'success') on.pack?.(null)
      if (m.subtype === 'compact_boundary') { const x = m.compact_metadata ?? {}; on.pack?.({ a: x.pre_tokens, b: x.post_tokens }) }
      // 没登录时它会闷头重试好几分钟，不如马上告诉你
      if (m.subtype === 'api_retry' && /auth/.test(m.error ?? '')) { error = toError('not logged in'); end(); kill('SIGTERM') }
    } else if (m.type === 'stream_event') {
      const e = m.event; clearTimeout(idle)
      if (e.type === 'content_block_start' && e.content_block.type === 'text') { streamed = true; on.block() }
      if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') on.text(e.delta.text)
    } else if (m.type === 'assistant') {
      if (m.message.model === '<synthetic>' || m.error) return
      for (const b of m.message.content) { if (b.type === 'tool_use') { const s = toStep(b.name, b.input ?? {}, cwd, home); if (s.kind === 'run') s.x = trim(s.x, cwd); on.step(b.id, s); streamed = false } else if (b.type === 'text' && !streamed) { on.block(); on.text(b.text) } }
    } else if (m.type === 'user' && Array.isArray(m.message?.content)) {
      for (const b of m.message.content) if (b.type === 'tool_result') { if (acts.delete(b.tool_use_id)) on.vet?.(b.tool_use_id, ''); on.result(b.tool_use_id, { out: cap(flat(b.content).replace(/<\/?tool_use_error>/g, ''), 4000), bad: !!b.is_error, files: b.is_error || note(m.tool_use_result?.filePath, home) ? [] : [toFile(m.tool_use_result, cwd)].filter(Boolean) }) }
      if (on.ctx && Date.now() - peeked > 15000) peek()
    } else if (m.type === 'result') {
      // 有没审成的步骤时它也报错；那几步已经问过你了，不算没做完
      const told = auto && m.subtype === 'success' && m.errors?.length && m.errors.every((x) => x.includes('[auto_mode_unchecked]'))
      error = !told && (m.is_error || m.subtype !== 'success') ? toError(m.result || m.errors?.join('\n') || err || '', resetsAt) : undefined
      // 中途又补了话时，它可能并进这一轮，也可能另起一轮；稍等一下看有没有下文
      if (--waiting > 0 && !error && !stopped) { waiting = 1; idle = setTimeout(end, 2500) } else end()
    }
  }
  lines(p.stdout, got)
  p.stderr.on('data', (d) => { err = (err + d).slice(-4000) }); p.stdin.on('error', () => {})
  p.on('error', (e) => { error = { kind: 'other', x: '无法启动 Claude Code', more: e.message }; end() })
  p.on('exit', (c) => { if (!over) { error ??= toError(err || `程序意外退出（${c}）`); end() } })
  if (hook) send({ type: 'control_request', request_id: 'hooks', request: { subtype: 'initialize', hooks: { PreToolUse: [{ ...(!auto && { matcher: HOOK }), hookCallbackIds: ['before'], timeout: 86400 }], ...(auto && { PermissionDenied: [{ hookCallbackIds: ['denied'], timeout: 86400 }] }) } } })
  say(pack ? '/compact' : skill ? `/${skill.n} ${text}`.trim() : text, pack ? [] : pics)

  const api = {
    hears: true,
    say: (t, pics) => { if (over || stopped) return false; say(t, pics); return true },
    answer: (id, ok, why, picks) => {
      const r = asks.get(id); if (!r) return; asks.delete(id)
      // 自动审查已经替你拦下了，这时点头，要让它原样再来一次
      if (r.back) {
        (ok ? yes : no1).add(r.back); say(ok ? '用户已允许刚才被拦下的那一步。请原样再运行一次，不要改动。' : why ? `用户看过刚才那一步，没有同意。他说：${why}` : NO)
        return send({ type: 'control_response', response: { subtype: 'success', request_id: id, response: ok ? { hookSpecificOutput: { hookEventName: 'PermissionDenied', retry: true } } : {} } })
      }
      const Q = r.tool_name === 'AskUserQuestion' && r.input.questions, a = Q && ok && chosen(Q, picks)
      send({ type: 'control_response', response: { subtype: 'success', request_id: id, response: ok ? { behavior: 'allow', updatedInput: a ? { ...r.input, answers: Object.fromEntries(Q.map((q, i) => [q.question, a[i].join(', ')])) } : r.input } : { behavior: 'deny', message: Q ? `用户没有点选，${why ? `直接说了：${why}` : '由你决定。'}` : why ? `用户看过这一步，没有同意。他说：${why}` : NO } } })
    },
    stop: () => { if (over || stopped) return; stopped = true; if (!sent) { end(); return kill('SIGTERM') } send({ type: 'control_request', request_id: 'stop', request: { subtype: 'interrupt' } }); setTimeout(() => { if (!over) { end(); kill('SIGTERM') } }, 2500) },
    kill: () => { over = true; kill('SIGTERM') },
  }
  return api
}

/** 能选哪些模型、每个能调几档强度。只问程序自己，不说话，不花额度；你自己设的钩子和外接工具都不带 */
export const modelsClaude = (bin, env) => talk(bin, ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--strict-mcp-config', '--settings', '{"disableAllHooks":true}'], env, (p, ok) => {
  lines(p.stdout, (m) => { if (m.type === 'control_response') ok((m.response?.response?.models ?? []).map((x) => ({ v: x.value === 'default' ? '' : x.value, id: x.resolvedModel, t: x.displayName, e: x.supportsEffort ? x.supportedEffortLevels ?? [] : [] }))) })
  p.stdin.write(JSON.stringify({ type: 'control_request', request_id: 'models', request: { subtype: 'initialize' } }) + '\n')
})

/** 装没装、哪个版本、登没登录 */
export async function lookClaude(bin, env) {
  if (!bin) return { found: false }
  const [v, a] = await Promise.all([ask(bin, ['--version'], env), ask(bin, ['auth', 'status'], env)]); let s = {}; try { s = JSON.parse(a) } catch {}
  return { found: true, version: version(v), login: s.loggedIn, how: s.authMethod }
}
