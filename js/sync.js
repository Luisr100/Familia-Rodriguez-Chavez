export function createSync({ pin, deviceId, onLedger, onStatus }) {
  let stopped = false;
  let timer = 0;
  let latest = null;
  let lastSeen = 0;
  let room = "";

  function emitStatus(state, detail, peers = 0) {
    onStatus?.({
      state,
      detail: detail || "",
      peers,
      room
    });
  }

  async function exchange(state) {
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

  async function tick(push) {
    if (stopped) return;
    try {
      const data = await exchange(push ? latest : null);
      room = data.room || room;
      emitStatus("live", "", data.peers || 0);
      if (data.state && data.updatedAt && data.updatedAt !== lastSeen) {
        lastSeen = data.updatedAt;
        onLedger?.(data.state, { origin: "server", ts: data.updatedAt });
      }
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
      clearInterval(timer);
      timer = setInterval(() => tick(false), 2500);
    },
    publish(state) {
      latest = state;
      tick(true);
    },
    resync(state) {
      latest = state;
      tick(true);
    },
    stop() {
      stopped = true;
      clearInterval(timer);
    },
    room() {
      return room;
    }
  };
}
