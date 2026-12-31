// 测试用：在这台电脑上装成一个按量计费的服务（OpenAI 兼容）。不联网，不花钱。它听到了什么都记在 seen 里
import { createServer } from 'node:http'

/** key 是它认的密钥；list 不给就是没有模型列表；state 里可以随时换：broke 没钱，loop 一直要跑命令，big 这句话用了多少 */
export async function fakeService({ key = 'sk-good-1234', list = [{ id: 'kimi-k3.1-pro', context_length: 200000 }, { id: 'glm-5.2' }, { id: 'text-embedding-3' }] } = {}) {
  const seen = [], tries = [], state = { key, broke: false, loop: false, big: 900 }
  const s = createServer((q, r) => {
    let b = ''; q.on('data', (d) => { b += d }).on('end', () => {
      const say = (n, o) => { r.writeHead(n, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)) }; tries.push(`${q.method} ${q.url}`)
      if (!q.url.startsWith('/v1/')) return say(404, { error: { message: 'no such path' } }); if (q.headers.authorization !== `Bearer ${state.key}`) return say(401, { error: { message: 'invalid api key' } })
      if (q.url === '/v1/models') return list ? say(200, { object: 'list', data: list }) : say(404, { error: { message: 'not found' } })
      const m = JSON.parse(b || '{}'); if (!m.model) return say(400, { error: { message: 'model is required' } }); seen.push(m); if (state.broke) return say(402, { error: { message: 'Insufficient Balance' } })
      const last = m.messages.findLast((x) => x.role === 'user')?.content, said = typeof last === 'string' ? last : (last ?? []).map((x) => x.text ?? '').join('\n'), base = { id: 'x', object: 'chat.completion.chunk', model: m.model }, send = (o) => r.write(`data: ${JSON.stringify({ ...base, ...o })}\n\n`)
      r.writeHead(200, { 'content-type': 'text/event-stream' })
      if (state.loop && m.tools?.length && m.tool_choice !== 'none') { send({ choices: [{ index: 0, delta: { role: 'assistant', tool_calls: [{ index: 0, id: `c${seen.length}`, type: 'function', function: { name: 'list', arguments: '{"path":"."}' } }] }, finish_reason: null }] }); send({ choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }] }) }
      else { send({ choices: [{ index: 0, delta: { role: 'assistant', content: `收到：${said.split('\n')[0].slice(0, 40)}` }, finish_reason: null }] }); send({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] }) }
      send({ choices: [], usage: { prompt_tokens: state.big, completion_tokens: 20, total_tokens: state.big + 20 } }); r.end('data: [DONE]\n\n')
    })
  })
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); return { url: `http://127.0.0.1:${s.address().port}`, seen, tries, state, close: () => s.close() }
}
