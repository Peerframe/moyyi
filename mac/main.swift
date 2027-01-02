// Moyyi 的窗口：一个系统自带的网页视图，加一个在后台跑的 core/main.js。
import Cocoa
import UserNotifications
import WebKit

/// 界面用哪种语言。后台说了算；它还没起来时先照系统的
var english = !(Locale.preferredLanguages.first ?? "zh").hasPrefix("zh")
func L(_ zh: String, _ en: String) -> String { english ? en : zh }

/// 网页拿不到拖进来的、选好的文件在哪，这里记一下
final class Web: WKWebView {
  var dropped: [URL] = [], chosen: [URL] = []
  static func files(_ p: NSPasteboard) -> [URL] { p.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? [] }
  override func performDragOperation(_ s: NSDraggingInfo) -> Bool { dropped = Web.files(s.draggingPasteboard); return super.performDragOperation(s) }
}

final class Shell: NSObject, NSApplicationDelegate, NSWindowDelegate, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate, NSToolbarDelegate, UNUserNotificationCenterDelegate {
  var win: NSWindow!, web: Web!, core: Process?, inPipe: Pipe?, buf = Data(), queue: [String] = [], ready = false, running = Set<String>(), waiting = Set<String>(), later = Set<String>(), called = Set<String>(), quitting = false, dock = true
  let res = Bundle.main.resourceURL!, board = NSPasteboard.general

  func applicationDidFinishLaunching(_ n: Notification) {
    let cfg = WKWebViewConfiguration(); cfg.userContentController.add(self, name: "moyyi")
    // 插件的页面不能上网，视频通话那条路也关掉
    if cfg.preferences.responds(to: Selector(("_setPeerConnectionEnabled:"))) { cfg.preferences.setValue(false, forKey: "peerConnectionEnabled") }
    cfg.userContentController.addUserScript(WKUserScript(source: "document.documentElement.classList.add('nat')", injectionTime: .atDocumentStart, forMainFrameOnly: true))
    web = Web(frame: .zero, configuration: cfg); web.navigationDelegate = self; web.uiDelegate = self; web.setValue(false, forKey: "drawsBackground"); web.allowsMagnification = false
    win = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1240, height: 800), styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
    win.title = "Moyyi"; win.titleVisibility = .hidden; win.titlebarAppearsTransparent = true; win.minSize = NSSize(width: 480, height: 420); win.isReleasedWhenClosed = false; win.delegate = self
    // 空的工具栏只为了让左上角三个按钮落在 52 像素高的顶栏正中
    let bar = NSToolbar(identifier: "bar"); win.toolbar = bar; win.toolbarStyle = .unified; win.titlebarSeparatorStyle = .none
    win.backgroundColor = NSColor(name: nil) { $0.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua ? NSColor(red: 0.114, green: 0.118, blue: 0.125, alpha: 1) : .white }
    UNUserNotificationCenter.current().delegate = self; // 左侧透出桌面的颜色，跟系统自带的程序一样。系统里关了透明，它自己就变成实的
    let glass = NSVisualEffectView(frame: win.contentLayoutRect); glass.material = .sidebar; glass.blendingMode = .behindWindow; glass.state = .followsWindowActiveState; web.frame = glass.bounds; web.autoresizingMask = [.width, .height]; glass.addSubview(web); win.contentView = glass; win.center(); win.setFrameAutosaveName("main"); menu()
    web.loadFileURL(res.appendingPathComponent("ui/index.html"), allowingReadAccessTo: res.appendingPathComponent("ui")); start()
    win.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true)
  }

  // MARK: 后台的 core
  func node() -> String? {
    let home = NSHomeDirectory(), fixed = ["/opt/homebrew/bin/node", "/usr/local/bin/node", home + "/.volta/bin/node", home + "/.local/bin/node"]
    if let p = fixed.first(where: { FileManager.default.isExecutableFile(atPath: $0) }) { return p }
    let p = Process(), o = Pipe(); p.executableURL = URL(fileURLWithPath: ProcessInfo.processInfo.environment["SHELL"] ?? "/bin/zsh"); p.arguments = ["-lic", "printf '\\n@@%s@@' \"$(command -v node)\""]; p.standardOutput = o; p.standardError = FileHandle.nullDevice; p.standardInput = FileHandle.nullDevice
    guard (try? p.run()) != nil else { return nil }
    let s = String(decoding: o.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self).components(separatedBy: "@@"); return s.count > 2 && FileManager.default.isExecutableFile(atPath: s[1]) ? s[1] : nil
  }
  func start() {
    guard let bin = node() else { return fail(L("未找到 Node", "Node not found"), L("Moyyi 需要 Node 22 或更高版本。安装后请重新打开。", "Moyyi needs Node 22 or later. Install it, then reopen Moyyi.")) }
    let p = Process(), i = Pipe(), o = Pipe(); p.executableURL = URL(fileURLWithPath: bin); p.arguments = [res.appendingPathComponent("core/main.js").path]; p.currentDirectoryURL = URL(fileURLWithPath: NSHomeDirectory()); p.standardInput = i; p.standardOutput = o; p.environment = ProcessInfo.processInfo.environment.merging(["MOYYI_LANG": (Locale.preferredLanguages.first ?? "zh").hasPrefix("zh") ? "zh" : "en"]) { $1 }
    o.fileHandleForReading.readabilityHandler = { h in let d = h.availableData; if d.isEmpty { h.readabilityHandler = nil; return }; DispatchQueue.main.async { self.got(d) } }
    p.terminationHandler = { q in DispatchQueue.main.async { if !self.quitting { self.fail(L("Moyyi 后台已停止", "Moyyi stopped working"), L("对话已保存，重新打开后可继续使用。（\(q.terminationStatus)）", "Your chats are saved. Reopen Moyyi to continue. (\(q.terminationStatus))")) } } }
    do { try p.run(); core = p; inPipe = i } catch { fail(L("无法启动 Moyyi 后台", "Can’t start Moyyi"), error.localizedDescription) }
  }
  func fail(_ t: String, _ x: String) { let a = NSAlert(); a.messageText = t; a.informativeText = x; a.addButton(withTitle: L("退出", "Quit")); a.runModal(); quitting = true; NSApp.terminate(nil) }
  func toCore(_ s: String) { try? inPipe?.fileHandleForWriting.write(contentsOf: Data((s + "\n").utf8)) }
  func got(_ d: Data) {
    buf.append(d)
    while let i = buf.firstIndex(of: 10) { let l = String(decoding: buf[buf.startIndex..<i], as: UTF8.self); buf = Data(buf[buf.index(after: i)...]); note(l); toPage(l) }
  }
  func toPage(_ json: String) {
    guard ready else { queue.append(json); return }
    // U+2028/2029 在 JSON 里合法，放进脚本前换掉
    web.evaluateJavaScript("window.moyyi(" + json.replacingOccurrences(of: "\u{2028}", with: "\\u2028").replacingOccurrences(of: "\u{2029}", with: "\\u2029") + ")")
  }
  /// 看一眼谁在做、谁在等，用来画 Dock 上的数字和退出前提醒
  func note(_ l: String) {
    guard let m = try? JSONSerialization.jsonObject(with: Data(l.utf8)) as? [String: Any], let e = m["e"] as? String else { return }
    let list = e == "chat" ? [m["chat"] as? [String: Any]].compactMap { $0 } : e == "all" ? m["chats"] as? [[String: Any]] ?? [] : []
    for c in list { guard let id = c["id"] as? String else { continue }; if c["run"] as? Bool == true { running.insert(id) } else { running.remove(id) }; if c["wait"] as? Bool == true { waiting.insert(id) } else { waiting.remove(id) }; if c["later"] is NSNumber { later.insert(id) } else { later.remove(id) } }
    if e == "gone", let id = m["id"] as? String { running.remove(id); waiting.remove(id); later.remove(id); badge() }
    // 插件的提醒，还有做完了、要你点头。你就在 Moyyi 前面时，页面上已经看得到，不再弹
    let loud = m["s"] is NSNumber
    if e == "tip" && away && !(m["q"] is NSNumber) { tell(m["x"] as? String ?? "", m["t"] as? String ?? "Moyyi", nil, loud) }
    if e == "call" && away { tell(m["x"] as? String ?? "", m["t"] as? String ?? "", m["id"] as? String, loud) }
    // 删掉的插件进废纸篓。只认 Moyyi 自己放删掉的东西的那个文件夹
    if e == "trash", let p = m["path"] as? String { let u = URL(fileURLWithPath: p).standardizedFileURL; if u.deletingLastPathComponent().lastPathComponent == "removed" { NSWorkspace.shared.recycle([u]) } }
    if e == "all", let to = m["lang"] as? String, (to == "en") != english { english = to == "en"; menu() } // 设置里换了语言，菜单也跟着换
    if e == "all", let t = (m["set"] as? [String: Any])?["tell"] as? [String: Any] { dock = t["dock"] as? Bool ?? true; badge() }
    if !list.isEmpty { badge() }
    if e == "all", let look = (m["set"] as? [String: Any])?["look"] as? String { NSApp.appearance = look == "dark" ? NSAppearance(named: .darkAqua) : look == "light" ? NSAppearance(named: .aqua) : nil }
  }
  var away: Bool { !NSApp.isActive || !win.isVisible }
  /// 走系统通知，第一次系统会问你同不同意；不同意就只跳一下 Dock。有 id 的点一下就到那段对话，同一段只留最新的一条
  func tell(_ t: String, _ x: String, _ id: String? = nil, _ loud: Bool = false) {
    let c = UNUserNotificationCenter.current(), n = UNMutableNotificationContent(); n.title = t; n.body = x; if loud { n.sound = .default }; if let id { called.insert(id) }
    c.requestAuthorization(options: [.alert, .sound]) { ok, _ in
      if ok { c.add(UNNotificationRequest(identifier: id ?? UUID().uuidString, content: n, trigger: nil)) } else { DispatchQueue.main.async { _ = NSApp.requestUserAttention(.informationalRequest) } }
    }
  }
  /// 窗口关着、但 Moyyi 还是当前程序时，系统默认不弹；要弹的都是你看不到的时候才发的，所以照弹
  func userNotificationCenter(_ c: UNUserNotificationCenter, willPresent n: UNNotification, withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) { done([.banner, .list, .sound]) }
  func userNotificationCenter(_ c: UNUserNotificationCenter, didReceive r: UNNotificationResponse, withCompletionHandler done: @escaping () -> Void) { let id = r.notification.request.identifier; DispatchQueue.main.async { self.go(id); done() } }
  /// 窗口叫到前面，收在 Dock 里的也放出来
  func front() { if win.isMiniaturized { win.deminiaturize(nil) }; win.makeKeyAndOrderFront(nil) }
  /// 点了通知，翻到那段对话。不是对话的（插件的提醒）只把窗口叫到前面
  func go(_ id: String) {
    front(); NSApp.activate(ignoringOtherApps: true)
    if let d = try? JSONSerialization.data(withJSONObject: ["e": "go", "id": id]) { toPage(String(decoding: d, as: UTF8.self)) }
  }
  func badge() { NSApp.dockTile.badgeLabel = waiting.isEmpty || !dock ? nil : String(waiting.count) }
  /// 设置里的“macOS 通知”：现在允不允许，去问一次，或者打开系统设置
  func notif(_ to: String?) {
    let c = UNUserNotificationCenter.current()
    if to == "open" { if let u = URL(string: "x-apple.systempreferences:com.apple.Notifications-Settings.extension?id=" + (Bundle.main.bundleIdentifier ?? "")) { NSWorkspace.shared.open(u) }; return }
    if to == "ask" { return c.requestAuthorization(options: [.alert, .sound]) { _, _ in DispatchQueue.main.async { self.notif(nil) } } }
    c.getNotificationSettings { s in let v = s.authorizationStatus == .notDetermined ? "ask" : s.authorizationStatus == .denied ? "off" : "on"; DispatchQueue.main.async { self.toPage("{\"e\":\"notif\",\"s\":\"\(v)\"}") } }
  }

  // MARK: 页面说的话
  func userContentController(_ u: WKUserContentController, didReceive msg: WKScriptMessage) {
    // 只听主页面的，插件的页面在框里，喊不到这里
    guard msg.frameInfo.isMainFrame, let s = msg.body as? String, let m = try? JSONSerialization.jsonObject(with: Data(s.utf8)) as? [String: Any], let c = m["c"] as? String else { return }
    switch c {
    case "drag": if let e = NSApp.currentEvent { win.performDrag(with: e) }
    case "zoom": win.performZoom(nil)
    case "pick": choose(edit: m["to"] as? String == "edit")
    case "paths": let from = m["from"] as? String; paths(from == "paste" ? Web.files(.general) : from == "pick" ? web.chosen : web.dropped, Set(m["names"] as? [String] ?? [])); web.dropped = []; web.chosen = []
    case "notif": notif(m["do"] as? String)
    case "login": if let l = m["l"] as? [[String]] { link(l) } else { login(m["a"] as? String == "codex" ? ("Codex", "codex login") : ("Claude Code", "claude auth login")) }
    case "install": if let a = m["a"] as? String, let c = ["claude": "curl -fsSL https://claude.ai/install.sh | bash", "codex": "curl -fsSL https://chatgpt.com/codex/install.sh | sh"][a] { terminal("install", L("安装", "Install"), a == "codex" ? "Codex" : "Claude Code", "echo '\(c)'\necho\n\(c)", L("完成后回到 Moyyi，会自动检测。", "Come back to Moyyi when it finishes. It checks again on its own.")) }
    case "copy": if let x = m["x"] as? String { board.clearContents(); board.setString(x, forType: .string) }
    case "show": if let p = m["path"] as? String { show(p) }
    case "link": if let u = URL(string: m["url"] as? String ?? ""), ["http", "https"].contains(u.scheme) { NSWorkspace.shared.open(u) }
    default: toCore(s)
    }
  }
  /// 在访达里指给你看，只是选中，不打开。文件已经不在了，就打开它原来在的文件夹
  func show(_ p: String) {
    let u = URL(fileURLWithPath: p), f = FileManager.default; if f.fileExists(atPath: p) { return NSWorkspace.shared.activateFileViewerSelecting([u]) }
    var d = u.deletingLastPathComponent(); while !f.fileExists(atPath: d.path) && d.path != "/" { d.deleteLastPathComponent() }; NSWorkspace.shared.open(d)
  }
  /// 只告诉页面它点名的那几个文件在哪
  func paths(_ urls: [URL], _ names: Set<String>) {
    let l = urls.filter { names.contains($0.lastPathComponent) }.map { ["n": $0.lastPathComponent, "path": $0.path] }
    if !l.isEmpty, let d = try? JSONSerialization.data(withJSONObject: ["e": "paths", "list": l]) { toPage(String(decoding: d, as: UTF8.self)) }
  }
  @objc func pick() { choose(edit: false) }
  /// 选好的文件夹：平时交给后台加上；正在编辑工作区时只告诉页面，等你点保存
  func choose(edit: Bool) {
    let p = NSOpenPanel(); p.canChooseDirectories = true; p.canChooseFiles = false; p.canCreateDirectories = true; p.prompt = L("选择", "Choose"); p.message = L("选择文件夹作为工作区", "Choose a folder to use as a workspace")
    p.beginSheetModal(for: win) { r in guard r == .OK, let u = p.url, let d = try? JSONSerialization.data(withJSONObject: edit ? ["e": "picked", "path": u.path] : ["c": "folder", "path": u.path]) else { return }; let s = String(decoding: d, as: UTF8.self); if edit { self.toPage(s) } else { self.toCore(s) } }
  }
  /// 输入框左下角的 +。只给主页面用，插件的页面在框里，打不开
  func webView(_ w: WKWebView, runOpenPanelWith o: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping ([URL]?) -> Void) {
    guard f.isMainFrame else { return done(nil) }
    let p = NSOpenPanel(); p.canChooseFiles = true; p.canChooseDirectories = false; p.allowsMultipleSelection = o.allowsMultipleSelection; p.prompt = L("添加", "Add"); p.message = L("选择要添加的文件或图片", "Choose files or images to add")
    p.beginSheetModal(for: win) { r in self.web.chosen = r == .OK ? p.urls : []; done(r == .OK ? p.urls : nil) }
  }
  /// 登录连接器。名字只认字母、数字、短横线和下划线，别的不放进命令里
  func link(_ l: [[String]]) {
    let c = l.filter { $0.count == 2 && ["claude", "codex"].contains($0[0]) && $0[1].range(of: "^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$", options: .regularExpression) != nil }.map { "\($0[0]) mcp login \($0[1])" }
    if !c.isEmpty { login((L("连接器", "connectors"), c.joined(separator: "\n")), L("完成后回到 Moyyi。", "Come back to Moyyi when you finish.")) }
  }
  /// 打开终端跑官方的登录命令。账号和密码都在那边由你自己填，Moyyi 看不到。
  func login(_ who: (String, String), _ then: String = L("完成后回到 Moyyi，点击“重试”。", "Come back to Moyyi when you finish and click Retry.")) {
    terminal("login", L("登录", "Sign in to"), who.0, who.1, then)
  }
  /// 写一个临时的命令文件交给“终端”打开。做什么、给谁做，先说一句；命令只有上面写明的那几条
  func terminal(_ kind: String, _ verb: String, _ name: String, _ run: String, _ then: String) {
    let f = FileManager.default.temporaryDirectory.appendingPathComponent("moyyi-\(kind).command")
    let s = "#!/bin/zsh -li\nclear\necho '\(verb) \(name)\(L("。", ". "))\(then)'\necho\n\(run)\n"
    guard (try? s.write(to: f, atomically: true, encoding: .utf8)) != nil else { return }
    try? FileManager.default.setAttributes([.posixPermissions: 0o700], ofItemAtPath: f.path); NSWorkspace.shared.open(f)
  }
  func webView(_ w: WKWebView, didFinish n: WKNavigation!) { ready = true; queue.forEach(toPage); queue = [] }
  /// 只待在自己的页面里
  func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
    let u = a.request.url, own = u?.isFileURL == true && u!.standardizedFileURL.path.hasPrefix(res.appendingPathComponent("ui").standardizedFileURL.path + "/"), box = (u?.scheme == "data" || u?.absoluteString == "about:srcdoc") && a.targetFrame?.isMainFrame == false // 插件的页面是框里的 data: 网址，预览是框里的 srcdoc
    decisionHandler(a.navigationType == .other && (own || box) ? .allow : .cancel)
  }
  func webViewWebContentProcessDidTerminate(_ w: WKWebView) { ready = false; w.loadFileURL(res.appendingPathComponent("ui/index.html"), allowingReadAccessTo: res.appendingPathComponent("ui")) }

  // MARK: 窗口和退出
  func windowShouldClose(_ w: NSWindow) -> Bool { w.orderOut(nil); return false }
  func applicationShouldHandleReopen(_ a: NSApplication, hasVisibleWindows v: Bool) -> Bool { front(); return true }
  func applicationDidBecomeActive(_ n: Notification) {
    if ready { toCore("{\"c\":\"look\",\"back\":true}"); toPage("{\"e\":\"back\"}") }
    // 你已经回来了，通知中心里那几条就收掉
    if !called.isEmpty { UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: Array(called)); called = [] }
  }
  func applicationShouldTerminate(_ a: NSApplication) -> NSApplication.TerminateReply {
    if quitting { return .terminateNow }
    if !running.isEmpty { let q = NSAlert(); q.messageText = L("还有 \(running.count) 个对话正在运行", running.count == 1 ? "1 chat is still running" : "\(running.count) chats are still running"); q.informativeText = L("退出后将停止运行。已完成的改动会保留，下次可以继续。", "Quitting stops them. Finished changes are kept and you can continue next time."); q.addButton(withTitle: L("停止并退出", "Stop and quit")); q.addButton(withTitle: L("取消", "Cancel")); if q.runModal() != .alertFirstButtonReturn { return .terminateCancel } }
    else if !later.isEmpty { let q = NSAlert(); q.messageText = L("还有 \(later.count) 个对话在等待额度恢复", later.count == 1 ? "1 chat is waiting for usage to reset" : "\(later.count) chats are waiting for usage to reset"); q.informativeText = L("退出后不会自动继续，下次打开 Moyyi 时恢复。", "They won’t continue after you quit. They pick up the next time you open Moyyi."); q.addButton(withTitle: L("退出", "Quit")); q.addButton(withTitle: L("取消", "Cancel")); if q.runModal() != .alertFirstButtonReturn { return .terminateCancel } }
    quitting = true; guard let p = core, p.isRunning else { return .terminateNow }
    try? inPipe?.fileHandleForWriting.close()
    DispatchQueue.global().async { let t = Date(); while p.isRunning && Date().timeIntervalSince(t) < 3 { usleep(20000) }; if p.isRunning { p.terminate() }; RunLoop.main.perform(inModes: [.common, .modalPanel]) { NSApp.reply(toApplicationShouldTerminate: true) } }
    return .terminateLater
  }
  /// 菜单里的一项交给页面做，要说的那个词放在 representedObject 里
  @objc func say(_ i: NSMenuItem) { guard let e = i.representedObject as? String else { return }; front(); toPage("{\"e\":\"\(e)\"}") }
  func menu() {
    let main = NSMenu()
    func add(_ t: String, _ items: [NSMenuItem]) { let i = NSMenuItem(), m = NSMenu(title: t); items.forEach(m.addItem); i.submenu = m; main.addItem(i); if t == L("窗口", "Window") { NSApp.windowsMenu = m } }
    func it(_ t: String, _ a: Selector?, _ k: String = "", _ mods: NSEvent.ModifierFlags = .command, _ to: AnyObject? = nil) -> NSMenuItem { let i = NSMenuItem(title: t, action: a, keyEquivalent: k); i.keyEquivalentModifierMask = mods; i.target = to; return i }
    func page(_ t: String, _ e: String, _ k: String, _ mods: NSEvent.ModifierFlags = .command) -> NSMenuItem { let i = it(t, #selector(say(_:)), k, mods, self); i.representedObject = e; return i }
    add("Moyyi", [it(L("关于 Moyyi", "About Moyyi"), #selector(NSApplication.orderFrontStandardAboutPanel(_:))), .separator(), page(L("设置…", "Settings…"), "set", ","), .separator(), it(L("隐藏 Moyyi", "Hide Moyyi"), #selector(NSApplication.hide(_:)), "h"), it(L("隐藏其他", "Hide Others"), #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]), .separator(), it(L("退出 Moyyi", "Quit Moyyi"), #selector(NSApplication.terminate(_:)), "q")])
    add(L("文件", "File"), [page(L("新对话", "New chat"), "new", "n"), page(L("搜索…", "Search…"), "find", "k"), it(L("添加工作区…", "Add workspace…"), #selector(pick), "o", .command, self), .separator(), page(L("停止", "Stop"), "stop", "."), .separator(), it(L("关闭窗口", "Close window"), #selector(NSWindow.performClose(_:)), "w")])
    add(L("编辑", "Edit"), [it(L("撤销", "Undo"), Selector(("undo:")), "z"), it(L("重做", "Redo"), Selector(("redo:")), "z", [.command, .shift]), .separator(), it(L("剪切", "Cut"), #selector(NSText.cut(_:)), "x"), it(L("拷贝", "Copy"), #selector(NSText.copy(_:)), "c"), it(L("粘贴", "Paste"), #selector(NSText.paste(_:)), "v"), it(L("全选", "Select all"), #selector(NSText.selectAll(_:)), "a")])
    add(L("显示", "View"), [page(L("侧边栏", "Sidebar"), "side", "b"), page(L("改动", "Changes"), "diff", "b", [.command, .option]), .separator(), it(L("全屏", "Full screen"), #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])])
    add(L("窗口", "Window"), [it(L("最小化", "Minimize"), #selector(NSWindow.performMiniaturize(_:)), "m"), it(L("缩放", "Zoom"), #selector(NSWindow.performZoom(_:)))])
    NSApp.mainMenu = main
  }
}
let app = NSApplication.shared, shell = Shell()
app.setActivationPolicy(.regular); app.delegate = shell; app.run()
