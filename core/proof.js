// 按同一次运行的快照核实每笔改动。不能从工具参数、输出文本或一轮最终差异推断归属。
// 连续性与落盘前重查参考 VS Code agentHostFileEditRevert，来源见 docs/结构.md。
export function verifiedEdit(receipts, path, before, after) {
  if (!receipts.length || !after.hash || !before) return
  const first = receipts[0], ids = new Set()
  const valid = pair => Array.isArray(pair) && pair.length === 2 && pair.every(Number.isSafeInteger)
  let hash = before.hash, mode = first.beforeMode, identity = first.beforeIdentity
  if (hash === null ? mode !== null : !Number.isInteger(mode) || !!(mode & 0o111) !== !!(before.mode & 0o111)) return
  for (const r of receipts) {
    if (!valid(r.afterIdentity) || (hash === null ? r.beforeIdentity !== null :
        !valid(r.beforeIdentity) || !identity || identity[0] !== r.beforeIdentity[0] || identity[1] !== r.beforeIdentity[1])) return
    if (r.path !== path || !r.runId || r.runId !== first.runId || !r.effectId || r.id !== r.effectId || ids.has(r.id) ||
        r.beforeHash !== hash || r.beforeMode !== mode || !r.afterHash || !Number.isInteger(r.afterMode) ||
        r.afterMode < 0 || r.afterMode > 0o777) return
    ids.add(r.id); hash = r.afterHash; mode = r.afterMode; identity = r.afterIdentity
  }
  if (hash === after.hash && mode === after.mode && identity[0] === after.dev && identity[1] === after.ino)
    return { beforeMode: first.beforeMode, afterMode: mode, identity, startIdentity: first.beforeIdentity, snapshots: [...ids] }
}
