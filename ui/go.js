'use strict'
/* ⌘K：找对话、找空间里的东西，也能直接去做一件事。没写字时是最近的几段对话。画在侧边栏里，见 side.js 的 sideFind */
/** 能直接去的地方。k 是平时会怎么叫它，用来找 */
const ACTS = () => [['plus', T('新对话'), '新建 对话 new chat', () => fresh(), '⌘ N'], ['addf', T('添加工作区'), '文件夹 添加 工作区 workspace folder add', () => { S.find = null; draw(); post({ c: 'pick' }) }, '⌘ O'], ['stack', T('空间'), '空间 space 图片 网页 文档 image page document', () => space()], ['ext', T('插件'), '插件 plugin', () => plugs()], ['book', T('技能'), '技能 skill', () => exts('skill')], ['link1', T('连接器'), '连接器 服务 连接 connector connect service mcp', () => exts('link')], ...PARTS.map(([k, t, i]) => [i, T`设置：${t}`, `设置 ${t} ${{ look: '主题 深色 浅色 文字 字号 发送 外观 语言 theme dark light text size language english 华文 中文', run: '权限 额度 上限 按量计费 harness permission limit usage', model: 'claude codex deepseek kimi openrouter 额度 版本 登录 更新 密钥 服务 中转 api key usage version model effort sign in update service', bell: '通知 声音 角标 提醒 notification sound badge', data: '空间 占用 清除 副本 文件夹 storage clear folder', keys: '快捷键 键盘 shortcut keyboard' }[k]}`, () => settings(k), k === 'look' ? '⌘ ,' : undefined])]
function finds() {
  const f = S.find, q = f.q.trim(), w = q.toLowerCase().split(/\s+/).filter(Boolean), hit = (x) => w.every((y) => x.toLowerCase().includes(y))
  if (!q) return [...S.chats.values()].sort((a, b) => b.at - a.at).slice(0, 12).map((c) => ({ k: c.id, g: T('最近的对话'), c }))
  return [...f.l.map((x) => ({ k: x.id, g: T('对话'), c: S.chats.get(x.id), x: x.x })).filter((x) => x.c), ...(SP.l ?? []).filter((x) => hit(`${nameOf(x)} ${x.p.split('/').at(-1)}`)).slice(0, 6).map((x) => ({ k: x.p, g: T('空间'), i: 'file', t: nameOf(x), s: T`${nm(x.ws)}　${ago(x.at)}`, go: () => { space(); SP.on = x.p; draw() } })),
    ...extFind(hit), ...ACTS().filter(([, t, k]) => hit(`${t} ${k}`)).slice(0, 5).map(([i, t, , go, s]) => ({ k: t, g: T('操作'), i, t, s, go }))]
}
