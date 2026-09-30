/**
 * Silent Key — Message Retention & Ephemerality Engine
 * Handles client-side message expiration and retention policy display.
 */

export const DEFAULT_RETENTION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days default
export const RETENTION_OPTIONS = [
  { value: 60 * 60 * 1000, label: "1 hour" },
  { value: 24 * 60 * 60 * 1000, label: "24 hours" },
  { value: 7 * 24 * 60 * 60 * 1000, label: "7 days" }
];

export function computeMessageExpiry(customMs) {
  const duration = typeof customMs === 'number' && customMs > 0 ? customMs : DEFAULT_RETENTION_MS;
  return new Date(Date.now() + duration);
}

export function formatRetentionLabel(ms) {
  if (!ms || ms >= 7 * 24 * 60 * 60 * 1000) return "7 days";
  if (ms >= 24 * 60 * 60 * 1000) return `${Math.round(ms / (24 * 60 * 60 * 1000))} days`;
  if (ms >= 60 * 60 * 1000) return `${Math.round(ms / (60 * 60 * 1000))} hours`;
  return `${Math.round(ms / 60000)} minutes`;
}

const retentionModule = {
  DEFAULT_RETENTION_MS,
  RETENTION_OPTIONS,
  computeMessageExpiry,
  formatRetentionLabel
};

export default retentionModule;
