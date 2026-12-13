// Edit Profile page: stores the profile as a signed nostr kind 0 event (NIP-01) in localStorage.
const PROFILE_STORAGE_PREFIX = "sattleup.kind0.";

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
  const form = document.getElementById("profile-form");
  const message = document.getElementById("profile-message");
  const fields = {
    name: document.getElementById("name-input"),
    about: document.getElementById("about-input"),
    lud16: document.getElementById("lud16-input"),
  };

  const secretKey = getSavedSecretKey();
  if (!secretKey) {
    form.hidden = true;
    document.getElementById("login-required").hidden = false;
    return;
  }
  const pubkey = NostrTools.getPublicKey(secretKey);

  // Fill the fields from an existing kind 0 event.
  let existing = loadProfileEvent(pubkey);
  let metadata = existing ? JSON.parse(existing.content) : {};
  for (const key in fields) fields[key].value = metadata[key] || "";

  form.addEventListener("submit", (event) => {
    event.preventDefault();

    // Keep any other metadata fields (e.g. picture) and update ours.
    const content = { ...metadata };
    for (const key in fields) {
      const value = fields[key].value.trim();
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
      showMessage("Saved.", false);
    } catch (e) {
      showMessage("Could not save the profile.", true);
    }
  });

  function showMessage(text, isError) {
    message.textContent = text;
    message.classList.toggle("error", isError);
  }
});
