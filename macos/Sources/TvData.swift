// 本文件由 scripts/gen-macos-tv-data.py 自动生成，数据源：web/tvsource.js 的 BUILTIN_M3U / LOCAL_LOGOS。请勿手改。
import Foundation

/// 直播频道（内置源：央视频道 1–17 + 全国卫视高清 + 少儿频道；同名频道的多个地址依次作为备线）
struct TvChannel: Identifiable, Hashable {
    let id: String
    let name: String
    let group: String
    /// 本地台标资源名（assets/tvlogo/tvNN.png 去掉扩展名）；空串表示无台标
    let logo: String
    /// 播放地址列表：第 1 个为主线路，其余为备线
    let urls: [String]
}

enum TvCatalog {
    static let groupOrder: [String] = ["央视频道", "卫视频道", "少儿频道"]

    static let channels: [TvChannel] = [
        TvChannel(id: "CCTV1", name: "CCTV1", group: "央视频道", logo: "tv01", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-1-HQ/G_CCTV-1-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-1-HQ/G_CCTV-1-HQ.m3u8",
        ]),
        TvChannel(id: "CCTV2", name: "CCTV2", group: "央视频道", logo: "tv02", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-2-HQ/G_CCTV-2-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-2-HQ/G_CCTV-2-HQ.m3u8",
        ]),
        TvChannel(id: "CCTV3", name: "CCTV3", group: "央视频道", logo: "tv03", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-3-HQ/G_CCTV-3-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-3-HQ/G_CCTV-3-HQ.m3u8",
        ]),
        TvChannel(id: "CCTV4", name: "CCTV4", group: "央视频道", logo: "tv04", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-4-HQ/G_CCTV-4-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-4-HQ/G_CCTV-4-HQ.m3u8",
        ]),
        TvChannel(id: "CCTV5", name: "CCTV5", group: "央视频道", logo: "tv05", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-5-HQ/G_CCTV-5-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-5-HQ/G_CCTV-5-HQ.m3u8",
            "http://125.42.150.3:9901/tsfile/live/1004_1.m3u8?key=txiptv&playlive=1&authid=0",
        ]),
        TvChannel(id: "CCTV5+", name: "CCTV5+", group: "央视频道", logo: "tv06", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-5PLUS/G_CCTV-5PLUS.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-5PLUS/G_CCTV-5PLUS.m3u8",
        ]),
        TvChannel(id: "CCTV6", name: "CCTV6", group: "央视频道", logo: "tv07", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-6-HQ/G_CCTV-6-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-6-HQ/G_CCTV-6-HQ.m3u8",
            "http://125.42.150.17:9901/tsfile/live/1006_1.m3u8?key=txiptv&playlive=1&authid=0",
        ]),
        TvChannel(id: "CCTV7", name: "CCTV7", group: "央视频道", logo: "tv08", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-7-HQ/G_CCTV-7-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-7-HQ/G_CCTV-7-HQ.m3u8",
            "http://125.42.150.17:9901/tsfile/live/1007_1.m3u8?key=txiptv&playlive=1&authid=0",
        ]),
        TvChannel(id: "CCTV8", name: "CCTV8", group: "央视频道", logo: "tv09", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-8-HQ/G_CCTV-8-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-8-HQ/G_CCTV-8-HQ.m3u8",
        ]),
        TvChannel(id: "CCTV9", name: "CCTV9", group: "央视频道", logo: "tv10", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-9-HQ/G_CCTV-9-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-9-HQ/G_CCTV-9-HQ.m3u8",
        ]),
        TvChannel(id: "CCTV10", name: "CCTV10", group: "央视频道", logo: "tv11", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-10-HQ/G_CCTV-10-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-10-HQ/G_CCTV-10-HQ.m3u8",
            "http://125.42.150.17:9901/tsfile/live/1009_1.m3u8?key=txiptv&playlive=1&authid=0",
        ]),
        TvChannel(id: "CCTV11", name: "CCTV11", group: "央视频道", logo: "tv12", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-11-HQ/G_CCTV-11-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-11-HQ/G_CCTV-11-HQ.m3u8",
            "http://125.42.150.17:9901/tsfile/live/1010_1.m3u8?key=txiptv&playlive=1&authid=0",
        ]),
        TvChannel(id: "CCTV12", name: "CCTV12", group: "央视频道", logo: "tv13", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-12-HQ/G_CCTV-12-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-12-HQ/G_CCTV-12-HQ.m3u8",
            "http://125.42.150.3:9901/tsfile/live/1011_1.m3u8?key=txiptv&playlive=1&authid=0",
        ]),
        TvChannel(id: "CCTV13", name: "CCTV13", group: "央视频道", logo: "tv14", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-13-HQ/G_CCTV-13-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-13-HQ/G_CCTV-13-HQ.m3u8",
        ]),
        TvChannel(id: "CCTV14", name: "CCTV14", group: "央视频道", logo: "tv15", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-14-HQ/G_CCTV-14-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-14-HQ/G_CCTV-14-HQ.m3u8",
            "http://125.42.150.17:9901/tsfile/live/1013_1.m3u8?key=txiptv&playlive=1&authid=0",
            "http://125.42.150.3:9901/tsfile/live/1013_1.m3u8?key=txiptv&playlive=1&authid=0",
        ]),
        TvChannel(id: "CCTV15", name: "CCTV15", group: "央视频道", logo: "tv16", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-15-HQ/G_CCTV-15-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-15-HQ/G_CCTV-15-HQ.m3u8",
        ]),
        TvChannel(id: "CCTV16", name: "CCTV16", group: "央视频道", logo: "tv17", urls: [
            "http://121.19.134.180:808/tsfile/live/0016_1.m3u8?key=txiptv&playlive=1&authid=0",
        ]),
        TvChannel(id: "CCTV17", name: "CCTV17", group: "央视频道", logo: "tv18", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-17-HQ/G_CCTV-17-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CCTV-17-HQ/G_CCTV-17-HQ.m3u8",
        ]),
        TvChannel(id: "湖南卫视", name: "湖南卫视", group: "卫视频道", logo: "tv19", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HUNAN-HQ/G_HUNAN-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HUNAN-HQ/G_HUNAN-HQ.m3u8",
            "http://125.42.150.17:9901/tsfile/live/0128_1.m3u8?key=txiptv&playlive=1&authid=0",
        ]),
        TvChannel(id: "浙江卫视", name: "浙江卫视", group: "卫视频道", logo: "tv20", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_ZHEJIANG-HQ/G_ZHEJIANG-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_ZHEJIANG-HQ/G_ZHEJIANG-HQ.m3u8",
        ]),
        TvChannel(id: "东方卫视", name: "东方卫视", group: "卫视频道", logo: "tv21", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_DONGFANG-HQ/G_DONGFANG-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_DONGFANG-HQ/G_DONGFANG-HQ.m3u8",
        ]),
        TvChannel(id: "江苏卫视", name: "江苏卫视", group: "卫视频道", logo: "tv22", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_JIANGSU-HQ/G_JIANGSU-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_JIANGSU-HQ/G_JIANGSU-HQ.m3u8",
            "http://125.42.150.17:9901/tsfile/live/0135_1.m3u8?key=txiptv&playlive=1&authid=0",
        ]),
        TvChannel(id: "广东卫视", name: "广东卫视", group: "卫视频道", logo: "tv23", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_GUANGDONG-HQ/G_GUANGDONG-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_GUANGDONG-HQ/G_GUANGDONG-HQ.m3u8",
            "http://125.42.150.3:9901/tsfile/live/0118_1.m3u8?key=txiptv&playlive=1&authid=0",
        ]),
        TvChannel(id: "深圳卫视", name: "深圳卫视", group: "卫视频道", logo: "tv24", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_SHENZHEN-HQ/G_SHENZHEN-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_SHENZHEN-HQ/G_SHENZHEN-HQ.m3u8",
        ]),
        TvChannel(id: "安徽卫视", name: "安徽卫视", group: "卫视频道", logo: "tv25", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_ANHUI-HQ/G_ANHUI-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_ANHUI-HQ/G_ANHUI-HQ.m3u8",
            "http://125.42.150.3:9901/tsfile/live/0122_1.m3u8?key=txiptv&playlive=1&authid=0",
        ]),
        TvChannel(id: "湖北卫视", name: "湖北卫视", group: "卫视频道", logo: "tv26", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HUBEI-HQ/G_HUBEI-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HUBEI-HQ/G_HUBEI-HQ.m3u8",
        ]),
        TvChannel(id: "黑龙江卫视", name: "黑龙江卫视", group: "卫视频道", logo: "tv27", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HEILONGJIANG-HQ/G_HEILONGJIANG-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HEILONGJIANG-HQ/G_HEILONGJIANG-HQ.m3u8",
        ]),
        TvChannel(id: "北京卫视", name: "北京卫视", group: "卫视频道", logo: "tv28", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_BEIJING-HQ/G_BEIJING-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_BEIJING-HQ/G_BEIJING-HQ.m3u8",
            "http://125.42.150.17:9901/tsfile/live/0124_1.m3u8?key=txiptv&playlive=1&authid=0",
        ]),
        TvChannel(id: "天津卫视", name: "天津卫视", group: "卫视频道", logo: "tv29", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_TIANJIN-HQ/G_TIANJIN-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_TIANJIN-HQ/G_TIANJIN-HQ.m3u8",
        ]),
        TvChannel(id: "重庆卫视", name: "重庆卫视", group: "卫视频道", logo: "tv30", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CHONGQING-HQ/G_CHONGQING-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_CHONGQING-HQ/G_CHONGQING-HQ.m3u8",
        ]),
        TvChannel(id: "河北卫视", name: "河北卫视", group: "卫视频道", logo: "tv31", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HEBEI-HQ/G_HEBEI-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HEBEI-HQ/G_HEBEI-HQ.m3u8",
        ]),
        TvChannel(id: "河南卫视", name: "河南卫视", group: "卫视频道", logo: "tv32", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HENAN-HQ/G_HENAN-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HENAN-HQ/G_HENAN-HQ.m3u8",
            "http://125.42.150.17:9901/tsfile/live/1015_1.m3u8?key=txiptv&playlive=1&authid=0",
            "http://125.42.150.3:9901/tsfile/live/1015_1.m3u8?key=txiptv&playlive=1&authid=0",
        ]),
        TvChannel(id: "山东卫视", name: "山东卫视", group: "卫视频道", logo: "tv33", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_SHANDONG-HQ/G_SHANDONG-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_SHANDONG-HQ/G_SHANDONG-HQ.m3u8",
        ]),
        TvChannel(id: "山西卫视", name: "山西卫视", group: "卫视频道", logo: "tv34", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_SHANXI-HQ/G_SHANXI-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_SHANXI-HQ/G_SHANXI-HQ.m3u8",
        ]),
        TvChannel(id: "辽宁卫视", name: "辽宁卫视", group: "卫视频道", logo: "tv35", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_LIAONING-HQ/G_LIAONING-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_LIAONING-HQ/G_LIAONING-HQ.m3u8",
        ]),
        TvChannel(id: "吉林卫视", name: "吉林卫视", group: "卫视频道", logo: "tv36", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_JILIN-HQ/G_JILIN-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_JILIN-HQ/G_JILIN-HQ.m3u8",
        ]),
        TvChannel(id: "江西卫视", name: "江西卫视", group: "卫视频道", logo: "tv37", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_JIANGXI-HQ/G_JIANGXI-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_JIANGXI-HQ/G_JIANGXI-HQ.m3u8",
        ]),
        TvChannel(id: "广西卫视", name: "广西卫视", group: "卫视频道", logo: "tv38", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_GUANGXI-HQ/G_GUANGXI-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_GUANGXI-HQ/G_GUANGXI-HQ.m3u8",
        ]),
        TvChannel(id: "海南卫视", name: "海南卫视", group: "卫视频道", logo: "tv39", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HAINAN-HQ/G_HAINAN-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_HAINAN-HQ/G_HAINAN-HQ.m3u8",
        ]),
        TvChannel(id: "四川卫视", name: "四川卫视", group: "卫视频道", logo: "tv40", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_SICHUAN-HQ/G_SICHUAN-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_SICHUAN-HQ/G_SICHUAN-HQ.m3u8",
        ]),
        TvChannel(id: "贵州卫视", name: "贵州卫视", group: "卫视频道", logo: "tv41", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_GUIZHOU-HQ/G_GUIZHOU-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_GUIZHOU-HQ/G_GUIZHOU-HQ.m3u8",
        ]),
        TvChannel(id: "云南卫视", name: "云南卫视", group: "卫视频道", logo: "tv42", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_YUNNAN-HQ/G_YUNNAN-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_YUNNAN-HQ/G_YUNNAN-HQ.m3u8",
        ]),
        TvChannel(id: "甘肃卫视", name: "甘肃卫视", group: "卫视频道", logo: "tv43", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_GANSU-HQ/G_GANSU-HQ.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_GANSU-HQ/G_GANSU-HQ.m3u8",
        ]),
        TvChannel(id: "青海卫视", name: "青海卫视", group: "卫视频道", logo: "tv44", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_QINGHAI/G_QINGHAI.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_QINGHAI/G_QINGHAI.m3u8",
        ]),
        TvChannel(id: "西藏卫视", name: "西藏卫视", group: "卫视频道", logo: "tv45", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_XIZANG/G_XIZANG.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_XIZANG/G_XIZANG.m3u8",
        ]),
        TvChannel(id: "新疆卫视", name: "新疆卫视", group: "卫视频道", logo: "tv46", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_XINJIANG/G_XINJIANG.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_XINJIANG/G_XINJIANG.m3u8",
        ]),
        TvChannel(id: "内蒙古卫视", name: "内蒙古卫视", group: "卫视频道", logo: "tv47", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_NEIMENGGU/G_NEIMENGGU.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_NEIMENGGU/G_NEIMENGGU.m3u8",
        ]),
        TvChannel(id: "宁夏卫视", name: "宁夏卫视", group: "卫视频道", logo: "tv48", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_NINGXIA/G_NINGXIA.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_NINGXIA/G_NINGXIA.m3u8",
        ]),
        TvChannel(id: "兵团卫视", name: "兵团卫视", group: "卫视频道", logo: "tv49", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_BINGTUAN/G_BINGTUAN.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_BINGTUAN/G_BINGTUAN.m3u8",
        ]),
        TvChannel(id: "东南卫视", name: "东南卫视", group: "卫视频道", logo: "tv50", urls: [
            "http://125.42.150.3:9901/tsfile/live/0126_1.m3u8?key=txiptv&playlive=1&authid=0",
        ]),
        TvChannel(id: "陕西卫视", name: "陕西卫视", group: "卫视频道", logo: "tv51", urls: [
            "http://222.169.85.8:9901/tsfile/live/0136_1.m3u8?key=txiptv&playlive=1&authid=0",
        ]),
        TvChannel(id: "卡酷少儿", name: "卡酷少儿", group: "少儿频道", logo: "tv52", urls: [
            "https://shangyan-livod-cdn.cmsrict.com/gitv_live/G_KAKU/G_KAKU.m3u8",
            "http://shangyan-livod-cdn.cmsrict.com/gitv_live/G_KAKU/G_KAKU.m3u8",
        ]),
        TvChannel(id: "金鹰卡通", name: "金鹰卡通", group: "少儿频道", logo: "tv53", urls: [
            "http://125.42.150.3:9901/tsfile/live/0107_1.m3u8?key=txiptv&playlive=1&authid=0",
            "http://125.42.150.17:9901/tsfile/live/0107_1.m3u8?key=txiptv&playlive=1&authid=0",
        ]),
        TvChannel(id: "嘉佳卡通", name: "嘉佳卡通", group: "少儿频道", logo: "tv54", urls: [
            "http://125.42.150.3:9901/tsfile/live/0143_1.m3u8?key=txiptv&playlive=1&authid=0",
            "http://120.198.95.220:9901/tsfile/live/1031_1.m3u8?key=txiptv&playlive=1&down=1",
            "http://125.42.150.17:9901/tsfile/live/0143_1.m3u8?key=txiptv&playlive=1&authid=0",
        ]),
    ]

    static func channel(id: String) -> TvChannel? { channels.first { $0.id == id } }

    static func channel(named name: String) -> TvChannel? {
        let n = name.trimmingCharacters(in: .whitespacesAndNewlines)
        if let byId = channel(id: n) { return byId }
        return channels.first { $0.name.caseInsensitiveCompare(n) == .orderedSame }
    }

    /// 按 id 找上一台 / 下一台（循环，跳过不存在的 id）
    static func neighbor(of id: String?, step: Int) -> TvChannel? {
        guard !channels.isEmpty else { return nil }
        guard let id, let idx = channels.firstIndex(where: { $0.id == id }) else {
            return step >= 0 ? channels.first : channels.last
        }
        let n = channels.count
        return channels[((idx + step) % n + n) % n]
    }
}
