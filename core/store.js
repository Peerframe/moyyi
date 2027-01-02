import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Back } from './back.js'
import { why } from './util.js'

/** 每段对话一个 JSON 文件，设置一个文件。先写旁边再换上去，写到一半断电也不坏。 */
export class Store {
  constructor(dir) {
    this.dir = dir; this.wait = new Map(); this.bad = new Set(); this.snaps = join(dir, 'snaps'); this.back = new Back(join(dir, 'back'))
    // 上次万一是崩掉的，文件状态会留在这里，先清掉
    rmSync(this.snaps, { recursive: true, force: true }); for (const d of ['chats', 'snaps']) mkdirSync(join(dir, d), { recursive: true, mode: 0o700 })
  }
  read(f, or) { try { return JSON.parse(readFileSync(join(this.dir, f), 'utf8')) } catch { return or } }
  write(f, o) { const p = join(this.dir, f), t = p + '.new'; writeFileSync(t, JSON.stringify(o), { mode: 0o600 }); renameSync(t, p) }
  chats() { return readdirSync(join(this.dir, 'chats')).filter((f) => f.endsWith('.json')).map((f) => this.read('chats/' + f)).filter((c) => c?.id && Array.isArray(c.items)) }
  /** 过程里改得很密，攒半秒写一次 */
  later(c) { const f = () => this.now(c); if (!this.wait.has(c.id)) this.wait.set(c.id, { f, t: setTimeout(f, 500) }) }
  now(c) { this.sure(c.id, () => this.write(`chats/${c.id}.json`, c)) }
  /** 写不进去（磁盘满了之类的）就告诉你，过几秒再写，写成为止。k 是在写哪一份 */
  sure(k, write) {
    this.drop(k); const f = () => this.sure(k, write)
    try { write(); if (this.bad.delete(k) && !this.bad.size) this.told?.('') } catch (e) { this.bad.add(k); this.told?.(why(e)); this.wait.set(k, { f, t: setTimeout(f, 5000).unref() }) }
  }
  drop(k) { clearTimeout(this.wait.get(k)?.t); this.wait.delete(k) }
  /** 图片单独放，对话文件不会越来越胖 */
  pic(id, name, data) { const d = join(this.dir, 'pics', id); mkdirSync(d, { recursive: true, mode: 0o700 }); writeFileSync(join(d, name), data, { mode: 0o600 }) }
  /** 分叉时，图片跟着复制一份 */
  twin(a, b) { const d = join(this.dir, 'pics', a); if (existsSync(d)) cpSync(d, join(this.dir, 'pics', b), { recursive: true }) }
  picAt(id, name) { return join(this.dir, 'pics', id, name) }
  seePic(id, name) { try { return readFileSync(this.picAt(id, name)) } catch {} }
  remove(id) { this.drop(id); if (this.bad.delete(id) && !this.bad.size) this.told?.(''); this.back.remove(id); rmSync(join(this.dir, 'chats', id + '.json'), { force: true }); rmSync(join(this.dir, 'pics', id), { recursive: true, force: true }) }
  flush() { for (const [k, { f }] of [...this.wait]) { f(); clearTimeout(this.wait.get(k)?.t) } }
}
