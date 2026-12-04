import SwiftUI

enum WidgetTheme {
  static let primary = Color(red: 15 / 255, green: 118 / 255, blue: 110 / 255)
  static let primarySoft = Color(red: 204 / 255, green: 251 / 255, blue: 241 / 255)
  static let success = Color(red: 21 / 255, green: 128 / 255, blue: 61 / 255)
}

struct WidgetSurfaceModifier: ViewModifier {
  func body(content: Content) -> some View {
    if #available(iOSApplicationExtension 17.0, *) {
      content.containerBackground(for: .widget) {
        Color(.systemBackground)
      }
    } else {
      content
        .padding(12)
        .background(Color(.systemBackground))
    }
  }
}

extension View {
  func gstudyWidgetBackground() -> some View {
    modifier(WidgetSurfaceModifier())
  }
}

