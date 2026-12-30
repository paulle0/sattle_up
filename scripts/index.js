// Start page: lists the user's groups from the kind 30194 ledger set and syncs it.
document.addEventListener("DOMContentLoaded", () => {
  const list = document.getElementById("group-list");
  const emptyState = document.getElementById("empty-state");
  const message = document.getElementById("groups-message");
  const syncButton = document.getElementById("sync-button");

  const secretKey = getSavedSecretKey();
  if (!secretKey) return; // shows "Log in to see your groups."
  const pubkey = NostrTools.getPublicKey(secretKey);
  syncButton.hidden = false;

  function render(ledgerSet) {
    list.replaceChildren(...ledgerSetEntries(ledgerSet).map((ledger) => {
      const li = document.createElement("li");
      li.title = ledger.address + (ledger.relayHint ? "\nRelay: " + ledger.relayHint : "");
      const name = document.createElement("div");
      name.className = "group-name";
      name.textContent = ledger.identifier || "(unnamed)";
      const meta = document.createElement("div");
      meta.className = "group-meta";
      try {
        meta.textContent = "by " + shortenNpub(NostrTools.nip19.npubEncode(ledger.author));
      } catch (e) {
        meta.textContent = "by unknown";
      }
      const copy = document.createElement("button");
      copy.type = "button";
      copy.className = "button button-secondary button-small";
      copy.textContent = "Copy naddr";
      copy.addEventListener("click", () => copyNaddr(ledger));
      li.append(name, meta, copy);
      return li;
    }));
    emptyState.textContent = "You are not part of any group yet.";
    emptyState.hidden = list.children.length > 0;
  }

  // Copies the group's naddr1... (with its relay hint), so others can join it.
  async function copyNaddr(ledger) {
    const naddr = NostrTools.nip19.naddrEncode({
      kind: 37701,
      pubkey: ledger.author,
      identifier: ledger.identifier,
      relays: ledger.relayHint ? [ledger.relayHint] : [],
    });
    try {
      await navigator.clipboard.writeText(naddr);
      showMessage(`Group address of "${ledger.identifier}" copied.`);
    } catch (e) {
      window.prompt("Copy the group address:", naddr); // fallback if the clipboard is blocked
    }
  }

  function showMessage(text, isError = false) {
    message.textContent = text;
    message.classList.toggle("error", isError);
  }

  syncButton.addEventListener("click", async () => {
    const nrv = getSavedNrv();
    if (!nrv) {
      showMessage("No hidden relay set. Add one on the Log In page.", true);
      return;
    }
    syncButton.disabled = true;
    showMessage("Syncing with hidden relay...");
    try {
      const { event, updated, foundOnRelay } = await syncLedgerSet(secretKey, nrv);
      render(event);
      if (!foundOnRelay) showMessage("No group list found on the hidden relay.");
      else showMessage(updated ? "Groups updated from the hidden relay." : "Groups are up to date.");
    } catch (e) {
      showMessage("Sync failed: " + e.message, true);
    } finally {
      syncButton.disabled = false;
    }
  });

  render(loadLedgerSet(pubkey));
});
