// 用哪个版本的 claude 和 codex。Moyyi 自己留一份正在用的，别家自己更新了也不受影响；
// 看到电脑上有新版，先带着你的插件试一遍，合得上才让你换，换了也能退回来。
// 复制走的是苹果文件系统的“写时复制”，刚复制时不占地方；电脑上那份更新以后，留着的旧版才占，一个约 300 MB。
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join, relative } from 'node:path'
import { AG, FREE, installed, newer } from './agents.js'
import { trial } from './trial.js'
import { ask, find, version, wider } from './util.js'

/** 要整个带走的是哪个文件夹：Codex 桌面版自带的一套，或者 npm 装的那个包；别的就是单个文件 */
const whole = (r) => /^(.*\/codex-cli)\/CodexCLI\.app\//.exec(r)?.[1] ?? /^(.*?\/node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(r)?.[1] ?? r

export class Keep {
  constructor({ dir, env, path, plugs, ags = FREE }) { Object.assign(this, { dir, env, path, plugs, ags, seen() {}, put() {}, no: new Set(), ac: new AbortController(), line: Promise.resolve() }); mkdirSync(dir, { recursive: true, mode: 0o700 }); this.f = join(dir, 'programs.json'); try { this.rec = JSON.parse(readFileSync(this.f, 'utf8')) } catch { this.rec = {} } }
  save() { writeFileSync(this.f + '.new', JSON.stringify(this.rec), { mode: 0o600 }); renameSync(this.f + '.new', this.f); this.seen() }
  /** 要退出了：还在复制、检查、试跑的都停下，临时的东西清掉 */
  quit() { this.off = true; this.ac.abort(); this.stop?.() }
  /** 现在该用的程序。第一次先用电脑上装的那个，留一份的事放到后台：系统要把新复制的程序查一遍，得好几秒 */
  async open() {
    // 按量计费的那个不留副本，直接用电脑上装的
    const paid = Object.keys(AG).filter((a) => AG[a].paid).map((a) => [a, find(AG[a].cmd, this.path)])
    return Object.fromEntries(paid.concat(await Promise.all(this.ags.map(async (a) => {
      const r = this.rec[a]; if (r) delete r.busy; if (r?.now && existsSync(r.now.bin) && AG[a].at(this.path).length) return [a, r.now.bin]
      delete this.rec[a]; return [a, (await installed(a, this.path, this.env))?.bin] // 你卸掉了，留着的也不用
    }))))
  }
  /** 没装的，再找一遍：可能刚在终端里装好 */
  async seek(l) { this.path = this.env.PATH = wider(this.path); return Object.fromEntries(await Promise.all(l.map(async (a) => [a, (await installed(a, this.path, this.env))?.bin]))) }
  /** 留一份。复制过去跑不起来的（少见的装法）就不留，直接用电脑上那个 */
  async take(a, { bin, v }) {
    if (!v) return; const d = join(this.dir, `${a}-${v}`), r = realpathSync(bin), src = whole(r), top = join(d, src === r ? AG[a].cmd : basename(src)), to = src === r ? top : join(top, relative(src, r)), ok = async () => version(await ask(to, ['--version'], this.env, this.ac.signal)) === v
    if (existsSync(to) && await ok()) return { v, bin: to }
    rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true, mode: 0o700 }); await new Promise((f) => execFile('/bin/cp', ['-cR', src, top], { signal: this.ac.signal }, f)); if (existsSync(to) && await ok()) return { v, bin: to }
    rmSync(d, { recursive: true, force: true })
  }
  /** 看看电脑上有没有更新的，有就试。同一版、同样的插件只试一次 */
  check() { return this.line = this.line.then(async () => { for (const a of this.ags) await this.one(a) }).catch((e) => process.stderr.write(e.stack + '\n')) }
  async one(a) {
    if (this.off) return; const r = this.rec[a], f = await installed(a, this.path, this.env)
    if (!r?.now) { if (!f?.v || this.no.has(f.v)) return; const now = await this.take(a, f); if (this.off) return; if (!now) return void this.no.add(f.v); this.rec[a] = { now }; this.clean(a); this.save(); return this.put(a, now.bin) }
    if (!f?.v || !newer(f.v, r.now.v)) { if (r.up) { delete r.up; this.save() } return }
    const key = f.v + ' ' + this.plugs.stamp(); if (r.up?.key === key) return
    r.busy = f.v; this.seen(); let up
    try {
      const got = await this.take(a, f); if (!got) return; const n = this.plugs.all.filter((p) => p.on).length, go = (bin) => trial({ a, bin, env: this.env, plugs: this.plugs, hold: (f) => { this.stop = f } })
      let { why, bad } = await go(got.bin)
      if (this.off) return
      // 在现在的版本里也一样不行的，不算在新版头上
      if (why || bad.length) { const o = await go(r.now.bin), old = new Set(o.bad.map((b) => b.id)); if (o.why && o.why === why) why = undefined; bad = bad.filter((b) => !old.has(b.id)) }
      if (this.off) return; up = { ...got, key, n, ...(why ? { why } : {}), ...(bad.length ? { bad } : {}) }
    } finally { delete r.busy; if (up) r.up = up; if (!this.off) { this.clean(a); this.save() } }
  }
  /** 只留在用的、上一个、试过等着换的 */
  clean(a) { const r = this.rec[a], keep = new Set([r.now, r.prev, r.up].filter(Boolean).map((x) => `${a}-${x.v}`)); for (const d of readdirSync(this.dir)) if (d.startsWith(a + '-') && !keep.has(d)) rmSync(join(this.dir, d), { recursive: true, force: true }) }
  /** 换到试过的新版。返回新程序的位置 */
  swap(a) { const r = this.rec[a], u = r?.up; if (!u || u.why || u.bad || r.busy || !existsSync(u.bin)) return; this.rec[a] = { now: { v: u.v, bin: u.bin }, prev: r.now }; this.clean(a); this.save(); return u.bin }
  /** 退回上一个。退下来的那个留着，想换随时再换 */
  back(a) { const r = this.rec[a]; if (!r?.prev || r.busy || !existsSync(r.prev.bin)) return; this.rec[a] = { now: r.prev, up: { ...r.now, key: r.now.v + ' ' + this.plugs.stamp(), n: this.plugs.all.filter((p) => p.on).length, left: 1 } }; this.save(); return r.prev.bin }
  /** 给界面看的 */
  view(a) { const r = this.rec[a]; if (!r) return; const u = r.up; return { busy: r.busy, n: r.busy ? this.plugs.all.filter((p) => p.on).length : u?.n, prev: r.prev?.v, up: u && { v: u.v, why: u.why, bad: u.bad, left: u.left } } }
}
