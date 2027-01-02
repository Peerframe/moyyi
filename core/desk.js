// Moyyi 自带的和插件的工具，都从这里递给 Agent。每一轮开一个本机套接字，用完就关；两家都用系统自带的 nc 接上，不开网络端口，也不多装东西。
// 说的是 MCP：一行一条 JSON。
import { randomBytes } from 'node:crypto'
import { rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { lines } from './util.js'

/** list() 返回这一轮能用的工具，run(名字, 参数) 去做，返回一段话或者 { bad: 为什么没做成 } */
export function desk(list, run) {
  const at = join(tmpdir(), `moyyi-${randomBytes(12).toString('hex')}.sock`), open = new Set(), all = list().catch(() => [])
  const DO = {
    initialize: (p) => ({ protocolVersion: p.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'moyyi', version: '1' } }),
    ping: () => ({}),
    'tools/list': async () => ({ tools: (await all).map((t) => ({ name: t.n, title: t.t, description: t.about, inputSchema: t.in, annotations: { title: t.t, readOnlyHint: !!t.read, destructiveHint: !!t.ask, openWorldHint: false } })) }),
    'tools/call': async (p) => { const r = await run(p.name, p.arguments ?? {}); return { content: [{ type: 'text', text: r.bad ?? r }], ...(r.bad ? { isError: true } : {}) } },
  }
  const srv = createServer((s) => {
    open.add(s); s.on('close', () => open.delete(s)).on('error', () => {}); const out = (o) => { if (!s.destroyed) s.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n') }
    lines(s, async ({ id, method, params }) => { if (id === undefined || !method) return; if (!Object.hasOwn(DO, method)) return out({ id, error: { code: -32601, message: method } }); try { out({ id, result: await DO[method](params ?? {}) }) } catch (e) { out({ id, error: { code: -32603, message: e.message } }) } })
  })
  srv.on('error', () => {}); srv.listen(at)
  return { at, all, close: () => { srv.close(); for (const s of open) s.destroy(); rmSync(at, { force: true }) } }
}
/** 两家怎么接上它 */
export const NC = (at) => ({ command: '/usr/bin/nc', args: ['-U', at] })
