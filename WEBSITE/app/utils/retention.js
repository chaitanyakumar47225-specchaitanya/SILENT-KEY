/**
 * Silent Key v14.11.20 — Message Retention Policy
 * Core Rule: Text messages NEVER expire by time.
 * Only photos and videos expire when a conversation exceeds its 25 MB per-chat media limit.
 */

export const DEFAULT_RETENTION_MS = null; // Permanent — messages do not expire by time

export const RETENTION_OPTIONS = [
  { value: 0, label: "Never Expire (Permanent — Default)" }
];

export function computeExpiryFromSeen() {
  return null;
}

export function computeMessageExpiry() {
  return null;
}

export function formatRetentionLabel() {
  return "Permanent (Photos & videos expire after 25 MB per chat)";
}

export function getMessageExpiry() {
  return null;
}

const retentionModule = {
  DEFAULT_RETENTION_MS,
  RETENTION_OPTIONS,
  computeExpiryFromSeen,
  computeMessageExpiry,
  formatRetentionLabel,
  getMessageExpiry
};

export default retentionModule;
