import { homedir } from 'node:os'
import { lookClaude, modelsClaude, runClaude } from './claude.js'
import { lookCodex, modelsCodex, runCodex } from './codex.js'
import { lookHarness, runHarness } from './harness.js'
import { ask, find, version } from './util.js'

/** Codex 桌面版里自带的程序，常比命令行装的新。太旧的用不了新模型 */
const DESK = ['ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex', 'Codex.app/Contents/Resources/codex'].flatMap((f) => [`/Applications/${f}`, `${homedir()}/Applications/${f}`])

/** 能接的 Agent。再接一家，就照 runClaude 写一个，加在这里。paid 是按量计费的：默认关着，只在你指名时才用，绝不自动换过去 */
export const AG = { claude: { cmd: 'claude', run: runClaude, look: lookClaude, models: modelsClaude }, codex: { cmd: 'codex', also: DESK, run: runCodex, look: lookCodex, models: modelsCodex }, harness: { cmd: 'moyyi-harness', run: runHarness, look: lookHarness, paid: true } }
/** 走会员的那几家 */
export const FREE = Object.keys(AG).filter((a) => !AG[a].paid)
for (const g of Object.values(AG)) g.at = (path) => [find(g.cmd, path), ...(g.also ?? []).map((f) => find(f, ''))].filter(Boolean) // 电脑上装在哪几处

const part = (v) => String(v ?? '').split(/[.-]/).map((x) => /^\d+$/.test(x) ? Number(x) : x)
/** a 是不是比 b 新。0.180.0 比 0.180.0-alpha.5 新 */
export function newer(a, b) {
  const x = part(a), y = part(b)
  for (let i = 0; i < Math.max(x.length, y.length); i++) { if (x[i] === y[i]) continue; if (x[i] === undefined) return typeof y[i] === 'string'; if (y[i] === undefined) return typeof x[i] === 'number'; return typeof x[i] === typeof y[i] ? x[i] > y[i] : typeof x[i] === 'number' }
  return false
}
/** 电脑上装的那个。装了几个就用最新的，返回 { bin, v } */
export async function installed(a, path, env) {
  const v = await Promise.all(AG[a].at(path).map(async (f) => ({ bin: f, v: version(await ask(f, ['--version'], env)) })))
  return v.reduce((m, x) => !m || newer(x.v, m.v) ? x : m, undefined)
}
/** 每个 Agent 的程序在哪 */
export const locate = async (path, env) => Object.fromEntries(await Promise.all(Object.keys(AG).map(async (a) => [a, (await installed(a, path, env))?.bin])))
