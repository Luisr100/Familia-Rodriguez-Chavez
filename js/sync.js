import { createRelay } from "./relay.js";

export function createSync({ pin, deviceId, onLedger, onStatus }) {
  let stopped = false;
  let ready = false;
  let pendingPush = false;
  let timer = 0;
  let latest = null;
  let lastSeen = 0;
  let room = "";
  const hosted = location.hostname.endsWith("github.io");

  function emitStatus(state, detail, peers = 0) {
    onStatus?.({
      state,
      detail: detail || "",
      peers,
      room
    });
  }

  function applyRemote(state, updatedAt) {
    if (stopped || !state || !updatedAt || updatedAt === lastSeen) return;
    lastSeen = updatedAt;
    onLedger?.(state, { origin: "server", ts: updatedAt });
  }

  const relay = createRelay({
    pin,
    deviceId,
    onState: applyRemote
  });

  async function exchangeServer(state) {
    const response = await fetch("api/sync", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        pin,
        deviceId,
        state: state || undefined
      })
    });
    if (response.status === 401) throw new Error("auth");
    if (!response.ok) throw new Error("sync");
    return response.json();
  }

  async function exchange(state) {
    if (hosted) return relay.exchange(state);
    return exchangeServer(state);
  }

  async function tick(push) {
    if (stopped) return;
    try {
      const data = await exchange(push ? latest : null);
      room = data.room || room;
      emitStatus("live", "", data.peers || 0);
      applyRemote(data.state, data.updatedAt);
    } catch (error) {
      emitStatus(
        "offline",
        error?.message === "auth"
          ? "Hay que entrar con la cuenta de la casa para compartir la libreta."
          : "Sin enlace en vivo. Los registros quedan en este teléfono y se envían al reconectar."
      );
    }
  }

  return {
    async start() {
      emitStatus("connecting", "Buscando la libreta compartida…");
      await tick(false);
      ready = true;
      if (pendingPush) {
        pendingPush = false;
        await tick(true);
      }
      clearInterval(timer);
      timer = setInterval(() => tick(false), 2000);
    },
    publish(state) {
      latest = state;
      if (!ready) {
        pendingPush = true;
        return;
      }
      tick(true);
    },
    resync(state) {
      latest = state;
      if (!ready) {
        pendingPush = true;
        return;
      }
      tick(true);
    },
    stop() {
      stopped = true;
      ready = false;
      pendingPush = false;
      clearInterval(timer);
      relay.stop();
    },
    room() {
      return room;
    }
  };
}
