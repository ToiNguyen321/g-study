import SwiftUI
import WidgetKit
#if canImport(ActivityKit)
import ActivityKit
#endif

#if canImport(ActivityKit)
@available(iOSApplicationExtension 16.2, *)
struct StudyLiveActivityWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: StudyLiveActivityAttributes.self) { context in
      let url = URL(string: context.state.deepLinkURL)
      VStack(alignment: .leading, spacing: 6) {
        HStack {
          Label(
            context.state.contentVisible ? context.state.title : "GStudy English",
            systemImage: "headphones"
          )
          .font(.subheadline.weight(.semibold))
          .lineLimit(1)
          Spacer()
          Text(context.state.rangeLabel)
            .font(.caption.weight(.semibold))
            .foregroundColor(WidgetTheme.primary)
        }
        if context.state.contentVisible, let sentence = context.state.sentencePreview {
          Text(sentence)
            .font(.footnote)
            .lineLimit(2)
          if let translation = context.state.translationPreview {
            Text(translation)
              .font(.caption)
              .foregroundColor(.secondary)
              .lineLimit(2)
          }
        }
        HStack {
          Text(statusLabel(context.state))
            .font(.caption)
            .foregroundColor(.secondary)
          Spacer()
          Text(context.state.speedLabel)
            .font(.caption.weight(.medium))
            .foregroundColor(.secondary)
        }
      }
      .padding(14)
      .widgetURL(url)
    } dynamicIsland: { context in
      let url = URL(string: context.state.deepLinkURL)
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Label("GStudy English", systemImage: "headphones")
            .font(.caption.weight(.semibold))
            .foregroundColor(WidgetTheme.primary)
        }
        DynamicIslandExpandedRegion(.trailing) {
          Text(context.state.rangeLabel)
            .font(.caption.weight(.semibold))
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(alignment: .leading, spacing: 4) {
            if context.state.contentVisible, let sentence = context.state.sentencePreview {
              Text(sentence)
                .font(.caption)
                .lineLimit(2)
            }
            HStack {
              Text(statusLabel(context.state))
                .font(.caption2)
                .foregroundColor(.secondary)
              Spacer()
              Text(context.state.speedLabel)
                .font(.caption2)
                .foregroundColor(.secondary)
            }
          }
        }
      } compactLeading: {
        Image(systemName: "headphones")
          .foregroundColor(WidgetTheme.primary)
      } compactTrailing: {
        Text(context.state.rangeLabel)
          .font(.caption2)
      } minimal: {
        Image(systemName: "headphones")
      }
      .widgetURL(url)
    }
  }

  private func statusLabel(_ state: StudyLiveActivityAttributes.ContentState) -> String {
    if state.interrupted { return "Gián đoạn" }
    if state.paused { return "Đã tạm dừng" }
    if state.playing { return "Đang phát" }
    return "Sẵn sàng"
  }
}
#endif


#if canImport(ActivityKit)
@available(iOSApplicationExtension 16.2, *)
struct ReviewLiveActivityWidget: Widget {
  private let reviewURL = URL(string: "gstudy://review")!

  var body: some WidgetConfiguration {
    ActivityConfiguration(for: ReviewActivityAttributes.self) { context in
      HStack(spacing: 16) {
        Image(systemName: "rectangle.stack.fill")
          .font(.largeTitle)
          .foregroundColor(WidgetTheme.primary)
          .accessibilityHidden(true)
        VStack(alignment: .leading, spacing: 8) {
          Text(context.state.vietnamese ? "Ôn từ cùng GStudy English" : "Review with GStudy English")
            .font(.headline)
          if !context.isStale {
            Text(context.state.vietnamese
              ? "Đã ôn \(context.state.reviewed)/\(context.state.total) thẻ"
              : "\(context.state.reviewed)/\(context.state.total) cards reviewed")
              .font(.subheadline)
              .foregroundColor(.secondary)
            ProgressView(value: Double(context.state.reviewed), total: Double(max(1, context.state.total)))
              .tint(WidgetTheme.primary)
          }
          Link(destination: reviewURL) {
            Label(context.state.vietnamese ? "Tiếp tục ôn" : "Continue review", systemImage: "arrow.right")
              .font(.subheadline.weight(.semibold))
              .padding(.horizontal, 16)
              .padding(.vertical, 8)
              .background(WidgetTheme.primary, in: Capsule())
              .foregroundColor(.white)
          }
        }
        Spacer(minLength: 0)
      }
      .padding(16)
      .activityBackgroundTint(Color(.systemBackground))
      .widgetURL(reviewURL)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Label("GStudy English", systemImage: "rectangle.stack.fill").foregroundColor(WidgetTheme.primary)
        }
        DynamicIslandExpandedRegion(.trailing) {
          if !context.isStale { Text("\(context.state.reviewed)/\(context.state.total)") }
        }
        DynamicIslandExpandedRegion(.bottom) {
          Link(context.state.vietnamese ? "Tiếp tục ôn →" : "Continue review →", destination: reviewURL)
            .foregroundColor(WidgetTheme.primary)
        }
      } compactLeading: {
        Image(systemName: "rectangle.stack.fill").foregroundColor(WidgetTheme.primary)
      } compactTrailing: {
        Text(context.isStale ? "—" : "\(context.state.reviewed)/\(context.state.total)")
      } minimal: {
        Image(systemName: "rectangle.stack.fill")
      }
      .widgetURL(reviewURL)
    }
  }
}
#endif
