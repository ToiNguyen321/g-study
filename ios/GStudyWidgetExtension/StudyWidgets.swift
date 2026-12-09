import SwiftUI
import WidgetKit

// MARK: - Review Widget

struct ReviewWidgetEntry: TimelineEntry {
  let date: Date
  let entry: ReviewTimelineEntry?
  let isStale: Bool
}

struct ReviewTimelineProvider: TimelineProvider {
  func placeholder(in context: Context) -> ReviewWidgetEntry {
    ReviewWidgetEntry(
      date: Date(),
      entry: ReviewTimelineEntry(
        effectiveAt: ISO8601DateFormatter().string(from: Date()),
        dueCount: 12,
        availableToStudyCount: 10,
        reviewedTodayCount: 8,
        dailyReviewGoal: 20,
        hasAnyEligibleCard: true,
        nextDueAt: nil
      ),
      isStale: false
    )
  }

  func getSnapshot(in context: Context, completion: @escaping (ReviewWidgetEntry) -> Void) {
    if context.isPreview {
      completion(placeholder(in: context))
      return
    }
    let now = Date()
    if let snapshot = StudyWidgetSnapshotStore.readSnapshot(at: now),
       let entry = StudyWidgetSnapshotStore.activeReviewEntry(in: snapshot, at: now) {
      completion(ReviewWidgetEntry(date: now, entry: entry, isStale: false))
    } else {
      completion(ReviewWidgetEntry(date: now, entry: nil, isStale: true))
    }
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<ReviewWidgetEntry>) -> Void) {
    let now = Date()
    guard let snapshot = StudyWidgetSnapshotStore.readSnapshot(at: now),
          let expiry = StudyWidgetSnapshotStore.parseISO(snapshot.validUntil) else {
      let stale = ReviewWidgetEntry(date: now, entry: nil, isStale: true)
      completion(Timeline(entries: [stale], policy: .after(now.addingTimeInterval(15 * 60))))
      return
    }

    var entries: [ReviewWidgetEntry] = []
    for item in snapshot.reviewTimeline {
      guard let effective = StudyWidgetSnapshotStore.parseISO(item.effectiveAt) else { continue }
      if effective >= now || entries.isEmpty {
        entries.append(ReviewWidgetEntry(date: max(now, effective), entry: item, isStale: false))
      }
    }
    if entries.isEmpty, let active = StudyWidgetSnapshotStore.activeReviewEntry(in: snapshot, at: now) {
      entries.append(ReviewWidgetEntry(date: now, entry: active, isStale: false))
    }
    entries.append(ReviewWidgetEntry(date: expiry, entry: nil, isStale: true))
    completion(Timeline(entries: entries, policy: .atEnd))
  }
}

struct ReviewWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let entry: ReviewWidgetEntry

  var body: some View {
    Group {
      if entry.isStale || entry.entry == nil {
        staleView
      } else if let data = entry.entry {
        contentView(data)
      }
    }
    .widgetURL(URL(string: (entry.entry?.hasAnyEligibleCard == false) ? "gstudy://vocabulary" : "gstudy://review"))
  }

  private var staleView: some View {
    VStack(alignment: .leading, spacing: 4) {
      Label("Ôn tập", systemImage: "rectangle.stack")
        .font(.caption.weight(.semibold))
        .foregroundColor(WidgetTheme.primary)
      Spacer(minLength: 0)
      Text("Mở GStudy English để cập nhật")
        .font(.footnote)
        .foregroundColor(.secondary)
    }
    .gstudyWidgetBackground()
  }

  @ViewBuilder
  private func contentView(_ data: ReviewTimelineEntry) -> some View {
    let progress = data.dailyReviewGoal > 0
      ? min(1.0, Double(data.reviewedTodayCount) / Double(data.dailyReviewGoal))
      : 0.0

    switch family {
    case .systemSmall:
      VStack(alignment: .leading, spacing: 4) {
        Label("Ôn tập", systemImage: "rectangle.stack.fill")
          .font(.caption.weight(.semibold))
          .foregroundColor(WidgetTheme.primary)
        Text("\(data.dueCount) thẻ đến hạn")
          .font(.headline)
          .lineLimit(1)
        Text("Đã ôn \(data.reviewedTodayCount)/\(data.dailyReviewGoal)")
          .font(.caption)
          .foregroundColor(.secondary)
        Spacer(minLength: 0)
        Text(statusCTA(data))
          .font(.caption.weight(.semibold))
          .foregroundColor(WidgetTheme.primary)
      }
      .gstudyWidgetBackground()

    case .systemMedium:
      VStack(alignment: .leading, spacing: 8) {
        HStack {
          Label("Ôn tập hôm nay", systemImage: "rectangle.stack.fill")
            .font(.subheadline.weight(.semibold))
            .foregroundColor(WidgetTheme.primary)
          Spacer()
          Text("GStudy English")
            .font(.caption2)
            .foregroundColor(.secondary)
        }
        HStack(spacing: 16) {
          metricBlock(value: "\(data.dueCount)", label: "Đến hạn")
          metricBlock(value: "\(data.reviewedTodayCount)", label: "Đã ôn")
          metricBlock(value: "\(data.dailyReviewGoal)", label: "Mục tiêu")
        }
        ProgressView(value: progress)
          .tint(WidgetTheme.primary)
        HStack {
          if data.availableToStudyCount != data.dueCount {
            Text("\(data.availableToStudyCount) thẻ có thể học")
              .font(.caption)
              .foregroundColor(.secondary)
          }
          Spacer()
          Text(statusCTA(data))
            .font(.caption.weight(.semibold))
            .foregroundColor(WidgetTheme.primary)
        }
      }
      .gstudyWidgetBackground()

    default:
      if #available(iOSApplicationExtension 16.0, *) {
        accessoryView(data, progress: progress)
      } else {
        staleView
      }
    }
  }

  @available(iOSApplicationExtension 16.0, *)
  @ViewBuilder
  private func accessoryView(_ data: ReviewTimelineEntry, progress: Double) -> some View {
    switch family {
    case .accessoryCircular:
      Gauge(value: progress) {
        Text("Ôn")
      } currentValueLabel: {
        Text("\(data.dueCount)")
      }
      .gaugeStyle(.accessoryCircular)
    case .accessoryInline:
      Text("\(data.dueCount) thẻ đến hạn")
    default:
      VStack(alignment: .leading, spacing: 2) {
        Text("\(data.dueCount) thẻ đến hạn")
          .font(.headline)
        Text("Đã ôn \(data.reviewedTodayCount)/\(data.dailyReviewGoal)")
          .font(.caption)
      }
    }
  }

  private func metricBlock(value: String, label: String) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(value)
        .font(.title3.weight(.bold))
      Text(label)
        .font(.caption2)
        .foregroundColor(.secondary)
    }
  }

  private func statusCTA(_ data: ReviewTimelineEntry) -> String {
    if !data.hasAnyEligibleCard { return "Mở Từ vựng" }
    if data.dueCount == 0 { return "Đã ôn hết" }
    if data.availableToStudyCount == 0 { return "Đạt giới hạn hôm nay" }
    return "Ôn ngay"
  }
}

struct ReviewWidget: Widget {
  let kind = "ReviewWidget"

  var body: some WidgetConfiguration {
    let config = StaticConfiguration(kind: kind, provider: ReviewTimelineProvider()) { entry in
      ReviewWidgetView(entry: entry)
    }
    .configurationDisplayName("Ôn tập hôm nay")
    .description("Xem số thẻ đến hạn và tiến độ ôn tập.")

    if #available(iOSApplicationExtension 16.0, *) {
      return config.supportedFamilies([
        .systemSmall,
        .systemMedium,
        .accessoryCircular,
        .accessoryInline,
        .accessoryRectangular,
      ])
    } else {
      return config.supportedFamilies([.systemSmall, .systemMedium])
    }
  }
}

// MARK: - Continue Reading Widget

struct ReadingWidgetEntry: TimelineEntry {
  let date: Date
  let snapshot: ReadingWidgetSnapshot?
  let profileId: String?
  let lockContentAllowed: Bool
  let isStale: Bool
}

struct ContinueReadingProvider: TimelineProvider {
  func placeholder(in context: Context) -> ReadingWidgetEntry {
    ReadingWidgetEntry(
      date: Date(),
      snapshot: ReadingWidgetSnapshot(
        materialId: "00000000-0000-4000-8000-000000000001",
        contentVersion: 1,
        segmentId: "00000000-0000-4000-8000-000000000002",
        title: "Building Better Habits",
        segmentIndex: 3,
        totalSegments: 12,
        textPreview: "A person's character is reflected daily."
      ),
      profileId: nil,
      lockContentAllowed: false,
      isStale: false
    )
  }

  func getSnapshot(in context: Context, completion: @escaping (ReadingWidgetEntry) -> Void) {
    if context.isPreview {
      completion(placeholder(in: context))
      return
    }
    let now = Date()
    guard let snap = StudyWidgetSnapshotStore.readSnapshot(at: now) else {
      completion(ReadingWidgetEntry(date: now, snapshot: nil, profileId: nil, lockContentAllowed: false, isStale: true))
      return
    }
    let allowed = StudyWidgetSnapshotStore.isAccessoryPreviewAllowed(snapshot: snap, at: now)
    completion(ReadingWidgetEntry(date: now, snapshot: snap.reading, profileId: snap.profileId, lockContentAllowed: allowed, isStale: false))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<ReadingWidgetEntry>) -> Void) {
    let now = Date()
    guard let snap = StudyWidgetSnapshotStore.readSnapshot(at: now),
          let expiry = StudyWidgetSnapshotStore.parseISO(snap.validUntil) else {
      completion(Timeline(entries: [ReadingWidgetEntry(date: now, snapshot: nil, profileId: nil, lockContentAllowed: false, isStale: true)], policy: .after(now.addingTimeInterval(15 * 60))))
      return
    }

    let allowed = StudyWidgetSnapshotStore.isAccessoryPreviewAllowed(snapshot: snap, at: now)
    var entries: [ReadingWidgetEntry] = [
      ReadingWidgetEntry(date: now, snapshot: snap.reading, profileId: snap.profileId, lockContentAllowed: allowed, isStale: false)
    ]
    if allowed,
       let record = StudyWidgetSnapshotStore.readPrivacyRecord(),
       let leaseExpiryEpoch = record.accessoryLeaseExpiresAtEpoch {
      let leaseExpiry = Date(timeIntervalSince1970: leaseExpiryEpoch)
      if leaseExpiry > now && leaseExpiry < expiry {
        entries.append(ReadingWidgetEntry(date: leaseExpiry, snapshot: snap.reading, profileId: snap.profileId, lockContentAllowed: false, isStale: false))
      }
    }
    entries.append(ReadingWidgetEntry(date: expiry, snapshot: nil, profileId: nil, lockContentAllowed: false, isStale: true))
    completion(Timeline(entries: entries, policy: .atEnd))
  }
}

struct ContinueReadingWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let entry: ReadingWidgetEntry

  var body: some View {
    let targetURL: URL = {
      if let reading = entry.snapshot, let profileId = entry.profileId {
        return StudyWidgetSnapshotStore.readerURL(
          materialId: reading.materialId,
          contentVersion: reading.contentVersion,
          profileId: profileId
        )
      }
      return URL(string: "gstudy://library")!
    }()

    Group {
      if entry.isStale {
        staleView
      } else if let reading = entry.snapshot {
        contentView(reading)
      } else {
        emptyView
      }
    }
    .widgetURL(targetURL)
  }

  private var staleView: some View {
    VStack(alignment: .leading, spacing: 4) {
      Label("Tiếp tục đọc", systemImage: "book.fill")
        .font(.caption.weight(.semibold))
        .foregroundColor(WidgetTheme.primary)
      Spacer(minLength: 0)
      Text("Mở GStudy English để cập nhật")
        .font(.footnote)
        .foregroundColor(.secondary)
    }
    .gstudyWidgetBackground()
  }

  private var emptyView: some View {
    VStack(alignment: .leading, spacing: 4) {
      Label("Tiếp tục đọc", systemImage: "book.fill")
        .font(.caption.weight(.semibold))
        .foregroundColor(WidgetTheme.primary)
      Spacer(minLength: 0)
      Text("Chưa có bài đọc")
        .font(.footnote)
        .foregroundColor(.secondary)
      Text("Mở Thư viện")
        .font(.caption.weight(.semibold))
        .foregroundColor(WidgetTheme.primary)
    }
    .gstudyWidgetBackground()
  }

  @ViewBuilder
  private func contentView(_ reading: ReadingWidgetSnapshot) -> some View {
    let progress = reading.totalSegments > 0
      ? Double(reading.segmentIndex + 1) / Double(reading.totalSegments)
      : 0.0
    let positionLabel = "Câu \(reading.segmentIndex + 1)/\(max(1, reading.totalSegments))"

    switch family {
    case .systemSmall, .systemMedium:
      VStack(alignment: .leading, spacing: 6) {
        Label("Tiếp tục đọc", systemImage: "book.fill")
          .font(.caption.weight(.semibold))
          .foregroundColor(WidgetTheme.primary)
        Text(reading.title)
          .font(.subheadline.weight(.semibold))
          .lineLimit(family == .systemSmall ? 2 : 1)
        Text(positionLabel)
          .font(.caption)
          .foregroundColor(.secondary)
        if family == .systemMedium, let preview = reading.textPreview, !preview.isEmpty {
          Text(preview)
            .font(.caption)
            .foregroundColor(.secondary)
            .lineLimit(2)
        }
        ProgressView(value: progress)
          .tint(WidgetTheme.primary)
        Text("Đọc tiếp")
          .font(.caption.weight(.semibold))
          .foregroundColor(WidgetTheme.primary)
      }
      .gstudyWidgetBackground()

    default:
      if #available(iOSApplicationExtension 16.0, *) {
        VStack(alignment: .leading, spacing: 2) {
          Text(entry.lockContentAllowed ? reading.title : "Đọc tiếp")
            .font(.headline)
            .lineLimit(1)
          Text(positionLabel)
            .font(.caption)
        }
      } else {
        emptyView
      }
    }
  }
}

struct ContinueReadingWidget: Widget {
  let kind = "ContinueReadingWidget"

  var body: some WidgetConfiguration {
    let config = StaticConfiguration(kind: kind, provider: ContinueReadingProvider()) { entry in
      ContinueReadingWidgetView(entry: entry)
    }
    .configurationDisplayName("Tiếp tục đọc")
    .description("Quay lại đúng bài và câu đang đọc dở.")

    if #available(iOSApplicationExtension 16.0, *) {
      return config.supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    } else {
      return config.supportedFamilies([.systemSmall, .systemMedium])
    }
  }
}

// MARK: - Vocabulary Widget

struct VocabularyWidgetEntry: TimelineEntry {
  let date: Date
  let candidate: VocabularyWidgetCandidate?
  let profileId: String?
  let hasAnyEligibleCard: Bool
  let lockContentAllowed: Bool
  let isStale: Bool
}

struct VocabularyTimelineProvider: TimelineProvider {
  func placeholder(in context: Context) -> VocabularyWidgetEntry {
    VocabularyWidgetEntry(
      date: Date(),
      candidate: VocabularyWidgetCandidate(
        vocabularyId: "00000000-0000-4000-8000-000000000003",
        senseId: "00000000-0000-4000-8000-000000000004",
        term: "resilient",
        phonetic: "/rɪˈzɪliənt/",
        partOfSpeech: "adjective",
        meaning: "kiên cường, dễ phục hồi",
        example: "She remained resilient."
      ),
      profileId: nil,
      hasAnyEligibleCard: true,
      lockContentAllowed: false,
      isStale: false
    )
  }

  func getSnapshot(in context: Context, completion: @escaping (VocabularyWidgetEntry) -> Void) {
    if context.isPreview {
      completion(placeholder(in: context))
      return
    }
    let now = Date()
    guard let snap = StudyWidgetSnapshotStore.readSnapshot(at: now) else {
      completion(VocabularyWidgetEntry(date: now, candidate: nil, profileId: nil, hasAnyEligibleCard: false, lockContentAllowed: false, isStale: true))
      return
    }
    let allowed = StudyWidgetSnapshotStore.isAccessoryPreviewAllowed(snapshot: snap, at: now)
    let activeVocab = StudyWidgetSnapshotStore.activeVocabularyEntry(in: snap, at: now)
    let activeReview = StudyWidgetSnapshotStore.activeReviewEntry(in: snap, at: now)
    completion(VocabularyWidgetEntry(
      date: now,
      candidate: activeVocab?.candidate,
      profileId: snap.profileId,
      hasAnyEligibleCard: activeReview?.hasAnyEligibleCard ?? false,
      lockContentAllowed: allowed,
      isStale: false
    ))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<VocabularyWidgetEntry>) -> Void) {
    let now = Date()
    guard let snap = StudyWidgetSnapshotStore.readSnapshot(at: now),
          let expiry = StudyWidgetSnapshotStore.parseISO(snap.validUntil) else {
      completion(Timeline(entries: [VocabularyWidgetEntry(date: now, candidate: nil, profileId: nil, hasAnyEligibleCard: false, lockContentAllowed: false, isStale: true)], policy: .after(now.addingTimeInterval(15 * 60))))
      return
    }
    let allowed = StudyWidgetSnapshotStore.isAccessoryPreviewAllowed(snapshot: snap, at: now)
    let leaseExpiry = StudyWidgetSnapshotStore.readPrivacyRecord()?.accessoryLeaseExpiresAtEpoch.map {
      Date(timeIntervalSince1970: $0)
    }
    let hasEligible = StudyWidgetSnapshotStore.activeReviewEntry(in: snap, at: now)?.hasAnyEligibleCard ?? false

    var entries: [VocabularyWidgetEntry] = []
    for item in snap.vocabularyTimeline {
      guard let effective = StudyWidgetSnapshotStore.parseISO(item.effectiveAt) else { continue }
      let date = max(now, effective)
      let allowedAtDate = allowed && (leaseExpiry.map { date < $0 } ?? false)
      entries.append(VocabularyWidgetEntry(
        date: date,
        candidate: item.candidate,
        profileId: snap.profileId,
        hasAnyEligibleCard: hasEligible,
        lockContentAllowed: allowedAtDate,
        isStale: false
      ))
    }
    if allowed, let leaseExpiry = leaseExpiry, leaseExpiry > now, leaseExpiry < expiry {
      let currentCandidate = StudyWidgetSnapshotStore.activeVocabularyEntry(in: snap, at: leaseExpiry)?.candidate
      entries.append(VocabularyWidgetEntry(
        date: leaseExpiry,
        candidate: currentCandidate,
        profileId: snap.profileId,
        hasAnyEligibleCard: hasEligible,
        lockContentAllowed: false,
        isStale: false
      ))
    }
    entries.sort { $0.date < $1.date }
    entries.append(VocabularyWidgetEntry(
      date: expiry,
      candidate: nil,
      profileId: nil,
      hasAnyEligibleCard: false,
      lockContentAllowed: false,
      isStale: true
    ))
    completion(Timeline(entries: entries, policy: .atEnd))
  }
}

struct VocabularyWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let entry: VocabularyWidgetEntry

  var body: some View {
    let url: URL = {
      if let candidate = entry.candidate, let profileId = entry.profileId {
        return StudyWidgetSnapshotStore.vocabularyURL(
          vocabularyId: candidate.vocabularyId,
          profileId: profileId
        )
      }
      return URL(string: "gstudy://vocabulary")!
    }()

    Group {
      if entry.isStale {
        staleView
      } else if let candidate = entry.candidate {
        contentView(candidate)
      } else {
        emptyView
      }
    }
    .widgetURL(url)
  }

  private var staleView: some View {
    VStack(alignment: .leading, spacing: 4) {
      Label("Từ cần ôn", systemImage: "text.book.closed.fill")
        .font(.caption.weight(.semibold))
        .foregroundColor(WidgetTheme.primary)
      Spacer(minLength: 0)
      Text("Mở GStudy English để cập nhật")
        .font(.footnote)
        .foregroundColor(.secondary)
    }
    .gstudyWidgetBackground()
  }

  private var emptyView: some View {
    VStack(alignment: .leading, spacing: 4) {
      Label("Từ cần ôn", systemImage: "text.book.closed.fill")
        .font(.caption.weight(.semibold))
        .foregroundColor(WidgetTheme.primary)
      Spacer(minLength: 0)
      Text(entry.hasAnyEligibleCard ? "Đã ôn hết thẻ đến hạn" : "Chưa có từ cần ôn")
        .font(.footnote)
        .foregroundColor(.secondary)
      Text("Xem Từ vựng")
        .font(.caption.weight(.semibold))
        .foregroundColor(WidgetTheme.primary)
    }
    .gstudyWidgetBackground()
  }

  @ViewBuilder
  private func contentView(_ candidate: VocabularyWidgetCandidate) -> some View {
    switch family {
    case .systemSmall, .systemMedium:
      VStack(alignment: .leading, spacing: 4) {
        Label("Từ cần ôn", systemImage: "text.book.closed.fill")
          .font(.caption.weight(.semibold))
          .foregroundColor(WidgetTheme.primary)
        HStack(spacing: 6) {
          Text(candidate.term)
            .font(.headline)
            .lineLimit(1)
          if family == .systemMedium {
            if let phonetic = candidate.phonetic, !phonetic.isEmpty {
              Text(phonetic)
                .font(.caption)
                .foregroundColor(.secondary)
                .lineLimit(1)
            }
            if let pos = candidate.partOfSpeech, !pos.isEmpty {
              Text("· \(pos)")
                .font(.caption)
                .foregroundColor(.secondary)
                .lineLimit(1)
            }
          }
        }
        Text(candidate.meaning)
          .font(.subheadline)
          .foregroundColor(.secondary)
          .lineLimit(2)
        if family == .systemMedium, let example = candidate.example, !example.isEmpty {
          Text(example)
            .font(.caption)
            .foregroundColor(.secondary)
            .lineLimit(1)
        }
        Spacer(minLength: 0)
        Text("Xem từ")
          .font(.caption.weight(.semibold))
          .foregroundColor(WidgetTheme.primary)
      }
      .gstudyWidgetBackground()

    default:
      if #available(iOSApplicationExtension 16.0, *) {
        VStack(alignment: .leading, spacing: 2) {
          Text(entry.lockContentAllowed ? candidate.term : "Ôn từ")
            .font(.headline)
            .lineLimit(1)
          if entry.lockContentAllowed {
            Text(candidate.meaning)
              .font(.caption)
              .lineLimit(1)
          } else {
            Text("Mở để ôn từ")
              .font(.caption)
          }
        }
      } else {
        emptyView
      }
    }
  }
}

struct VocabularyWidget: Widget {
  let kind = "VocabularyWidget"

  var body: some WidgetConfiguration {
    let config = StaticConfiguration(kind: kind, provider: VocabularyTimelineProvider()) { entry in
      VocabularyWidgetView(entry: entry)
    }
    .configurationDisplayName("Từ cần ôn")
    .description("Xem nhanh từ vựng đến hạn cần ôn.")

    if #available(iOSApplicationExtension 16.0, *) {
      return config.supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    } else {
      return config.supportedFamilies([.systemSmall, .systemMedium])
    }
  }
}
