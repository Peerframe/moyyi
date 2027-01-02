// 测试用：真的 moyyi-harness 程序，模型换成 fake-model.js 里的假模型。不联网，不读密钥
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { find } from '../core/util.js'

/** TEST_HARNESS 指定用哪个；没给就在 PATH 里找，找不到就跳过这些测试 */
export const real = process.env.TEST_HARNESS || find('moyyi-harness', process.env.PATH)
const host = (ws, dir, max) => `
import { appendFileSync } from 'node:fs'
import { plan } from ${JSON.stringify(new URL('./fake-model.js', import.meta.url).href)}
const WS = ${JSON.stringify(ws)}, usage = { status: 'final', inputTokens: 100, outputTokens: 10, cacheReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: 0 }, origin = { provider: 'fake', model: 'fake-harness' }
const text = (m) => m.content.filter((p) => p.type === 'text' && !p.text.startsWith('Runtime notice')).map((p) => p.text).join('\\n').split('\\nRuntime notice')[0]
let k = 0
async function* stream(q, signal) {
  const bad = (kind, message) => ({ type: 'error', error: { kind, message, partialOutput: false, usage } })
  if (signal.aborted) return yield bad('cancelled', 'aborted')
  const us = q.messages.filter((m) => m.role === 'user' && text(m).trim() && !text(m).includes('"callId":"')), said = text(us.at(-1)), n = q.messages.slice(q.messages.lastIndexOf(us.at(-1))).flatMap((m) => m.content).filter((p) => p.type === 'tool_result').length
  appendFileSync(${JSON.stringify(join(dir, 'seen'))}, JSON.stringify({ said, n, choice: q.toolChoice, tools: q.tools.map((t) => t.name), system: q.system.map((p) => p.text).join('\\n') }) + '\\n')
  if (said.includes('余额')) return yield bad('auth', 'DeepSeek account balance is unavailable')
  if (said === '写后等待' && n < 2) { yield* n ? tool('shell', { command: 'mkdir -p other' }) : tool('create', { path: 'fresh.txt', text: 'agent' }); return }
  if (said === '截断') { yield { type: 'part_completed', index: 0, part: { type: 'text', text: '半截正文' } }; return yield { type: 'completed', stopReason: 'max_tokens', providerStopReason: null, usage } }
  if (said.includes('一直做')) { yield* tool('list', { path: '.' }); return }
  const p = plan(said, n, q.messages.map(text).join('\\n') + '\\n', WS, '', 'harness')
  if (p.say) { for (let i = 0; i < p.say.length; i += 6) { yield { type: 'text_delta', index: 0, text: p.say.slice(i, i + 6) } } yield { type: 'part_completed', index: 0, part: { type: 'text', text: p.say } } }
  if (!p.tool) return yield { type: 'completed', stopReason: 'end_turn', providerStopReason: null, usage }
  const [t, a, v] = p.tool, rel = (f) => f.startsWith(WS + '/') ? f.slice(WS.length + 1) : f
  yield* t === 'Bash' ? tool('shell', { command: a.command }) : t === 'Write' ? tool('create', { path: rel(a.file_path), text: a.content }) : t === 'Edit' ? tool('edit', { path: rel(a.file_path), oldText: a.old_string, newText: a.new_string }) : t === 'Mcp' ? tool('mcp__' + a, v ?? {}) : tool('read', { path: rel(a.file_path ?? 'README.md') })
}
async function* tool(name, args) { const id = 'call:' + process.pid + ':' + k++; yield { type: 'part_completed', index: 1, part: { type: 'tool_call', callId: id, providerCallId: id, providerItemId: null, name, rawArguments: JSON.stringify(args), argumentsSource: 'verbatim' } }; yield { type: 'completed', stopReason: 'tool_use', providerStopReason: null, usage } }
const profile = { origin, contextWindowTokens: 200000, maxOutputTokens: 8000, parallelToolCalls: true, reasoning: 'none', promptCache: 'none', editFormat: 'search_replace' }
export default { model: origin, limits: { maxModelRequests: ${max} }, plugins: [{ plugin: { name: 'provider-fake', apiVersion: 1, setup(h) { h.registerModelProvider({ id: 'fake', models: [profile], createClient: () => ({ stream }) }) } } }] }
`
/** 在 root 里放一份设置，返回程序的位置和它听到过的话 */
export function fakeHarness(root, ws, max = 8, set = true) {
  const dir = join(root, 'harness'), bin = join(root, 'moyyi-harness'); mkdirSync(dir, { recursive: true, mode: 0o700 }); if (set) writeFileSync(join(dir, 'host.mjs'), host(ws, dir, max))
  writeFileSync(bin, `#!/bin/sh\nexec ${JSON.stringify(real)} "$@" --home ${JSON.stringify(dir)}\n`); chmodSync(bin, 0o755)
  return { bin, seen: () => { try { return readFileSync(join(dir, 'seen'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)) } catch { return [] } } }
}
