// "Join Group" page: looks up a ledger (kind 37701) by its naddr1... on the hidden
// relay given as relay hint, checks membership and adds it to the user's group list.
document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("join-group-form");
  const message = document.getElementById("join-group-message");
  const joinButton = form.querySelector("button[type=submit]");

  const secretKey = getSavedSecretKey();
  if (!secretKey) {
    document.getElementById("login-required").hidden = false;
    return;
  }
  const pubkey = NostrTools.getPublicKey(secretKey);
  form.hidden = false;

  function showMessage(text, isError = false) {
    message.textContent = text;
    message.classList.toggle("error", isError);
  }

  // Returns { author, identifier, nrv } for a ledger naddr, or throws a user-readable error.
  function parseNaddr(text) {
    let decoded;
    try {
      decoded = NostrTools.nip19.decode(text);
    } catch (e) {
      decoded = null;
    }
    if (!decoded || decoded.type !== "naddr") throw new Error("Please enter a valid group address (starts with \"naddr1\").");
    const { pubkey: author, identifier, kind, relays = [] } = decoded.data;
    if (kind !== 37701) throw new Error("This naddr is not a group (accounting ledger, kind 37701).");
    if (relays.length === 0) {
      throw new Error("This naddr has no relay hint. Ask the group creator for an naddr that includes the group's hidden relay (nrv1...).");
    }
    const nrv = relays.find((r) => {
      try {
        decodeNrv(r);
        return true;
      } catch (e) {
        return false;
      }
    });
    if (!nrv) {
      throw new Error("The relay hint of this naddr is not a hidden relay (nrv1...). Ask the group creator for an naddr with the group's hidden relay.");
    }
    return { author, identifier, nrv };
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    let target;
    try {
      target = parseNaddr(form.elements.naddr.value.trim());
    } catch (e) {
      showMessage(e.message, true);
      return;
    }
    const address = `37701:${target.author}:${target.identifier}`;
    if (ledgerSetEntries(loadLedgerSet(pubkey)).some((l) => l.address === address)) {
      showMessage("This group is already in your groups.");
      return;
    }

    joinButton.disabled = true;
    try {
      showMessage("Looking up the group on its hidden relay...");
      let ledger;
      try {
        ledger = await fetchLedger(secretKey, target.nrv, target.author, target.identifier);
      } catch (e) {
        throw new Error("Could not look up the group: " + e.message);
      }
      if (!ledger) throw new Error("Group not found on its hidden relay.");
      if (!isLedgerMember(ledger, pubkey)) {
        throw new Error("You are not a member of this group. Ask the group creator to add your npub.");
      }

      showMessage("Adding group to your group list...");
      try {
        await addLedgerToSet(secretKey, address, target.nrv);
      } catch (e) {
        // addLedgerToSet stores the list locally before publishing it.
        throw new Error("Group joined, but publishing your group list to your home relay failed: " + e.message);
      }
      form.reset();
      showMessage(getSavedNrv()
        ? "Group joined. It is now listed under My Groups."
        : "Group joined. Your group list was saved on this device only (no home relay set).");
    } catch (e) {
      showMessage(e.message, true);
    } finally {
      joinButton.disabled = false;
    }
  });
});
