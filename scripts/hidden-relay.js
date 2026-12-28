// Client for hidden relays, as defined in the "Hidden relay nip rpc" spec
// (https://github.com/paulle0/hidden_relay_nip_rpc). Requires nostr-tools (global `NostrTools`).
//
// Requests (kind 24194) and responses (kind 24195) are NIP-44 encrypted and sent
// through the rendezvous relays listed in the hidden relay's nrv1... address.

const HIDDEN_RELAY_TIMEOUT_MS = 15000;

// --- nrv1... address -------------------------------------------------------
// nostr-tools can only decode the standard NIP-19 prefixes, so the bech32
// decoding for the custom "nrv" prefix is done here (BIP-173, as used by NIP-19).

const BECH32_CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";

function bech32Polymod(values) {
  const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((top >>> i) & 1) chk ^= GEN[i];
  }
  return chk;
}

// Returns { prefix, bytes } for a valid bech32 string, otherwise throws.
function bech32Decode(str) {
  if (str !== str.toLowerCase() && str !== str.toUpperCase()) throw new Error("Mixed case");
  str = str.toLowerCase();
  const sep = str.lastIndexOf("1");
  if (sep < 1 || str.length - sep - 1 < 6 || str.length > NostrTools.nip19.Bech32MaxSize) {
    throw new Error("Invalid bech32 string");
  }
  const prefix = str.slice(0, sep);
  const data = [...str.slice(sep + 1)].map((c) => {
    const v = BECH32_CHARSET.indexOf(c);
    if (v === -1) throw new Error("Invalid bech32 character");
    return v;
  });
  const expanded = [...prefix].map((c) => c.charCodeAt(0) >> 5)
    .concat([0], [...prefix].map((c) => c.charCodeAt(0) & 31));
  if (bech32Polymod(expanded.concat(data)) !== 1) throw new Error("Invalid bech32 checksum");

  // Convert 5-bit words to bytes.
  let acc = 0, bits = 0;
  const bytes = [];
  for (const word of data.slice(0, -6)) {
    acc = (acc << 5) | word;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((acc >> bits) & 0xff);
    }
  }
  if (bits >= 5 || (acc & ((1 << bits) - 1)) !== 0) throw new Error("Invalid bech32 padding");
  return { prefix, bytes: new Uint8Array(bytes) };
}

// Decodes an nrv1... address into { pubkey (hex), relays: [rendezvous relay URLs] }.
function decodeNrv(nrv) {
  const { prefix, bytes } = bech32Decode(nrv.trim());
  if (prefix !== "nrv") throw new Error("Not an nrv address");
  let pubkey = null;
  const relays = [];
  for (let i = 0; i + 2 <= bytes.length; ) {
    const type = bytes[i], length = bytes[i + 1];
    const value = bytes.slice(i + 2, i + 2 + length);
    if (value.length !== length) throw new Error("Invalid TLV data");
    if (type === 0) {
      if (pubkey !== null || length !== 32) throw new Error("Invalid hidden relay public key");
      pubkey = NostrTools.utils.bytesToHex(value);
    } else if (type === 1) {
      relays.push(new TextDecoder().decode(value));
    }
    i += 2 + length;
  }
  if (!pubkey) throw new Error("Missing hidden relay public key");
  if (relays.length === 0) throw new Error("Missing rendezvous relay");
  return { pubkey, relays };
}

// --- RPC -------------------------------------------------------------------

// Sends one request to the hidden relay and resolves with its `result`
// (for split responses, all parts are combined). Rejects on error or timeout.
async function callHiddenRelay(nrv, secretKey, method, params) {
  const { pubkey: relayPubkey, relays } = decodeNrv(nrv);
  const myPubkey = NostrTools.getPublicKey(secretKey);
  const conversationKey = NostrTools.nip44.getConversationKey(secretKey, relayPubkey);

  const request = NostrTools.finalizeEvent({
    kind: 24194,
    created_at: Math.floor(Date.now() / 1000),
    tags: [["encryption", "nip44_v2"], ["p", relayPubkey]],
    content: NostrTools.nip44.encrypt(JSON.stringify({ method, params }), conversationKey),
  }, secretKey);

  const pool = new NostrTools.SimplePool();
  let sub;
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("No answer from the hidden relay (timeout).")),
        HIDDEN_RELAY_TIMEOUT_MS
      );
      const done = (fn, value) => { clearTimeout(timer); fn(value); };
      const parts = new Map(); // seq -> result part

      sub = pool.subscribeMany(relays, {
        kinds: [24195], authors: [relayPubkey], "#p": [myPubkey], "#e": [request.id],
      }, {
        onevent(event) {
          // Only accept valid responses from the hidden relay to this request.
          if (!NostrTools.verifyEvent(event) || event.pubkey !== relayPubkey) return;
          if (!event.tags.some((t) => t[0] === "e" && t[1] === request.id)) return;
          let response;
          try {
            response = JSON.parse(NostrTools.nip44.decrypt(event.content, conversationKey));
          } catch (e) {
            return;
          }
          if (response.result_type !== method) return;
          if (response.error) {
            done(reject, new Error(response.error.message || "Hidden relay error."));
            return;
          }
          const result = response.result;
          if (!result) return;
          if (result.total === undefined || result.total === null) {
            done(resolve, result);
            return;
          }
          parts.set(result.seq, result);
          if (parts.size >= result.total) {
            const events = [...parts.values()].sort((a, b) => a.seq - b.seq)
              .flatMap((part) => part.events || []);
            done(resolve, { ...result, events });
          }
        },
        // Publish the request only once the subscription is listening.
        oneose() {
          Promise.any(pool.publish(relays, request)).catch(() =>
            done(reject, new Error("Could not reach the rendezvous relays."))
          );
        },
      });
    });
  } finally {
    if (sub) sub.close();
    pool.close(relays);
  }
}

// Requests events matching NIP-01 filters. Returns only events with a valid id and signature.
async function hiddenRelayRequestEvents(nrv, secretKey, filters) {
  const result = await callHiddenRelay(nrv, secretKey, "request_events", { filters });
  return (result.events || []).filter((event) => NostrTools.verifyEvent(event));
}

// Publishes events. Throws if the hidden relay did not accept all of them.
async function hiddenRelayPublishEvents(nrv, secretKey, events) {
  const result = await callHiddenRelay(nrv, secretKey, "publish_events", { events });
  for (const event of events) {
    const entry = (result.results || []).find((r) => r.id === event.id);
    if (!entry || !entry.accepted) {
      throw new Error("Hidden relay rejected the event" + (entry && entry.message ? ": " + entry.message : "."));
    }
  }
}
