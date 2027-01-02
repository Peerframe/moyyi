// 技能：两家各自说有哪些。Moyyi 列出来、按名字使用，只有一家有的也借给另一家，不改它们的文件。问的时候不说话，不花额度
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { inside } from './safe.js'
import { lines, talk } from './util.js'

const cut = (x) => String(x ?? '').trim().slice(0, 1000)
export const SKILL = /^[\p{L}\p{N}_][\p{L}\p{N}_.:-]{0,79}$/u
/** 这个工作区自己带没带 Claude Code 的技能，往上找到仓库那一层为止 */
function owns(ws) {
  for (let d = ws; d !== homedir() && d !== dirname(d); d = dirname(d)) { if (existsSync(join(d, '.claude/skills'))) return true; if (existsSync(join(d, '.git'))) return false }
  return false
}

/** 在一个文件夹里问 Claude Code：[{ n, x, own, path, off }]。问不到返回空 */
const askClaude = (bin, env, cwd) => talk(bin, ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--strict-mcp-config', '--settings', '{"disableAllHooks":true}'], env, (p, ok) => {
  const got = {}, send = (id, request) => p.stdin.write(JSON.stringify({ type: 'control_request', request_id: id, request }) + '\n')
  lines(p.stdout, (m) => {
    if (m.type !== 'control_response') return; const r = m.response, v = r?.response ?? {}; got[r?.request_id] = r?.subtype === 'success' ? v : {}
    if (r?.request_id === 'start') { send('list', { subtype: 'get_skills_dialog' }); send('path', { subtype: 'get_context_usage' }) }
    if (!got.list || !got.path) return
    // 旧版本不会单独列技能，就从斜杠命令里找，来源写在说明的最后
    const l = got.list.skills ?? (got.start.commands ?? []).flatMap((c) => { const from = / \((user|project)\)$/.exec(c.description ?? ''); return from ? [{ name: c.name, description: c.description.slice(0, from.index), source: from[1] }] : [] })
    const at = new Map((got.path.skills?.skillFrontmatter ?? []).filter((x) => x.path).map((x) => [`${x.source === 'projectSettings'}${x.name}`, x.path]))
    ok(l.filter((x) => SKILL.test(x.name)).map((x) => { const own = x.source === 'project'; return { n: x.name, x: cut(x.description), own, path: at.get(own + x.name), ...(x.state === 'off' && { off: 1 }) } }))
  })
  send('start', { subtype: 'initialize' })
}, 20000, cwd)

/** 哪里不对，用中文说；认不出来的就用它的原话 */
const bad = (x) => /missing YAML frontmatter/i.test(x) ? 'SKILL.md 开头缺少名称和说明' : /missing field `?description/i.test(x) ? 'SKILL.md 缺少说明（description）' : /missing field `?name/i.test(x) ? 'SKILL.md 缺少名称（name）' : cut(x)
/** 问 Codex，几个工作区一次问完：[{ ws, l: [{ n, x, own, path, off, bad }] }] */
const askCodex = (bin, env, ws) => talk(bin, ['app-server'], env, (p, ok) => {
  const post = (o) => p.stdin.write(JSON.stringify(o) + '\n')
  lines(p.stdout, (m) => {
    if (m.id === 1) { post({ method: 'initialized' }); post({ id: 2, method: 'skills/list', params: { cwds: ws, forceReload: true } }) }
    if (m.id === 2) ok(m.result?.data?.map((d) => ({ ws: d.cwd, l: [
      ...(d.skills ?? []).filter((x) => x.scope !== 'system' && SKILL.test(x.name)).map((x) => ({ n: x.name, x: cut(x.interface?.shortDescription || x.description), own: x.scope === 'repo', path: x.path, ...(x.enabled === false && { off: 1 }) })),
      ...(d.errors ?? []).filter((e) => e.path).map((e) => ({ n: basename(dirname(e.path)), x: '', own: inside(e.path, d.cwd), path: e.path, bad: bad(e.message) }))] })))
  })
  post({ id: 1, method: 'initialize', params: { clientInfo: { name: 'moyyi', title: 'Moyyi', version: '1.0.0' }, capabilities: { experimentalApi: true } } })
}, 20000)

const read = (p) => { try { return readFileSync(p, 'utf8') } catch {} }
/**
 * 两家的合在一起，同名的并成一行：{ n, x, ws, by: { claude: { path }, codex: { path } }, off, bad, two }。
 * 没有 ws 的在所有工作区都能用。two 是两家的内容不一样。没问到的那家记在 lost 里。
 */
export async function skills({ bins, env, ws }) {
  const mine = ws.filter(owns).slice(0, 12), rows = new Map(), lost = []
  const put = (a, w, l) => { for (const s of l ?? []) {
    const at = s.own ? w : undefined, k = `${at ?? ''}\n${s.n}`, r = rows.get(k) ?? { n: s.n, x: '', ...(at && { ws: at }), by: {} }; if (r.by[a]) continue
    r.by[a] = { ...(s.path && { path: s.path }), ...(s.off && { off: 1 }), ...(s.bad && { bad: s.bad }) }; r.x ||= s.x; rows.set(k, r)
  } }
  const at = [undefined, ...mine], [a, b] = await Promise.all([bins.claude && Promise.all(at.map((w) => askClaude(bins.claude, env, w ?? tmpdir()))), bins.codex && askCodex(bins.codex, env, ws.length ? ws : [tmpdir()])])
  if (a && !a.some(Boolean)) lost.push('claude'); if (bins.codex && !b) lost.push('codex')
  at.forEach((w, i) => put('claude', w, w ? a?.[i] : a?.[i]?.filter((s) => !s.own))); for (const d of b ?? []) put('codex', d.ws, d.l)
  const l = [...rows.values()].map((r) => { const { claude: a, codex: b } = r.by; return { ...r, ...(a?.path && b?.path && a.path !== b.path && read(a.path) !== read(b.path) && { two: 1 }) } })
  return { l: l.sort((a, b) => a.n.localeCompare(b.n)), lost }
}

/** 一个技能写了什么。只读名单里有的文件；太长的只给前面。all 是交给 Agent 的，一字不少 */
export function skillText(l, p, all) {
  if (!l?.some((r) => Object.values(r.by).some((x) => x.path === p)) && !all) return ''; try { if (statSync(p).size > 512e3) return ''; const x = readFileSync(p, 'utf8').replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trim(); return all ? `文件夹：${dirname(p)}\n\n${x}` : x.slice(0, 20000) } catch { return '' }
}
/**
 * 借给另一家的技能。放的是指向原文件夹的链接，原来的改了马上生效；两家自己的文件夹里不多任何东西。
 * Claude Code 认插件文件夹，用 /moyyi:名字 来叫；Codex 多看一个文件夹，名字不变。
 */
export class Share {
  constructor(dir) { this.dir = dir; rmSync(dir, { recursive: true, force: true }) }
  at(a, l) {
    l = l.filter(([, p]) => existsSync(p)); if (!l.length) return; const k = createHash('sha1').update(JSON.stringify([a, l])).digest('hex').slice(0, 16), at = join(this.dir, k), to = a === 'claude' ? join(at, 'skills') : at; if (existsSync(at)) return at
    try { mkdirSync(to, { recursive: true }); for (const [n, p] of l) symlinkSync(dirname(p), join(to, n)); if (a === 'claude') { mkdirSync(join(at, '.claude-plugin')); writeFileSync(join(at, '.claude-plugin/plugin.json'), JSON.stringify({ name: 'moyyi', version: '1.0.0', description: '只装在另一个 Agent 里的技能' })) } return at } catch { rmSync(at, { recursive: true, force: true }) }
  }
}
