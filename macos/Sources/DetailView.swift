import SwiftUI

/// 影片详情浮层（覆盖窗口，不依赖系统 sheet）
struct DetailOverlay: View {
    let vod: Vod
    @EnvironmentObject var app: AppState

    var body: some View {
        ZStack {
            Color.black.opacity(0.72).ignoresSafeArea()
                .onTapGesture { app.detailVod = nil }
            DetailPanel(vod: vod)
                .id(vod.vodId)
                .padding(30)
        }
        .transition(.opacity)
    }
}

private struct DetailPanel: View {
    let vod: Vod
    @EnvironmentObject var app: AppState

    @State private var detail: VodDetail?
    @State private var loading = true
    @State private var error: String?
    @State private var lineIndex = 0
    @State private var epIndex = 0
    @State private var introExpanded = false
    @State private var guess: [Vod] = []
    @State private var guessNext = ""
    @State private var guessLoading = false
    @State private var didLoad = false

    private let guessColumns = [GridItem(.adaptive(minimum: 124, maximum: 160), spacing: 16, alignment: .top)]

    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Theme.bg)
            if let detail {
                content(detail)
            } else if loading {
                VStack(spacing: 12) {
                    ProgressView().controlSize(.small)
                    Text("正在加载影片信息…").font(.system(size: 13)).foregroundStyle(Theme.textSecondary)
                }
            } else {
                VStack(spacing: 6) {
                    RetryView(message: error ?? "加载失败") { reload() }
                    Button("关闭") { app.detailVod = nil }.buttonStyle(GhostButtonStyle())
                }
            }
        }
        .frame(maxWidth: 1080, maxHeight: 800)
        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Theme.strokeHi, lineWidth: 1))
        .shadow(color: .black.opacity(0.6), radius: 40, y: 18)
        .task {
            guard !didLoad else { return }
            didLoad = true
            await load()
        }
    }

    // MARK: 加载

    private func reload() {
        Task { await load() }
    }

    private func load() async {
        loading = true
        error = nil
        do {
            let d = try await Api.shared.vodDetail(vodId: vod.vodId)
            detail = d
            lineIndex = 0
            epIndex = 0
            loading = false
            loadGuess(reset: true)
        } catch {
            self.error = error.localizedDescription
            loading = false
        }
    }

    private func loadGuess(reset: Bool) {
        guard !guessLoading else { return }
        guessLoading = true
        let next = reset ? "" : guessNext
        Task {
            defer { guessLoading = false }
            if let p = try? await Api.shared.guessYouLike(vodId: vod.vodId, nextVal: next, count: 12),
               let items = p.items, !items.isEmpty {
                guess = items
                guessNext = p.nextVal ?? ""
            } else if !reset {
                // 换一批到底后回到第一批
                if let p = try? await Api.shared.guessYouLike(vodId: vod.vodId, nextVal: "", count: 12) {
                    guess = p.items ?? []
                    guessNext = p.nextVal ?? ""
                }
            }
        }
    }

    // MARK: 内容

    private func content(_ d: VodDetail) -> some View {
        let lines = d.playerList ?? []
        let line: PlayerLine? = lines.indices.contains(lineIndex) ? lines[lineIndex] : nil
        let eps = line?.epList ?? []

        return ScrollView(showsIndicators: false) {
            VStack(alignment: .leading, spacing: 22) {
                header(d, lines: lines, line: line, eps: eps)
                if !eps.isEmpty {
                    episodeSection(d, lines: lines, line: line!, eps: eps)
                } else if lines.isEmpty {
                    Text("暂时没有可用播放源，请稍后再试")
                        .font(.system(size: 13))
                        .foregroundStyle(Theme.textSecondary)
                }
                if !guess.isEmpty {
                    guessSection
                }
                Color.clear.frame(height: 8)
            }
            .padding(28)
        }
    }

    private func header(_ d: VodDetail, lines: [PlayerLine], line: PlayerLine?, eps: [Episode]) -> some View {
        HStack(alignment: .top, spacing: 24) {
            PosterImage(url: (d.coverImg.flatMap { URL(string: $0) }) ?? vod.coverURL, radius: 12)
                .frame(width: 208)
                .shadow(color: .black.opacity(0.5), radius: 16, y: 8)

            VStack(alignment: .leading, spacing: 12) {
                HStack(alignment: .top, spacing: 12) {
                    Text(d.vodName)
                        .font(.system(size: 27, weight: .bold))
                        .foregroundStyle(Theme.textPrimary)
                        .lineLimit(2)
                        .textSelection(.enabled)
                    Spacer(minLength: 8)
                    Button { app.detailVod = nil } label: {
                        HStack(spacing: 5) {
                            Image(systemName: "xmark").font(.system(size: 11, weight: .bold))
                            Text("关闭").font(.system(size: 12.5, weight: .medium))
                        }
                    }
                    .buttonStyle(GhostButtonStyle(height: 30, horizontal: 12))
                    .keyboardShortcut(app.player == nil ? KeyboardShortcut.cancelAction : nil)
                }

                HStack(spacing: 10) {
                    if let s = d.score, let v = Double(s), v > 0 {
                        HStack(alignment: .firstTextBaseline, spacing: 2) {
                            Text(String(format: "%.1f", v))
                                .font(.system(size: 24, weight: .heavy, design: .rounded))
                                .foregroundStyle(Theme.accent)
                            Text("分").font(.system(size: 11)).foregroundStyle(Theme.textTertiary)
                        }
                    }
                    if let y = d.year, !y.isEmpty, y != "0" { Pill(text: y, color: Theme.mint) }
                    if let a = d.areaName, !a.isEmpty { Pill(text: a, color: Theme.violet) }
                    ForEach((d.tagList ?? []).prefix(4), id: \.self) { t in Pill(text: t, color: Theme.rose) }
                    if let r = d.updateRemark, !r.isEmpty {
                        Text(r).font(.system(size: 12)).foregroundStyle(Theme.textSecondary).lineLimit(1)
                    }
                }

                let intro = d.cleanIntro
                if !intro.isEmpty {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(intro)
                            .font(.system(size: 13.5))
                            .foregroundStyle(Theme.textSecondary)
                            .lineSpacing(4)
                            .lineLimit(introExpanded ? nil : 4)
                            .textSelection(.enabled)
                        if intro.count > 90 {
                            Button(introExpanded ? "收起" : "展开全部") {
                                withAnimation(.easeInOut(duration: 0.18)) { introExpanded.toggle() }
                            }
                            .buttonStyle(.plain)
                            .font(.system(size: 12))
                            .foregroundStyle(Theme.accent)
                        }
                    }
                }

                let directors = (d.directorList ?? []).compactMap { $0.vodWorkerName }.filter { !$0.isEmpty }
                let actors = (d.actorList ?? []).compactMap { $0.vodWorkerName }.filter { !$0.isEmpty }
                if !directors.isEmpty || !actors.isEmpty {
                    VStack(alignment: .leading, spacing: 4) {
                        if !directors.isEmpty {
                            creditLine(label: "导演", names: directors)
                        }
                        if !actors.isEmpty {
                            creditLine(label: "主演", names: Array(actors.prefix(8)))
                        }
                    }
                }

                HStack(spacing: 12) {
                    if let line, !eps.isEmpty {
                        Button {
                            startPlay(lines: lines, lineIndex: lineIndex, epIndex: epIndex)
                        } label: {
                            HStack(spacing: 8) {
                                Image(systemName: "play.fill").font(.system(size: 13, weight: .bold))
                                Text("立即播放").font(.system(size: 14.5, weight: .semibold))
                                Text("· \(line.playerName) · \(epLabel(eps[safe: epIndex] ?? eps[0], single: eps.count <= 1))")
                                    .font(.system(size: 12.5, weight: .medium))
                                    .opacity(0.75)
                                    .lineLimit(1)
                            }
                        }
                        .buttonStyle(PrimaryButtonStyle(height: 42, horizontal: 22))
                    }
                    Button {
                        app.toggleFavorite(vod)
                    } label: {
                        HStack(spacing: 6) {
                            Image(systemName: app.isFavorite(vod.vodId) ? "heart.fill" : "heart")
                                .foregroundStyle(app.isFavorite(vod.vodId) ? Theme.rose : Theme.textPrimary)
                            Text(app.isFavorite(vod.vodId) ? "已收藏" : "收藏")
                        }
                    }
                    .buttonStyle(GhostButtonStyle(height: 42, horizontal: 18))

                    if let w = vod.watchingCountDesc, !w.isEmpty {
                        Text(w).font(.system(size: 12)).foregroundStyle(Theme.textTertiary)
                    }
                }
                .padding(.top, 4)
            }
        }
    }

    private func creditLine(label: String, names: [String]) -> some View {
        HStack(alignment: .top, spacing: 6) {
            Text(label).font(.system(size: 12.5)).foregroundStyle(Theme.textTertiary)
            Text(names.joined(separator: " / "))
                .font(.system(size: 12.5))
                .foregroundStyle(Theme.textSecondary)
                .lineLimit(1)
        }
    }

    private func episodeSection(_ d: VodDetail, lines: [PlayerLine], line: PlayerLine, eps: [Episode]) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            Rectangle().fill(Theme.stroke).frame(height: 1)
            SectionHeader(title: "选集",
                          subtitle: "\(line.playerName)\(line.remark.map { " · \($0)" } ?? "") · 共 \(eps.count) 集")
            if lines.count > 1 {
                FlowLayout(spacing: 8, lineSpacing: 8) {
                    ForEach(Array(lines.enumerated()), id: \.offset) { i, l in
                        Chip(text: lineTitle(l), selected: i == lineIndex) {
                            selectLine(i, lines: lines)
                        }
                    }
                }
            }
            if eps.count == 1 {
                Button {
                    startPlay(lines: lines, lineIndex: lineIndex, epIndex: 0)
                } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "play.circle.fill").foregroundStyle(Theme.accent)
                        Text(epLabel(eps[0], single: true))
                        Text("· 点击播放").foregroundStyle(Theme.textTertiary)
                    }
                    .font(.system(size: 13.5, weight: .medium))
                    .foregroundStyle(Theme.textPrimary)
                    .padding(.horizontal, 16)
                    .frame(height: 40)
                    .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Theme.surface))
                    .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Theme.stroke, lineWidth: 1))
                }
                .buttonStyle(.plain)
            } else {
                FlowLayout(spacing: 8, lineSpacing: 8) {
                    ForEach(Array(eps.enumerated()), id: \.offset) { i, ep in
                        Button {
                            epIndex = i
                            startPlay(lines: lines, lineIndex: lineIndex, epIndex: i)
                        } label: {
                            Text(epLabel(ep, single: false))
                                .font(.system(size: 12.5, weight: i == epIndex ? .semibold : .regular))
                                .foregroundStyle(i == epIndex ? Color(hex: 0x1A1205) : Theme.textPrimary)
                                .lineLimit(1)
                                .padding(.horizontal, 13)
                                .frame(minWidth: 62, minHeight: 32)
                                .background(
                                    RoundedRectangle(cornerRadius: 8, style: .continuous)
                                        .fill(i == epIndex ? AnyShapeStyle(Theme.accentGradient) : AnyShapeStyle(Theme.surface))
                                )
                                .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).stroke(i == epIndex ? Color.clear : Theme.stroke, lineWidth: 1))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
    }

    private var guessSection: some View {
        VStack(alignment: .leading, spacing: 14) {
            Rectangle().fill(Theme.stroke).frame(height: 1)
            SectionHeader(title: "猜你喜欢", actionTitle: guessLoading ? "加载中…" : "换一批") {
                loadGuess(reset: false)
            }
            LazyVGrid(columns: guessColumns, alignment: .leading, spacing: 20) {
                ForEach(guess) { g in
                    VodCard(vod: g, width: nil) { app.openDetail(g) }
                }
            }
        }
    }

    // MARK: 操作

    private func selectLine(_ i: Int, lines: [PlayerLine]) {
        lineIndex = i
        epIndex = 0
    }

    private func startPlay(lines: [PlayerLine], lineIndex: Int, epIndex: Int) {
        guard lines.indices.contains(lineIndex) else { return }
        let eps = lines[lineIndex].epList ?? []
        let safeEp = eps.isEmpty ? 0 : min(max(epIndex, 0), eps.count - 1)
        app.startPlay(vod: vod, lines: lines, lineIndex: lineIndex, epIndex: safeEp)
    }

    private func lineTitle(_ l: PlayerLine) -> String {
        let n = l.totalEpCount ?? (l.epList?.count ?? 0)
        return n > 1 ? "\(l.playerName) · \(n)集" : l.playerName
    }

    private func epLabel(_ ep: Episode, single: Bool) -> String {
        let name = ep.epName ?? "正片"
        if single { return name.isEmpty ? "正片" : name }
        return name.isEmpty ? "第\(epIndex + 1)集" : name
    }
}

extension Array {
    subscript(safe index: Int) -> Element? {
        indices.contains(index) ? self[index] : nil
    }
}
