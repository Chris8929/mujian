import SwiftUI

struct MineView: View {
    @EnvironmentObject var app: AppState
    @State private var tab = 0

    private let columns = [GridItem(.adaptive(minimum: 132, maximum: 170), spacing: 16, alignment: .top)]

    private var list: [Vod] { tab == 0 ? app.history : app.favorites }

    var body: some View {
        VStack(spacing: 0) {
            header
            Rectangle().fill(Theme.stroke).frame(height: 1)

            ScrollView(showsIndicators: false) {
                VStack(alignment: .leading, spacing: 16) {
                    HStack(spacing: 8) {
                        Chip(text: "观看历史 \(app.history.count)", selected: tab == 0) { tab = 0 }
                        Chip(text: "我的收藏 \(app.favorites.count)", selected: tab == 1) { tab = 1 }
                        Spacer()
                        if tab == 0 && !app.history.isEmpty {
                            Button("清空历史") {
                                app.clearHistory()
                                app.showToast("已清空观看历史")
                            }
                            .buttonStyle(.plain)
                            .font(.system(size: 12.5))
                            .foregroundStyle(Theme.textTertiary)
                        }
                    }

                    if list.isEmpty {
                        if tab == 0 {
                            EmptyStateView(icon: "clock.arrow.circlepath", title: "还没有观看记录", message: "播放过的影片会出现在这里，记录仅保存在本机")
                        } else {
                            EmptyStateView(icon: "heart", title: "还没有收藏", message: "在影片详情页点击「收藏」即可加入，收藏仅保存在本机")
                        }
                    } else {
                        LazyVGrid(columns: columns, alignment: .leading, spacing: 20) {
                            ForEach(list) { v in
                                VodCard(vod: v, width: 132) { app.openDetail(v) }
                                    .contextMenu {
                                        if tab == 0 {
                                            Button("移出观看历史") { removeHistory(v) }
                                        } else {
                                            Button("取消收藏") {
                                                app.removeFavorite(v.vodId)
                                                app.showToast("已取消收藏")
                                            }
                                        }
                                    }
                            }
                        }
                    }

                    HStack(spacing: 6) {
                        Image(systemName: "info.circle").font(.system(size: 11))
                        Text("所有记录仅保存在本机；应用不含广告、登录、游戏中心与独家大瓜。")
                            .font(.system(size: 11.5))
                    }
                    .foregroundStyle(Theme.textTertiary)
                    .padding(.top, 8)
                }
                .padding(.horizontal, 26)
                .padding(.top, 18)
                .padding(.bottom, 24)
            }
        }
    }

    private func removeHistory(_ v: Vod) {
        app.removeHistory(v.vodId)
        app.showToast("已移出观看历史")
    }

    private var header: some View {
        HStack(spacing: 14) {
            BrandMark(size: 76)
                .shadow(color: Color.black.opacity(0.35), radius: 12, y: 5)
            VStack(alignment: .leading, spacing: 4) {
                Text("好戏，这就开场")
                    .font(.system(size: 16, weight: .semibold))
                    .tracking(2)
                    .foregroundStyle(Theme.textPrimary)
                HStack(spacing: 8) {
                    Pill(text: "macOS 原生版", color: Theme.accent)
                    Pill(text: "v\(AppInfo.version)", color: Theme.mint)
                    Text("无广告 · 免登录 · 记录仅存本机")
                        .font(.system(size: 12))
                        .foregroundStyle(Theme.textTertiary)
                }
            }
            Spacer()
        }
        .padding(.horizontal, 26)
        .padding(.top, 22)
        .padding(.bottom, 16)
    }
}

enum AppInfo {
    static let version: String = (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String) ?? "2.1.1"
    static let build: String = (Bundle.main.infoDictionary?["CFBundleVersion"] as? String) ?? "5"
}
