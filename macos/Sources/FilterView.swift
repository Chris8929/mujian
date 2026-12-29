import SwiftUI

struct FilterView: View {
    @EnvironmentObject var app: AppState
    var body: some View {
        FilterBody(model: app.filterModel)
    }
}

private struct FilterBody: View {
    @ObservedObject var model: FilterModel
    @EnvironmentObject var app: AppState

    private let columns = [GridItem(.adaptive(minimum: 132, maximum: 170), spacing: 16, alignment: .top)]

    var body: some View {
        VStack(spacing: 0) {
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text("筛选")
                    .font(.system(size: 22, weight: .bold))
                    .foregroundStyle(Theme.textPrimary)
                Text("按频道、地区、年份组合查找")
                    .font(.system(size: 12.5))
                    .foregroundStyle(Theme.textTertiary)
                Spacer()
            }
            .padding(.horizontal, 26)
            .padding(.top, 20)
            .padding(.bottom, 14)

            Rectangle().fill(Theme.stroke).frame(height: 1)

            ScrollView(showsIndicators: false) {
                VStack(alignment: .leading, spacing: 16) {
                    if model.visibleGroups.isEmpty && model.loading {
                        ProgressView().controlSize(.small).frame(maxWidth: .infinity).padding(.vertical, 30)
                    }
                    ForEach(model.visibleGroups, id: \.filterName) { g in
                        filterGroup(title: model.title(for: g.filterName), name: g.filterName, values: g.filterValueList ?? [])
                    }
                    if !model.sorts.isEmpty {
                        VStack(alignment: .leading, spacing: 8) {
                            Text("排序")
                                .font(.system(size: 12.5))
                                .foregroundStyle(Theme.textTertiary)
                            FlowLayout(spacing: 8, lineSpacing: 8) {
                                ForEach(Array(model.sorts.enumerated()), id: \.offset) { _, s in
                                    let t = String(s.sortType ?? 0)
                                    Chip(text: s.sortName ?? "", selected: model.sortType == t) { model.selectSort(t) }
                                }
                            }
                        }
                    }

                    Rectangle().fill(Theme.stroke).frame(height: 1).padding(.vertical, 4)

                    content
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 26)
                .padding(.top, 18)
            }
        }
        .task { await model.ensureStarted() }
    }

    private func filterGroup(title: String, name: String, values: [FilterValue]) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title)
                .font(.system(size: 12.5))
                .foregroundStyle(Theme.textTertiary)
            FlowLayout(spacing: 8, lineSpacing: 8) {
                Chip(text: "全部", selected: model.selections[name] == nil) {
                    if let cur = model.selections[name] { model.toggle(name, cur) }
                }
                ForEach(values) { v in
                    Chip(text: v.name, selected: model.isSelected(name, v.id)) {
                        model.toggle(name, v.id)
                    }
                }
            }
        }
    }

    @ViewBuilder
    private var content: some View {
        if model.loading && model.items.isEmpty {
            ProgressView("正在加载…")
                .controlSize(.small)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 56)
        } else if let err = model.error, model.items.isEmpty {
            RetryView(message: err) { model.reload() }
        } else if model.items.isEmpty {
            EmptyStateView(icon: "line.3.horizontal.decrease.circle", title: "没有符合条件的内容", message: "试试放宽地区或年份条件")
        } else {
            LazyVGrid(columns: columns, alignment: .leading, spacing: 20) {
                ForEach(model.items) { v in
                    VodCard(vod: v, width: nil) { app.openDetail(v) }
                        .onAppear { model.loadMoreIfNeeded(current: v) }
                }
            }
            .padding(.top, 2)
            footer
        }
    }

    @ViewBuilder
    private var footer: some View {
        HStack {
            Spacer()
            if model.loadingMore {
                ProgressView().controlSize(.small)
            } else if model.error != nil && !model.items.isEmpty {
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
