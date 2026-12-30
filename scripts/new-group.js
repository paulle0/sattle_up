// "Create new Group" page: creates a ledger (kind 37701), publishes it to the group's
// hidden relay and adds it to the user's group list (kind 30194, see ledgers.js).
document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("new-group-form");
  const message = document.getElementById("new-group-message");
  const createButton = form.querySelector("button[type=submit]");

  const secretKey = getSavedSecretKey();
  if (!secretKey) {
    document.getElementById("login-required").hidden = false;
    return;
  }
  const pubkey = NostrTools.getPublicKey(secretKey);
  form.hidden = false;
  form.elements.relay.value = getSavedNrv() || ""; // suggest the home relay

  function showMessage(text, isError = false) {
    message.textContent = text;
    message.classList.toggle("error", isError);
  }

  // Parses the members field into hex pubkeys (creator first, no duplicates).
  function parseMembers(text) {
    const members = [pubkey];
    for (const entry of text.split(/[\s,]+/).filter(Boolean)) {
      let decoded;
      try {
        decoded = NostrTools.nip19.decode(entry);
      } catch (e) {
        decoded = null;
      }
      if (!decoded || decoded.type !== "npub") throw new Error(`"${entry}" is not a valid npub.`);
      if (!members.includes(decoded.data)) members.push(decoded.data);
    }
    return members;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = form.elements.name.value.trim();
    const description = form.elements.description.value.trim();
    const relay = form.elements.relay.value.trim();
    const unit = form.elements.unit.value.trim();

    let members;
    try {
      decodeNrv(relay);
    } catch (e) {
      showMessage("Please enter a valid hidden relay address (starts with \"nrv1\").", true);
      return;
    }
    try {
      members = parseMembers(form.elements.members.value);
    } catch (e) {
      showMessage(e.message, true);
      return;
    }
    if (!name || !unit) {
      showMessage("Please enter a name and an accounting unit.", true);
      return;
    }
    // The name is the ledger's d-tag, so it must be unique among the user's own ledgers.
    const address = `37701:${pubkey}:${name}`;
    if (ledgerSetEntries(loadLedgerSet(pubkey)).some((l) => l.address === address)) {
      showMessage("You already have a group with this name.", true);
      return;
    }

    const ledger = createLedgerEvent(secretKey, { name, description, unit, relay, members });
    createButton.disabled = true;
    try {
      showMessage("Publishing group to its hidden relay...");
      await hiddenRelayPublishEvents(relay, secretKey, [ledger]);
    } catch (e) {
      showMessage("Group not created: publishing to its hidden relay failed: " + e.message, true);
      createButton.disabled = false;
      return;
    }

    try {
      showMessage("Adding group to your group list...");
      await addLedgerToSet(secretKey, ledgerAddress(ledger), relay);
      showMessage(getSavedNrv()
        ? "Group created and added to your group list."
        : "Group created. Your group list was saved on this device only (no home relay set).");
    } catch (e) {
      // addLedgerToSet stores the list locally before publishing it.
      showMessage("Group created, but publishing your group list to your home relay failed: " + e.message, true);
    }
    form.reset();
    form.elements.relay.value = getSavedNrv() || "";
    createButton.disabled = false;
  });
});
