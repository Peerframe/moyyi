// 工作树：给一段对话单独一份文件夹和分支，做完再合回去。用系统的 git，三家 Agent 都不用知道。
// 合并先在 git 里试算，算得出来才动你的文件夹；有冲突就什么都不动。PR 用你电脑上登录好的 gh，点了才推送。
import { execFile } from 'node:child_process'
import { mkdirSync, readFileSync, rmdirSync, rmSync, statSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

const QUIET = ['-c', 'core.hooksPath=/dev/null'], MARK = /^<{7} [\s\S]*^>{7} /m
const list = (s) => s.split('\0').filter(Boolean), short = (x, n) => x.length > n ? x.slice(0, n) + '…' : x
/** git 说的话里最要紧的几行 */
const gist = (r) => r.late ? '等待时间过长' : (r.err || r.out).split('\n').map((l) => l.trim()).filter((l) => l && !/^(hint|warning):/.test(l)).slice(0, 3).join('\n').replace(/^(fatal|error): /gm, '').slice(0, 400) || '原因未知'
export const there = (p) => { try { return statSync(p).isDirectory() } catch { return false } }
/** 这段对话在哪个文件夹里做。说好了要用工作树、还没建成的，返回空的，绝不改到当前文件夹去做 */
export const at = (c) => c.tree ? c.tree.dir ? join(c.tree.dir, c.tree.sub ?? '') : '' : c.ws
/** 只看不改时用的：工作树已经删掉的，看工作区里合过去的那份 */
export const see = (c) => { const p = at(c); return p && there(p) ? p : c.ws }

export class Trees {
  constructor(dir, env) { this.dir = dir; this.env = { ...env, GIT_TERMINAL_PROMPT: '0', GIT_EDITOR: 'true', LC_ALL: 'C', GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', NO_COLOR: '1' }; for (const k of Object.keys(this.env)) if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_|COMMON_DIR|PREFIX)/.test(k)) delete this.env[k] }
  /** 跑一条，不抛错：{ ok, code, out, err }。code 是空的说明没跑起来 */
  run(bin, cwd, args, timeout = 20000) { return new Promise((done) => { const p = execFile(bin, args, { cwd, env: this.env, timeout, maxBuffer: 40e6 }, (e, out, err) => done({ ok: !e, code: e ? typeof e.code === 'number' ? e.code : undefined : 0, late: !!e?.killed, none: e?.code === 'ENOENT', out: String(out), err: String(err) })); p.stdin?.on('error', () => {}); p.stdin?.end() }) }
  git(cwd, ...args) { return this.run('git', cwd, args) }
  slow(cwd, ...args) { return this.run('git', cwd, args, 180000) }
  async one(cwd, ...args) { const r = await this.git(cwd, ...args); return r.ok ? r.out.trim() : '' }

  /** 这个工作区能不能用工作树：{ ok, no, head, list, dirty } */
  async look(ws) {
    if (!there(ws)) return { no: '找不到文件夹' }
    if (await this.one(ws, 'rev-parse', '--is-inside-work-tree') !== 'true') return { no: '此文件夹不是 git 项目', nogit: 1 }
    const [refs, head, left] = await Promise.all([this.one(ws, 'for-each-ref', '--sort=-committerdate', '--format=%(refname:lstrip=2)', 'refs/heads'), this.one(ws, 'symbolic-ref', '-q', '--short', 'HEAD'), this.git(ws, 'status', '--porcelain', '-z', '--no-renames')]), all = refs.split('\n').filter(Boolean)
    if (!all.length) return { no: '此项目还没有提交' }
    const now = all.includes(head) ? head : all.find((b) => /^(main|master)$/.test(b)) ?? all[0]
    return { ok: 1, head: now, list: [now, ...all.filter((b) => b !== now)].slice(0, 60), dirty: list(left.out).length }
  }
  /** 新建一份。hint 是起分支名用的，只留得下英文和数字 */
  async add({ ws, from, id, hint = '' }) {
    const [sub, top] = await Promise.all([this.one(ws, 'rev-parse', '--show-prefix'), this.one(ws, 'rev-parse', '--show-toplevel')]); if (!top) return { bad: '此文件夹不是 git 项目' }
    const has = (b) => this.one(ws, 'rev-parse', '--verify', '-q', `refs/heads/${b}^{commit}`); if (!await has(from)) return { bad: `找不到分支 ${from}` }
    const pre = await has('moyyi') ? 'moyyi-' : 'moyyi/', d = new Date(), word = (hint.toLowerCase().match(/[a-z][a-z0-9]+/g) ?? []).filter((w) => !/^(claude|code|codex|harness)$/.test(w)).slice(0, 3).join('-').slice(0, 30), stem = pre + (word || `${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${id.slice(0, 4)}`)
    let br = stem; for (let n = 2; await has(br); n++) br = `${stem}-${n}`
    const dir = join(this.dir, id, basename(top)); mkdirSync(dirname(dir), { recursive: true, mode: 0o700 }); await this.git(ws, 'worktree', 'prune')
    if (there(dir)) { await this.slow(ws, 'worktree', 'remove', '--force', '--force', dir); rmSync(dir, { recursive: true, force: true }) } // 上次建到一半就退出了，里面还没有人用过
    const r = await this.slow(ws, ...QUIET, 'worktree', 'add', '--no-track', '-b', br, dir, `refs/heads/${from}`); if (r.ok && there(join(dir, sub))) return { dir, sub, br, from }
    if (r.ok) await this.slow(ws, 'worktree', 'remove', '--force', dir); await this.git(ws, 'branch', '-D', br); this.tidy(dir); return { bad: r.ok ? `分支 ${from} 中没有此文件夹` : gist(r) }
  }
  /** 文件夹被别的程序删了，分支还在：照原来的位置放回来 */
  async back(t, ws) { mkdirSync(dirname(t.dir), { recursive: true, mode: 0o700 }); await this.git(ws, 'worktree', 'prune'); const r = await this.slow(ws, ...QUIET, 'worktree', 'add', t.dir, t.br); return r.ok ? undefined : gist(r) }
  tidy(dir) { try { rmdirSync(dirname(dir)) } catch {} }
  /** 比起始分支多出来的文件，提交没提交都算。算不出来是 undefined */
  async left(t) {
    const base = await this.one(t.dir, 'merge-base', `refs/heads/${t.from}`, 'HEAD'); if (!base) return
    const [a, b] = await Promise.all([this.git(t.dir, 'diff', '--name-only', '--no-renames', '-z', base), this.git(t.dir, 'ls-files', '-o', '--exclude-standard', '-z')]); return a.ok && b.ok ? [...new Set([...list(a.out), ...list(b.out)])] : undefined
  }
  mid(t) { return this.one(t.dir, 'rev-parse', '-q', '--verify', 'MERGE_HEAD') }
  /** 把工作树里的改动都提交上。项目自己的提交检查照跑。没成就返回 { bad }，hook 是没过提交这一步 */
  async save(t, msg) {
    const mid = await this.mid(t); if (mid) { const bad = list((await this.git(t.dir, 'diff', '--name-only', '-z', 'HEAD')).out).find((p) => { try { return MARK.test(readFileSync(join(t.dir, p), 'utf8')) } catch { return false } }); if (bad) return { bad: `${bad} 中仍有冲突标记`, fix: 1 } }
    const add = await this.slow(t.dir, 'add', '-A'); if (!add.ok) return { bad: gist(add) }
    if (!mid && (await this.git(t.dir, 'diff', '--cached', '--quiet')).ok) return
    if (!await this.one(t.dir, 'config', 'user.email') || !await this.one(t.dir, 'config', 'user.name')) return { bad: '尚未设置 git 的 user.name 和 user.email' }
    const r = await this.slow(t.dir, 'commit', '-q', '-m', msg); if (!r.ok) return { bad: gist(r), fix: 1 }
  }
  /** 起始分支现在开在哪个文件夹里，没有就是空的 */
  async seat(t) { const l = (await this.one(t.dir, 'worktree', 'list', '--porcelain')).split('\n\n').find((x) => x.split('\n').includes(`branch refs/heads/${t.from}`)); return l && /^worktree (.*)$/m.exec(l)?.[1] }
  /** 合回起始分支。返回 { ok }，{ clash: [{ p, by }] } 或 { bad }。后两种都没动过起始分支 */
  async merge(t, msg) {
    const no = await this.save(t, msg); if (no) return no
    const old = await this.one(t.dir, 'rev-parse', '--verify', '-q', `refs/heads/${t.from}^{commit}`), tip = await this.one(t.dir, 'rev-parse', 'HEAD'); if (!old) return { bad: `找不到分支 ${t.from}` }
    let to = tip
    if (!(await this.git(t.dir, 'merge-base', '--is-ancestor', old, tip)).ok) {
      const m = await this.slow(t.dir, 'merge-tree', '--write-tree', '--name-only', '--no-messages', '-z', old, tip), [tree, ...ps] = list(m.out)
      if (m.code === 1) return { clash: await Promise.all([...new Set(ps)].slice(0, 20).map(async (p) => ({ p, by: short(await this.one(t.dir, 'log', '-1', '--format=%s', `${tip}..${old}`, '--', p), 60) }))) }
      if (!m.ok) return { bad: gist(m) }
      const c = await this.git(t.dir, 'commit-tree', tree, '-p', old, '-p', tip, '-m', `Merge ${t.br}: ${msg}`); if (!c.ok) return { bad: gist(c) }; to = c.out.trim()
    }
    const seat = await this.seat(t), r = seat ? await this.slow(seat, ...QUIET, 'merge', '--ff-only', '-q', to) : await this.git(t.dir, 'update-ref', `refs/heads/${t.from}`, to, old)
    if (!r.ok) return { bad: /overwritten|local changes/.test(r.err) ? `“${basename(seat)}”中有未提交的改动会被覆盖，请先提交` : gist(r) }
    await this.slow(t.dir, ...QUIET, 'merge', '--ff-only', '-q', to); return { ok: 1 } // 自己也跟上，接着做就从最新的开始
  }
  /** 把起始分支并进来，冲突留在文件里，等 Agent 改 */
  async meet(t, msg) {
    if (await this.mid(t)) return; const no = await this.save(t, msg); if (no) return no // 上次并到一半的，接着改
    const r = await this.slow(t.dir, ...QUIET, 'merge', '--no-commit', '--no-ff', `refs/heads/${t.from}`); if (!r.ok && !await this.mid(t)) return { bad: gist(r) }
  }
  /** 删掉文件夹和本机的分支。先问清楚再叫它。认的是它自己的仓库，工作区换过也不会删错 */
  async wipe(t) {
    const git = there(t.dir) && await this.one(t.dir, 'rev-parse', '--path-format=absolute', '--git-common-dir'); if (!git) return there(t.dir) ? '无法识别此工作树' : undefined
    const r = await this.slow(git, 'worktree', 'remove', '--force', '--force', t.dir); if (!r.ok && there(t.dir)) return gist(r); await this.git(git, 'branch', '-D', t.br); this.tidy(t.dir)
  }
  /** 项目搬了家，让它名下的工作树重新认得它 */
  async moved(ws) { await this.git(ws, 'worktree', 'repair') }

  /* PR */
  /** 推到哪里。只认 GitHub */
  async remote(t) { const l = (await this.one(t.dir, 'remote', '-v')).split('\n').map((x) => x.split(/\s+/)).filter(([n, u]) => n && /github/i.test(u)); return (l.find(([n]) => n === 'origin') ?? l[0])?.[0] }
  async gh(t, args, ms = 60000) { const r = await this.run('gh', t.dir, args, ms); return r.ok ? r : { ...r, bad: r.none ? '未安装 GitHub CLI，请先安装 gh' : r.code === 4 || /gh auth login/.test(r.err) ? 'GitHub CLI 尚未登录，请在终端中运行 gh auth login' : gist(r) } }
  /** 提交、推送、开 PR；已经有了就只推送。返回 { n, url, sha } 或 { bad } */
  async pr(t, msg) {
    const no = await this.save(t, msg); if (no) return no; const to = await this.remote(t); if (!to) return { bad: '此项目没有 GitHub 远程仓库' }
    const q = await this.gh(t, ['pr', 'list', '--head', t.br, '--state', 'open', '--limit', '1', '--json', 'number,url']); if (q.bad) return { bad: q.bad } // 先问一句：没登录就什么都不推
    const p = await this.slow(t.dir, 'push', '-q', to, `HEAD:refs/heads/${t.br}`); if (!p.ok) return { bad: gist(p) }
    const sha = await this.one(t.dir, 'rev-parse', 'HEAD'); let had; try { had = JSON.parse(q.out)[0] } catch {} if (had) return { n: had.number, url: had.url, sha }
    const c = await this.gh(t, ['pr', 'create', '--head', t.br, '--base', t.from, '--title', msg, '--body', `修改的文件：\n${(await this.left(t) ?? []).slice(0, 50).map((f) => `- \`${f}\``).join('\n')}`]); if (c.bad) return { bad: c.bad }
    const url = /https:\/\/\S+\/pull\/(\d+)/.exec(c.out); return url ? { n: +url[1], url: url[0], sha } : { bad: gist(c) }
  }
  /** 有没有还没推上去的 */
  async ahead(t) { return !!t.pr && (await this.one(t.dir, 'rev-parse', 'HEAD') !== t.pr.sha || !!(await this.git(t.dir, 'status', '--porcelain')).out) }
  /** PR 现在怎么样：开着没有、检查过没过、哪些意见还没处理 */
  async state(t) {
    const [, host, owner, name, n] = /^https:\/\/([^/]+)\/([^/]+)\/([^/]+)\/pull\/(\d+)/.exec(t.pr.url) ?? []; if (!n) return
    const Q = 'query($o:String!,$r:String!,$n:Int!){repository(owner:$o,name:$r){pullRequest(number:$n){state reviewThreads(last:50){nodes{isResolved isOutdated path line comments(first:1){nodes{body author{login}}}}} commits(last:1){nodes{commit{statusCheckRollup{contexts(first:60){nodes{__typename ... on CheckRun{name status conclusion startedAt completedAt detailsUrl} ... on StatusContext{context state description targetUrl}}}}}}}}}}'
    const r = await this.gh(t, ['api', 'graphql', '--hostname', host, '-f', `query=${Q}`, '-f', `o=${owner}`, '-f', `r=${name}`, '-F', `n=${n}`]); let p; try { p = JSON.parse(r.out).data.repository.pullRequest } catch {} if (!p) return
    const run = (x) => x.__typename === 'StatusContext' ? { t: x.context, ok: { SUCCESS: 1, PENDING: 0, EXPECTED: 0 }[x.state] ?? -1, x: x.description ?? '', url: x.targetUrl } : { t: x.name, ok: x.status !== 'COMPLETED' ? 0 : /^(SUCCESS|NEUTRAL|SKIPPED)$/.test(x.conclusion) ? 1 : -1, ms: Date.parse(x.completedAt) - Date.parse(x.startedAt) || 0, url: x.detailsUrl }
    const l = new Map(); for (const x of p.commits.nodes[0]?.commit.statusCheckRollup?.contexts.nodes ?? []) { const y = run(x); l.set(y.t, y) }
    return { st: p.state, runs: [...l.values()].sort((a, b) => a.ok - b.ok).slice(0, 30), notes: p.reviewThreads.nodes.filter((x) => !x.isResolved && !x.isOutdated && x.comments.nodes[0]).map((x) => ({ p: x.path, l: x.line, by: x.comments.nodes[0].author?.login, x: short(x.comments.nodes[0].body.trim(), 1200) })) }
  }
}
