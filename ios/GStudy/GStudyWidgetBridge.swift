import Foundation
import UIKit
#if canImport(WidgetKit)
import WidgetKit
#endif
#if canImport(ActivityKit)
import ActivityKit
#endif

private struct QueueMetadataPayload: Decodable {
  struct Item: Decodable {
    let sentencePreview: String
    let translationPreview: String?
  }

  let materialId: String
  let contentVersion: Int
  let profileId: String
  let title: String
  let items: [Item]
}

@objc(GStudyWidgetBridge)
public final class GStudyWidgetBridge: NSObject {
  @objc public static let shared = GStudyWidgetBridge()

  private let lock = NSLock()
  private let defaults = UserDefaults.standard
  private let liveActivityKey = "gstudy.widget.liveActivityEnabled"
  private let lockContentKey = "gstudy.widget.lockContentPersisted"
  private let privacyEpochKey = "gstudy.widget.privacyEpoch"

  // Cold launch never inherits runtime foreground display grants from prior process launches.
  private var runtimeGrantActive = false
  private var needsReconfirm = false
  private var pendingError = false
  private var accessoryLeaseStartUptime: TimeInterval?
  private var accessoryLeaseExpiresAtEpoch: TimeInterval?
  private var queueMetadata: QueueMetadataPayload?
  private var activeSessionId: String?
  private var dismissedSessionIds = Set<String>()

  private override init() {
    super.init()
    if defaults.object(forKey: liveActivityKey) == nil {
      defaults.set(true, forKey: liveActivityKey)
    }
    if defaults.object(forKey: lockContentKey) == nil {
      defaults.set(false, forKey: lockContentKey)
    }
    let persistedLock = defaults.bool(forKey: lockContentKey)
    needsReconfirm = persistedLock
    syncPrivacyFenceToStorage()
    cleanupOrphanActivities()
  }

  private func liveActivitySupported() -> Bool {
    if #available(iOS 16.2, *) {
      return true
    }
    return false
  }

  private func liveActivityAuthorized() -> Bool {
    #if canImport(ActivityKit)
    if #available(iOS 16.2, *) {
      return ActivityAuthorizationInfo().areActivitiesEnabled
    }
    #endif
    return false
  }

  @objc public func isLockContentAllowed() -> Bool {
    lock.lock()
    defer { lock.unlock() }
    return defaults.bool(forKey: lockContentKey) && runtimeGrantActive
  }

  @objc public func readPrivacyJSON() -> String {
    lock.lock()
    defer { lock.unlock() }
    return encodePrivacyLocked()
  }

  @objc public func setLiveActivity(_ enabled: Bool) -> String {
    lock.lock()
    defaults.set(enabled, forKey: liveActivityKey)
    pendingError = false
    lock.unlock()

    if !enabled {
      endAllActivities()
    }
    return readPrivacyJSON()
  }

  @objc public func setLockContent(_ enabled: Bool, reconfirmOnly: Bool) -> String {
    lock.lock()
    if !enabled {
      defaults.set(false, forKey: lockContentKey)
      runtimeGrantActive = false
      needsReconfirm = false
      accessoryLeaseStartUptime = nil
      accessoryLeaseExpiresAtEpoch = nil
      defaults.set(defaults.integer(forKey: privacyEpochKey) + 1, forKey: privacyEpochKey)
      let wroteFence = syncPrivacyFenceToStorageLocked()
      pendingError = !wroteFence
      sanitizePublishedSnapshotLocked()
      lock.unlock()
      sanitizeActiveActivityContent()
      reloadAllWidgets()
      return readPrivacyJSON()
    }

    if !reconfirmOnly {
      defaults.set(true, forKey: lockContentKey)
    }
    let persisted = defaults.bool(forKey: lockContentKey)
    if persisted && UIApplication.shared.applicationState == .active {
      runtimeGrantActive = true
      needsReconfirm = false
      let nowUptime = ProcessInfo.processInfo.systemUptime
      let expires = Date().timeIntervalSince1970 + StudyWidgetConstants.accessoryLeaseSeconds
      accessoryLeaseStartUptime = nowUptime
      accessoryLeaseExpiresAtEpoch = expires
      defaults.set(defaults.integer(forKey: privacyEpochKey) + 1, forKey: privacyEpochKey)
      let wroteFence = syncPrivacyFenceToStorageLocked()
      pendingError = !wroteFence
    } else {
      runtimeGrantActive = false
      needsReconfirm = persisted
      pendingError = true
    }
    lock.unlock()
    reloadAllWidgets()
    return readPrivacyJSON()
  }

  // Deletion removes published personal snapshots, rather than only hiding lock-screen content.
  @objc public func clearUserData() -> Bool {
    _ = handleRestore("success")
    let urls = [StudyWidgetSnapshotStore.sharedSnapshotURL(),
      StudyWidgetSnapshotStore.privateSupportDirectoryURL()?.appendingPathComponent(StudyWidgetConstants.snapshotFileName)].compactMap { $0 }
    do {
      for url in urls where FileManager.default.fileExists(atPath: url.path) {
        try FileManager.default.removeItem(at: url)
      }
      defaults.set(true, forKey: liveActivityKey)
      reloadAllWidgets()
      return true
    } catch { return false }
  }

  @objc public func handleRestore(_ outcome: String) -> String {
    lock.lock()
    runtimeGrantActive = false
    accessoryLeaseStartUptime = nil
    accessoryLeaseExpiresAtEpoch = nil
    defaults.set(defaults.integer(forKey: privacyEpochKey) + 1, forKey: privacyEpochKey)
    if outcome == "success" {
      defaults.set(false, forKey: lockContentKey)
      needsReconfirm = false
    } else {
      needsReconfirm = defaults.bool(forKey: lockContentKey)
    }
    let wroteFence = syncPrivacyFenceToStorageLocked()
    pendingError = !wroteFence
    sanitizePublishedSnapshotLocked()
    lock.unlock()
    endAllActivities()
    reloadAllWidgets()
    return readPrivacyJSON()
  }

  @objc public func publishSnapshot(_ snapshotJson: String) -> String {
    guard let data = snapshotJson.data(using: .utf8),
          data.count <= StudyWidgetConstants.maxSnapshotBytes,
          let decoded = try? JSONDecoder().decode(StudyWidgetSnapshot.self, from: data) else {
      return encodeJSON(["published": false, "appGroupAvailable": StudyWidgetSnapshotStore.appGroupContainerURL() != nil])
    }

    lock.lock()
    let currentEpoch = defaults.integer(forKey: privacyEpochKey)
    let allowed = defaults.bool(forKey: lockContentKey) && runtimeGrantActive
    if decoded.privacyEpoch < currentEpoch || (decoded.lockContentAllowed && !allowed) {
      lock.unlock()
      return encodeJSON(["published": false, "appGroupAvailable": StudyWidgetSnapshotStore.appGroupContainerURL() != nil])
    }
    let finalData: Data
    if allowed != decoded.lockContentAllowed {
      let sanitized = StudyWidgetSnapshot(
        schemaVersion: decoded.schemaVersion,
        generationId: decoded.generationId,
        revision: decoded.revision,
        privacyEpoch: currentEpoch,
        generatedAt: decoded.generatedAt,
        validUntil: decoded.validUntil,
        profileId: decoded.profileId,
        timeZone: decoded.timeZone,
        uiLocale: decoded.uiLocale,
        lockContentAllowed: allowed,
        reviewTimeline: decoded.reviewTimeline,
        reading: decoded.reading,
        vocabularyTimeline: decoded.vocabularyTimeline
      )
      finalData = (try? JSONEncoder().encode(sanitized)) ?? data
    } else {
      finalData = data
    }

    var wrotePrivate = false
    if let privateURL = StudyWidgetSnapshotStore.privateSupportDirectoryURL()?.appendingPathComponent(StudyWidgetConstants.snapshotFileName) {
      try? FileManager.default.createDirectory(at: privateURL.deletingLastPathComponent(), withIntermediateDirectories: true)
      wrotePrivate = (try? finalData.write(to: privateURL, options: [.atomic])) != nil
    }
    var wroteShared = false
    let appGroupAvailable = StudyWidgetSnapshotStore.appGroupContainerURL() != nil
    if let sharedURL = StudyWidgetSnapshotStore.sharedSnapshotURL() {
      wroteShared = (try? finalData.write(to: sharedURL, options: [.atomic])) != nil
    }
    lock.unlock()

    reloadAllWidgets()
    return encodeJSON([
      "published": wroteShared || wrotePrivate,
      "appGroupAvailable": appGroupAvailable,
    ])
  }

  @objc public func updateQueueMetadata(_ metadataJson: String) {
    guard let data = metadataJson.data(using: .utf8),
          let decoded = try? JSONDecoder().decode(QueueMetadataPayload.self, from: data) else {
      return
    }
    lock.lock()
    queueMetadata = decoded
    lock.unlock()
  }

  @objc public func syncLiveActivity(
    _ sessionId: String,
    itemIndex: Int,
    rangeLabel: String,
    speed: Double,
    playing: Bool,
    paused: Bool,
    interrupted: Bool,
    ended: Bool
  ) {
    #if canImport(ActivityKit)
    if #available(iOS 16.2, *) {
      if ended {
        endActivity(for: sessionId)
        return
      }
      lock.lock()
      let enabled = defaults.bool(forKey: liveActivityKey)
      let contentAllowed = defaults.bool(forKey: lockContentKey) && runtimeGrantActive
      let metadata = queueMetadata
      let dismissed = dismissedSessionIds.contains(sessionId)
      lock.unlock()

      guard enabled, ActivityAuthorizationInfo().areActivitiesEnabled, !dismissed else {
        return
      }
      guard let metadata = metadata else { return }

      let speedText = String(format: "%.2f×", speed)
        .replacingOccurrences(of: ".00×", with: "×")
        .replacingOccurrences(of: "0×", with: "×")
      let safeTitle = contentAllowed && !metadata.title.isEmpty
        ? truncateGraphemes(metadata.title, maxCount: 64)
        : "GStudy English"
      var sentence: String? = nil
      var translation: String? = nil
      if contentAllowed && itemIndex >= 0 && itemIndex < metadata.items.count {
        let entry = metadata.items[itemIndex]
        sentence = truncateGraphemes(entry.sentencePreview, maxCount: 120)
        if let trans = entry.translationPreview, !trans.isEmpty {
          translation = truncateGraphemes(trans, maxCount: 120)
        }
      }
      let link = StudyWidgetSnapshotStore.readerURL(
        materialId: metadata.materialId,
        contentVersion: metadata.contentVersion,
        profileId: metadata.profileId
      ).absoluteString

      let state = StudyLiveActivityAttributes.ContentState(
        playing: playing,
        paused: paused,
        interrupted: interrupted,
        rangeLabel: rangeLabel,
        speedLabel: speedText,
        title: safeTitle,
        sentencePreview: sentence,
        translationPreview: translation,
        contentVisible: contentAllowed,
        deepLinkURL: link
      )

      Task { @MainActor in
        let existing = Activity<StudyLiveActivityAttributes>.activities.first(
          where: { $0.attributes.sessionId == sessionId }
        )
        if let activity = existing {
          if activity.activityState == .dismissed {
            self.markSessionDismissed(sessionId)
            return
          }
          await activity.update(using: state)
        } else if playing && UIApplication.shared.applicationState == .active {
          // Only start a new Live Activity when actively playing in foreground; end stale ones first.
          for other in Activity<StudyLiveActivityAttributes>.activities {
            await other.end(dismissalPolicy: .immediate)
          }
          let attrs = StudyLiveActivityAttributes(
            sessionId: sessionId,
            materialId: metadata.materialId,
            contentVersion: metadata.contentVersion,
            profileId: metadata.profileId
          )
          _ = try? Activity<StudyLiveActivityAttributes>.request(
            attributes: attrs,
            contentState: state,
            pushType: nil
          )
          self.setActiveSessionId(sessionId)
        }
      }
    }
    #endif
  }

  @objc public func endLiveActivity(_ sessionId: String) {
    endActivity(for: sessionId)
  }

  private func setActiveSessionId(_ sessionId: String) {
    lock.lock()
    activeSessionId = sessionId
    lock.unlock()
  }

  private func clearSessionDismissal(_ sessionId: String) {
    lock.lock()
    dismissedSessionIds.remove(sessionId)
    lock.unlock()
  }

  private func wasSessionDismissed(_ sessionId: String) -> Bool {
    lock.lock()
    defer { lock.unlock() }
    return dismissedSessionIds.contains(sessionId)
  }

  private func markSessionDismissed(_ sessionId: String) {
    lock.lock()
    dismissedSessionIds.insert(sessionId)
    lock.unlock()
  }

  private func endActivity(for sessionId: String) {
    #if canImport(ActivityKit)
    if #available(iOS 16.2, *) {
      Task { @MainActor in
        for activity in Activity<StudyLiveActivityAttributes>.activities
        where activity.attributes.sessionId == sessionId {
          await activity.end(dismissalPolicy: .immediate)
        }
      }
    }
    #endif
  }

  /// Calls are serialized by the JS adapter; completion follows ActivityKit mutation.
  @objc public func syncReviewActivity(_ payloadJSON: String, completion: @escaping (String) -> Void) {
    struct Payload: Decodable {
      let sessionId: String
      let reviewed: Int
      let total: Int
      let vietnamese: Bool
      let active: Bool
    }
    guard let data = payloadJSON.data(using: .utf8),
          let payload = try? JSONDecoder().decode(Payload.self, from: data),
          UUID(uuidString: payload.sessionId) != nil,
          payload.reviewed >= 0, payload.total >= payload.reviewed else {
      completion("invalid")
      return
    }
    #if canImport(ActivityKit)
    if #available(iOS 16.2, *) {
      Task { @MainActor in
        if !payload.active {
          var endedByApp = false
          for activity in Activity<ReviewActivityAttributes>.activities
          where activity.attributes.sessionId == payload.sessionId {
            if activity.activityState == .active || activity.activityState == .stale {
              endedByApp = true
            }
            await activity.end(dismissalPolicy: .immediate)
          }
          if endedByApp {
            // An explicit Undo can reopen an exhausted queue; an OS/user dismissal must stay dismissed.
            self.clearSessionDismissal("review:" + payload.sessionId)
          }
          completion("ended")
          return
        }
        guard self.defaults.bool(forKey: self.liveActivityKey),
              ActivityAuthorizationInfo().areActivitiesEnabled else {
          completion("unavailable")
          return
        }
        let state = ReviewActivityAttributes.ContentState(
          reviewed: payload.reviewed, total: payload.total, vietnamese: payload.vietnamese
        )
        let content = ActivityContent(state: state, staleDate: Date().addingTimeInterval(15 * 60))
        if let activity = Activity<ReviewActivityAttributes>.activities.first(where: {
          $0.attributes.sessionId == payload.sessionId
        }) {
          await activity.update(content)
          completion("updated")
        } else if UIApplication.shared.applicationState == .active {
          // Never resurrect a dismissed activity for this session.
          if self.wasSessionDismissed("review:" + payload.sessionId) {
            completion("dismissed")
            return
          }
          do {
            let activity = try Activity.request(
              attributes: ReviewActivityAttributes(sessionId: payload.sessionId),
              content: content, pushType: nil
            )
            self.markSessionDismissed("review:" + payload.sessionId)
            // This set also prevents recreation after an OS dismissal or expiry.
            _ = activity
            completion("started")
          } catch { completion("unavailable") }
        } else { completion("background") }
      }
      return
    }
    #endif
    completion("unsupported")
  }

  private func endAllActivities() {
    #if canImport(ActivityKit)
    if #available(iOS 16.2, *) {
      Task { @MainActor in
        for activity in Activity<ReviewActivityAttributes>.activities {
          await activity.end(dismissalPolicy: .immediate)
        }
        for activity in Activity<StudyLiveActivityAttributes>.activities {
          await activity.end(dismissalPolicy: .immediate)
        }
      }
    }
    #endif
  }

  private func sanitizeActiveActivityContent() {
    #if canImport(ActivityKit)
    if #available(iOS 16.2, *) {
      Task { @MainActor in
        for activity in Activity<StudyLiveActivityAttributes>.activities {
          let prev = activity.contentState
          let safeState = StudyLiveActivityAttributes.ContentState(
            playing: prev.playing,
            paused: prev.paused,
            interrupted: prev.interrupted,
            rangeLabel: prev.rangeLabel,
            speedLabel: prev.speedLabel,
            title: "GStudy English",
            sentencePreview: nil,
            translationPreview: nil,
            contentVisible: false,
            deepLinkURL: prev.deepLinkURL
          )
          await activity.update(using: safeState)
        }
      }
    }
    #endif
  }

  private func cleanupOrphanActivities() {
    endAllActivities()
  }

  private func reloadAllWidgets() {
    #if canImport(WidgetKit)
    if #available(iOS 14.0, *) {
      WidgetCenter.shared.reloadAllTimelines()
    }
    #endif
  }

  private func syncPrivacyFenceToStorage() {
    lock.lock()
    _ = syncPrivacyFenceToStorageLocked()
    lock.unlock()
  }

  private func syncPrivacyFenceToStorageLocked() -> Bool {
    let record = StudyWidgetPrivacyRecord(
      liveActivityEnabled: defaults.bool(forKey: liveActivityKey),
      lockContentPersisted: defaults.bool(forKey: lockContentKey),
      privacyEpoch: defaults.integer(forKey: privacyEpochKey),
      accessoryLeaseStartUptime: accessoryLeaseStartUptime,
      accessoryLeaseExpiresAtEpoch: accessoryLeaseExpiresAtEpoch
    )
    guard let data = try? JSONEncoder().encode(record) else { return false }
    var ok = false
    if let privateURL = StudyWidgetSnapshotStore.privateSupportDirectoryURL()?.appendingPathComponent(StudyWidgetConstants.privacyFileName) {
      try? FileManager.default.createDirectory(at: privateURL.deletingLastPathComponent(), withIntermediateDirectories: true)
      ok = (try? data.write(to: privateURL, options: [.atomic])) != nil
    }
    if let sharedURL = StudyWidgetSnapshotStore.sharedPrivacyURL() {
      ok = ((try? data.write(to: sharedURL, options: [.atomic])) != nil) || ok
    }
    return ok
  }

  private func sanitizePublishedSnapshotLocked() {
    guard let existing = StudyWidgetSnapshotStore.readSnapshot() else { return }
    let sanitized = StudyWidgetSnapshot(
      schemaVersion: existing.schemaVersion,
      generationId: existing.generationId,
      revision: existing.revision + 1,
      privacyEpoch: defaults.integer(forKey: privacyEpochKey),
      generatedAt: existing.generatedAt,
      validUntil: existing.validUntil,
      profileId: existing.profileId,
      timeZone: existing.timeZone,
      uiLocale: existing.uiLocale,
      lockContentAllowed: false,
      reviewTimeline: existing.reviewTimeline,
      reading: existing.reading,
      vocabularyTimeline: existing.vocabularyTimeline
    )
    guard let data = try? JSONEncoder().encode(sanitized) else { return }
    if let privateURL = StudyWidgetSnapshotStore.privateSupportDirectoryURL()?.appendingPathComponent(StudyWidgetConstants.snapshotFileName) {
      try? data.write(to: privateURL, options: [.atomic])
    }
    if let sharedURL = StudyWidgetSnapshotStore.sharedSnapshotURL() {
      try? data.write(to: sharedURL, options: [.atomic])
    }
  }

  private func encodePrivacyLocked() -> String {
    let persisted = defaults.bool(forKey: lockContentKey)
    let allowed = persisted && runtimeGrantActive
    var payload: [String: Any] = [
      "supported": true,
      "liveActivityEnabled": defaults.bool(forKey: liveActivityKey),
      "liveActivitySupported": liveActivitySupported(),
      "liveActivityAuthorized": liveActivityAuthorized(),
      "lockContentPersisted": persisted,
      "runtimeGrantActive": runtimeGrantActive,
      "lockContentAllowed": allowed,
      "needsReconfirm": persisted && !runtimeGrantActive,
      "privacyEpoch": defaults.integer(forKey: privacyEpochKey),
      "appGroupAvailable": StudyWidgetSnapshotStore.appGroupContainerURL() != nil,
      "pendingError": pendingError,
    ]
    if let expires = accessoryLeaseExpiresAtEpoch {
      payload["accessoryLeaseExpiresAtMs"] = Int64(expires * 1000.0)
    }
    return encodeJSON(payload)
  }

  private func encodeJSON(_ dict: [String: Any]) -> String {
    guard let data = try? JSONSerialization.data(withJSONObject: dict, options: []),
          let text = String(data: data, encoding: .utf8) else {
      return "{}"
    }
    return text
  }

  private func truncateGraphemes(_ text: String, maxCount: Int) -> String {
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    if trimmed.count <= maxCount { return trimmed }
    let idx = trimmed.index(trimmed.startIndex, offsetBy: max(0, maxCount - 1))
    return String(trimmed[..<idx]) + "…"
  }
}
