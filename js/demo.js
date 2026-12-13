// A pretend train for the demo (?demo): it stands in for a BluetoothDevice and
// answers like the real hub, so the whole Train class runs without a train.

import * as p from './protocol.js';

const TILE_CODES = Object.keys(p.TILE_CODES).map(Number);

class FakeCharacteristic extends EventTarget {
  constructor(hub) { super(); this.hub = hub; this.value = null; }
  async startNotifications() { return this; }
  async writeValueWithoutResponse(frame) { this.hub.receive(Uint8Array.from(frame)); }
  emit(hex) {
    const bytes = typeof hex === 'string' ? p.fromHex(hex) : hex;
    this.value = new DataView(bytes.buffer);
    this.dispatchEvent(new Event('characteristicvaluechanged'));
  }
}

class FakeHub {
  constructor(device, { battery, mac, startAsleep }) {
    this.device = device;
    this.char = new FakeCharacteristic(this);
    this.battery = battery;
    this.mac = mac;
    this.volume = 50;
    this.star = 0;
    this.power = 0;
    this.speed = 0;
    this.asleep = !!startAsleep;
    this.dropFirst = true;
  }

  send(hex) { setTimeout(() => this.device.gatt.connected && this.char.emit(hex), 20); }

  receive(f) {
    const hex = p.toHex(f);
    if (hex === p.toHex(p.batteryRequest())) this.send(`06 00 01 06 06 ${byte(this.battery)}`);
    else if (hex === p.toHex(p.hubPropertyRequest(p.PROPERTY_PRIMARY_MAC))) this.send(`0b 00 01 0d 06 ${this.mac}`);
    else if (hex === p.toHex(p.hubPropertyRequest(p.PROPERTY_SPEAKER_VOLUME))) this.send(`06 00 01 12 06 ${byte(this.volume)}`);
    else if (hex === p.toHex(p.lowVoltageAlertRequest())) this.send('06 00 03 01 04 00');
    else if (f[2] === 0x01 && f[3] === p.PROPERTY_SPEAKER_VOLUME && f[4] === 0x01) this.volume = f[5];
    else if (f[2] === 0x41 && this.dropFirst) {
      // Like a proxy losing a write: the first subscription goes unanswered once.
      this.dropFirst = false;
    }
    else if (f[2] === 0x41 && f[3] === p.PORT_VOLTAGE) { this.confirm(f); this.send('06 00 45 35 1c 12'); }
    else if (f[2] === 0x41 && f[3] === p.PORT_MULTI) {
      this.confirm(f);
      this.motorReport();
      this.send(`08 00 45 34 02 a0 ${byte(this.star)} 00`);
    }
    else if (f[2] === 0x41) this.confirm(f);
    else if (f[2] === 0x81 && f[3] === p.PORT_MOTOR) this.drive((f[7] << 24) >> 24);
    else if (f[2] === 0x81 && f[3] === p.PORT_MULTI && f[7] === 0x06) {
      this.star = f[9];
      this.send(`08 00 45 34 02 a0 ${byte(this.star)} 00`);
    }
  }

  // The hub confirms a subscription by echoing it as a port input format message.
  confirm(f) { this.send(`0a 00 47 ${p.toHex(f.subarray(3))}`); }

  motorReport() {
    const v = this.power + 100;
    this.send(`08 00 45 34 01 a0 ${byte(v & 0xff)} ${byte(v >> 8)}`);
  }

  drive(power) {
    this.power = power;
    this.motorReport();
    // The wheels catch up with the motor over a second or so.
    clearInterval(this.spin);
    this.spin = setInterval(() => {
      const next = Math.round(this.speed + (this.power * 0.85 - this.speed) * 0.5);
      if (next === this.speed) { clearInterval(this.spin); return; }
      this.speed = next;
      this.send(`05 00 45 36 ${byte(next & 0xff)}`);
    }, 250);
    // A tile now and then while it's moving.
    clearInterval(this.tiles);
    if (power !== 0) {
      this.tiles = setInterval(() => {
        const code = TILE_CODES[Math.floor(Math.random() * TILE_CODES.length)];
        this.send(`06 00 45 33 ${byte(code & 0xff)} ${byte(code >> 8)}`);
      }, 6000);
    }
  }

  stopAll() { clearInterval(this.spin); clearInterval(this.tiles); this.power = 0; this.speed = 0; }
}

const byte = (n) => n.toString(16).padStart(2, '0');

export class FakeDevice extends EventTarget {
  constructor(id, name, options) {
    super();
    this.id = id;
    this.name = name;
    this.hub = new FakeHub(this, options);
    const device = this;
    this.gatt = {
      connected: false,
      async connect() {
        await new Promise((r) => setTimeout(r, 400));
        if (device.hub.asleep) throw new Error('Bluetooth Device is no longer in range.');
        this.connected = true;
        return this;
      },
      disconnect() {
        if (!this.connected) return;
        this.connected = false;
        device.hub.stopAll();
        setTimeout(() => device.dispatchEvent(new Event('gattserverdisconnected')), 0);
      },
      async getPrimaryService() {
        return { getCharacteristic: async () => device.hub.char };
      },
    };
  }

  /** Demo only: wake a sleeping pretend train. */
  wake() {
    this.hub.asleep = false;
    this.dispatchEvent(new Event('advertisementreceived'));
  }

  async watchAdvertisements() {}

  async forget() {}
}

export function demoDevices() {
  return [
    new FakeDevice('demo-yellow', 'DUPLO Train', { battery: 78, mac: '40 f3 b0 1a d8 f6' }),
    new FakeDevice('demo-red', 'DUPLO Train', { battery: 31, mac: '40 15 17 43 70 eb', startAsleep: true }),
  ];
}
