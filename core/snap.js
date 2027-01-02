// 一轮前后各记一次工作区的样子，比出到底改了什么，命令改的、删的也算。
// 用系统的 git 来比，但索引和内容都放 Moyyi 自己的文件夹，用完就清，不碰项目自己的 .git；不是 git 项目也能用。
import { execFile } from 'node:child_process'
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { BIG } from './back.js'

const MOST = 8000, BYTES = 100e6, LINES = 600
// 不跑项目里配的钩子和过滤器；内容用完就扔，不压缩也不等落盘
const SAFE = ['-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', '-c', 'core.quotePath=false', '-c', 'core.splitIndex=false', '-c', 'core.compression=0', '-c', 'core.looseCompression=0', '-c', 'core.fsync=none', '-c', 'core.safecrlf=false', '-c', 'filter.lfs.process=', '-c', 'filter.lfs.clean=', '-c', 'filter.lfs.smudge=', '-c', 'filter.lfs.required=false', '-c', 'advice.addEmbeddedRepo=false']

export class Snap {
  constructor(cwd, env, home) { this.cwd = cwd; this.home = home; this.base = { ...env, GIT_OPTIONAL_LOCKS: '0', LC_ALL: 'C' }; for (const k of Object.keys(this.base)) if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT)/.test(k)) delete this.base[k] }
  git(args, timeout = 4000, more, input) { return new Promise((ok, no) => { const p = execFile('git', [...SAFE, ...args], { cwd: this.cwd, env: { ...this.env, ...more }, timeout, maxBuffer: 40e6 }, (e, o) => e ? no(e) : ok(o)); if (input !== undefined) { p.stdin?.on('error', () => {}); p.stdin?.end(input) } }) }

  /** 记下开始的样子。同一个文件夹第二次用时，接着上次的索引，只看变过的。太大、太慢或没有 git 就算了，返回 false，不耽误干活。 */
  async before() {
    this.busy = true
    try {
      if (!this.dir) await this.open()
      const fresh = (await this.git(['ls-files', '-om', '--exclude-standard', '-z', '--', '.'])).split('\0').filter(Boolean); if (fresh.length > MOST) return this.done()
      // Git 只记能不能执行。趁工作区还没动，另外记普通文件的权限，不把检出的临时副本当真。
      this.modes = new Map()
      const inspect = (p) => {
        try {
          const s = lstatSync(join(this.cwd, p))
          if (s.isFile() && !(s.mode & 0o7000)) this.modes.set(p, s.mode & 0o777)
          return s.size
        } catch { return 0 }
      }
      let n = 0; for (const p of fresh) if ((n += inspect(p)) > BYTES) return this.done()
      this.a = await this.tree()
      const tracked = (await this.git(['ls-files', '-z', '--', '.']).catch(() => '')).split('\0').filter(Boolean)
      if (tracked.length <= MOST) for (const p of tracked) if (!this.modes.has(p)) inspect(p)
      return true
    } catch { return this.done() }
  }
  async open() {
    this.env = { ...this.base }; this.old = undefined; this.dir = realpathSync(mkdtempSync(join(this.home, 's-'))); const index = join(this.dir, 'index'), objects = join(this.dir, 'objects'); mkdirSync(objects)
    const top = await this.git(['rev-parse', '--git-path', 'index', '--git-path', 'objects']).catch(() => null)
    if (top) { const [i, o] = top.trim().split('\n').map((p) => resolve(this.cwd, p)); try { copyFileSync(i, index) } catch {} this.old = { GIT_ALTERNATE_OBJECT_DIRECTORIES: o } }
    else { await this.git(['init', '-q', '--bare', join(this.dir, 'git')]); Object.assign(this.env, { GIT_DIR: join(this.dir, 'git'), GIT_WORK_TREE: realpathSync(this.cwd) }) }
    Object.assign(this.env, { GIT_INDEX_FILE: index, GIT_OBJECT_DIRECTORY: objects })
  }
  // 项目里原有的内容只在比较时才去读；写的时候不让 git 知道，免得它去更新旧文件的时间
  async tree() { await this.git(['add', '-A', '--ignore-errors', '--', '.'], 15000).catch((e) => { if (e.killed) throw e }); return (await this.git(['write-tree', '--missing-ok'])).trim() }

  /** 跟开始比，一个文件一条：{ p, was, made, gone, bin, add, del, h }。比不了返回 undefined。edited 里被 .gitignore 挡住、比不出来的记在 this.skip；keep 是要不要把原来的样子取出来，记在 this.kept。 */
  async after(edited = [], keep) {
    if (!this.a) return
    try {
      this.kept = []; const b = await this.tree(); this.skip = await this.ignored(edited); if (b === this.a) return []
      const diff = ['diff', '--no-color', '--no-ext-diff', '--no-textconv', '-M', '--relative'], [stat, text, kept] = await Promise.all([this.git([...diff, '--numstat', '-z', this.a, b], 8000, this.old), this.git([...diff, this.a, b], 8000, this.old).catch(() => ''), keep ? this.was(b).catch(() => []) : []]); this.kept = kept
      const parts = text.split(/^(?=diff --git )/m).filter(Boolean), out = [], s = stat.split('\0')
      for (let i = 0, k = 0; i < s.length - 1; k++) {
        const [add, del, p] = s[i++].split('\t'), f = { p, add: +add || 0, del: +del || 0, h: [] }; if (!p) { f.was = s[i++]; f.p = s[i++] } if (add === '-') f.bin = 1
        const [head, ...hunks] = (parts[k] ?? '').split(/^(?=@@ )/m); if (/^deleted file/m.test(head)) f.gone = 1; if (/^new file/m.test(head)) f.made = 1
        for (const x of hunks) { const [, o, n] = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(x) ?? []; if (f.h.length) f.h.push(['@', '', +o, +n]); else f.n = [+o, +n]; for (const l of x.split('\n').slice(1)) if (l && l[0] !== '\\') f.h.push([l[0], l.slice(1)]) }
        if (f.h.length > LINES) f.h = [...f.h.slice(0, LINES), ['@', `其余 ${f.h.length - LINES} 行未显示`]]; out.push(f)
      }
      return out
    } catch { this.done() } finally { this.rest() }
  }
  /** 变过的文件动手前的样子，换行、权限、链接都照原样取出来。一个文件一条 { p, f }：f 是取到了哪，本来没有是空的，取不了是 undefined */
  async was(b) {
    const raw = (await this.git(['diff-tree', '-r', '-z', '--no-renames', '--no-abbrev', this.a, b], 8000, this.old)).split('\0'), pre = (await this.git(['rev-parse', '--show-prefix'])).slice(0, -1), out = [], old = []
    for (let i = 0; i < raw.length - 1; i += 2) { const [m, , id] = raw[i].slice(1).split(' '), at = raw[i + 1], o = { p: at.slice(pre.length) }; out.push(o); if (m === '000000') o.f = ''; else if (m !== '160000' && !at.includes('\uFFFD')) old.push({ o, m, id, at }) }
    if (!old.length) return out
    const size = new Map((await this.git(['cat-file', '--batch-check=%(objectname) %(objectsize)'], 8000, this.old, old.map((x) => x.id + '\n').join(''))).split('\n').map((l) => l.split(' '))); let sum = 0
    const get = old.filter((x) => { const n = Number(size.get(x.id)); return n <= BIG && (sum += n) <= BYTES }), dir = join(this.dir, 'was'), own = { ...this.old, GIT_INDEX_FILE: join(this.dir, 'was.index') }; for (const f of [dir, own.GIT_INDEX_FILE]) rmSync(f, { recursive: true, force: true })
    await this.git(['update-index', '-z', '--index-info'], 8000, own, get.map((x) => `${x.m} ${x.id}\t${x.at}\0`).join('')); await this.git(['checkout-index', '-a', '-f', '-q', `--prefix=${dir}/`], 15000, own)
    for (const x of get) {
      x.o.f = join(dir, x.at)
      if (x.m === '100644' || x.m === '100755') x.o.mode = this.modes.get(x.o.p)
    }
    return out
  }
  async ignored(ps) { if (!ps.length) return new Set(); return new Set((await this.git(['check-ignore', '-z', '--no-index', '--', ...ps]).catch(() => '')).split('\0').filter(Boolean)) }
  /** 这一轮用完了，留着下一轮接着用 */
  rest() { this.modes = this.a = undefined; this.busy = false }
  /** git 还在写时可能删不净，剩下的下次启动会清 */
  done() { const d = this.dir; this.dir = this.modes = this.a = undefined; this.busy = false; if (d) try { rmSync(d, { recursive: true, force: true, maxRetries: 4, retryDelay: 40 }) } catch {}; return false }
}
