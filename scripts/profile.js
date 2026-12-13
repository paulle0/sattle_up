// Profile page: shows the profile and lets the user edit it.
// The profile is stored as a signed nostr kind 0 event (NIP-01) in localStorage.
const PROFILE_STORAGE_PREFIX = "sattleup.kind0.";
const PROFILE_FIELDS = ["name", "about", "lud16"]; // lud16 = lightning address (NIP-57)

// Returns the saved kind 0 event for a pubkey, or null if none / invalid.
function loadProfileEvent(pubkey) {
  try {
    const event = JSON.parse(localStorage.getItem(PROFILE_STORAGE_PREFIX + pubkey));
    if (event && event.kind === 0 && event.pubkey === pubkey && NostrTools.verifyEvent(event)) {
      return event;
    }
  } catch (e) {
    // Missing or broken entry: treat as no profile.
  }
  return null;
}

document.addEventListener("DOMContentLoaded", () => {
  const view = document.getElementById("profile-view");
  const form = document.getElementById("profile-form");
  const message = document.getElementById("profile-message");

  const secretKey = getSavedSecretKey();
  if (!secretKey) {
    document.getElementById("login-required").hidden = false;
    return;
  }
  const pubkey = NostrTools.getPublicKey(secretKey);

  let existing = loadProfileEvent(pubkey);
  let metadata = existing ? JSON.parse(existing.content) : {};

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
    message.textContent = "";
    view.hidden = true;
    form.hidden = false;
    form.elements.name.focus();
  }

  document.getElementById("edit-button").addEventListener("click", showForm);
  document.getElementById("cancel-button").addEventListener("click", showView);

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    // Keep any other metadata fields (e.g. picture) and update ours.
    const content = { ...metadata };
    for (const key of PROFILE_FIELDS) {
      const value = form.elements[key].value.trim();
      if (value) content[key] = value;
      else delete content[key];
    }

    // created_at must be newer than the old event so it replaces it.
    const now = Math.floor(Date.now() / 1000);
    const createdAt = existing ? Math.max(now, existing.created_at + 1) : now;

    const signed = NostrTools.finalizeEvent(
      { kind: 0, created_at: createdAt, tags: [], content: JSON.stringify(content) },
      secretKey
    );
    try {
      localStorage.setItem(PROFILE_STORAGE_PREFIX + pubkey, JSON.stringify(signed));
      existing = signed;
      metadata = content;
      showView();
      message.textContent = "Saved.";
      message.classList.remove("error");
    } catch (e) {
      message.textContent = "Could not save the profile.";
      message.classList.add("error");
    }
  });

  showView();
});
