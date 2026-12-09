import Foundation
import SwiftUI
#if canImport(ActivityKit)
import ActivityKit
#endif

public enum StudyWidgetConstants {
  public static let appGroupId = "group.com.danik.gstudy.en"
  public static let snapshotFileName = "study-widget-snapshot.json"
  public static let privacyFileName = "study-widget-privacy.json"
  public static let maxSnapshotBytes = 512 * 1024
  public static let accessoryLeaseSeconds: TimeInterval = 15 * 60
}

public struct ReviewTimelineEntry: Codable, Hashable {
  public let effectiveAt: String
  public let dueCount: Int
  public let availableToStudyCount: Int
  public let reviewedTodayCount: Int
  public let dailyReviewGoal: Int
  public let hasAnyEligibleCard: Bool
  public let nextDueAt: String?
}

public struct ReadingWidgetSnapshot: Codable, Hashable {
  public let materialId: String
  public let contentVersion: Int
  public let segmentId: String
  public let title: String
  public let segmentIndex: Int
  public let totalSegments: Int
  public let textPreview: String?
}

public struct VocabularyWidgetCandidate: Codable, Hashable {
  public let vocabularyId: String
  public let senseId: String
  public let term: String
  public let phonetic: String?
  public let partOfSpeech: String?
  public let meaning: String
  public let example: String?
}

public struct VocabularyTimelineEntry: Codable, Hashable {
  public let effectiveAt: String
  public let candidate: VocabularyWidgetCandidate?
}

public struct StudyWidgetSnapshot: Codable {
  public let schemaVersion: Int
  public let generationId: String
  public let revision: Int
  public let privacyEpoch: Int
  public let generatedAt: String
  public let validUntil: String
  public let profileId: String
  public let timeZone: String
  public let uiLocale: String
  public let lockContentAllowed: Bool
  public let reviewTimeline: [ReviewTimelineEntry]
  public let reading: ReadingWidgetSnapshot?
  public let vocabularyTimeline: [VocabularyTimelineEntry]
}

public struct StudyWidgetPrivacyRecord: Codable {
  public var liveActivityEnabled: Bool
  public var lockContentPersisted: Bool
  public var privacyEpoch: Int
  public var accessoryLeaseStartUptime: TimeInterval?
  public var accessoryLeaseExpiresAtEpoch: TimeInterval?
}

#if canImport(ActivityKit)
@available(iOS 16.2, *)
public struct StudyLiveActivityAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    public var playing: Bool
    public var paused: Bool
    public var interrupted: Bool
    public var rangeLabel: String
    public var speedLabel: String
    public var title: String
    public var sentencePreview: String?
    public var translationPreview: String?
    public var contentVisible: Bool
    public var deepLinkURL: String

    public init(
      playing: Bool,
      paused: Bool,
      interrupted: Bool,
      rangeLabel: String,
      speedLabel: String,
      title: String,
      sentencePreview: String?,
      translationPreview: String?,
      contentVisible: Bool,
      deepLinkURL: String
    ) {
      self.playing = playing
      self.paused = paused
      self.interrupted = interrupted
      self.rangeLabel = rangeLabel
      self.speedLabel = speedLabel
      self.title = title
      self.sentencePreview = sentencePreview
      self.translationPreview = translationPreview
      self.contentVisible = contentVisible
      self.deepLinkURL = deepLinkURL
    }
  }

  public var sessionId: String
  public var materialId: String
  public var contentVersion: Int
  public var profileId: String

  public init(sessionId: String, materialId: String, contentVersion: Int, profileId: String) {
    self.sessionId = sessionId
    self.materialId = materialId
    self.contentVersion = contentVersion
    self.profileId = profileId
  }
}
#endif

public enum StudyWidgetSnapshotStore {
  private static let isoFormatter: ISO8601DateFormatter = {
    let formatter = ISO8601DateFormatter()
    formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return formatter
  }()

  private static let fallbackISOFormatter: ISO8601DateFormatter = {
    let formatter = ISO8601DateFormatter()
    formatter.formatOptions = [.withInternetDateTime]
    return formatter
  }()

  public static func parseISO(_ value: String) -> Date? {
    isoFormatter.date(from: value) ?? fallbackISOFormatter.date(from: value)
  }

  public static func appGroupContainerURL() -> URL? {
    FileManager.default.containerURL(
      forSecurityApplicationGroupIdentifier: StudyWidgetConstants.appGroupId
    )
  }

  public static func privateSupportDirectoryURL() -> URL? {
    FileManager.default.urls(
      for: .applicationSupportDirectory,
      in: .userDomainMask
    ).first
  }

  public static func sharedSnapshotURL() -> URL? {
    appGroupContainerURL()?.appendingPathComponent(StudyWidgetConstants.snapshotFileName)
  }

  public static func sharedPrivacyURL() -> URL? {
    appGroupContainerURL()?.appendingPathComponent(StudyWidgetConstants.privacyFileName)
  }

  public static func readSnapshot(at now: Date = Date()) -> StudyWidgetSnapshot? {
    let candidates = [
      sharedSnapshotURL(),
      privateSupportDirectoryURL()?.appendingPathComponent(StudyWidgetConstants.snapshotFileName),
    ].compactMap { $0 }

    for url in candidates {
      guard let data = try? Data(contentsOf: url),
            data.count > 0,
            data.count <= StudyWidgetConstants.maxSnapshotBytes,
            let decoded = try? JSONDecoder().decode(StudyWidgetSnapshot.self, from: data),
            decoded.schemaVersion == 1,
            !decoded.reviewTimeline.isEmpty,
            let expiry = parseISO(decoded.validUntil),
            now <= expiry else {
        continue
      }
      return decoded
    }
    return nil
  }

  public static func readPrivacyRecord() -> StudyWidgetPrivacyRecord? {
    let candidates = [
      sharedPrivacyURL(),
      privateSupportDirectoryURL()?.appendingPathComponent(StudyWidgetConstants.privacyFileName),
    ].compactMap { $0 }
    for url in candidates {
      if let data = try? Data(contentsOf: url),
         let record = try? JSONDecoder().decode(StudyWidgetPrivacyRecord.self, from: data) {
        return record
      }
    }
    return nil
  }

  public static func isAccessoryPreviewAllowed(
    snapshot: StudyWidgetSnapshot,
    at now: Date = Date()
  ) -> Bool {
    guard snapshot.lockContentAllowed,
          let record = readPrivacyRecord(),
          record.lockContentPersisted,
          record.privacyEpoch == snapshot.privacyEpoch,
          let startUptime = record.accessoryLeaseStartUptime,
          let expiresEpoch = record.accessoryLeaseExpiresAtEpoch else {
      return false
    }
    let uptimeNow = ProcessInfo.processInfo.systemUptime
    let elapsedMonotonic = uptimeNow - startUptime
    guard elapsedMonotonic >= 0,
          elapsedMonotonic <= StudyWidgetConstants.accessoryLeaseSeconds,
          now.timeIntervalSince1970 <= expiresEpoch else {
      return false
    }
    return true
  }

  public static func activeReviewEntry(
    in snapshot: StudyWidgetSnapshot,
    at date: Date
  ) -> ReviewTimelineEntry? {
    var selected: ReviewTimelineEntry?
    for entry in snapshot.reviewTimeline {
      guard let effective = parseISO(entry.effectiveAt) else { continue }
      if effective <= date {
        selected = entry
      } else {
        break
      }
    }
    return selected ?? snapshot.reviewTimeline.first
  }

  public static func activeVocabularyEntry(
    in snapshot: StudyWidgetSnapshot,
    at date: Date
  ) -> VocabularyTimelineEntry? {
    var selected: VocabularyTimelineEntry?
    for entry in snapshot.vocabularyTimeline {
      guard let effective = parseISO(entry.effectiveAt) else { continue }
      if effective <= date {
        selected = entry
      } else {
        break
      }
    }
    return selected ?? snapshot.vocabularyTimeline.first
  }

  public static func readerURL(materialId: String, contentVersion: Int, profileId: String) -> URL {
    var components = URLComponents()
    components.scheme = "gstudy"
    components.host = "reader"
    components.queryItems = [
      URLQueryItem(name: "materialId", value: materialId),
      URLQueryItem(name: "contentVersion", value: String(contentVersion)),
      URLQueryItem(name: "profileId", value: profileId),
    ]
    return components.url ?? URL(string: "gstudy://library")!
  }

  public static func vocabularyURL(vocabularyId: String?, profileId: String) -> URL {
    var components = URLComponents()
    components.scheme = "gstudy"
    components.host = "vocabulary"
    if let vocabularyId = vocabularyId {
      components.queryItems = [
        URLQueryItem(name: "vocabularyId", value: vocabularyId),
        URLQueryItem(name: "profileId", value: profileId),
      ]
    }
    return components.url ?? URL(string: "gstudy://vocabulary")!
  }
}


#if canImport(ActivityKit)
/// Aggregate session progress only. No vocabulary, translation, or learner content on the lock screen.
@available(iOS 16.2, *)
public struct ReviewActivityAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    public var reviewed: Int
    public var total: Int
    public var vietnamese: Bool
  }
  public var sessionId: String
}
#endif
