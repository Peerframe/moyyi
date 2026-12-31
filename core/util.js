import { accessSync, constants, existsSync } from 'node:fs'
import { execFile, spawn } from 'node:child_process'
import { homedir, tmpdir } from 'node:os'
import { delimiter, isAbsolute, join } from 'node:path'

const H = homedir()
const EXTRA = [join(H, '.local/bin'), join(H, '.claude/local'), join(H, '.bun/bin'), join(H, '.npm-global/bin'), join(H, '.volta/bin'), join(H, 'bin'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin']

export const cap = (s, n) => s.length > n ? s.slice(0, n) + `\n…（其余 ${s.length - n} 个字未显示）` : s

/** 在 PATH 和常见位置里找一个程序。双击打开时 PATH 往往不全，所以多找几处。 */
export function find(cmd, path) {
  const ok = (p) => { try { accessSync(p, constants.X_OK); return p } catch {} }
  if (isAbsolute(cmd)) return ok(cmd)
  for (const d of path.split(delimiter)) { const p = d && ok(join(d, cmd)); if (p) return p }
}

/** 常见的位置都补上。刚装好的程序，可能放在原来没有的文件夹里 */
export const wider = (p) => [...new Set([...p.split(delimiter), ...EXTRA.filter((d) => existsSync(d))])].filter(Boolean).join(delimiter)
/** 你平时在终端里用的 PATH，问一次登录 shell。问不到就用常见位置。 */
export function shellPath() {
  return new Promise((done) => execFile(process.env.SHELL || '/bin/zsh', ['-lic', 'printf "\\n@@%s@@" "$PATH"'], { timeout: 4000 }, (_e, out) => done(wider(/@@(.*)@@/.exec(out ?? '')?.[1] || process.env.PATH || ''))))
}

/**
 * 给 Agent 的环境。按量付费的密钥不传，免得悄悄扣钱，走的是会员登录。
 * 从别的 Agent 里打开 Moyyi 时，也不把那边的设置带过来。
 */
export function cleanEnv(path, extra) {
  const env = {}
  for (const [k, v] of Object.entries(process.env)) if (!/^(CLAUDE|ANTHROPIC_|OPENAI_|CODEX_|MOYYI_)/.test(k) || k === 'CLAUDE_CONFIG_DIR' || k === 'CODEX_HOME') env[k] = v
  return Object.assign(env, { PATH: path }, extra)
}

/** 没做成的原因，用人话说 */
export const why = (e) => ({ ENOSPC: '磁盘空间不足', EDQUOT: '磁盘空间不足', EROFS: '磁盘为只读', EACCES: '没有写入的权限', EPERM: '没有写入的权限' })[e?.code] ?? (String(e?.message ?? e) || '原因未知')

/** 一行一条 JSON */
export function lines(stream, got) {
  let buf = ''
  stream.setEncoding('utf8').on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l[0] !== '{') continue; let m; try { m = JSON.parse(l) } catch { continue } got(m) } })
}

/** 开一下程序，问几句就关。f(p, ok) 自己收发；到时间没问到就算了，返回空 */
export const talk = (bin, args, env, f, ms = 20000, cwd = tmpdir()) => new Promise((done) => {
  let p, t; const ok = (v) => { clearTimeout(t); done(v); try { p.stdin.end(); process.kill(-p.pid, 'SIGTERM') } catch {} }
  try { p = spawn(bin, args, { cwd, env, stdio: ['pipe', 'pipe', 'ignore'], detached: true }) } catch { return done() }
  p.on('error', () => ok()); p.on('exit', () => ok()); p.stdin.on('error', () => {}); t = setTimeout(ok, ms); f(p, ok)
})

/** 版本号，带上 alpha 之类的尾巴 */
export const version = (s) => /\d+\.\d+[\w.-]*/.exec(s ?? '')?.[0]
/** 跑一条短命令，拿它说的话 */
export const ask = (bin, args, env, signal) => new Promise((ok) => execFile(bin, args, { env, timeout: 15000, signal }, (_e, o, x) => ok(String(o ?? '').trim() || String(x ?? '').trim())))
