import { spawn } from 'node:child_process'
import { homedir } from 'node:os'
import { join, relative, resolve, sep } from 'node:path'
import { NC } from './desk.js'
import { risk } from './risk.js'
import { kin } from './safe.js'
import { cmdTitle, NO, NOTE } from './say.js'
import { ask, cap, lines, version } from './util.js'

// 删东西一定先问。Claude Code 自己的“自动接受修改”会直接放行工作区里的 rm，所以要单独加。
const ASK = ['rm *', 'rmdir *', 'unlink *', 'trash *', 'git rm *', 'git clean *', 'find * -delete*'].map((c) => `Bash(${c})`)
// 这些要么得在终端里才能用，要么要等很久以后才触发，这里用不上
const OFF = ['AskUserQuestion', 'EnterPlanMode', 'ExitPlanMode', 'EnterWorktree', 'ExitWorktree', 'CronCreate', 'CronDelete', 'CronList', 'ScheduleWakeup', 'Monitor']

export const PERMS = {
  view: ['--permission-mode', 'default', '--tools', 'Read,Grep,Glob,WebFetch,WebSearch', '--strict-mcp-config'],
  work: ['--permission-mode', 'acceptEdits', '--disallowedTools', OFF.join(',')],
  free: ['--permission-mode', 'bypassPermissions', '--allow-dangerously-skip-permissions', '--disallowedTools', OFF.join(',')],
}
/** 你说华文就让它用华文答，这是 Claude Code 自己的设置，比在话里提醒管用 */
const HOOK = 'Bash|Edit|Write|MultiEdit|NotebookEdit' // 动手前先经过插件的
const settings = (perm, text) => ({ ...(/\p{Script=Han}/u.test(text) ? { language: '简体中文' } : {}), ...(perm === 'view' || perm === 'free' ? {} : { permissions: { ask: ASK } }) })
const TELL = NOTE + '跑命令时附的说明（description）会给用户看，用他说话的语言写，一句话讲清要做什么。'

const flat = (c) => typeof c === 'string' ? c : Array.isArray(c) ? c.map((x) => x.type === 'text' ? x.text : x.type === 'image' ? '（图片）' : '').join('\n') : ''

/** Claude Code 自己的笔记，不是你的文件，不算改动 */
const note = (p, home) => { const r = relative(join(home, 'projects'), p ?? '').split(sep); return r[0] !== '..' && r[1] === 'memory' }
/** 命令开头常带一句“先进到这个文件夹”，本来就在，过程里不显示。审批卡上仍是原样。 */
const trim = (s, cwd) => { for (const q of ['"', "'", '']) { const a = `cd ${q}${cwd}${q} && `; if (s.startsWith(a)) return s.slice(a.length) } return s }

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
    case 'TodoWrite': case 'ToolSearch': return { kind: 'quiet', x: '' }
    default: if (name.startsWith('mcp__moyyi__')) return { kind: 'app', x: name.slice(12) }; return { kind: 'other', x: name.replace(/^mcp__/, '').replace(/__/g, ' ') }
  }
}

function toAsk(r, cwd) {
  const s = toStep(r.tool_name, r.input ?? {}, cwd)
  const t = s.kind === 'run' ? cmdTitle(s.x) : s.kind === 'edit' ? r.decision_reason_type === 'workingDir' ? '请求修改工作区外的文件' : '请求修改文件' : s.kind === 'read' || s.kind === 'find' ? '请求读取工作区外的文件' : s.kind === 'web' ? '请求访问网页' : `请求使用 ${s.x}`
  // 只有它自己拿不准才来问的，才能选“不再问”；你在 Claude Code 里写过规矩的、碰到外面的，都照样问
  const may = s.kind === 'run' && !r.blocked_path && !r.input.dangerouslyDisableSandbox && /^(other|subcommandResults)$/.test(r.decision_reason_type ?? '') ? kin(s.x, cwd, cwd) : undefined
  return { t, note: s.note, code: s.kind === 'other' ? cap(JSON.stringify(r.input, null, 1), 2000) : s.x, may, risk: s.kind === 'run' ? risk(s.x) : undefined }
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
 * desk 是插件给它用的工具在哪个套接字上，没有就不传。要不要问你由 moyyi 管，它自己不用再问。
 * on 里的函数收到过程：sid、model、block、text、step、result、ask、unask、end。
 */
export function runClaude({ bin, cwd, env, text, pics, heard = text, resume, perm, model, ready, before, desk }, on) {
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--permission-prompt-tool', 'stdio', '--append-system-prompt', TELL, ...PERMS[perm] ?? PERMS.work, '--settings', JSON.stringify(settings(perm, heard)), ...(desk ? ['--mcp-config', JSON.stringify({ mcpServers: { moyyi: { type: 'stdio', ...NC(desk), alwaysLoad: true } } }), '--allowedTools', 'mcp__moyyi'] : []), ...(model ? ['--model', model] : []), ...(resume ? ['--resume', resume] : [])]
  const p = spawn(bin, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], detached: true })
  const home = env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')
  let err = '', error, over = false, stopped = false, streamed = false, waiting = 0, idle, resetsAt; const asks = new Map()
  const send = (o) => { if (!over) p.stdin.write(JSON.stringify(o) + '\n') }
  const kill = (sig) => { try { process.kill(-p.pid, sig) } catch {} }
  const end = () => { if (over) return; over = true; clearTimeout(idle); on.end(stopped ? undefined : error); p.stdin.end(); setTimeout(kill, 6000, 'SIGTERM').unref(); setTimeout(kill, 9000, 'SIGKILL').unref() }
  // 它先答应会来问，再把话送过去；答应不了就停下，不让插件白开着
  let hooked; const hook = before && new Promise((ok) => { hooked = ok; setTimeout(ok, 20000, false).unref() }).then((yes) => { if (!yes && !over) { error = { kind: 'other', x: '插件与当前版本的 Claude Code 不兼容', more: '请停用插件，或在设置中更换版本。' }; end(); kill('SIGTERM') } })
  let line = Promise.all([ready, hook]), sent = false
  const say = (t, pics = []) => { waiting++; clearTimeout(idle); const content = [...pics.map((p) => ({ type: 'image', source: { type: 'base64', media_type: p.type, data: p.data } })), ...(t ? [{ type: 'text', text: t }] : [])]; line = line.then(() => { if (stopped || over) return; sent = true; send({ type: 'user', message: { role: 'user', content }, parent_tool_use_id: null, session_id: '' }) }) }

  function got(m) {
    if (over) return
    if (m.type === 'control_request' && m.request?.subtype === 'can_use_tool') { asks.set(m.request_id, m.request); return on.ask(m.request_id, m.request.tool_use_id, toAsk(m.request, cwd)) }
    if (m.type === 'control_request' && m.request?.subtype === 'hook_callback') {
      const i = m.request.input ?? {}, t = i.tool_input ?? {}, run = i.tool_name === 'Bash', f = t.file_path ?? t.notebook_path
      before({ kind: run ? 'run' : 'edit', files: run || !f ? [] : [resolve(cwd, f)], command: run ? t.command : undefined }, i.tool_use_id).then((no) => send({ type: 'control_response', response: { subtype: 'success', request_id: m.request_id, response: no ? { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: no } } : {} } })); return
    }
    if (m.type === 'control_response' && m.response?.request_id === 'hooks') return hooked(m.response.subtype === 'success')
    if (m.type === 'control_cancel_request') { asks.delete(m.request_id); return on.unask(m.request_id) }
    if (m.type === 'rate_limit_event') { const i = m.rate_limit_info; resetsAt = i?.resetsAt ?? resetsAt; const w = i?.unifiedWindows; if (w) on.quota?.([['five_hour', 300], ['seven_day', 10080]].filter(([k]) => w[k]).map(([k, m]) => ({ m, p: 100 - w[k].utilization * 100, at: w[k].resetsAt }))); if (i?.isUsingOverage || i?.overageInUse) { error = { kind: 'limit', x: 'Claude Code 会员额度已用完', at: resetsAt, paid: 1 }; end(); kill('SIGTERM') } return }
    if (m.parent_tool_use_id) return
    if (m.type === 'system') {
      if (m.subtype === 'init') { clearTimeout(idle); on.sid(m.session_id); on.model(m.model) }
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
      for (const b of m.message.content) if (b.type === 'tool_result') on.result(b.tool_use_id, { out: cap(flat(b.content).replace(/<\/?tool_use_error>/g, ''), 4000), bad: !!b.is_error, files: b.is_error || note(m.tool_use_result?.filePath, home) ? [] : [toFile(m.tool_use_result, cwd)].filter(Boolean) })
    } else if (m.type === 'result') {
      error = m.is_error || m.subtype !== 'success' ? toError(m.result || m.errors?.join('\n') || err || '', resetsAt) : undefined
      // 中途又补了话时，它可能并进这一轮，也可能另起一轮；稍等一下看有没有下文
      if (--waiting > 0 && !error && !stopped) { waiting = 1; idle = setTimeout(end, 2500) } else end()
    }
  }
  lines(p.stdout, got)
  p.stderr.on('data', (d) => { err = (err + d).slice(-4000) }); p.stdin.on('error', () => {})
  p.on('error', (e) => { error = { kind: 'other', x: '无法启动 Claude Code', more: e.message }; end() })
  p.on('exit', (c) => { if (!over) { error ??= toError(err || `程序意外退出（${c}）`); end() } })
  if (before) send({ type: 'control_request', request_id: 'hooks', request: { subtype: 'initialize', hooks: { PreToolUse: [{ matcher: HOOK, hookCallbackIds: ['before'], timeout: 86400 }] } } })
  say(text, pics)

  return {
    hears: true,
    say: (t, pics) => { if (over || stopped) return false; say(t, pics); return true },
    answer: (id, ok, why) => { const r = asks.get(id); if (!r) return; asks.delete(id); send({ type: 'control_response', response: { subtype: 'success', request_id: id, response: ok ? { behavior: 'allow', updatedInput: r.input } : { behavior: 'deny', message: why ? `用户看过这一步，没有同意。他说：${why}` : NO } } }) },
    stop: () => { if (over || stopped) return; stopped = true; if (!sent) { end(); return kill('SIGTERM') } send({ type: 'control_request', request_id: 'stop', request: { subtype: 'interrupt' } }); setTimeout(() => { if (!over) { end(); kill('SIGTERM') } }, 2500) },
    kill: () => { over = true; kill('SIGTERM') },
  }
}

/** 装没装、哪个版本、登没登录 */
export async function lookClaude(bin, env) {
  if (!bin) return { found: false }
  const [v, a] = await Promise.all([ask(bin, ['--version'], env), ask(bin, ['auth', 'status'], env)]); let s = {}; try { s = JSON.parse(a) } catch {}
  return { found: true, version: version(v), login: s.loggedIn, how: s.authMethod }
}
