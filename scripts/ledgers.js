// The groups (accounting ledgers, kind 37701) of the logged-in user, stored as a
// kind 30194 set (NIP-51 style) with d-tag "sattle_up_ledgers" and one a-tag per ledger:
//   ["a", "37701:<ledger author pubkey>:<ledger d-tag>", "<relay hint, e.g. nrv1... or wss://...>"]
// Requires nostr-tools, auth.js, event-store.js and hidden-relay.js.

const LEDGER_SET_KIND = 30194;
const LEDGER_SET_D_TAG = "sattle_up_ledgers";
const LEDGER_SET_STORAGE_PREFIX = "sattleup.kind30194.";

function isLedgerSetOf(pubkey) {
  return (event) => event.kind === LEDGER_SET_KIND && event.pubkey === pubkey &&
    event.tags.some((t) => t[0] === "d" && t[1] === LEDGER_SET_D_TAG);
}

function loadLedgerSet(pubkey) {
  return loadStoredEvent(LEDGER_SET_STORAGE_PREFIX + pubkey, isLedgerSetOf(pubkey));
}

// Ledgers in a set: [{ address, author, identifier, relayHint }].
function ledgerSetEntries(event) {
  if (!event) return [];
  return event.tags
    .filter((t) => t[0] === "a" && t[1] && t[1].startsWith("37701:"))
    .map((t) => {
      const [, author, ...rest] = t[1].split(":");
      return { address: t[1], author, identifier: rest.join(":"), relayHint: t[2] || "" };
    });
}

// Requests the newest set from the hidden relay; keeps whichever is newer
// (relay or local). Returns { event, updated, foundOnRelay }.
async function syncLedgerSet(secretKey, nrv) {
  const pubkey = NostrTools.getPublicKey(secretKey);
  const local = loadLedgerSet(pubkey);
  const remote = (await hiddenRelayRequestEvents(nrv, secretKey, [
    { kinds: [LEDGER_SET_KIND], authors: [pubkey], "#d": [LEDGER_SET_D_TAG] },
  ])).filter(isLedgerSetOf(pubkey));
  const newest = newestEvent(local ? [local, ...remote] : remote);
  const updated = Boolean(newest && newest !== local);
  if (updated) storeEvent(LEDGER_SET_STORAGE_PREFIX + pubkey, newest);
  return { event: newest, updated, foundOnRelay: remote.length > 0 };
}

// Adds a ledger to the set (for "Create new Group" / "Join Group"), stores the
// new set locally and publishes it to the hidden relay if one is set.
// `address` is "37701:<author pubkey>:<d-tag>", `relayHint` where the ledger can be found.
async function addLedgerToSet(secretKey, address, relayHint) {
  const pubkey = NostrTools.getPublicKey(secretKey);
  const previous = loadLedgerSet(pubkey);
  const tags = previous
    ? previous.tags.filter((t) => !(t[0] === "a" && t[1] === address))
    : [["d", LEDGER_SET_D_TAG]];
  tags.push(relayHint ? ["a", address, relayHint] : ["a", address]);

  const event = NostrTools.finalizeEvent({
    kind: LEDGER_SET_KIND,
    created_at: nextCreatedAt(previous),
    tags,
    content: previous ? previous.content : "",
  }, secretKey);
  storeEvent(LEDGER_SET_STORAGE_PREFIX + pubkey, event);

  const nrv = getSavedNrv();
  if (nrv) await hiddenRelayPublishEvents(nrv, secretKey, [event]);
  return event;
}
