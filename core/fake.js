// 冒充两家的模型接口。真的 claude 和 codex 程序连到这里，不花额度，也不用登录。试新版和测试都用它。
import { mkdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'

const text = (c) => typeof c === 'string' ? c : c.filter((x) => x.type === 'text').map((x) => x.text).join('\n')

/** 给 codex 用的临时设置：接到假模型，工具的样子和真的一样 */
export function codexHome(dir, url) {
  mkdirSync(dir, { recursive: true })
  const m = { slug: 'fake-codex', display_name: 'Fake', description: '', default_reasoning_level: 'medium', supported_reasoning_levels: [{ effort: 'medium', description: '' }], shell_type: 'unified_exec', visibility: 'list', supported_in_api: true, priority: 1, additional_speed_tiers: [], service_tiers: [], availability_nux: null, upgrade: null, base_instructions: '你是 Codex。', supports_reasoning_summaries: false, support_verbosity: false, default_verbosity: null, apply_patch_tool_type: 'freeform', web_search_tool_type: 'text', truncation_policy: { mode: 'tokens', limit: 10000 }, supports_parallel_tool_calls: false, supports_image_detail_original: true, context_window: 272000, max_context_window: 272000, effective_context_window_percent: 95, experimental_supported_tools: [], input_modalities: ['text', 'image'], supports_search_tool: false, tool_mode: 'code_mode_only' }
  writeFileSync(join(dir, 'models.json'), JSON.stringify({ models: [m, { ...m, slug: 'fake-more', display_name: 'Fake More', priority: 2, default_reasoning_level: 'high', supported_reasoning_levels: ['low', 'high'].map((effort) => ({ effort, description: '' })) }] }))
  writeFileSync(join(dir, 'config.toml'), `model = "fake-codex"\nmodel_provider = "fake"\nmodel_catalog_json = "${join(dir, 'models.json')}"\n[model_providers.fake]\nname = "fake"\nbase_url = "${url}/v1"\nwire_api = "responses"\nrequest_max_retries = 0\nstream_max_retries = 0\n`)
}
/** Codex 那边：一段小代码里调用工具 */
async function answerCodex(b, r, json, { seen, state, plan, odd }) {
  let n = 0, said = '', pics = []; const flat = (c) => typeof c === 'string' ? c : (c ?? []).map((x) => x.text ?? '').join('\n')
  for (const m of [...b.input].reverse()) { if (/_output$/.test(m.type)) { n++; continue } if (m.role !== 'user') continue; const t = flat(m.content); if (/^<environment_context|^# AGENTS/.test(t)) continue; pics = (m.content ?? []).filter((x) => x.type === 'input_image'); said = t; break }
  const all = b.input.map((m) => flat(m.content)).join('\n') + '\n'; seen.push({ who: 'codex', said, all, n, model: b.model, effort: b.reasoning?.effort, out: JSON.stringify(b.input.findLast((m) => /_output$/.test(m.type))?.output ?? ''), told: b.input.filter((m) => m.role === 'developer').map((m) => flat(m.content)).join('\n'), tools: JSON.stringify(b.input.find((m) => m.type === 'additional_tools') ?? b.tools ?? []) })
  const no = odd?.('codex', said, n); if (no) return json(no.code, no.body)
  const p = plan(said, n, all, 'codex', pics.map(() => 'image'), !!b.text?.format), id = String(process.hrtime.bigint())
  r.writeHead(200, { 'content-type': 'text/event-stream', ...state.head }); const ev = (type, d) => r.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`); ev('response.created', { response: { id: 'resp_' + id } })
  if (p.say) {
    const item = { type: 'message', role: 'assistant', id: 'msg_' + id, content: [] }; ev('response.output_item.added', { output_index: 0, item })
    for (let k = 0; k < p.say.length; k += 6) { ev('response.output_text.delta', { item_id: item.id, output_index: 0, content_index: 0, delta: p.say.slice(k, k + 6) }); await new Promise((f) => setTimeout(f, 5)) }
    ev('response.output_item.done', { output_index: 0, item: { ...item, content: [{ type: 'output_text', text: p.say }] } })
  }
  if (p.tool) {
    const [name, a, v = {}] = p.tool, id1 = 'c_' + id, patch = (t) => `const r = await tools.apply_patch(${JSON.stringify(`*** Begin Patch\n${t}\n*** End Patch`)}); text(r)`
    const input = name === 'Write' ? patch(`*** Add File: ${a.file_path}\n${a.content.replace(/\n$/, '').split('\n').map((l) => '+' + l).join('\n')}`) : name === 'Edit' ? patch(`*** Update File: ${a.file_path}\n@@\n-${a.old_string}\n+${a.new_string}`) : name === 'Mcp' ? `const r = await tools.mcp__${a}(${JSON.stringify(v)}); text(JSON.stringify(r))` : name === 'Drop' ? patch(`*** Delete File: ${a}`) : `const r = await tools.exec_command(${JSON.stringify({ cmd: a.command, yield_time_ms: 30000 })}); text(r)`
    ev('response.output_item.done', { output_index: 1, item: name === 'Ask' ? { type: 'function_call', id: 'fc_' + id, call_id: id1, name: 'request_user_input', arguments: JSON.stringify(a) } : { type: 'custom_tool_call', id: 'ct_' + id, call_id: id1, name: 'exec', namespace: 'functions', input } })
  }
  ev('response.completed', { response: { id: 'resp_' + id, usage: { input_tokens: state.size || 9, input_tokens_details: { cached_tokens: 0 }, output_tokens: 4, output_tokens_details: { reasoning_tokens: 0 }, total_tokens: (state.size || 9) + 4 } } }); r.end()
}

/** plan(说的话, 用过几次工具, 全部的话, 哪家, 图片) 决定下一步：{ say, tool }。odd 返回 { code, body } 就当接口出错；state.head 是另外带上的响应头，state.size 装作这段对话已经用了多少上下文 */
export function fakeServer({ plan, odd, state = {} }) {
  const seen = []
  const srv = createServer((q, r) => {
    let raw = ''
    q.on('data', (d) => { raw += d }).on('end', async () => {
      const json = (code, o) => { r.writeHead(code, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)) }
      let b = {}; try { b = JSON.parse(raw || '{}') } catch {}
      if (q.method === 'POST' && q.url.endsWith('/responses')) return answerCodex(b, r, json, { seen, state, plan, odd }).catch(() => r.end())
      if (q.method !== 'POST' || !q.url.includes('/messages')) return json(200, { data: [] })
      if (q.url.includes('count_tokens')) return json(200, { input_tokens: 10 })
      let n = 0, said = '', pics = []
      for (const m of [...b.messages].reverse()) {
        if (m.role !== 'user') continue
        const t = typeof m.content === 'string' ? m.content : m.content.filter((x) => x.type === 'text' && !x.text.startsWith('<system-reminder')).map((x) => x.text).join('\n')
        // 工具结果后面可能并着你刚说的话，有话就以话为准
        if (Array.isArray(m.content)) pics = m.content.filter((x) => x.type === 'image').map((x) => x.source.media_type)
        if (t.trim() || pics.length) { said = t; break }
        if (Array.isArray(m.content) && m.content.some((x) => x.type === 'tool_result')) n++
      }
      const main = !!b.tools?.length; if (main) seen.push({ said, n, model: b.model, effort: b.output_config?.effort, out: JSON.stringify(b.messages.flatMap((m) => Array.isArray(m.content) ? m.content : []).findLast((x) => x.type === 'tool_result')?.content ?? ''), told: text(b.system ?? ''), tools: b.tools.map((t) => t.name) })
      const no = odd?.('claude', said, n); if (no) { for (const [k, v] of Object.entries(no.head ?? {})) r.setHeader(k, v); return json(no.code, no.body) }
      const p = main ? plan(said, n, b.messages.map((m) => text(m.content)).join('\n') + '\n', 'claude', pics) : { say: 'ok' }
      const usage = { input_tokens: state.size || 10, output_tokens: 5 }
      if (!b.stream) return json(200, { id: 'm', type: 'message', role: 'assistant', model: b.model, content: [{ type: 'text', text: p.say }], stop_reason: 'end_turn', stop_sequence: null, usage })
      r.writeHead(200, { 'content-type': 'text/event-stream', ...state.head })
      const ev = (type, d) => r.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`)
      ev('message_start', { message: { id: 'msg_' + process.hrtime.bigint(), type: 'message', role: 'assistant', model: b.model, content: [], stop_reason: null, stop_sequence: null, usage } })
      let i = 0
      if (p.say) {
        ev('content_block_start', { index: i, content_block: { type: 'text', text: '' } })
        for (let k = 0; k < p.say.length; k += 6) { ev('content_block_delta', { index: i, delta: { type: 'text_delta', text: p.say.slice(k, k + 6) } }); await new Promise((f) => setTimeout(f, 5)) }
        ev('content_block_stop', { index: i++ })
      }
      if (p.tool) {
        if (p.tool[0] === 'Ask') p.tool = ['AskUserQuestion', p.tool[1]]
        if (p.tool[0] === 'Mcp') p.tool = ['mcp__' + p.tool[1], p.tool[2] ?? {}]
        ev('content_block_start', { index: i, content_block: { type: 'tool_use', id: 'toolu_' + process.hrtime.bigint(), name: p.tool[0], input: {} } })
        ev('content_block_delta', { index: i, delta: { type: 'input_json_delta', partial_json: JSON.stringify(p.tool[1]) } }); ev('content_block_stop', { index: i })
      }
      ev('message_delta', { delta: { stop_reason: p.tool ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 5 } }); ev('message_stop', {}); r.end()
    })
  })
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok({ seen, state, url: `http://127.0.0.1:${srv.address().port}`, close: () => { srv.closeAllConnections(); srv.close() } })))
}
