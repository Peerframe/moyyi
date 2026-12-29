// 放回去。每一轮做完，变过的文件动手前的样子留一份在 Moyyi 自己的文件夹里，按内容存，一样的只存一份。
// 动之前先核对：文件还是它改完的那个样子才动，你后来又改过的不碰。换下来的也留着，所以能再放上来。
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, renameSync, rmdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { inside } from './safe.js'

export const BIG = 20e6 // 再大的文件不留

export class Back {
  constructor(dir) { this.dir = dir }
  /** 一个文件的样子：内容的指纹，后面带 x 是能执行，带 l 是链接，没有这个文件是空的。说不清的（文件夹、太大、读不了）是 undefined。给了 id 就留一份 */
  look(f, id) {
    let s, d; try { s = lstatSync(f) } catch (e) { return /^(ENOENT|ENOTDIR)$/.test(e.code) ? '' : undefined }
    if (s.isDirectory()) return '' // 这个名字现在是文件夹，也就是没有这个文件
    const link = s.isSymbolicLink(); if (!link && (!s.isFile() || s.size > BIG)) return
    try { d = link ? Buffer.from(readlinkSync(f)) : readFileSync(f) } catch { return }
    if (d.length < 300 && d.toString().startsWith('version https://git-lfs')) return // 只是个指路的条子，真的内容不在这里
    const h = createHash('sha1').update(d).digest('hex'), to = id && join(this.dir, id, h)
    if (to && !existsSync(to)) { mkdirSync(dirname(to), { recursive: true, mode: 0o700 }); writeFileSync(to + '.new', d, { mode: 0o600 }); renameSync(to + '.new', to) }
    return h + (link ? 'l' : s.mode & 0o111 ? 'x' : '')
  }
  put(id, f, to) {
    if (!to) return rmSync(f, { force: true })
    const d = readFileSync(join(this.dir, id, to.slice(0, 40))), t = `${f}.moyyi-${process.pid}`; let m = 0o644; try { const s = lstatSync(f); if (s.isFile()) m = s.mode & 0o666 } catch {}
    mkdirSync(dirname(f), { recursive: true }); rmSync(t, { force: true })
    try { if (to[40] === 'l') symlinkSync(d.toString(), t); else writeFileSync(t, d, { mode: to[40] === 'x' ? m | (m & 0o444) >> 2 : m }); renameSync(t, f) } catch (e) { rmSync(t, { force: true }); throw e }
  }
  /** 一批文件从 from 的样子变到 to 的样子。at 是这件事开始的时候，那以后新建、现在空了的文件夹也收走。返回 { ok: [路径], left: [{ p, x }] } */
  turn(id, ws, list, at = Infinity) {
    const ok = [], left = [], go = list.filter(({ p, from }) => { const f = join(ws, p), x = !inside(dirname(f), ws) ? '已不在工作区中' : this.look(f, id) !== from ? '之后又有改动' : ''; if (x) left.push({ p, x }); return !x })
    const put = ({ p, to }) => { try { this.put(id, join(ws, p), to); ok.push(p) } catch { left.push({ p, x: '无法写入' }) } }, gone = go.filter((f) => !f.to)
    // 先删，收走空文件夹，再写：文件和文件夹互换过的也能换回来
    gone.forEach(put); for (const { p } of gone) try { for (let d = dirname(join(ws, p)); d !== ws && d.startsWith(ws) && statSync(d).birthtimeMs >= at; d = dirname(d)) rmdirSync(d) } catch {}
    go.filter((f) => f.to).forEach(put); return { ok, left }
  }
  /** 用不着的清掉 */
  sweep(id, list) { const keep = new Set(list.flatMap((f) => [f.b, f.a]).filter(Boolean).map((x) => x.slice(0, 40))); let d; try { d = readdirSync(join(this.dir, id)) } catch { return } for (const f of d) if (!keep.has(f)) rmSync(join(this.dir, id, f), { force: true }) }
  remove(id) { rmSync(join(this.dir, id), { recursive: true, force: true }) }
}
