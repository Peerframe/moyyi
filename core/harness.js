import { spawn } from 'node:child_process'
import { relative, resolve } from 'node:path'
import { NC } from './desk.js'
import { keyed, risk } from './risk.js'
import { inside, justReads, kin } from './safe.js'
import { cmdTitle, NOTE } from './say.js'
import { ask, cap, lines, version } from './util.js'

const near = (p, cwd) => { const r = relative(cwd, resolve(cwd, p ?? '')) || '.'; return r.startsWith('..') ? p : r }

/** 一次工具调用 → 一行人能看懂的话 */
export function toStep(name, a, cwd) {
  switch (name) {
    case 'shell': return { kind: 'run', x: String(a.command ?? '') }
    case 'read': case 'read_document': case 'list': return { kind: 'read', x: near(a.path, cwd) }
    case 'search': return { kind: 'find', x: String(a.query ?? '') }
    case 'create': case 'edit': return { kind: 'edit', x: near(a.path, cwd) }
    case 'undo': return { kind: 'edit', x: '恢复上一次的改动' }
    case 'web_fetch': return { kind: 'web', x: String(a.url ?? '') }
    case 'web_search': return { kind: 'web', x: String(a.query ?? '') }
    case 'agent': return { kind: 'help', x: String(a.description ?? a.task ?? '') }
    case 'todo_write': case 'read_tool_output': case 'shell_output': case 'shell_stop': return { kind: 'quiet', x: '' }
    case 'mcp__moyyi__connector_use': return { kind: 'link', n: `moyyi_${a.service}`, x: String(a.tool ?? ''), a: a.arguments, app: 'connector_use' }
    case 'mcp__moyyi__connector_tools': return { kind: 'quiet', x: '' }
    default: return name.startsWith('mcp__moyyi__') ? { kind: 'app', x: name.slice(12) } : { kind: 'other', x: name.replace(/^mcp__/, '').replace(/__/g, ' ') }
  }
}

/** 改文件的参数 → 一段段加减行。收尾时会换成前后真正比出来的 */
function toFile(name, a, cwd) {
  if (typeof a.path !== 'string') return; const row = (c, t) => String(t ?? '').replace(/\n$/, '').split('\n').map((l) => [c, l]), h = name === 'create' ? row('+', a.text) : [...row('-', a.oldText), ...row('+', a.newText)]
  return { p: near(a.path, cwd), ...(name === 'create' && { made: 1 }), add: h.filter((l) => l[0] === '+').length, del: h.filter((l) => l[0] === '-').length, h: h.length > 600 ? [...h.slice(0, 600), ['@', `其余 ${h.length - 600} 行未显示`]] : h }
}

/** n 是对着你说的名字：用的是哪个服务就说哪个。bad 是在设置里要标出来的 */
export function harnessError(m, max, n = 'Harness') {
  const x = { setup: '尚未设置模型', auth: '的密钥无效', balance: '的账户余额不足', busy: '的模型服务繁忙' }[m.code], bad = { auth: 'key', balance: 'pay', network: 'net' }[m.code]
  if (m.code === 'network') return { kind: 'other', x: `无法连接 ${n}`, more: '请检查网络后重试。', bad }
  if (m.code === 'model') return { kind: 'other', x: `${n} 没有提供这个模型`, more: '请在输入框的菜单中选择其他模型。' }
  if (m.code === 'context') return { kind: 'other', x: '对话超出了这个模型的上下文上限', more: '请压缩后重试，或选择上限更高的模型。' }
  if (m.code === 'nothing') return { kind: 'other', x: '没有可压缩的内容' }
  if (m.code === 'lost') return { kind: 'lost', x: '找不到之前的对话' }
  if (m.code === 'unsettled') return { kind: 'other', x: '上一次操作的结果尚未核实', more: '写入已暂停。请先在仅可查看模式下核对文件和进程。' }
  if (m.code === 'limit' && m.detail === 'model_output_tokens') return { kind: 'other', x: `${n} 已达到输出长度上限` }
  if (m.code === 'limit' && m.detail === 'time') return { kind: 'other', x: `${n} 运行超时` }
  if (m.code === 'limit' && m.detail && m.detail !== 'model_requests') return { kind: 'other', x: `${n} 已达到运行限制`, more: m.detail }
  if (m.code === 'limit') return { kind: 'other', x: `${n} 已达到本轮上限（${max} 次请求）`, more: '发送消息即可继续，会产生新的费用。' }
  return { kind: 'other', x: `${n} ${x ?? '未能完成'}`, ...(bad && { bad }), more: m.code === 'setup' ? '请按 moyyi-harness 的说明设置模型和密钥。' : x ? undefined : m.detail && cap(m.detail, 1200) }
}

/**
 * 让 Moyyi 自己的内核干一轮活。用法和 runClaude 一样，里面走的是 moyyi-harness serve：一行一条 JSON 来回说。
 * 它按量计费，limit 是一轮最多请求几次。service 取回你在设置里加的服务，连同密钥只交给这一轮；没给就用它自己设置文件里的。pack 是只压缩，不说话。
 * 每次改文件、跑命令都会先问这里：该放行的替你放行，别的问你。
 */
export function runHarness({ bin, cwd, env, text, pics = [], resume, perm, ready, before, desk, memo = '', remaining, limit, service, name, pack }, on) {
  const p = spawn(bin, ['serve'], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], detached: true })
  let err = '', error, over = false, stopped = false, sent = false, said = 0, n = 0, max = 0, closed = false, confirmed = false; const timers = [], pending = []; const ids = new Map(), calls = new Map(), asks = new Set()
  const post = (o) => { if (!over) p.stdin.write(JSON.stringify(o) + '\n') }, kill = (sig) => { try { process.kill(-p.pid, sig) } catch {} }
  const later = (ms, sig) => timers.push(setTimeout(() => { if (!closed) kill(sig) }, ms).unref())
  // 等待桥接程序清理后台命令并关闭输出，再让窗口做最终快照。
  const end = () => { if (over) return; over = true; p.stdin.end(); later(4000, 'SIGTERM'); later(8000, 'SIGKILL') }
  const id = (k) => { if (!ids.has(k)) ids.set(k, `h${++n}`); return ids.get(k) }
  const blind = (t, l = []) => l.length ? `${t}\n\n（用户还附了 ${l.length} 张图片，你看不到图片。需要时直接告诉他。）` : t
  let declined = false
  // 只有点了拒绝才收尾。插件拦截和用新消息替换审批仍按原流程处理。
  const answer = (k, ok, why) => {
    if (!asks.delete(k)) return
    const finish = !ok && why === undefined
    if (finish) declined = true
    post({ type: 'answer', id: k, allow: ok, ...(finish && { finish }) })
  }

  /** 这一步要不要问你。返回 undefined 是替你放行了，不然就是卡片上的字 */
  function toAsk(m) {
    const d = m.detail; if (perm === 'free' || m.tool === 'shell_stop') return
    if (m.tool === 'shell') { const x = String(d.command ?? ''), at = resolve(cwd, String(d.cwd ?? '.')); return justReads(x, at, cwd) ? undefined : { t: cmdTitle(x), why: keyed({ command: x }), code: x, risk: risk(x), may: kin(x, at, cwd) } }
    if (typeof d.path === 'string') { const f = resolve(cwd, d.path), out = !inside(f, cwd), gone = d.after === null, why = keyed({ files: [f] }); return out || gone || why || /^\.(git|codex|agents|claude)(\/|$)/i.test(relative(cwd, f)) ? { t: out ? '请求修改工作区外的文件' : gone ? '请求删除文件' : '请求修改文件', why, code: `${gone ? '删除' : '修改'} ${near(d.path, cwd)}` } : undefined }
    return { t: `请求使用 ${m.tool.replace(/^mcp__/, '').replace(/__/g, ' ')}`, note: undefined, code: cap(JSON.stringify(d, null, 1), 2000) }
  }
  async function asked(m) {
    asks.add(m.id); const tool = id(m.call), run = m.tool === 'shell', edit = typeof m.detail.path === 'string'
    if (before && (run || edit)) {
      const no = await before({ kind: run ? 'run' : 'edit', files: edit ? [resolve(cwd, m.detail.path)] : [], command: run ? String(m.detail.command ?? '') : undefined }, tool); if (over || !asks.has(m.id)) return
      if (no) { answer(m.id, false, no); return void api.say(no) }
    }
    const a = toAsk(m); if (!a) return answer(m.id, true); on.ask(m.id, tool, a)
  }
  function got(m) {
    if (over) return
    switch (m.type) {
      case 'ready': max = m.limit; on.limit?.(max); on.sid(m.session); on.model(m.model); break
      case 'block': on.block(); break
      case 'text': on.text(m.text); break
      case 'tool': calls.set(m.id, m); on.step(id(m.id), toStep(m.name, m.args, cwd)); break
      case 'result': { const c = calls.get(m.id), bad = m.status !== 'succeeded', f = !bad && /^(create|edit)$/.test(c?.name) && toFile(c.name, c.args, cwd); let out = m.text; if (c?.name === 'shell') try { out = JSON.parse(out).output ?? out } catch {} on.result(id(m.id), { out: cap(out, 4000), bad, files: f ? [f] : [], snapshot: !bad && m.snapshot }); break }
      case 'ask': asked(m); break
      case 'unask': if (asks.delete(m.id)) on.unask(m.id); break
      case 'dispatch': on.dispatched?.(m.requests); break
      case 'context': on.ctx?.({ n: m.tokens, max: m.limit, at: m.compactAt ?? undefined }); break
      case 'compacted': on.pack?.({ a: m.before, b: m.after }); break
      case 'usage': on.used?.(m.requests, max, m); break
      case 'done': // 刚好做完时又补了话，它会另起一轮，等下一个 done
        if (m.outcome === 'completed' && m.heard < said && !stopped) break
        confirmed = true; error = m.outcome === 'failed' ? harnessError(m, max, name) : undefined; end()
    }
  }
  lines(p.stdout, got); p.stderr.on('data', (d) => { err = (err + d).slice(-2000) }); p.stdin.on('error', () => {})
  p.on('error', (e) => { error = { kind: 'other', x: 'Harness 未能完成', more: e.message }; end() })
  p.on('close', (code) => {
    closed = true; for (const timer of timers) clearTimeout(timer)
    if (api.quit) return
    const clean = !sent || (confirmed && code === 0)
    if (!clean && !error) error = { kind: 'other', x: 'Harness 未能完成', more: err || `程序意外退出（${code}）` }
    on.end(stopped && clean ? undefined : error, clean)
  })
  Promise.all([service?.(), ready]).then(([sv]) => {
    if (over || stopped) return; sent = true; post({ type: 'start', workspace: cwd, permission: perm, remaining, limit, service: sv, text: pack ? '' : blind(text, pics), note: NOTE + memo, ...(resume && { resume }), ...(pack && { compact: true }), ...(desk && { tools: NC(desk) }) }); for (const m of pending.splice(0)) post(m)
  }, (e) => { if (over || stopped) return; error = { kind: 'other', x: e.message }; end(); kill('SIGTERM') })

  const api = {
    get declined() { return declined },
    say: (t, l) => { if (over || stopped) return false; declined = false; said++; const m = { type: 'say', text: blind(t, l) }; if (sent) post(m); else pending.push(m); return true },
    answer,
    stop: () => { if (over || stopped) return; stopped = true; if (!sent) { end(); return kill('SIGTERM') } post({ type: 'stop' }); setTimeout(() => { if (!over) { end(); kill('SIGTERM') } }, 2500).unref() },
    kill: () => { api.quit = true; over = true; kill('SIGTERM') },
  }
  return api
}

/** 装没装、哪个版本、设没设模型。不读密钥，也不联网 */
export async function lookHarness(bin, env) {
  if (!bin) return { found: false }
  const [v, a] = await Promise.all([ask(bin, ['--version'], env), ask(bin, ['status'], env)]); let s = {}; try { s = JSON.parse(a) } catch {}
  return { found: true, version: version(v), login: s.ready === true, how: 'paid', model: s.model, max: s.requests, sharedBudget: s.sharedBudget === true, proto: Number.isInteger(s.protocol) ? s.protocol : 1, why: s.reason }
}
