# sattle_up

Static web front end for **Sattle Up**.

Open `index.html` directly in a browser, or serve the folder with any static web server.
All paths are relative, so both work.

## Structure

```
index.html              Start page
login.html              Log in with a nostr nsec and optional hidden relay (stored in localStorage)
joinGroup.html          Join a group by its naddr1... (looked up on the hidden relay in its relay hint)
newGroup.html           Create a group: kind 37701 ledger, published to the group's hidden relay
profile.html            View/edit name, about, lightning address (signed kind 0 event in localStorage)
styles/main.css         Shared styles (accent color: --accent)
scripts/auth.js         Shared login helpers + header npub label
scripts/event-store.js  Store signed nostr events in localStorage
scripts/hidden-relay.js Client for hidden relays (nrv1... addresses, kind 24194/24195 RPC)
scripts/ledgers.js      Ledgers (kind 37701) and the user's group list (kind 30194, d-tag "sattle_up_ledgers")
scripts/index.js        Start page logic
scripts/join-group.js   Join Group page logic
scripts/login.js        Login page logic
scripts/new-group.js    Create new Group page logic
scripts/profile.js      Profile page logic
resources/images/       Logo and other images
vendor/nostr-tools/     nostr-tools 2.25.5 browser bundle (public domain), vendored so it works offline
```

To update nostr-tools: `npm pack nostr-tools@<version>` and copy `package/lib/nostr.bundle.js`
into `vendor/nostr-tools/`.
