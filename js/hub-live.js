import { mergeLedgers, normalize } from "./money.js";
import { createSync } from "./sync.js";

const LEDGER_KEY = "fr-ledger-v1";
const DEVICE_KEY = "fr-device-v1";

function loadJSON(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
}

const device = loadJSON(DEVICE_KEY);
const stored = loadJSON(LEDGER_KEY);
if (device?.pin && stored?.meta) {
  let ledger = normalize(stored);
  const sync = createSync({
    pin: device.pin,
    deviceId: device.deviceId,
    onLedger: (remote) => {
      ledger = mergeLedgers(ledger, remote);
      localStorage.setItem(LEDGER_KEY, JSON.stringify(ledger));
      window.dispatchEvent(new Event("fr-ledger"));
      if ((ledger.meta.updatedAt || 0) > (remote?.meta?.updatedAt || 0)) {
        sync.publish(ledger);
      }
    }
  });
  sync.start().then(() => sync.publish(ledger));
}
