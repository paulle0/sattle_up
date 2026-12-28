// Stores signed nostr events in localStorage. Requires nostr-tools (global `NostrTools`).

// Returns the stored event if it is valid and passes `check`, otherwise null.
function loadStoredEvent(key, check) {
  try {
    const event = JSON.parse(localStorage.getItem(key));
    if (event && NostrTools.verifyEvent(event) && check(event)) return event;
  } catch (e) {
    // Missing or broken entry.
  }
  return null;
}

function storeEvent(key, event) {
  localStorage.setItem(key, JSON.stringify(event));
}

// Newest of several versions of a replaceable event (NIP-01: on equal
// created_at the lowest id wins). Returns null for an empty list.
function newestEvent(events) {
  return events.reduce((best, event) => {
    if (!best || event.created_at > best.created_at) return event;
    if (event.created_at === best.created_at && event.id < best.id) return event;
    return best;
  }, null);
}

// created_at for a new version: now, but always newer than the previous version.
function nextCreatedAt(previous) {
  const now = Math.floor(Date.now() / 1000);
  return previous ? Math.max(now, previous.created_at + 1) : now;
}
