// Shared login helpers. Requires vendor/nostr-tools/nostr.bundle.js (global `NostrTools`).
const NSEC_STORAGE_KEY = "sattleup.nsec";
const NRV_STORAGE_KEY = "sattleup.nrv"; // hidden (home) relay address, nrv1...

function getSavedNsec() {
  try {
    return localStorage.getItem(NSEC_STORAGE_KEY);
  } catch (e) {
    return null;
  }
}

function getSavedNrv() {
  try {
    return localStorage.getItem(NRV_STORAGE_KEY);
  } catch (e) {
    return null;
  }
}

// Returns the secret key (Uint8Array) for a valid nsec, otherwise throws.
function nsecToSecretKey(nsec) {
  const decoded = NostrTools.nip19.decode(nsec.trim());
  if (decoded.type !== "nsec") throw new Error("Not an nsec");
  return decoded.data;
}

// Returns the npub for a valid nsec, otherwise throws.
function nsecToNpub(nsec) {
  return NostrTools.nip19.npubEncode(NostrTools.getPublicKey(nsecToSecretKey(nsec)));
}

// Secret key of the logged-in user, or null if no valid nsec is saved.
function getSavedSecretKey() {
  const nsec = getSavedNsec();
  if (!nsec) return null;
  try {
    return nsecToSecretKey(nsec);
  } catch (e) {
    return null;
  }
}

function shortenNpub(npub) {
  return npub.slice(0, 8) + "..." + npub.slice(-8);
}

// Fills the header label (#npub-label) with the npub of the saved nsec.
function renderNpubLabel() {
  const label = document.getElementById("npub-label");
  if (!label) return;
  const nsec = getSavedNsec();
  let npub = null;
  if (nsec) {
    try {
      npub = nsecToNpub(nsec);
    } catch (e) {
      // Stored value is invalid: treat as logged out.
    }
  }
  label.textContent = "Logged in: " + (npub ? shortenNpub(npub) : "No npub logged in");
  label.title = npub || "";
  label.classList.toggle("logged-in", Boolean(npub));
}

document.addEventListener("DOMContentLoaded", renderNpubLabel);
