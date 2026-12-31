import SwiftUI

// MARK: - 主界面

struct ContentView: View {
    @EnvironmentObject var app: AppState

    var body: some View {
        ZStack {
            Theme.bg.ignoresSafeArea()

            switch app.phase {
            case .launching:
                LaunchView()
            case .failed(let message):
                LaunchFailedView(message: message)
            case .ready:
                // 客户端内最大化：播放中收起左侧导航与右侧面板（不改窗口尺寸，结构保留以不中断播放）
                let theater = AppInfo.isSidebar && app.theater && (app.player != nil || app.tvChannel != nil)
                HStack(spacing: 0) {
                    SidebarView()
                        .frame(width: theater ? 0 : 86)
                        .opacity(theater ? 0 : 1)
                        .clipped()
                        .allowsHitTesting(!theater)
                    Rectangle().fill(Theme.stroke).frame(width: theater ? 0 : 1)
                    if AppInfo.isSidebarTV, app.section == .tv {
                        // 侧栏 TV 版「电视」栏目：未播放时是频道列表；播放后左侧固定直播画面，右侧「换台」面板
                        if app.tvChannel != nil {
                            TvPlayerView(model: app.tv)
                                .frame(maxWidth: .infinity, maxHeight: .infinity)
                            Rectangle().fill(Theme.stroke).frame(width: theater ? 0 : 1)
                            TvSwitchPanel(model: app.tv)
                                .frame(width: theater ? 0 : 372)
                                .opacity(theater ? 0 : 1)
                                .clipped()
                                .allowsHitTesting(!theater)
                        } else {
                            TvHomeView(model: app.tv)
                        }
                    } else if AppInfo.isSidebar, let session = app.player {
                        // 侧栏版：左侧固定播放画面，右侧「边看边找」面板，同屏一直可见
                        PlayerView(session: session)
                            .id(session.id)
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                        Rectangle().fill(Theme.stroke).frame(width: theater ? 0 : 1)
                        BrowseSidebarView()
                            .frame(width: theater ? 0 : 372)
                            .opacity(theater ? 0 : 1)
                            .clipped()
                            .allowsHitTesting(!theater)
                    } else {
                        mainArea
                    }
                }
            }

            if let vod = app.detailVod {
                DetailOverlay(vod: vod)
                    .transition(.opacity)
            }

            if let topic = app.topicSheet {
                TopicSheetView(topic: topic)
                    .transition(.opacity)
            }

            // 小窗版：播放浮层（全屏或右下角小窗）；侧栏版已嵌在左侧主区域里
            if !AppInfo.isSidebar, let session = app.player {
                PlayerView(session: session)
                    .id(session.id)
                    .transition(.opacity)
            }

            if let t = app.toast {
                VStack {
                    Spacer()
                    Text(t)
                        .font(.system(size: 13, weight: .medium))
                        .foregroundStyle(Theme.textPrimary)
                        .padding(.horizontal, 18).padding(.vertical, 10)
                        .background(Capsule().fill(Color(hex: 0x242A3D)).shadow(color: .black.opacity(0.45), radius: 14, y: 6))
                        .overlay(Capsule().stroke(Theme.strokeHi, lineWidth: 1))
                        .padding(.bottom, 28)
                }
                .transition(.move(edge: .bottom).combined(with: .opacity))
                .allowsHitTesting(false)
            }
        }
        .animation(.easeOut(duration: 0.18), value: app.detailVod?.vodId)
        .animation(.easeOut(duration: 0.16), value: app.topicSheet?.vodTopicId)
        .animation(.easeOut(duration: 0.18), value: app.player?.id)
        .animation(.easeOut(duration: 0.18), value: app.tvChannel?.id)
        .animation(.easeOut(duration: 0.18), value: app.toast)
        .preferredColorScheme(.dark)
        .frame(minWidth: 1060, minHeight: 700)
        .task { await app.bootstrap() }
        .onAppear {
            // 窗口就绪后应用置顶状态（环境钩子 MUJIAN_ONTOP=1 在启动早期设置时窗口可能尚未创建）
            DispatchQueue.main.async { app.applyWindowLevel() }
        }
    }

    @ViewBuilder
    private var mainArea: some View {
        switch app.section {
        case .home: HomeView()
        case .filter: FilterView()
        case .search: SearchView()
        case .tv: TvHomeView(model: app.tv)
        case .mine: MineView()
        }
    }
}

// MARK: - 侧栏

struct SidebarView: View {
    @EnvironmentObject var app: AppState

    var body: some View {
        VStack(spacing: 6) {
            BrandMark(size: 60)
                .shadow(color: Color.black.opacity(0.35), radius: 8, y: 3)
                .padding(.top, 16)
                .padding(.bottom, 14)

            ForEach(AppSection.visible) { s in
                SidebarButton(section: s, selected: app.section == s) {
                    // 侧栏版播放中切栏目 = 结束播放并回到该栏目；电视直播同样随切栏目结束
                    app.theater = false
                    if AppInfo.isSidebar, app.player != nil { app.player = nil }
                    if s != .tv { app.tv.stop() }
                    app.section = s
                }
            }

            Spacer()

            VStack(spacing: 2) {
                if AppInfo.isSidebar {
                    Text(AppInfo.isSidebarTV ? "侧栏TV版" : "侧栏版")
                        .font(.system(size: 9.5, weight: .semibold))
                        .foregroundStyle(Theme.accent)
                }
                Text("v\(AppInfo.version)")
                    .font(.system(size: 10.5, weight: .medium, design: .rounded))
                    .foregroundStyle(Theme.textTertiary)
            }
            .padding(.bottom, 16)
        }
        .frame(width: 86)
        .frame(maxHeight: .infinity)
        .background(Theme.bgSoft)
    }
}

private struct SidebarButton: View {
    let section: AppSection
    let selected: Bool
    let action: () -> Void
    @State private var hovering = false

    var body: some View {
        Button(action: action) {
            VStack(spacing: 5) {
                Image(systemName: section.icon)
                    .font(.system(size: 16, weight: .semibold))
                Text(section.title)
                    .font(.system(size: 11, weight: selected ? .semibold : .regular))
            }
            .foregroundStyle(selected ? Theme.accent : (hovering ? Theme.textPrimary : Theme.textSecondary))
            .frame(width: 64, height: 54)
            .background(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .fill(selected ? Theme.surfaceHi : (hovering ? Theme.surface.opacity(0.6) : Color.clear))
            )
            .contentShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        }
        .buttonStyle(.plain)
        .onHover { hovering = $0 }
    }
}

// MARK: - 启动页

struct LaunchView: View {
    var body: some View {
        VStack(spacing: 18) {
            BrandMark(size: 152)
                .shadow(color: Color.black.opacity(0.45), radius: 26, y: 12)
            Text("好戏，这就开场")
                .font(.system(size: 14, weight: .medium))
                .tracking(3)
                .foregroundStyle(Theme.textTertiary)
            HStack(spacing: 8) {
                ProgressView().controlSize(.small)
                Text("正在连接服务…").font(.system(size: 13)).foregroundStyle(Theme.textSecondary)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

struct LaunchFailedView: View {
    let message: String
    @EnvironmentObject var app: AppState

    var body: some View {
        VStack(spacing: 14) {
            Image(systemName: "wifi.exclamationmark")
                .font(.system(size: 40, weight: .light))
                .foregroundStyle(Theme.accent)
            Text("无法连接到服务")
                .font(.system(size: 20, weight: .bold))
                .foregroundStyle(Theme.textPrimary)
            Text(message)
                .font(.system(size: 13))
                .foregroundStyle(Theme.textSecondary)
                .multilineTextAlignment(.center)
                .frame(maxWidth: 420)
            Button("重试") {
                Task { await app.retryBootstrap() }
            }
            .buttonStyle(PrimaryButtonStyle())
            .padding(.top, 6)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
