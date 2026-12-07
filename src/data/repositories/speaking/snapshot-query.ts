/** Shared owner/profile-scoped projection for immutable submitted recordings.
 * Callers bind ownerId and languageProfileId first; historical reads preserve missing media metadata.
 */
export const speakingSnapshotQuery = `SELECT p.id, p.material_id, p.segment_id, p.content_version, p.reference_text,
    p.source_language, p.speaking_mode, p.recording_asset_id, p.created_at,
    a.relative_path, a.checksum, a.byte_length, a.duration_ms,
    a.status AS recording_status, a.deleted_at AS recording_deleted_at
    FROM practice_attempts p JOIN practice_sessions s ON s.owner_id = p.owner_id AND s.id = p.session_id
    JOIN audio_assets a ON a.owner_id = p.owner_id AND a.id = p.recording_asset_id
    WHERE p.owner_id = ? AND s.language_profile_id = ? AND p.type = 'speaking'
      AND p.status = 'submitted' AND p.deleted_at IS NULL AND a.kind = 'recording'`;
