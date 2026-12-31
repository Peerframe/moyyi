// “密钥检查”：Agent 提交代码之前，看一遍这次可能会提交的文件里有没有密钥。有就先问你。
// 只在这台电脑上看，不上网。卡片上只写在哪个文件第几行，不写密钥本身。
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

export const name = '密钥检查'
export const about = 'Agent 提交代码之前检查新改动的文件，发现可能的密钥、私钥或密码时请求确认。确定没有问题的内容，可以在同一行加上 gitleaks:allow 跳过检查。'
export const icon = 'M6.500 8.500a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM8.700 9.300L14.500 3.500M12 6l2 2M10.300 7.700l1.500 1.500'

const MOST = 1e6, LONG = 6000, SKIP = new Set(['.git', 'node_modules'])
const KIND = [
  ['AWS', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g], ['GitHub', /\bgh[pousr]_[A-Za-z0-9]{36,}\b|\bgithub_pat_[A-Za-z0-9_]{60,}\b/g], ['Anthropic', /\bsk-ant-[\w-]{24,}/g], ['OpenAI', /\bsk-(?:proj-|svcacct-)[\w-]{24,}|\bsk-[A-Za-z0-9]{32,}\b/g],
  ['Google', /\bAIza[\w-]{35}/g], ['Slack', /\bxox[abeoprs]-[\w-]{16,}/g], ['Stripe', /\b[rs]k_live_[A-Za-z0-9]{16,}\b/g], ['npm', /\bnpm_[A-Za-z0-9]{36}\b/g], ['JWT', /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/g],
  ['PEM', /-----BEGIN (?:[A-Z]{2,12} ){0,2}PRIVATE KEY-----/g], ['URL', /\b[a-z][a-z0-9+]{1,20}:\/\/[^\s:/@'"`<>]{1,80}:[^\s:/@'"`<>]{6,120}@[\w.-]+/g],
  ['token', /(?:api[_-]?key|secret|token|passw(?:or)?d|private[_-]?key)["']?\s{0,4}[:=]\s{0,4}["'`]?([A-Za-z0-9+/_=-]{20,200})(?![\w.(\[])/gi],
]
/** 写着玩的样子不算：示例、占位的、从环境变量里拿的 */
const SHAM = /example|sample|placeholder|dummy|change[_-]?me|your[_-]|x{4}|\*{3}|\.{3}|\$\{|\$[A-Z_]{3}|%s|:password@|:passw(?:or)?d@/i
const mixed = (x) => /\d/.test(x) && /[a-z]/i.test(x) && new Set(x).size >= 12
const mark = (f, x) => createHash('sha256').update(f + '\0' + x).digest('hex').slice(0, 16)

/** 一个文件里的：[{ line, kind, key }] */
function look(file, text) {
  const got = []; for (const [kind, re] of KIND) for (const m of text.matchAll(re)) {
    const x = m[1] ?? m[0]; if (SHAM.test(m[0]) || (kind === 'token' && !mixed(x))) continue
    const a = text.lastIndexOf('\n', m.index) + 1, b = text.indexOf('\n', m.index); if (/gitleaks:allow/.test(text.slice(a, b < 0 ? undefined : b))) continue
    let line = 1; for (let i = text.indexOf('\n'); i >= 0 && i < m.index; i = text.indexOf('\n', i + 1)) line++
    if (!got.some((g) => g.line === line)) got.push({ line, kind, key: mark(file, x) })
  } return got
}

/** .gitignore 里的一行变成 { re, no, dir }：no 是感叹号开头的，dir 是只管文件夹的 */
function rule(l) {
  let x = l.replace(/\r$/, '').replace(/(?<!\\)\s+$/, ''); if (!x || x[0] === '#') return; const no = x[0] === '!'; if (no) x = x.slice(1); const dir = x.endsWith('/'); if (dir) x = x.slice(0, -1); const whole = x.includes('/'); if (x[0] === '/') x = x.slice(1)
  let s = ''; for (let i = 0; i < x.length; i++) {
    if (x.startsWith('**/', i)) { s += '(?:.*/)?'; i += 2 } else if (x.startsWith('**', i)) { s += '.*'; i++ } else if (x[i] === '*') s += '[^/]*'; else if (x[i] === '?') s += '[^/]'
    else if (x[i] === '[' && x.indexOf(']', i + 2) > 0) { const e = x.indexOf(']', i + 2); s += '[' + x.slice(i + 1, e).replace(/^!/, '^').replace(/[\\[]/g, '\\$&') + ']'; i = e } else { if (x[i] === '\\') i++; s += (x[i] ?? '').replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') }
  }
  try { return { re: new RegExp((whole ? '^' : '^(?:.*/)?') + s + '$'), no, dir } } catch {}
}
const rules = (f) => { try { return readFileSync(f, 'utf8').split('\n').map(rule).filter(Boolean) } catch { return [] } }
/** 从最里面的一层往外看，最后写的那条算数 */
function skipped(layers, path, dir) { for (const { at, l } of layers.toReversed()) { const r = l.findLast((r) => (!r.dir || dir) && r.re.test(path.slice(at))); if (r) return !r.no } return false }

/** 这个文件夹属于哪个仓库，上次提交是什么时候 */
function repo(dir) {
  for (let d = dir; ; d = dirname(d)) {
    const g = join(d, '.git'); if (existsSync(g)) {
      let at = g; try { if (statSync(g).isFile()) at = resolve(d, /^gitdir: (.+)$/m.exec(readFileSync(g, 'utf8'))[1]) } catch {}
      let last = 0; try { last = statSync(join(at, 'logs/HEAD')).mtimeMs } catch {} return { root: d, git: at, last }
    } if (d === dirname(d)) return
  }
}
/** 从 since 以后动过的文件里找。看太久就先停，返回 undefined */
function scan({ root, git }, since, until) {
  const got = []; let late = false
  const walk = (rel, layers) => {
    if (late || (late = Date.now() > until)) return; let l; try { l = readdirSync(join(root, rel), { withFileTypes: true }) } catch { return }
    if (rel && l.some((e) => e.name === '.git')) return // 里面套着的另一个仓库
    if (l.some((e) => e.name === '.gitignore')) layers = [...layers, { at: rel ? rel.length + 1 : 0, l: rules(join(root, rel, '.gitignore')) }]
    for (const e of l) {
      const path = rel ? `${rel}/${e.name}` : e.name; if (SKIP.has(e.name) || (!e.isFile() && !e.isDirectory()) || skipped(layers, path, e.isDirectory())) continue; if (e.isDirectory()) { walk(path, layers); continue }
      if (late || (late = Date.now() > until)) return
      try { const s = statSync(join(root, path)); if (Math.max(s.mtimeMs, s.ctimeMs) <= since || s.size > MOST) continue; const x = readFileSync(join(root, path), 'utf8'); if (!x.slice(0, 8000).includes('\0')) for (const g of look(path, x)) got.push({ path, ...g }) } catch {}
    }
  }
  walk('', [{ at: 0, l: rules(join(git, 'info/exclude')) }]); return late ? undefined : got
}

const COMMIT = /\bgit(?:\s+(?:-[cC]\s*(?:"[^"]*"|'[^']*'|\S+)|--?[\w-]+(?:=\S+)?))*\s+commit\b/
/** 命令里先换了文件夹的，也看那边 */
const places = (cmd, ws) => [ws, ...[...cmd.matchAll(/(?:(?:^|[\s;&|("'])cd|\s-C)\s+(?:"([^"]+)"|'([^']+)'|([^\s;&|)"']+))/g)].map((m) => resolve(ws, (m[1] ?? m[2] ?? m[3]).replace(/^~(?=\/|$)/, homedir())))]

export function before(step, moyyi) {
  const cmd = String(step.command ?? '').slice(0, 20000); if (step.kind !== 'run' || !COMMIT.test(cmd)) return
  const all = moyyi.state.repos ??= {}, now = Date.now(), done = new Set(), got = []; let late = false
  for (const dir of places(cmd, step.ws)) {
    const r = existsSync(dir) && repo(dir); if (!r || done.has(r.root)) continue; done.add(r.root); const s = all[r.root] ??= { at: r.last, ok: [] }
    // 上次问过、后来真的提交了，就是你看过觉得没事，同一处不再问
    if (s.asked && r.last > s.asked.at) { s.ok = [...new Set([...s.ok, ...s.asked.keys])].slice(-500); delete s.asked }
    const l = scan(r, s.at, now + LONG); if (!l) { late = true; continue } const left = l.filter((g) => !s.ok.includes(g.key))
    if (left.length) { s.asked = { at: now, keys: left.map((g) => g.key) }; got.push(...left) } else { s.at = now - 1000; delete s.asked }
  }
  if (got.length) return { ask: `即将提交的文件可能包含密钥：${got.slice(0, 5).map((g) => `${g.path}:${g.line} ${g.kind}`).join('、')}${got.length > 5 ? ` 等 ${got.length} 处` : ''}。` }
  if (late) return { ask: '文件较多，密钥检查未能全部完成。' }
}
