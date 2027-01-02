// Codex 每条命令都会先问 Moyyi。沙箱只挡文件夹外面和联网，挡不住在文件夹里删改，所以只有这里认得出是“纯读、而且只读工作区里”的才替你放行，别的都问你。
import { existsSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { keyed, ships } from './risk.js'

/** 上一条命令成没成。只会是个数字，当成 0 */
const CODE = /^\$(?:\?|\{PIPESTATUS\[\d\]\}|\{?pipestatus\[\d\]\}?)/
/** 拆 shell 命令，返回一段段的词。有变量、括号、写文件这类说不准的，返回 undefined */
export function lex(s) {
  const out = [[]]; let w; const cut = () => { if (w !== undefined) out.at(-1).push(w); w = undefined }
  for (let i = 0; i < s.length; i++) {
    const c = s[i], rest = s.slice(i), num = CODE.exec(rest)?.[0].length
    if (c === "'") { const j = s.indexOf("'", i + 1); if (j < 0) return; w = (w ?? '') + s.slice(i + 1, j); i = j }
    else if (c === '"') { w ??= ''; for (i++; s[i] !== '"'; i++) { const n = CODE.exec(s.slice(i, i + 20))?.[0].length; if (n) { w += '0'; i += n - 1; continue } if (i >= s.length || /[$`]/.test(s[i])) return; if (s[i] === '\\' && /["\\$`]/.test(s[i + 1] ?? '')) i++; w += s[i] } }
    else if (num) { w = (w ?? '') + '0'; i += num - 1 }
    else if (c === '\\') { if (!s[++i] || s[i] === '\n') return; w = (w ?? '') + s[i] }
    else if (c === '\n' || c === ';' || c === '|') { cut(); if (rest.startsWith('|&')) return; if (rest.startsWith('||')) i++; out.push([]) }
    else if (rest.startsWith('&&')) { cut(); i++; out.push([]) }
    else if (/\s/.test(c)) cut()
    else if (c === '>') { const m = /^>(?:\s*\/dev\/null|&1)(?=[\s;|]|$)/.exec(rest); if (!m || !(w === undefined || w === '1' || w === '2')) return; w = undefined; i += m[0].length - 1 }
    else if (/[$`<(){}&]/.test(c) || (w === undefined && /[#=~]/.test(c))) return
    else w = (w ?? '') + c
  }
  cut(); return out.filter((x) => x.length)
}

/** 这个位置真正在不在文件夹里。还没有的文件看它上一层，链接指到外面的算外面 */
export function inside(p, dir) {
  let up = p; while (!existsSync(up) && dirname(up) !== up) up = dirname(up)
  try { const r = relative(realpathSync(dir), join(realpathSync(up), relative(up, p))); return r !== '..' && !r.startsWith('..' + sep) && !r.startsWith(sep) } catch { return false }
}

const none = () => false, ver = (a) => a.length !== 1 || !/^(-v|--version)$/.test(a[0]), ANY = Object.fromEntries('cat ls head tail wc nl pwd echo printf stat du which cut tr diff cmp true basename dirname grep egrep fgrep jq'.split(' ').map((k) => [k, none]))
/** 每个命令名 → 什么参数就不能放行 */
const BAD = {
  ...ANY, node: ver, npm: ver, set: (a) => !a.every((x) => /^(-[eoux]+|pipefail)$/.test(x)), rg: (a) => a.some((x) => /^--(pre|hostname-bin)/.test(x)), sort: (a) => a.some((x) => /^-[a-zA-Z]*[oT]|^--(o|c|t)/.test(x)),
  find: (a) => a.some((x) => /^-(exec|ok|delete|fprint|fls)/.test(x)), sed: (a) => a[0] !== '-n' || !/^[\d$]+(,[\d$]+)?p$/.test(a[1] ?? '') || a.slice(2).some((x) => x[0] === '-'),
  git: (a) => !/^(status|diff|log|show|ls-files|rev-parse|blame)$/.test(a[0] ?? '') || a.some((x) => /^--(output|ext-diff|textconv|exec)/.test(x)),
}
/** 命令只是在读工作区里的东西吗 */
export function justReads(cmd, at, ws, home = join(homedir(), '.codex')) {
  const list = lex(cmd); if (!list?.length || !inside(at, ws)) return false
  // 它自己的技能说明在它自己的文件夹里，读那些不用问
  const ok = (p) => p === '/dev/null' || inside(p, ws) || ['skills', 'plugins'].some((d) => inside(p, join(home, d))) || inside(p, join(homedir(), '.agents/skills'))
  let dir = at
  return list.every(([c, ...a]) => {
    if (c === 'cd') { if (a.length !== 1 || a[0][0] === '-') return false; dir = resolve(dir, a[0]); return inside(dir, ws) }
    if (!Object.hasOwn(BAD, c) || BAD[c](a)) return false
    return a.every((x) => { const i = x[0] === '-' ? x.search(/[/~]|\.\./) : 0; if (i < 0) return true; const p = x.slice(i); return p[0] !== '~' && ok(resolve(dir, p)) })
  })
}

// 同一类的命令，点过“这段对话里不再问”以后直接放行。只认下面这些开发时反复跑的；删除、上传、部署、联网、现写现跑、碰到密钥文件的一概不认，每次都问
const TOOL = new Set('tsc vue-tsc svelte-check eslint prettier stylelint biome vitest jest mocha ava pytest mypy pyright ruff black flake8 mkdir touch'.split(' '))
const NPX = new Set('tsc vue-tsc svelte-check eslint prettier stylelint biome vitest jest mocha ava playwright vite astro next'.split(' ')) // 没装的 npx 会现下现跑，所以只认这几个
const SUB = { cargo: 'build test check clippy fmt run', go: 'build test vet fmt run', swift: 'build test run', dotnet: 'build test', deno: 'test check lint fmt', playwright: 'test', vite: 'build', astro: 'build check', next: 'build lint', git: 'add commit' }
const name = (x) => /^[a-zA-Z][\w:.-]*$/.test(x ?? '') && !/deploy|publish|release|push|clean|prod|migrat|seed|reset|drop|destroy|remove|delete/i.test(x)
/** 一条命令叫什么，比如 npm run build。说不准的返回 undefined */
function call(c, a, dir, ws) {
  if (c === 'npx' || c === 'bunx') { const k = NPX.has(a[0]) && call(a[0], a.slice(1), dir, ws); return k ? `${c} ${k}` : undefined }
  if (/^(npm|pnpm|yarn|bun)$/.test(c)) { if (a[0] === 'run' && name(a[1])) return `${c} run ${a[1]}`; if (a[0] === 'test' || (c !== 'npm' && c !== 'bun' && /^(build|lint|check|typecheck|format)$/.test(a[0] ?? ''))) return `${c} ${a[0]}` }
  if (/^python3?$/.test(c) && a[0] === '-m') return /^(pytest|unittest|mypy|ruff|black)$/.test(a[1] ?? '') ? `${c} -m ${a[1]}` : undefined
  if (c === 'node' && a[0] === '--test') return a.every((x) => x[0] !== '-' || /^--(test[\w-]*|watch|no-warnings|experimental-(test-coverage|strip-types))(=|$)/.test(x)) ? 'node --test' : undefined
  if (/^(node|bun|tsx|python3?|ruby)$/.test(c)) { const f = a[0] && a[0][0] !== '-' && resolve(dir, a[0]); return f && existsSync(f) && inside(f, ws) ? `${c} ${relative(ws, f)}` : undefined }
  if (c === 'make') return !a.length ? 'make' : a.length === 1 && name(a[0]) ? `make ${a[0]}` : undefined
  if (c === 'git' && a.includes('--amend')) return
  if (c === 'go' && a[0] === 'run' && !(a[1] && a[1][0] !== '-' && existsSync(resolve(dir, a[1])))) return // go run 后面写网上的包，会现下现跑
  if (Object.hasOwn(SUB, c)) return SUB[c].split(' ').includes(a[0]) ? `${c} ${a[0]}` : undefined
  if (TOOL.has(c)) return c
}
/** 这条命令里要点头的是哪几类，比如 ['npm run build', 'npm test']。有一段说不准，或者碰到工作区外面，就返回 undefined，每次都问 */
export function kin(cmd, at, ws) {
  const list = lex(cmd), out = new Set(); if (!list?.length || !inside(at, ws) || keyed({ command: cmd }) || ships(cmd).length) return; let dir = at
  for (let [c, ...a] of list) {
    for (;;) { if (c === 'timeout' && /^\d+[smh]?$/.test(a[0])) a.shift(); else if (!/^(time|(CI|NODE_ENV|FORCE_COLOR|NO_COLOR)=[\w-]*)$/.test(c)) break; c = a.shift() ?? '' }
    if (a.some((x) => /:\/\/|(^|=)(npm|jsr|data|file):/.test(x))) return
    if (!a.every((x) => { const i = x[0] === '-' ? x.search(/[/~]|\.\./) : 0; return i < 0 || (x[i] !== '~' && (x.slice(i) === '/dev/null' || inside(resolve(dir, x.slice(i)), ws))) })) return
    if (c === 'cd') { if (a.length !== 1 || a[0][0] === '-') return; dir = resolve(dir, a[0]); continue }
    if (c === 'sleep' || (Object.hasOwn(BAD, c) && !BAD[c](a))) continue
    const k = call(c, a, dir, ws); if (!k) return; out.add(k)
  }
  return out.size ? [...out] : undefined
}
