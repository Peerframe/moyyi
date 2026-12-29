// Moyyi 自己存的东西各占多少地方。只数它自己的文件夹，你的工作区不算。
import { lstat, readdir } from 'node:fs/promises'
import { join } from 'node:path'

/** 一个文件夹实际占的字节。同一个文件有几个名字的只数一次 */
export async function size(dir, seen = new Set()) {
  let n = 0, l; try { l = await readdir(dir, { withFileTypes: true }) } catch { return 0 }
  for (const e of l) { const p = join(dir, e.name); if (e.isDirectory()) { n += await size(p, seen); continue } let s; try { s = await lstat(p) } catch { continue } if (s.nlink > 1) { const k = `${s.dev}:${s.ino}`; if (seen.has(k)) continue; seen.add(k) } n += s.blocks * 512 }
  return n
}
export async function room(dir) {
  const [prog, back, plug, ...chat] = await Promise.all(['programs', 'back', 'plugins', 'chats', 'pics', 'looks'].map((d) => size(join(dir, d))))
  return { dir, prog, back, plug, chat: chat.reduce((a, b) => a + b, 0) }
}
