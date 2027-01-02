// 小服务。跟窗口之间一行一条 JSON，不开网络端口。
import { execFile } from 'node:child_process'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { App } from './app.js'
import { Keep } from './keep.js'
import { Kit } from './kit.js'
import { Plugs } from './plug.js'
import { Store } from './store.js'
import { cleanEnv, shellPath, why } from './util.js'
import { keychain, memory, purse } from './vault.js'

const dir = process.env.MOYYI_DATA || join(homedir(), 'Library/Application Support/moyyi-app')
const path = await shellPath()
const env = cleanEnv(path, JSON.parse(process.env.MOYYI_ENV || '{}'))
const store = new Store(dir), plugs = new Plugs(join(dir, 'plugins'), fileURLToPath(new URL('../plugins', import.meta.url))), keep = new Keep({ dir: join(dir, 'programs'), env, path, plugs }), kit = new Kit({ dir: join(dir, 'programs'), env, path }), mem = process.env.MOYYI_KEYS === 'memory', vault = mem ? memory() : keychain(), logins = purse(mem ? memory() : keychain(undefined, 'Moyyi 连接器'))
const web = (url) => execFile('/usr/bin/open', [url], () => {}) // 登录连接器时打开浏览器，网址在 wire.js 里查过
// 工作树不放数据文件夹：那里的路径带空格，不少构建工具在里面会出错
const app = new App({ store, env, lang: process.env.MOYYI_LANG === 'en' ? 'en' : 'zh', plugs, keep, kit, vault, logins, web, trees: process.env.MOYYI_DATA ? join(dir, 'trees') : join(homedir(), '.moyyi/trees'), bins: await keep.open(), emit: (m) => process.stdout.write(JSON.stringify(m) + '\n') })
plugs.renew().catch((e) => process.stderr.write(`${e.stack}\n`)) // 带来的插件有新的一版，没改过的跟着换
const bye = () => { try { keep.quit(); kit.quit(); app.quit() } finally { process.exit(0) } }
for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(s, bye)
process.stdout.on('error', bye)
/** 没料到的错：记下来，跟你说一声，别的对话照常做。一分钟里只说一次 */
let said = 0; const oops = (e) => { process.stderr.write(`${e?.stack ?? e}\n`); if (Date.now() - said > 6e4) { said = Date.now(); app.emit({ e: 'tip', t: '操作失败，其他功能不受影响', x: why(e) }) } }
process.on('uncaughtException', oops)
createInterface({ input: process.stdin }).on('line', (l) => { let m; try { m = JSON.parse(l) } catch { return } app.do(m).catch(oops) }).on('close', bye)
