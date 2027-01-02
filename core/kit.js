// 下载 Harness。只下载这里写明的那一个文件，内容对得上才安装；装在 Moyyi 自己的文件夹里，不动电脑上别处的。
import { createHash, randomBytes } from 'node:crypto'
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { newer } from './agents.js'
import { ask, find, version } from './util.js'

/** 用哪一版。Harness 发布了能接服务的新版本，就把版本、地址和 SHA-256 填在这里；空着就是还没有可以下载的 */
export const KIT = { v: '', url: '', sha: '' }
const NODE = 26, MOST = 32 * 1024 * 1024
const bad = (at, x) => Object.assign(new Error(x), { at, x })

export class Kit {
  constructor({ dir, env, path, from = KIT }) { Object.assign(this, { dir, env, path, from }); mkdirSync(dir, { recursive: true, mode: 0o700 }); this.clean() }
  own() { return readdirSync(this.dir).filter((d) => /^harness-\d/.test(d)).sort((a, b) => newer(a.slice(8), b.slice(8)) ? -1 : 1).map((d) => join(this.dir, d, 'node_modules/.bin/moyyi-harness')).filter((f) => existsSync(f)) }
  mine(bin) { return !!bin?.startsWith(this.dir + '/') }
  /** 只留最新的一个。正在用的旧版等下次打开再清 */
  clean() { const keep = this.own()[0]; for (const d of readdirSync(this.dir)) if (/^harness-/.test(d) && !keep?.startsWith(join(this.dir, d) + '/')) rmSync(join(this.dir, d), { recursive: true, force: true }) }
  /** 用哪个：自己下载的，或者电脑上装的，哪个新用哪个 */
  async pick() {
    const l = [this.own()[0], find('moyyi-harness', this.path)].filter(Boolean); if (l.length < 2) return l[0]
    const [a, b] = await Promise.all(l.map(async (f) => version(await ask(f, ['--version'], this.env)))); return newer(b, a) ? l[1] : l[0]
  }
  /** 下载、核对、安装。几处同时要，做的是同一次。没做成就抛出 { at, x } */
  get() { return this.now ??= this.load().finally(() => { this.now = undefined }) }
  async load() {
    const { v, url, sha } = this.from, node = find('node', this.path), has = node && version(await ask(node, ['--version'], this.env)), npm = find('npm', this.path)
    if (!has || parseInt(has) < NODE) throw bad('node', has ? `Harness 需要 Node ${NODE} 或更高版本，这台电脑上是 ${has.split('.').slice(0, 2).join('.')}。` : `Harness 需要 Node ${NODE} 或更高版本。`)
    if (!npm) throw bad('node', '找不到 npm，请重新安装 Node。')
    if (!url) throw bad('get', '暂时没有可以下载的 Harness，请稍后再试。')
    const ac = this.ac = new AbortController(), t = setTimeout(() => ac.abort(), 3e5).unref(), d = join(this.dir, `harness-new-${randomBytes(4).toString('hex')}`), to = join(this.dir, `harness-${v}`)
    try {
      let data; try { const r = await fetch(url, { signal: ac.signal }); if (!r.ok || Number(r.headers.get('content-length')) > MOST) throw 0; data = Buffer.from(await r.arrayBuffer()) } catch { throw bad('get', '无法连接 GitHub，请检查网络后重新下载。') }
      if (createHash('sha256').update(data).digest('hex') !== sha) throw bad('get', '下载的文件不完整，已经删除，请重新下载。')
      mkdirSync(d, { recursive: true, mode: 0o700 }); writeFileSync(join(d, 'package.json'), '{"private":true}'); writeFileSync(join(d, 'harness.tgz'), data)
      // 不跑任何安装脚本。它用到的几个包从 npm 取，版本和校验值写在它自己的清单里
      const ok = await new Promise((done) => execFile(npm, ['install', '--ignore-scripts', '--omit=dev', '--no-audit', '--no-fund', '--no-package-lock', '--loglevel=error', './harness.tgz'], { cwd: d, env: { ...this.env, npm_config_update_notifier: 'false' }, signal: ac.signal, maxBuffer: 1e7 }, (e, _o, x) => { if (e) process.stderr.write(`Harness: ${String(x).slice(-1000)}\n`); done(!e) }))
      if (!ok) throw bad('get', '无法安装 Harness，请检查网络后重新下载。')
      rmSync(join(d, 'harness.tgz')); const bin = join(d, 'node_modules/.bin/moyyi-harness')
      if (!existsSync(bin) || version(await ask(bin, ['--version'], this.env)) !== v) throw bad('get', '下载的 Harness 无法运行，请重新下载。')
      rmSync(to, { recursive: true, force: true }); renameSync(d, to); return join(to, 'node_modules/.bin/moyyi-harness')
    } finally { clearTimeout(t); rmSync(d, { recursive: true, force: true }) }
  }
  drop() { for (const d of readdirSync(this.dir)) if (/^harness-/.test(d)) rmSync(join(this.dir, d), { recursive: true, force: true }) }
  quit() { this.ac?.abort() }
}
