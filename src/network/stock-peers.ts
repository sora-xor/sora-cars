import { sha3_384 } from '@noble/hashes/sha3';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import type { StockRace } from 'virtual:sora-cars-stock-entry';
import { raceScope } from './stock-race';
import { iceConfiguration } from './ice';
import { StockDelivery } from './stock-delivery';
import { stockSignaling } from './stock-signaling';

const encoder = new TextEncoder();
const limit = 32 * 1024;

interface Link {
  peer: RTCPeerConnection;
  started: number;
  channel?: RTCDataChannel;
  lastMessage?: number;
  offer?: string;
  description?: string;
  retryAt?: number;
}

/** Each lower slot offers to each higher slot. Signatures cover the complete
 * SDP, including the DTLS fingerprint. An answer pins its offer. Automatic
 * channels use a distinct domain and a delivery cursor across reconnections. */
export function stockPeers(race: StockRace, slot: number, sign: (digest: Uint8Array) => Uint8Array, ice: RTCIceServer[],
  receive: (from: number, packet: string) => void, changed: (connected: number[]) => void, failed: () => void,
  auto?: { url: string; status: (message: string) => void }) {
  const tag = auto ? 'sora-cars/scp1/webrtc-resume/v1' : 'sora-cars/scp1/webrtc/v1';
  const signalDigest = (packet: unknown[]) => sha3_384(encoder.encode(JSON.stringify([tag, ...packet])));
  const scope = raceScope(race);
  const label = auto ? 'stock-resume-v1' : 'stock-v1';
  const links = new Map<number, Link>(), connected = new Set<number>();
  const others = race.players.map((_, i) => i).filter(i => i !== slot);
  const delivery = race.players.map(() => new StockDelivery());
  const deadline = race.players.map(() => performance.now() + 120_000);
  let closed = false, timer: ReturnType<typeof setInterval> | undefined;
  let relay: ReturnType<typeof stockSignaling> | undefined;

  function stop() {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    relay?.stop();
    const peers = [...links.values()];
    links.clear();
    connected.clear();
    for (const link of peers) link.peer.close();
  }
  const fail = () => { if (!closed) { stop(); failed(); } };
  const current = (to: number, link: Link) => !closed && links.get(to) === link;
  function dropped(to: number, link: Link) {
    if (!current(to, link)) return;
    links.delete(to);
    link.peer.close();
    if (!auto) return fail();
    delivery[to]!.suspend();
    if (connected.delete(to)) {
      deadline[to] = performance.now() + 45_000;
      changed([...connected]);
      auto.status('Reconnecting to slot ' + to + '… Keep this tab open.');
    }
  }
  function ready(to: number) {
    if (connected.has(to)) return;
    connected.add(to);
    changed([...connected]);
  }
  function send(to: number, link: Link, packet: string) {
    if (!current(to, link)) return;
    const channel = link.channel;
    if (channel?.readyState !== 'open' || channel.bufferedAmount > 256 * 1024) return dropped(to, link);
    try { channel.send(packet); } catch { dropped(to, link); }
  }
  function attach(to: number, link: Link, channel: RTCDataChannel) {
    if (!current(to, link)) { channel.close(); return; }
    if (channel.label !== label || link.channel || !channel.ordered || channel.maxRetransmits !== null || channel.maxPacketLifeTime !== null) {
      channel.close();
      return fail();
    }
    link.channel = channel;
    const stream = delivery[to]!;
    const opened = () => {
      if (!current(to, link) || link.lastMessage !== undefined) return;
      link.lastMessage = performance.now();
      if (auto) send(to, link, stream.sync());
      else ready(to);
    };
    channel.onopen = opened;
    channel.onclose = channel.onerror = () => dropped(to, link);
    channel.onmessage = event => {
      if (!current(to, link)) return;
      link.lastMessage = performance.now();
      try {
        if (!auto) { receive(to, event.data); return; }
        stream.accept(event.data, packet => receive(to, packet), text => send(to, link, text));
        if (current(to, link) && stream.synced) ready(to);
      } catch { fail(); }
    };
    if (channel.readyState === 'open') opened();
  }
  function create(to: number) {
    if (closed || !Number.isInteger(to) || !race.players[to] || to === slot || links.has(to)) throw new Error('Invalid or repeated peer slot.');
    const peer = new RTCPeerConnection(iceConfiguration(ice, false));
    const link: Link = { peer, started: performance.now() };
    links.set(to, link);
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === 'failed' || peer.connectionState === 'closed') dropped(to, link);
    };
    if (slot < to) attach(to, link, peer.createDataChannel(label, { ordered: true }));
    else peer.ondatachannel = e => attach(to, link, e.channel);
    return link;
  }
  async function describe(link: Link, to: number, parent: string) {
    const { peer } = link;
    await peer.setLocalDescription(parent ? await peer.createAnswer() : await peer.createOffer());
    if (peer.iceGatheringState !== 'complete') await new Promise<void>(resolve => {
      const finish = () => { clearTimeout(timeout); peer.removeEventListener('icegatheringstatechange', check); resolve(); };
      const check = () => { if (peer.iceGatheringState === 'complete') finish(); };
      const timeout = setTimeout(finish, 6_000);
      peer.addEventListener('icegatheringstatechange', check);
    });
    if (!current(to, link) || !peer.localDescription) throw new Error('Peer closed.');
    const { type, sdp } = peer.localDescription;
    const body = [scope, slot, to, parent, type, sdp];
    const digest = signalDigest(body);
    const packet = JSON.stringify([...body, bytesToHex(sign(digest))]);
    if (packet.length > limit) throw new Error('Signal too large.');
    if (!parent) link.offer = bytesToHex(digest);
    link.description = packet;
    return packet;
  }
  async function offer(to: number) {
    if (to <= slot) throw new Error('Lower slot must offer.');
    return describe(create(to), to, '');
  }
  async function accept(packet: string) {
    if (closed || packet.length > limit) throw new Error('Invalid signal.');
    const data: unknown = JSON.parse(packet);
    if (!Array.isArray(data) || data.length !== 7) throw new Error('Invalid signal.');
    const [room, from, to, parent, type, sdp, sig] = data;
    if (room !== scope || !Number.isInteger(from) || !race.players[from] || from === slot || to !== slot
      || typeof sdp !== 'string' || typeof sig !== 'string' || !/^[a-f0-9]{6618}$/u.test(sig)
      || (from < slot ? type !== 'offer' || parent !== '' : type !== 'answer' || !links.get(from)?.offer || links.get(from)?.offer !== parent)) {
      throw new Error('Peer identity or room differs.');
    }
    const digest = signalDigest(data.slice(0, 6));
    if (!ml_dsa65.verify(hexToBytes(sig), digest, hexToBytes(race.players[from]!.inputKeyHex))) throw new Error('Invalid signal signature.');
    if (type === 'offer') {
      const id = bytesToHex(digest), existing = links.get(from);
      if (auto && existing) {
        // Duplicate or stale relay traffic cannot displace an existing link.
        return existing.offer === id && !connected.has(from) ? existing.description ?? '' : '';
      }
      const link = create(from);
      link.offer = id;
      await link.peer.setRemoteDescription({ type, sdp });
      return describe(link, from, id);
    }
    const link = links.get(from)!;
    link.offer = undefined;
    await link.peer.setRemoteDescription({ type, sdp });
    return '';
  }
  if (auto) {
    auto.status('Waiting for the original drivers…');
    relay = stockSignaling(auto.url, scope, slot, race.players.map(p => p.inputKeyHex), sign, packet => {
      // Invalid, late or duplicated offers from an untrusted relay must not
      // abort gameplay or replace a healthy channel.
      void accept(packet).then(answer => {
        if (answer) relay?.send(JSON.parse(answer)[2], answer);
      }).catch(() => {});
    });
    let heartbeatAt = 0;
    timer = setInterval(() => {
      const now = performance.now();
      for (const to of others) {
        const link = links.get(to);
        if (connected.has(to) && link) {
          if (now - link.lastMessage! > 12_000) dropped(to, link);
          else if (now >= heartbeatAt) send(to, link, delivery[to]!.heartbeat());
          continue;
        }
        if (now >= deadline[to]!) return fail();
        if (link && now - link.started > 20_000) { dropped(to, link); continue; }
        if (slot > to || !relay?.ready) continue;
        if (!link) {
          void offer(to).catch(() => { /* Retry after this attempt expires. */ });
        } else if (link.offer && link.description && now >= (link.retryAt ?? 0)) {
          relay.send(to, link.description);
          link.retryAt = now + 2000;
        }
      }
      if (now >= heartbeatAt) heartbeatAt = now + 3000;
    }, 250);
  }
  return {
    stop, offer, accept,
    broadcast(packet: string) {
      if (closed || (!auto && connected.size !== others.length) || packet.length >= 7168) throw new Error('Stock peer unavailable.');
      for (const to of others) {
        const link = links.get(to);
        const frame = auto ? delivery[to]!.enqueue(packet) : packet;
        if (frame && link) send(to, link, frame);
      }
    },
  };
}
