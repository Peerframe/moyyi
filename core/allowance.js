// 一次明确委托只有一份请求额度。撤销分组可能跨过重试，不能拿来当付费授权。
export function allowance(c) {
  const grant = c.grant ??= { id: crypto.randomUUID(), used: 0 }
  const base = grant.used
  if (grant.pending || (grant.max !== undefined && base >= grant.max)) return
  // 整段桥接运行独占余量。异常退出时保留预占，直到用户发起新的委托。
  grant.pending = true
  return {
    remaining: grant.max === undefined ? undefined : grant.max - base,
    limit(n) { grant.max = Math.min(grant.max ?? Infinity, base + n) },
    dispatched(n) { grant.used = Math.max(grant.used, base + n) },
    settle(clean) { if (clean) delete grant.pending },
  }
}

// 只缩减前文，当前指令、附件说明和交接任务不能被静默截短。序列化后计入转义字符。
export const inputBytes = text => Buffer.byteLength(JSON.stringify([{ type: 'text', text }]))
export function fitHandoff(header, rows, instruction, max, pinned = -1) {
  const join = history => [history && `${header}\n\n<earlier>\n${history}\n</earlier>`, instruction].filter(Boolean).join('\n\n')
  if (!rows.length) return instruction
  // 最后一次用户要求按原来的位置保留。先限制要拼接的字符数，避免复制整份超长历史。
  const keep = rows[pinned] ?? '', left = [], right = []
  let room = max, clipped = false
  for (let i = rows.length - 1; i >= 0; i--) {
    if (i === pinned) continue
    const row = rows[i], side = i > pinned ? right : left
    if (row.length > room) { if (room) side.push(row.slice(-room).toWellFormed()); clipped = true; break }
    side.push(row); room -= row.length
  }
  const before = left.reverse().join('\n\n'), after = right.reverse().join('\n\n')
  const combine = (...parts) => join(parts.filter(Boolean).join('\n\n'))
  const all = combine(before, keep, after)
  if (!clipped && inputBytes(all) <= max) return all
  const a = Array.from(before), b = Array.from(after)
  const wrap = n => combine('（已略去部分前文）', a.slice(Math.max(0, a.length + b.length - n)).join(''), keep, b.slice(Math.max(0, b.length - n)).join(''))
  let lo = 0, hi = a.length + b.length
  while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (inputBytes(wrap(mid)) <= max) lo = mid; else hi = mid - 1 }
  return lo ? wrap(lo) : combine(keep)
}
