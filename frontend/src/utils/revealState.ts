import type { StorageAdapter } from "../services/localEventStore.ts";

const REVEAL_SEEN_KEY = "santasync_reveal_seen_v1";

function loadSeenMap(storage?: StorageAdapter): Record<string, string> {
  try {
    const raw = storage
      ? storage.getItem(REVEAL_SEEN_KEY)
      : typeof localStorage !== "undefined"
        ? localStorage.getItem(REVEAL_SEEN_KEY)
        : null;
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as Record<string, string>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveSeenMap(
  map: Record<string, string>,
  storage?: StorageAdapter
): void {
  const serialized = JSON.stringify(map);
  if (storage) {
    storage.setItem(REVEAL_SEEN_KEY, serialized);
    return;
  }
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(REVEAL_SEEN_KEY, serialized);
  }
}

function makeSeenKey(userId: string, eventId: string): string {
  return `${userId}::${eventId}`;
}

/**
 * Determine whether the caller's assignment changed since they last revealed it.
 */
export function hasAssignmentChanged(
  userId: string,
  eventId: string,
  currentVersion: string,
  storage?: StorageAdapter
): boolean {
  const map = loadSeenMap(storage);
  const previous = map[makeSeenKey(userId, eventId)];
  return Boolean(previous && previous !== currentVersion);
}

/**
 * Persist the assignment version the caller has revealed so future changes can be detected.
 */
export function markAssignmentRevealed(
  userId: string,
  eventId: string,
  version: string,
  storage?: StorageAdapter
): void {
  const map = loadSeenMap(storage);
  map[makeSeenKey(userId, eventId)] = version;
  saveSeenMap(map, storage);
}

/**
 * Clear stored reveal state when no assignment is active for the user.
 */
export function clearSeenAssignment(
  userId: string,
  eventId: string,
  storage?: StorageAdapter
): void {
  const map = loadSeenMap(storage);
  const key = makeSeenKey(userId, eventId);
  if (key in map) {
    delete map[key];
    saveSeenMap(map, storage);
  }
}
