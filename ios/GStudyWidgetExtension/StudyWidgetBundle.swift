import SwiftUI
import WidgetKit

@main
struct StudyWidgetBundle: WidgetBundle {
  var body: some Widget {
    ReviewWidget()
    ContinueReadingWidget()
    VocabularyWidget()
    #if canImport(ActivityKit)
    if #available(iOSApplicationExtension 16.2, *) {
      StudyLiveActivityWidget()
      ReviewLiveActivityWidget()
    }
    #endif
  }
}

