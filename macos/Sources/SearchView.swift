import SwiftUI

struct SearchView: View {
    @EnvironmentObject var app: AppState
    var body: some View {
        SearchBody(model: app.searchModel)
    }
}

private struct SearchBody: View {
    @ObservedObject var model: SearchModel
    @EnvironmentObject var app: AppState

    private let columns = [GridItem(.adaptive(minimum: 132, maximum: 170), spacing: 16, alignment: .top)]

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                HStack(spacing: 8) {
                    Image(systemName: "magnifyingglass")
                        .font(.system(size: 14, weight: .medium))
                        .foregroundStyle(Theme.textTertiary)
                    TextField("搜索电影、电视剧、综艺、动漫", text: $model.field)
                        .textFieldStyle(.plain)
                        .font(.system(size: 14))
                        .foregroundStyle(Theme.textPrimary)
                        .onSubmit { doSearch(model.field) }
                    if !model.field.isEmpty {
                        Button {
                            model.clear()
                        } label: {
                            Image(systemName: "xmark.circle.fill")
                                .font(.system(size: 14))
                                .foregroundStyle(Theme.textTertiary)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, 14)
                .frame(height: 40)
                .background(Capsule().fill(Theme.surface))
                .overlay(Capsule().stroke(Theme.strokeHi, lineWidth: 1))

                Button("搜索") { doSearch(model.field) }
                    .buttonStyle(PrimaryButtonStyle(height: 40, horizontal: 26))
            }
            .padding(.horizontal, 26)
            .padding(.top, 20)
            .padding(.bottom, 14)

            Rectangle().fill(Theme.stroke).frame(height: 1)

            ScrollView(showsIndicators: false) {
                if model.searched {
                    resultsView
                } else {
                    discoverView
                }
            }
        }
        .task { await model.ensureInit() }
    }

    private func doSearch(_ raw: String) {
        let k = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !k.isEmpty else { return }
        model.submit(k)
        app.addSearchHistory(k)
    }

    // MARK: 未搜索时的发现页

    private var discoverView: some View {
        VStack(alignment: .leading, spacing: 24) {
            if !app.searchHistory.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    HStack {
                        Text("搜索历史").font(.system(size: 15, weight: .bold)).foregroundStyle(Theme.textPrimary)
                        Spacer()
                        Button("清空") { app.clearSearchHistory() }
                            .buttonStyle(.plain)
                            .font(.system(size: 12.5))
                            .foregroundStyle(Theme.textTertiary)
                    }
                    FlowLayout(spacing: 8, lineSpacing: 8) {
                        ForEach(app.searchHistory, id: \.self) { kw in
                            Chip(text: kw) { doSearch(kw) }
                        }
                    }
                }
            }

            if !model.suggestions.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    Text("大家都在搜").font(.system(size: 15, weight: .bold)).foregroundStyle(Theme.textPrimary)
                    FlowLayout(spacing: 8, lineSpacing: 8) {
                        ForEach(Array(model.suggestions.enumerated()), id: \.offset) { idx, kw in
                            Chip(text: kw, selected: idx == 0) { doSearch(kw) }
                        }
                    }
                }
            }

            if let hots = model.initData?.hotChannelList, !hots.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    Text("热门频道").font(.system(size: 15, weight: .bold)).foregroundStyle(Theme.textPrimary)
                    FlowLayout(spacing: 8, lineSpacing: 8) {
                        ForEach(Array(hots.enumerated()), id: \.offset) { _, h in
                            if let cid = h.channelId, cid > 0 {
                                Chip(text: h.channelName ?? "") {
                                    app.selectedChannel = cid
                                    app.section = .home
                                }
                            }
                        }
                    }
                }
            }

            if app.searchHistory.isEmpty && model.suggestions.isEmpty {
                EmptyStateView(icon: "magnifyingglass", title: "搜点什么吧", message: "输入片名、演员或关键词，回车即可搜索")
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 26)
        .padding(.top, 20)
        .padding(.bottom, 30)
    }

    // MARK: 结果

    @ViewBuilder
    private var resultsView: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text("「\(model.keyword)」的搜索结果")
                    .font(.system(size: 15, weight: .bold))
                    .foregroundStyle(Theme.textPrimary)
                if !model.results.isEmpty {
                    Text("已加载 \(model.results.count) 部")
                        .font(.system(size: 12))
                        .foregroundStyle(Theme.textTertiary)
                }
                Spacer()
            }

            if model.loading && model.results.isEmpty {
                ProgressView("正在搜索…")
                    .controlSize(.small)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 60)
            } else if let err = model.error, model.results.isEmpty {
                RetryView(message: err) { model.retry() }
            } else if model.results.isEmpty {
                EmptyStateView(icon: "film", title: "没有找到相关影片", message: "换个关键词试试，比如更短的片名")
            } else {
                LazyVGrid(columns: columns, alignment: .leading, spacing: 20) {
                    ForEach(model.results) { v in
                        VodCard(vod: v, width: nil) { app.openDetail(v) }
                            .onAppear { model.loadMoreIfNeeded(current: v) }
                    }
                }
                HStack {
                    Spacer()
                    if model.loadingMore {
                        ProgressView().controlSize(.small)
                    } else if let _ = model.error {
                        Button("加载失败，点击重试") { model.retry() }
                            .buttonStyle(.plain)
                            .font(.system(size: 12))
                            .foregroundStyle(Theme.accent)
                    } else if !model.hasNext {
                        Text("已经到底啦").font(.system(size: 12)).foregroundStyle(Theme.textTertiary)
                    } else {
                        Button("加载更多") { model.loadMoreIfNeeded(current: model.results.last!) }
                            .buttonStyle(.plain)
                            .font(.system(size: 12))
                            .foregroundStyle(Theme.textSecondary)
                    }
                    Spacer()
                }
                .padding(.vertical, 22)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 26)
        .padding(.top, 18)
    }
}
