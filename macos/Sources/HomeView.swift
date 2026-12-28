import SwiftUI

// MARK: - 首页（顶部频道标签 + 推荐 / 频道页）

struct HomeView: View {
    @EnvironmentObject var app: AppState

    var body: some View {
        VStack(spacing: 0) {
            topBar
            Rectangle().fill(Theme.stroke).frame(height: 1)
            if let cid = app.selectedChannel {
                ChannelView(model: app.channelModel(for: cid))
                    .id(cid)
            } else {
                RecommendationView()
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private var topBar: some View {
        HStack(spacing: 14) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 4) {
                    channelTab(title: "推荐", selected: app.selectedChannel == nil) {
                        app.selectedChannel = nil
                    }
                    ForEach(app.channels) { ch in
                        channelTab(title: ch.channelName, selected: app.selectedChannel == ch.channelId) {
                            app.selectedChannel = ch.channelId
                        }
                    }
                }
                .padding(.horizontal, 2)
            }
            HomeSearchBox(model: app.searchModel)
        }
        .padding(.horizontal, 24)
        .padding(.vertical, 12)
        .background(Theme.bg.opacity(0.98))
    }

    private func channelTab(title: String, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 6) {
                Text(title)
                    .font(.system(size: 15, weight: selected ? .bold : .regular))
                    .foregroundStyle(selected ? Theme.accent : Theme.textSecondary)
                    .lineLimit(1)
                Capsule()
                    .fill(selected ? AnyShapeStyle(Theme.accentGradient) : AnyShapeStyle(Color.clear))
                    .frame(width: 20, height: 3)
            }
            .padding(.horizontal, 10)
            .padding(.top, 4)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    private func goSearch(_ kw: String) {
        let k = kw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !k.isEmpty else { app.section = .search; return }
        app.searchModel.submit(k)
        app.addSearchHistory(k)
        app.section = .search
    }
}

private struct HomeSearchBox: View {
    @ObservedObject var model: SearchModel
    @EnvironmentObject var app: AppState

    var body: some View {
        HStack(spacing: 7) {
            Image(systemName: "magnifyingglass")
                .font(.system(size: 12.5, weight: .medium))
                .foregroundStyle(Theme.textTertiary)
            TextField("搜索电影、电视剧、综艺、动漫", text: $model.field)
                .textFieldStyle(.plain)
                .font(.system(size: 13))
                .foregroundStyle(Theme.textPrimary)
                .onSubmit {
                    let k = model.field.trimmingCharacters(in: .whitespacesAndNewlines)
                    guard !k.isEmpty else { app.section = .search; return }
                    model.submit(k)
                    app.addSearchHistory(k)
                    app.section = .search
                }
        }
        .padding(.horizontal, 12)
        .frame(width: 270, height: 34)
        .background(Capsule().fill(Theme.surfaceHi))
        .overlay(Capsule().stroke(Theme.stroke, lineWidth: 1))
    }
}

// MARK: - 推荐页

struct RecommendationView: View {
    @EnvironmentObject var app: AppState

    var body: some View {
        ScrollView(showsIndicators: false) {
            VStack(alignment: .leading, spacing: 24) {
                if !app.hotVods.isEmpty {
                    VStack(alignment: .leading, spacing: 12) {
                        SectionHeader(title: "热门推荐", subtitle: "全站正在热播")
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(alignment: .top, spacing: 14) {
                                ForEach(app.hotVods) { v in
                                    VodCard(vod: v, width: 140) { app.openDetail(v) }
                                }
                            }
                            .padding(.vertical, 6)
                            .padding(.horizontal, 2)
                        }
                    }
                }
                ForEach(app.topics) { topic in
                    VStack(alignment: .leading, spacing: 12) {
                        SectionHeader(title: topic.topicName, subtitle: topic.intro, actionTitle: "更多") {
                            app.topicSheet = topic
                        }
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(alignment: .top, spacing: 14) {
                                ForEach(Array((topic.vodList ?? []).prefix(12))) { v in
                                    VodCard(vod: v, width: 132) { app.openDetail(v) }
                                }
                            }
                            .padding(.vertical, 6)
                            .padding(.horizontal, 2)
                        }
                    }
                }
                if app.hotVods.isEmpty && app.topics.isEmpty {
                    if app.homeLoading {
                        VStack(spacing: 10) {
                            ProgressView().controlSize(.small)
                            Text("正在加载推荐内容…").font(.system(size: 13)).foregroundStyle(Theme.textSecondary)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 60)
                    } else {
                        EmptyStateView(icon: "film.stack", title: "暂无内容", message: "稍后再试试，或点击刷新重新加载首页") {
                            Task { await app.reloadHome() }
                        }
                    }
                }
                Color.clear.frame(height: 12)
            }
            .padding(.horizontal, 26)
            .padding(.top, 18)
        }
    }
}

// MARK: - 频道页（子分类 + 排序 + 无限滚动）

private let channelSorts: [(Int, String)] = [(1, "最新"), (2, "人气"), (3, "评分"), (4, "热搜")]

struct ChannelView: View {
    @ObservedObject var model: ChannelModel
    @EnvironmentObject var app: AppState

    private let columns = [GridItem(.adaptive(minimum: 132, maximum: 170), spacing: 16, alignment: .top)]

    var body: some View {
        ScrollView(showsIndicators: false) {
            VStack(alignment: .leading, spacing: 14) {
                if !model.childs.isEmpty {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            Chip(text: "全部", selected: model.selectedChild == nil) { model.selectChild(nil) }
                            ForEach(model.childs) { c in
                                Chip(text: c.channelName, selected: model.selectedChild == c.channelId) {
                                    model.selectChild(c.channelId)
                                }
                            }
                        }
                        .padding(.vertical, 2)
                    }
                }
                HStack(spacing: 8) {
                    ForEach(channelSorts, id: \.0) { s in
                        Chip(text: s.1, selected: model.sortType == s.0) { model.selectSort(s.0) }
                    }
                    Spacer()
                }
                content
            }
            .padding(.horizontal, 26)
            .padding(.top, 16)
        }
        .task { await model.ensureLoaded() }
    }

    @ViewBuilder
    private var content: some View {
        if model.loading && model.items.isEmpty {
            ProgressView("正在加载…")
                .controlSize(.small)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 60)
        } else if let err = model.error, model.items.isEmpty {
            RetryView(message: err) { model.reload() }
        } else if model.items.isEmpty {
            EmptyStateView(icon: "film", title: "这个分类暂时没有内容", message: "换个分类或稍后再来看看")
        } else {
            LazyVGrid(columns: columns, alignment: .leading, spacing: 20) {
                ForEach(model.items) { v in
                    VodCard(vod: v, width: 132) { app.openDetail(v) }
                        .onAppear { model.loadMoreIfNeeded(current: v) }
                }
            }
            .padding(.top, 4)
            footer
        }
    }

    @ViewBuilder
    private var footer: some View {
        HStack {
            Spacer()
            if model.loadingMore {
                ProgressView().controlSize(.small)
            } else if model.error != nil {
                Button("加载失败，点击重试") { model.reload() }
                    .buttonStyle(.plain)
                    .font(.system(size: 12))
                    .foregroundStyle(Theme.accent)
            } else if !model.hasNext {
                Text("已经到底啦").font(.system(size: 12)).foregroundStyle(Theme.textTertiary)
            }
            Spacer()
        }
        .padding(.vertical, 22)
    }
}

// MARK: - 专题「更多」浮层

struct TopicSheetView: View {
    let topic: Topic
    @EnvironmentObject var app: AppState

    private let columns = [GridItem(.adaptive(minimum: 138, maximum: 180), spacing: 16, alignment: .top)]

    var body: some View {
        ZStack {
            Color.black.opacity(0.66).ignoresSafeArea()
                .onTapGesture { app.topicSheet = nil }
            VStack(spacing: 0) {
                ZStack(alignment: .bottomLeading) {
                    if let u = topic.coverImg.flatMap({ URL(string: $0) }) {
                        RemoteImage(url: u)
                            .frame(height: 170)
                            .frame(maxWidth: .infinity)
                            .clipped()
                    } else {
                        Theme.posterPlaceholder.frame(height: 170)
                    }
                    LinearGradient(colors: [.clear, Color.black.opacity(0.85)], startPoint: .top, endPoint: .bottom)
                        .frame(height: 170)
                    VStack(alignment: .leading, spacing: 6) {
                        Text(topic.topicName)
                            .font(.system(size: 22, weight: .bold))
                            .foregroundStyle(Theme.textPrimary)
                        if let intro = topic.intro, !intro.isEmpty {
                            Text(intro)
                                .font(.system(size: 12.5))
                                .foregroundStyle(Theme.textSecondary)
                                .lineLimit(2)
                        }
                    }
                    .padding(20)
                }
                .frame(height: 170)
                .clipped()

                ScrollView(showsIndicators: false) {
                    LazyVGrid(columns: columns, alignment: .leading, spacing: 20) {
                        ForEach(topic.vodList ?? []) { v in
                            VodCard(vod: v, width: 138) {
                                app.topicSheet = nil
                                app.openDetail(v)
                            }
                        }
                    }
                    .padding(22)
                }
            }
            .frame(maxWidth: 1080, maxHeight: 740)
            .background(Theme.bg)
            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(Theme.strokeHi, lineWidth: 1))
            .overlay(alignment: .topTrailing) {
                Button { app.topicSheet = nil } label: {
                    Image(systemName: "xmark")
                        .font(.system(size: 12, weight: .bold))
                        .foregroundStyle(.white)
                        .frame(width: 30, height: 30)
                        .background(Circle().fill(Color.black.opacity(0.5)))
                }
                .buttonStyle(.plain)
                .padding(14)
                .keyboardShortcut(.cancelAction)
            }
            .padding(34)
        }
    }
}
