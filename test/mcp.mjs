// 测试用的连接器：两个工具，不联网
import { createInterface } from 'node:readline'
const s = (o) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n')
createInterface({ input: process.stdin }).on('line', (l) => { const m = JSON.parse(l); if (m.method === 'initialize') s({ id: m.id, result: { protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 't', version: '1' } } }); else if (m.method === 'tools/list') s({ id: m.id, result: { tools: [{ name: 'poke', description: 'x', inputSchema: { type: 'object', properties: {} } }, { name: 'look', description: 'y', inputSchema: { type: 'object', properties: {} } }] } }); else if (m.id !== undefined) s({ id: m.id, result: {} }) })
