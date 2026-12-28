import SwiftUI

extension Color {
    init(hex: UInt32, alpha: Double = 1) {
        self.init(.sRGB,
                  red: Double((hex >> 16) & 0xFF) / 255.0,
                  green: Double((hex >> 8) & 0xFF) / 255.0,
                  blue: Double(hex & 0xFF) / 255.0,
                  opacity: alpha)
    }
}

enum Theme {
    static let bg = Color(hex: 0x0C0E14)
    static let bgSoft = Color(hex: 0x12151F)
    static let surface = Color(hex: 0x171B28)
    static let surfaceHi = Color(hex: 0x1F2434)
    static let stroke = Color.white.opacity(0.07)
    static let strokeHi = Color.white.opacity(0.14)

    static let accent = Color(hex: 0xFFB03A)
    static let accentDeep = Color(hex: 0xF07C1E)
    static let rose = Color(hex: 0xFF5C7A)
    static let violet = Color(hex: 0x8B5CF6)
    static let mint = Color(hex: 0x2DD4BF)

    static let textPrimary = Color.white.opacity(0.94)
    static let textSecondary = Color.white.opacity(0.60)
    static let textTertiary = Color.white.opacity(0.38)

    static let accentGradient = LinearGradient(colors: [Color(hex: 0xFFC24B), Color(hex: 0xFF7A2F)],
                                               startPoint: .topLeading, endPoint: .bottomTrailing)
    static let posterPlaceholder = LinearGradient(colors: [Color(hex: 0x232941), Color(hex: 0x161A28)],
                                                  startPoint: .topLeading, endPoint: .bottomTrailing)
}

struct CardBackground: ViewModifier {
    var radius: CGFloat = 14
    var fill: Color = Theme.surface
    func body(content: Content) -> some View {
        content
            .background(fill, in: RoundedRectangle(cornerRadius: radius, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: radius, style: .continuous).stroke(Theme.stroke, lineWidth: 1))
    }
}

extension View {
    func cardStyle(radius: CGFloat = 14, fill: Color = Theme.surface) -> some View {
        modifier(CardBackground(radius: radius, fill: fill))
    }
}
