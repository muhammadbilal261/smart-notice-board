const CHUNK_SIZE = 20;
const CHUNK_DELAY_MS = 35;

// Common BLE UART profiles (BLE HC-05 V3.0 / HM-10 / JDY / Nordic UART / ISSC)
const UART_PROFILES = [
  {
    name: "HM-10 / BLE HC-05 (FFE0)",
    service: "0000ffe0-0000-1000-8000-00805f9b34fb",
    writeChars: ["0000ffe1-0000-1000-8000-00805f9b34fb"],
    notifyChars: [
      "0000ffe1-0000-1000-8000-00805f9b34fb",
      "0000ffe2-0000-1000-8000-00805f9b34fb",
    ],
  },
  {
    name: "Nordic UART (NUS)",
    service: "6e400001-b5a3-f393-e0a9-e50e24dcca9e",
    writeChars: ["6e400002-b5a3-f393-e0a9-e50e24dcca9e"],
    notifyChars: ["6e400003-b5a3-f393-e0a9-e50e24dcca9e"],
  },
  {
    name: "BLE Serial (FFF0)",
    service: "0000fff0-0000-1000-8000-00805f9b34fb",
    writeChars: [
      "0000fff2-0000-1000-8000-00805f9b34fb",
      "0000fff1-0000-1000-8000-00805f9b34fb",
    ],
    notifyChars: [
      "0000fff1-0000-1000-8000-00805f9b34fb",
      "0000fff4-0000-1000-8000-00805f9b34fb",
    ],
  },
  {
    name: "Transparent UART (ISSC)",
    service: "49535343-fe7d-4ae5-8fa9-9fafd205e455",
    writeChars: ["49535343-8841-43f4-a8d4-ecbe34729bb3"],
    notifyChars: ["49535343-1e4d-4bd9-ba61-23c647249616"],
  },
  {
    name: "Generic Serial (FEE7)",
    service: "0000fee7-0000-1000-8000-00805f9b34fb",
    writeChars: [],
    notifyChars: [],
  },
  {
    name: "Generic Serial (AE00)",
    service: "0000ae00-0000-1000-8000-00805f9b34fb",
    writeChars: [],
    notifyChars: [],
  },
  {
    name: "Generic Serial (AE30)",
    service: "0000ae30-0000-1000-8000-00805f9b34fb",
    writeChars: [],
    notifyChars: [],
  },
  {
    name: "Generic Serial (ABF0)",
    service: "0000abf0-0000-1000-8000-00805f9b34fb",
    writeChars: [],
    notifyChars: [],
  },
];

const OPTIONAL_SERVICES = UART_PROFILES.map((p) => p.service);

const SKIP_SERVICES = new Set([
  "00001800-0000-1000-8000-00805f9b34fb",
  "00001801-0000-1000-8000-00805f9b34fb",
  "0000180a-0000-1000-8000-00805f9b34fb",
]);

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isWritable(char) {
  return Boolean(
    char && (char.properties.write || char.properties.writeWithoutResponse)
  );
}

export function normalizeUuid(raw) {
  const clean = String(raw ?? "").trim().toLowerCase().replace(/^0x/, "");
  if (!clean) return "";
  if (/^[0-9a-f]{4}$/.test(clean)) {
    return `0000${clean}-0000-1000-8000-00805f9b34fb`;
  }
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(clean)) {
    return clean;
  }
  return null;
}

export function shortUuid(uuid) {
  if (!uuid) return "-";
  const match = uuid.match(/^0000([0-9a-f]{4})-0000-1000-8000-00805f9b34fb$/i);
  return match ? `0x${match[1].toUpperCase()}` : uuid;
}

export class BleManager {
  constructor({ onStateChange = null, onLog = null, onReceive = null } = {}) {
    this.onStateChange = onStateChange;
    this.onLog = onLog;
    this.onReceive = onReceive;

    this.device = null;
    this.server = null;
    this.service = null;
    this.writeChar = null;
    this.notifyChar = null;
    this.profileName = "";
    this.connected = false;
    this.sendQueue = Promise.resolve();

    this.encoder = new TextEncoder();
    this.decoder = new TextDecoder();

    this.handleDisconnected = this.handleDisconnected.bind(this);
    this.handleValueChanged = this.handleValueChanged.bind(this);
  }

  isSupported() {
    return typeof navigator !== "undefined" && Boolean(navigator.bluetooth);
  }

  log(msg, type = "info") {
    if (this.onLog) this.onLog(msg, type);
  }

  emitState(state, extra = {}) {
    if (this.onStateChange) {
      this.onStateChange({
        state,
        connected: this.connected,
        deviceName: this.device?.name || "Unnamed BLE Device",
        serviceUuid: this.service?.uuid || "",
        writeCharUuid: this.writeChar?.uuid || "",
        profileName: this.profileName,
        ...extra,
      });
    }
  }

  async connect(customServiceInput = "") {
    if (!this.isSupported()) {
      throw new Error(
        "Web Bluetooth is browser mein available nahi. Realme C51 par Chrome use karein aur HTTPS vercel.app link kholein."
      );
    }

    const customService = normalizeUuid(customServiceInput);
    if (customServiceInput.trim() && customService === null) {
      throw new Error(
        "Custom Service UUID galat hai. 4 hex digits (jaise FFE0) ya poora 128-bit UUID likhein."
      );
    }

    const optionalServices = [...OPTIONAL_SERVICES];
    if (customService && !optionalServices.includes(customService)) {
      optionalServices.unshift(customService);
    }

    this.emitState("connecting");
    this.log("Nearby Bluetooth devices scan ho rahe hain...");

    // acceptAllDevices ke saath optionalServices zaroori hain taake Chrome service access de
    const device = await navigator.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices,
    });

    this.cleanupListeners();
    this.device = device;
    this.device.addEventListener("gattserverdisconnected", this.handleDisconnected);

    const devName = device.name || "Unnamed BLE Device";
    this.log(`Selected: ${devName}. GATT connect ho raha hai...`);

    this.server = await device.gatt.connect();

    const found = await this.discoverWritableCharacteristic(customService);
    if (!found) {
      try {
        this.server.disconnect();
      } catch (_) {
        // ignore
      }
      throw new Error(
        "Koi writable UART characteristic nahi mila. Check karein ke module BLE mode mein hai (classic-only HC-05 Chrome Web Bluetooth par nahi chalta) ya Custom Service UUID enter karein."
      );
    }

    this.service = found.service;
    this.writeChar = found.writeChar;
    this.profileName = found.profileName;
    this.connected = true;

    const writeMode = this.writeChar.properties.write
      ? "WriteWithResponse"
      : "WriteWithoutResponse";

    this.log(
      `Connected! ${found.profileName} | Service ${shortUuid(this.service.uuid)} | Char ${shortUuid(this.writeChar.uuid)} (${writeMode})`,
      "ok"
    );

    if (found.notifyChar) {
      await this.tryStartNotifications(found.notifyChar);
    }

    this.emitState("connected");
    return this.getInfo();
  }

  async discoverWritableCharacteristic(customService) {
    // 1) Agar user ne custom Service UUID diya ho to pehle usay try karein
    if (customService) {
      try {
        const svc = await this.server.getPrimaryService(customService);
        const chars = await svc.getCharacteristics();
        const writeChar = chars.find(isWritable);
        if (writeChar) {
          const notifyChar = chars.find(
            (c) => c.properties.notify || c.properties.indicate
          );
          return {
            service: svc,
            writeChar,
            notifyChar: notifyChar || null,
            profileName: "Custom UUID",
          };
        }
      } catch (_) {
        this.log(
          `Custom service ${shortUuid(customService)} nahi mila, auto-detect try kar rahe hain...`,
          "warn"
        );
      }
    }

    // 2) Known UART profiles ko priority order mein check karein
    for (const profile of UART_PROFILES) {
      let svc = null;
      try {
        svc = await this.server.getPrimaryService(profile.service);
      } catch (_) {
        continue;
      }

      let chars = [];
      try {
        chars = await svc.getCharacteristics();
      } catch (_) {
        continue;
      }

      // Preferred write UUID match
      let writeChar = null;
      for (const targetUuid of profile.writeChars) {
        const candidate = chars.find(
          (c) => c.uuid.toLowerCase() === targetUuid && isWritable(c)
        );
        if (candidate) {
          writeChar = candidate;
          break;
        }
      }

      // Otherwise service ka koi bhi writable char
      if (!writeChar) {
        writeChar = chars.find(isWritable) || null;
      }

      if (writeChar) {
        let notifyChar = null;
        for (const nUuid of profile.notifyChars) {
          const candidate = chars.find(
            (c) =>
              c.uuid.toLowerCase() === nUuid &&
              (c.properties.notify || c.properties.indicate)
          );
          if (candidate) {
            notifyChar = candidate;
            break;
          }
        }
        if (!notifyChar) {
          notifyChar =
            chars.find((c) => c.properties.notify || c.properties.indicate) ||
            null;
        }

        return {
          service: svc,
          writeChar,
          notifyChar,
          profileName: profile.name,
        };
      }
    }

    // 3) Fallback: sab accessible services scan karein
    try {
      const services = await this.server.getPrimaryServices();
      for (const svc of services) {
        if (SKIP_SERVICES.has(svc.uuid.toLowerCase())) continue;
        try {
          const chars = await svc.getCharacteristics();
          const writeChar = chars.find(isWritable);
          if (writeChar) {
            const notifyChar =
              chars.find((c) => c.properties.notify || c.properties.indicate) ||
              null;
            return {
              service: svc,
              writeChar,
              notifyChar,
              profileName: "Auto-Detected Service",
            };
          }
        } catch (_) {
          // continue searching
        }
      }
    } catch (_) {
      // getPrimaryServices unsupported / empty
    }

    return null;
  }

  async tryStartNotifications(char) {
    try {
      char.addEventListener("characteristicvaluechanged", this.handleValueChanged);
      await char.startNotifications();
      this.notifyChar = char;
      this.log(`Notifications ON (${shortUuid(char.uuid)})`);
    } catch (_) {
      // Optional feature; silent fail is fine
    }
  }

  handleValueChanged(event) {
    try {
      const text = this.decoder.decode(event.target.value);
      if (text) {
        this.log(`RX ← ${text.replace(/\n/g, "\\n").replace(/\r/g, "\\r")}`, "rx");
        if (this.onReceive) this.onReceive(text);
      }
    } catch (_) {
      // ignore decode errors
    }
  }

  handleDisconnected() {
    const wasConnected = this.connected;
    this.connected = false;
    this.server = null;
    this.service = null;
    this.writeChar = null;
    this.notifyChar = null;
    this.profileName = "";
    this.emitState("disconnected");
    if (wasConnected) {
      this.log("Bluetooth disconnect ho gaya.", "warn");
    }
  }

  cleanupListeners() {
    if (this.notifyChar) {
      this.notifyChar.removeEventListener(
        "characteristicvaluechanged",
        this.handleValueChanged
      );
      this.notifyChar = null;
    }
    if (this.device) {
      this.device.removeEventListener(
        "gattserverdisconnected",
        this.handleDisconnected
      );
    }
  }

  disconnect() {
    if (this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
    } else {
      this.handleDisconnected();
    }
  }

  sendLine(line) {
    const task = this.sendQueue.then(() => this._writeTextChunked(line));
    // Taake aik error ke baad agli sends block na hon
    this.sendQueue = task.catch(() => {});
    return task;
  }

  async _writeTextChunked(line) {
    if (!this.connected || !this.writeChar) {
      throw new Error("Bluetooth connected nahi hai.");
    }

    const bytes = this.encoder.encode(line);
    const totalChunks = Math.max(1, Math.ceil(bytes.length / CHUNK_SIZE));

    for (let offset = 0; offset < bytes.length; offset += CHUNK_SIZE) {
      const chunk = bytes.slice(offset, offset + CHUNK_SIZE);
      await this._writeChunk(chunk);
      if (offset + CHUNK_SIZE < bytes.length) {
        await delay(CHUNK_DELAY_MS);
      }
    }

    const shown = line.replace(/\n$/, "\\n");
    this.log(`TX → ${shown} (${bytes.length} B, ${totalChunks} chunk)`, "tx");
  }

  async _writeChunk(chunk) {
    const c = this.writeChar;
    const canWrite = Boolean(c.properties.write);
    const canWriteNoResp = Boolean(c.properties.writeWithoutResponse);

    if (canWrite && typeof c.writeValueWithResponse === "function") {
      try {
        await c.writeValueWithResponse(chunk);
        return;
      } catch (err) {
        if (canWriteNoResp && typeof c.writeValueWithoutResponse === "function") {
          await c.writeValueWithoutResponse(chunk);
          return;
        }
        throw err;
      }
    }

    if (canWriteNoResp && typeof c.writeValueWithoutResponse === "function") {
      await c.writeValueWithoutResponse(chunk);
      return;
    }

    await c.writeValue(chunk);
  }

  getInfo() {
    return {
      connected: this.connected,
      deviceName: this.device?.name || "",
      serviceUuid: this.service?.uuid || "",
      writeCharUuid: this.writeChar?.uuid || "",
      profileName: this.profileName,
    };
  }
}
