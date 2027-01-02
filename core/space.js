// 空间：各段对话做出来的图片、网页、文档，自动收在一起。
// 不另存一份：东西还在你的文件夹里，这里只认得是谁、在哪段对话里做的。从空间拿掉，也只是不再列出来。
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { closeSync, lstatSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, readSync, renameSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { basename, extname, isAbsolute, join } from 'node:path'
import { at } from './tree.js'

const KIND = Object.fromEntries(Object.entries({ pic: 'png jpg jpeg gif webp svg avif heic bmp tif tiff', page: 'html htm', doc: 'md markdown txt rtf pdf doc docx csv xls xlsx ppt pptx', av: 'mp4 mov m4v webm mp3 m4a wav' }).flatMap(([k, l]) => l.split(' ').map((e) => [e, k])))
// 写给 Agent 和工具看的，不算做出来的东西
const DULL = /^((agents|claude|gemini|skill|licen[sc]e|notice|changelog|contributing|security|code_of_conduct)\.(md|txt)|(robots|humans|ads|(llms|requirements|constraints)[\w-]*|cmakelists)\.txt|favicon\..+)$/i
// 藏起来的文件夹；命令顺手生成的一堆：打包结果、依赖、测试报告；工作区外面的临时文件
const HIDE = /(^|\/)\.[^/]/, HEAP = /(^|\/)(node_modules|bower_components|vendor|dist|build|target|coverage|__pycache__|venv|site-packages|playwright-report|test-results|__snapshots__)\//, TMP = /^(\/private)?\/(tmp|var\/folders)\//
const TYPE = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' }, TEXT = /^(md|markdown|txt)$/, JPG = /^(jpe?g|heic|bmp|tiff?)$/
const WAIT = 8000, KEEP = 30 * 864e5 // 坏文件会让系统的程序一直卡着，限时；画好的样子一个月没看就扔

const ext = (p) => extname(p).slice(1).toLowerCase()
export const kind = (p) => DULL.test(basename(p)) ? undefined : KIND[ext(p)]
/** 这个文件算不算做出来的东西。f 是一轮改动里的一条 */
const good = (f) => !!f.drew || !(HIDE.test(f.p) || (isAbsolute(f.p) && TMP.test(f.p)) || (f.by && HEAP.test(f.p)))
/** 只读开头 n 个字节，再大的文件也不怕 */
function head(p, n) { const f = openSync(p, 'r'); try { const b = Buffer.alloc(n), k = readSync(f, b, 0, n, 0); return b.toString('utf8', 0, k).replace(/^\uFEFF/, '').replace(/\uFFFD+$/, '') } finally { closeSync(f) } }
const body = (x) => x.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '')
const file = (p) => { try { const s = lstatSync(p); return s.isFile() && s.size ? s : undefined } catch {} } // 链接不算，免得点“打开”时开到别处去

export class Space {
  constructor(store, emit) {
    Object.assign(this, { store, emit, dir: join(store.dir, 'looks'), run: execFile, now: new Set(), names: new Map(), bad: new Set(), line: [], busy: 0, kids: new Set() })
    /** off 是你拿掉的（什么时候拿的），old 是对话已经删掉、东西还在的 */
    this.s = { off: {}, old: [], ...store.read('space.json', {}) }
  }
  save() { this.store.write('space.json', this.s) }

  /** 界面说的话 */
  async do(m, chats) {
    if (!m.do) return this.emit({ e: 'space', list: this.list(chats) })
    if (m.do === 'on' ? !Object.hasOwn(this.s.off, m.p) : !this.now.has(m.p) && (this.list(chats), !this.now.has(m.p))) return // 只认列表里有的，别的文件不看也不开
    if (m.do === 'peek') return this.emit({ e: 'peek', p: m.p, m: m.m, big: m.big, ...await this.peek(m.p, !!m.big) })
    if (m.do === 'open') return file(m.p) && this.run('/usr/bin/open', [m.p], () => {})
    if (m.do === 'off') this.s.off[m.p] = Date.now(); else if (m.do === 'on') delete this.s.off[m.p]; else return
    this.save(); this.emit({ e: 'space', list: this.list(chats) })
  }

  /** 现在有哪些，新的在前。后来又改过的，算在最后改它的那段对话里；你自己本来就有的文件，改了也不算 */
  list(chats) {
    const told = this.s.old.map((o) => ({ ...o, f: { p: o.p, made: 1 } })), all = new Map(), out = []
    for (const c of chats) if (!c.plug) for (const z of c.items) if (z.k === 'ag') for (const f of z.files) if (!z.off?.includes(f.p) && good(f)) told.push({ f, at: z.at ?? c.at, id: c.id, z: z.id, j: z.job, a: z.a, ...(z.n && { who: z.n }), ws: c.ws, t: c.t, ...(c.tree?.dir && c.tree.n !== 0 && { in: at(c) }) })
    for (const { f, ...e } of told.sort((a, b) => a.at - b.at)) {
      const to = (p) => isAbsolute(p) ? p : join(e.in ?? e.ws, p), p = to(f.p), was = all.get(p) ?? (f.was && all.get(to(f.was)))
      if (f.was) all.delete(to(f.was)); if (f.gone) all.delete(p); else if (was || f.made) all.set(p, { ...e, p, born: f.made ? e.born ?? e.at : was.born, by: f.by, drew: f.drew })
    }
    for (const x of all.values()) { const k = kind(x.p), s = k && !(this.s.off[x.p] >= x.born) && file(x.p); if (s) out.push({ ...x, k, m: Math.round(s.mtimeMs), n: this.name(x.p, k, s.mtimeMs), size: s.size }) }
    // Codex 画好以后常会再拷一份到工作区里，同一张只收工作区里的
    const twin = (x) => x.drew && out.some((y) => y !== x && !y.drew && y.k === 'pic' && y.id === x.id && y.size === x.size); for (const x of out.filter(twin)) out.splice(out.indexOf(x), 1)
    this.now = new Set(out.map((x) => x.p)); return out.sort((a, b) => b.at - a.at)
  }
  /** 网页和文章用里面写的标题，比文件名好认 */
  name(p, k, m) {
    if (k !== 'page' && !/^(md|markdown)$/.test(ext(p))) return; const had = this.names.get(p); if (had?.m === m) return had.n
    let n; try { const x = head(p, 8192); n = (k === 'page' ? /<title[^>]*>([^<]+)/i.exec(x) : /^#{1,2}[ \t]+(.+?)[ \t#]*$/m.exec(body(x)))?.[1] } catch {}
    n = n?.replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, c) => ({ amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" })[c]).replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*`]|\s+/g, (c) => c.trim() ? '' : ' ').trim().slice(0, 80)
    if (!n || /^(document|untitled.*|index|title|(vite|react|next)\b.*|无标题)$/i.test(n)) n = undefined; this.names.set(p, { m, n }); return n
  }
  /** 对话要删了，东西还在，接着留在空间里 */
  keep(c, chats) {
    const mine = this.list(chats).filter((x) => x.id === c.id); if (!mine.length) return
    const p = new Set(mine.map((x) => x.p)); this.s.old = [...this.s.old.filter((o) => !p.has(o.p)), ...mine.map(({ p, at, born, a, who, ws, t, j }) => ({ p, at, born, a, ...(who && { who }), ws, t, j }))]; this.save()
  }

  /** 工作区换了文件夹，记着的位置一起换。东西没跟着搬过去的，还认原来的位置 */
  moved(from, to) {
    const at = (p) => p.startsWith(from + '/') ? to + p.slice(from.length) : p
    for (const [p, t] of Object.entries(this.s.off)) if (at(p) !== p) this.s.off[at(p)] ??= t
    this.s.old = this.s.old.map((o) => o.ws !== from ? o : { ...o, ws: to, p: file(at(o.p)) ? at(o.p) : o.p }); this.save()
  }

  /* 样子 */
  /** 一张小样子，big 是点开看的大的。返回 { url } 是图，{ x } 是文字（界面自己排），空的就是画不出来 */
  async peek(p, big) {
    const s = file(p), e = ext(p); if (!s) return { gone: true }
    try {
      if (TEXT.test(e)) return { x: body(head(p, Math.min(s.size, big ? 3e5 : 3000))) }
      if (TYPE[e] && s.size <= (big && e !== 'svg' ? 2e7 : 3e5)) return url(readFileSync(p), TYPE[e])
      const w = big ? 1600 : 640, key = createHash('sha1').update(p).digest('hex').slice(0, 20) + (big ? 'b' : 's'), f = join(this.dir, `${key}-${Math.round(s.mtimeMs)}-${s.size}`)
      if (!this.swept) this.sweep(); try { const d = readFileSync(f); utimesSync(f, new Date(), new Date()); return url(d) } catch {}
      if (this.bad.has(f)) return {}; const d = await this.wait(() => this.draw(p, e, w), big); if (!d) { if (!this.off) this.bad.add(f); return {} }
      for (const o of readdirSync(this.dir)) if (o.startsWith(key)) rmSync(join(this.dir, o), { force: true }) // 文件变过，旧的样子不要了
      writeFileSync(f + '.new', d, { mode: 0o600 }); renameSync(f + '.new', f); return url(d)
    } catch { return {} }
  }
  /** 用系统自带的：sips 缩图，qlmanage（“快速查看”）画网页、办公文档和影片。它画网页时不联网，也不跑脚本 */
  async draw(p, e, w) {
    const d = mkdtempSync(join(this.dir, 't-')), jpg = JPG.test(e), pic = KIND[e] === 'pic' && e !== 'svg'
    try {
      await new Promise((ok) => { const k = this.run(pic ? '/usr/bin/sips' : '/usr/bin/qlmanage', pic ? ['-Z', String(w), '-s', 'format', jpg ? 'jpeg' : 'png', p, '--out', join(d, 'a')] : ['-t', '-s', String(w), '-o', d, p], { timeout: WAIT, killSignal: 'SIGKILL' }, () => { this.kids.delete(k); ok() }); this.kids.add(k) })
      const f = readdirSync(d)[0]; return f && readFileSync(join(d, f))
    } finally { rmSync(d, { recursive: true, force: true }) }
  }
  /** 一次最多画两张，点开看的先画 */
  wait(f, first) {
    return new Promise((ok, no) => { this.line[first ? 'unshift' : 'push'](() => f().then(ok, no)); this.next() })
  }
  next() { while (this.busy < 2 && this.line.length) { this.busy++; this.line.shift()().finally(() => { this.busy--; this.next() }) } }
  sweep() {
    this.swept = true; mkdirSync(this.dir, { recursive: true, mode: 0o700 })
    for (const o of readdirSync(this.dir)) { const f = join(this.dir, o); try { if (Date.now() - lstatSync(f).mtimeMs > (o.startsWith('t-') ? 6e4 : KEEP)) rmSync(f, { recursive: true, force: true }) } catch {} }
  }
  quit() { this.off = true; this.line = []; for (const k of this.kids) k.kill('SIGKILL') }
}
const url = (d, t = d[0] === 0x89 ? 'image/png' : 'image/jpeg') => ({ url: `data:${t};base64,${d.toString('base64')}` })
