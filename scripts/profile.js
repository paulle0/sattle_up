// Profile page: shows the profile, lets the user edit it and syncs it with the hidden relay.
// The profile is a signed nostr kind 0 event (NIP-01), stored in localStorage.
const PROFILE_STORAGE_PREFIX = "sattleup.kind0.";
const PROFILE_FIELDS = ["name", "about", "lud16"]; // lud16 = lightning address (NIP-57)

document.addEventListener("DOMContentLoaded", () => {
  const view = document.getElementById("profile-view");
  const form = document.getElementById("profile-form");
  const message = document.getElementById("profile-message");
  const syncButton = document.getElementById("sync-button");
  const saveButton = form.querySelector("button[type=submit]");

  const secretKey = getSavedSecretKey();
  if (!secretKey) {
    document.getElementById("login-required").hidden = false;
    return;
  }
  const pubkey = NostrTools.getPublicKey(secretKey);
  const storageKey = PROFILE_STORAGE_PREFIX + pubkey;
  const isOwnProfile = (event) => event.kind === 0 && event.pubkey === pubkey;

  let existing = loadStoredEvent(storageKey, isOwnProfile);
  let metadata = parseMetadata(existing);

  function parseMetadata(event) {
    try {
      return event ? JSON.parse(event.content) : {};
    } catch (e) {
      return {};
    }
  }

  function showView() {
    for (const key of PROFILE_FIELDS) {
      const dd = view.querySelector(`[data-field="${key}"]`);
      dd.textContent = metadata[key] || "—";
      dd.classList.toggle("empty", !metadata[key]);
    }
    form.hidden = true;
    view.hidden = false;
  }

  function showForm() {
    for (const key of PROFILE_FIELDS) form.elements[key].value = metadata[key] || "";
    showMessage("");
    view.hidden = true;
    form.hidden = false;
    form.elements.name.focus();
  }

  function showMessage(text, isError = false) {
    message.textContent = text;
    message.classList.toggle("error", isError);
  }

  function setBusy(busy) {
    syncButton.disabled = busy;
    saveButton.disabled = busy;
  }

  document.getElementById("edit-button").addEventListener("click", showForm);
  document.getElementById("cancel-button").addEventListener("click", showView);

  // Sync: request the newest kind 0 from the hidden relay; keep whichever is newer.
  syncButton.addEventListener("click", async () => {
    const nrv = getSavedNrv();
    if (!nrv) {
      showMessage("No hidden relay set. Add one on the Log In page.", true);
      return;
    }
    setBusy(true);
    showMessage("Syncing with hidden relay...");
    try {
      const remote = (await hiddenRelayRequestEvents(nrv, secretKey, [
        { kinds: [0], authors: [pubkey] },
      ])).filter(isOwnProfile);
      const newest = newestEvent(existing ? [existing, ...remote] : remote);
      if (remote.length === 0) {
        showMessage("No profile found on the hidden relay.");
      } else if (newest === existing) {
        showMessage("Profile is up to date.");
      } else {
        storeEvent(storageKey, newest);
        existing = newest;
        metadata = parseMetadata(newest);
        showView();
        showMessage("Profile updated from the hidden relay.");
      }
    } catch (e) {
      showMessage("Sync failed: " + e.message, true);
    } finally {
      setBusy(false);
    }
  });

  // Save: store the new kind 0 locally, then publish it to the hidden relay.
  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    // Keep any other metadata fields (e.g. picture) and update ours.
    const content = { ...metadata };
    for (const key of PROFILE_FIELDS) {
      const value = form.elements[key].value.trim();
      if (value) content[key] = value;
      else delete content[key];
    }

    const signed = NostrTools.finalizeEvent({
      kind: 0,
      created_at: nextCreatedAt(existing), // must be newer than the old event to replace it
      tags: [],
      content: JSON.stringify(content),
    }, secretKey);
    try {
      storeEvent(storageKey, signed);
    } catch (e) {
      showMessage("Could not save the profile.", true);
      return;
    }
    existing = signed;
    metadata = content;
    showView();

    const nrv = getSavedNrv();
    if (!nrv) {
      showMessage("Saved (no hidden relay set, so not published).");
      return;
    }
    setBusy(true);
    showMessage("Saved. Publishing to hidden relay...");
    try {
      await hiddenRelayPublishEvents(nrv, secretKey, [signed]);
      showMessage("Saved and published to the hidden relay.");
    } catch (e) {
      showMessage("Saved locally, but publishing failed: " + e.message, true);
    } finally {
      setBusy(false);
    }
  });

  showView();
});
