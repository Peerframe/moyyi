// 话里叫了谁：中文、英文都认；只是提到名字不算
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const called = new Function(readFileSync(new URL('../ui/names.js', import.meta.url), 'utf8') + '\nreturn called')()

test('叫了谁，按先后排', () => {
  for (const [say, l] of [
    ['Claude Code 来改首屏，改完给 Codex 检查', ['claude', 'codex']], ['让 Codex 看看，再让 Claude Code 修', ['codex', 'claude']], ['@codex 你好', ['codex']], ['@Harness 你好', ['harness']],
    ['Fix the header, then hand it to Codex', ['codex']], ['Have Claude Code fix it, then ask Codex to review', ['claude', 'codex']], ['Fix the header. Codex: review it', ['codex']], ['Fix it and Codex reviews', ['codex']], ['pass this over to codex', ['codex']], ['let claude write it', ['claude']]
  ]) assert.deepEqual(called(say), l, say)
})
test('只提到名字不算', () => { for (const say of ['把 README 里的 Codex 改成大写', 'Codex 的名字加粗', 'Fix the Codex review page', 'We have Codex support already', 'Rename codex.js', 'Compare Claude and Codex', 'Link to Codex docs', 'Harness 是什么']) assert.deepEqual(called(say), [], say) })
