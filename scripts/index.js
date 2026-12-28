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
      li.append(name, meta);
      return li;
    }));
    emptyState.textContent = "You are not part of any group yet.";
    emptyState.hidden = list.children.length > 0;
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
