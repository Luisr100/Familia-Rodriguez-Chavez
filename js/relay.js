const BROKERS = [
  "wss://broker.hivemq.com:8884/mqtt",
  "wss://broker.emqx.io:8084/mqtt"
];

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function encodeLength(length) {
  const bytes = [];
  do {
    let digit = length % 128;
    length = Math.floor(length / 128);
    if (length > 0) digit |= 0x80;
    bytes.push(digit);
  } while (length > 0);
  return bytes;
}

function encodeString(text) {
  const data = encoder.encode(text);
  return [(data.length >> 8) & 0xff, data.length & 0xff, ...data];
}

function packet(type, body) {
  return Uint8Array.from([type, ...encodeLength(body.length), ...body]);
}

function readLength(bytes, start) {
  let multiplier = 1;
  let value = 0;
  let index = start;
  let digit = 0;
  do {
    digit = bytes[index];
    value += (digit & 127) * multiplier;
    multiplier *= 128;
    index += 1;
  } while ((digit & 128) !== 0 && index < bytes.length);
  return { value, index };
}

function readString(bytes, start) {
  const size = (bytes[start] << 8) + bytes[start + 1];
  const from = start + 2;
  return { text: decoder.decode(bytes.slice(from, from + size)), index: from + size };
}

async function sha256(text) {
  const hash = await crypto.subtle.digest("SHA-256", encoder.encode(text));
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function roomFromPin(pin) {
  return (await sha256(`fr-room|${pin.trim()}`)).slice(0, 24);
}

async function keyFromPin(pin) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(pin.trim()), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: encoder.encode("familia-ledger-v1"),
      iterations: 120000,
      hash: "SHA-256"
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

function toBase64(bytes) {
  let text = "";
  bytes.forEach((byte) => {
    text += String.fromCharCode(byte);
  });
  return btoa(text);
}

function fromBase64(text) {
  return Uint8Array.from(atob(text), (ch) => ch.charCodeAt(0));
}

async function seal(pin, state) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await keyFromPin(pin);
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(JSON.stringify(state)));
  return JSON.stringify({
    iv: toBase64(iv),
    ct: toBase64(new Uint8Array(encrypted))
  });
}

async function open(pin, payload) {
  try {
    const packed = JSON.parse(payload);
    const key = await keyFromPin(pin);
    const iv = fromBase64(packed.iv);
    const data = fromBase64(packed.ct);
    const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
    return JSON.parse(decoder.decode(clear));
  } catch {
    return null;
  }
}

function connectBroker(url, clientId) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, ["mqtt"]);
    ws.binaryType = "arraybuffer";
    const timer = setTimeout(() => {
      ws.close();
      reject(new Error("broker"));
    }, 8000);
    ws.addEventListener("open", () => {
      const body = [
        ...encodeString("MQTT"),
        4,
        2,
        0,
        30,
        ...encodeString(clientId)
      ];
      ws.send(packet(0x10, body));
    });
    ws.addEventListener("message", (event) => {
      const bytes = new Uint8Array(event.data);
      if ((bytes[0] >> 4) === 2) {
        clearTimeout(timer);
        if (bytes[3] === 0) resolve(ws);
        else {
          ws.close();
          reject(new Error("broker"));
        }
      }
    });
    ws.addEventListener("error", () => {
      clearTimeout(timer);
      reject(new Error("broker"));
    });
  });
}

export function createRelay({ pin, deviceId, onState }) {
  let ws = null;
  let packetId = 1;
  let latest = null;
  let updatedAt = 0;
  const peers = new Map();
  const waiters = [];
  let room = "";
  let stateTopic = "";
  let presenceTopic = "";
  let ping = 0;

  function notePeer(id) {
    if (!id || id === deviceId) return;
    peers.set(id, Date.now());
  }

  function peerCount() {
    const cutoff = Date.now() - 45000;
    for (const [id, seen] of peers) {
      if (seen < cutoff) peers.delete(id);
    }
    return peers.size;
  }

  function publish(topic, payload, retain) {
    if (!ws || ws.readyState !== WebSocket.OPEN) throw new Error("sync");
    const body = [...encodeString(topic), ...encoder.encode(payload)];
    ws.send(packet(retain ? 0x31 : 0x30, body));
  }

  function subscribe(topic) {
    const id = packetId;
    packetId = packetId === 65535 ? 1 : packetId + 1;
    const body = [id >> 8, id & 0xff, ...encodeString(topic), 0];
    ws.send(packet(0x82, body));
  }

  async function handlePublish(bytes) {
    const header = readLength(bytes, 1);
    const topic = readString(bytes, header.index);
    let payloadStart = topic.index;
    const qos = (bytes[0] >> 1) & 0x03;
    if (qos > 0) payloadStart += 2;
    const payload = decoder.decode(bytes.slice(payloadStart));
    if (topic.text === stateTopic) {
      const state = await open(pin, payload);
      if (state) {
        latest = state;
        updatedAt = Number(state?.meta?.updatedAt || Date.now());
        waiters.splice(0).forEach((resolve) => resolve());
        onState?.(state, updatedAt);
      }
      return;
    }
    if (topic.text === presenceTopic) notePeer(payload);
  }

  function listen(socket) {
    socket.addEventListener("message", (event) => {
      const bytes = new Uint8Array(event.data);
      const type = bytes[0] >> 4;
      if (type === 3) handlePublish(bytes);
    });
  }

  async function ensure() {
    if (ws && ws.readyState === WebSocket.OPEN) return;
    room = await roomFromPin(pin);
    stateTopic = `frchavez/${room}/estado`;
    presenceTopic = `frchavez/${room}/presencia`;
    let lastError = null;
    for (const url of BROKERS) {
      try {
        const clientId = `fr${(await sha256(`${deviceId}|${Math.random()}`)).slice(0, 20)}`;
        ws = await connectBroker(url, clientId);
        listen(ws);
        subscribe(stateTopic);
        subscribe(presenceTopic);
        clearInterval(ping);
        ping = setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) ws.send(Uint8Array.from([0xc0, 0x00]));
        }, 20000);
        return;
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError || new Error("sync");
  }

  function waitForState(ms) {
    if (latest) return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(resolve, ms);
      waiters.push(() => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  return {
    async exchange(state) {
      await ensure();
      publish(presenceTopic, deviceId, false);
      if (state) {
        latest = state;
        updatedAt = Number(state?.meta?.updatedAt || Date.now());
        publish(stateTopic, await seal(pin, state), true);
      } else {
        await waitForState(2500);
      }
      return {
        state: latest,
        updatedAt,
        peers: peerCount(),
        room: room.slice(0, 8).toUpperCase()
      };
    },
    stop() {
      clearInterval(ping);
      ws?.close();
      ws = null;
    }
  };
}
