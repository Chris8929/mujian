import SwiftUI
import AppKit

@main
struct MuJianApp: App {
    @StateObject private var app = AppState()

    var body: some Scene {
        WindowGroup(AppInfo.displayName) {
            ContentView()
                .environmentObject(app)
        }
        .defaultSize(width: 1280, height: 840)
        .commands {
            CommandGroup(replacing: .newItem) {}
            CommandGroup(after: .toolbar) {
                Button("刷新首页") { Task { await app.reloadHome() } }
                    .keyboardShortcut("r", modifiers: .command)
                Button("搜索") { app.section = .search }
                    .keyboardShortcut("f", modifiers: .command)
                Button(app.alwaysOnTop ? "取消窗口置顶" : "窗口置顶") { app.alwaysOnTop.toggle() }
                    .keyboardShortcut("t", modifiers: [.command, .shift])
                Divider()
                Button("筛选") { app.section = .filter }
                    .keyboardShortcut("2", modifiers: .command)
                Button("我的") { app.section = .mine }
                    .keyboardShortcut("3", modifiers: .command)
                if AppInfo.hasTV {
                    Button("电视") { app.section = .tv }
                        .keyboardShortcut("4", modifiers: .command)
                }
                Button("首页") { app.section = .home }
                    .keyboardShortcut("1", modifiers: .command)
            }
        }
    }
}
