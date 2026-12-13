# DUPLO Trains (web)

<img src="icons/icon-192.png" alt="" width="96" align="right">

A static web page that drives the Bluetooth LEGO DUPLO interactive trains (10427 Interactive Adventure Train, 10428 Big Interactive Community Train) straight from a phone, tablet or laptop. The page talks to the trains over **Web Bluetooth**, with no server, app or Home Assistant involved. Settings (train names, the last tiles, the last battery reading, whether to stay connected) are kept in the browser's `localStorage` and never leave the device.

Live at **https://duplo-trains.madorsky.net** (GitHub Pages). Try it without a train at `/?demo`.

It's the browser version of the [duplo_train Home Assistant integration](https://github.com/KostaMadorsky/ha-duplo-train)'s cab card: `js/protocol.js` is a port of `protocol.py`, `js/train.js` of `train.py`, and `js/cab.js` of `duplo-train-card.js`.

**Kept in sync with the integration.** Last synced with `ha-duplo-train` at `12b2653` (2026-12-13): train colour tint, throttle dead zone, spaced connect requests and resending unconfirmed subscriptions. To sync again, diff the integration from that commit (`git diff 12b2653 HEAD -- custom_components/duplo_train/{protocol,train}.py custom_components/duplo_train/frontend/duplo-train-card.js`), port what applies, and update this line.

![Demo on a laptop](docs/previews/demo-desktop.png)

![Name and colour](docs/previews/name-colour-dialog.png)

## Browsers

| Platform | Browser |
|---|---|
| Android, Windows, ChromeOS, Mac | Chrome or Edge |
| Linux | Chrome with `chrome://flags/#enable-web-bluetooth` |
| iPhone, iPad | [Bluefy](https://apps.apple.com/app/bluefy-web-ble-browser/id1492822055) (Safari has no Web Bluetooth) |
| Firefox | Not supported |

Web Bluetooth needs a secure page: `https://`, or `http://localhost` while developing.

## Pairing

The hub ignores every command until the Bluetooth link is **bonded** (the integration calls `pair()` after each connection). Web Bluetooth has no pairing call, but the browser pairs by itself while connecting when the train asks for it: on Windows, Chrome came back from an unpaired train with *Authentication failed* (2026-12-13), which is the browser's own pairing attempt failing. So the site pairs through the browser first:

- A refused pairing makes the cab ask to pair, with a **Pair** button: keep the train awake, press Pair and accept any pairing prompt the system shows. The page doesn't retry by itself after a refused pairing, since that can't help.
- After a second refusal it points to pairing in the system's Bluetooth settings, then Pair:
  - **Windows:** Settings → Bluetooth & devices → Add device → Bluetooth, train awake, choose *DUPLO Train*.
  - **Android:** Settings → Connected devices → Pair new device, train awake.
- A device that has run the LEGO DUPLO app is normally paired already. A pairing the train no longer accepts (likely after the LEGO app repaired the trains on 2026-12-13) has to be removed from the system's Bluetooth settings before pairing again.

**On Windows the browser's own pairing is unreliable with these trains.** Windows' device log on 2026-12-13 shows: one train paired since 2026-12-12 (from the integration work) and connecting through the browser; a second train connecting at first with no pairing at all; after the old pairing was removed, Chrome's own pairing succeeding once (17:15) and then failing repeatedly with *Authentication failed* (the train chirps on each attempt); and pairing once in Windows (Add device) making both trains connect straight away. So on Windows the cab says to pair in Windows first. A guess, not confirmed: a train with no stored pairing may accept an unpaired connection, and demand pairing once it holds one. Other platforms are untested.

The bond survives the train's changing addresses: a capture of the LEGO app (Android, 2026-12-12) shows the phone starting encryption with its stored key on every connection and never pairing again, and this PC's bond with a train made on 2026-12-13 still lists it under its identity address.

**The Trains screen.** The header's **Trains** button (and *Add a train* on an empty page) opens the page's own screen: the trains already on the page with their status and a Connect button, then *Add another train* with the pairing steps for the device (detected from the user agent; the other platforms folded below) and **Choose train…**. The steps are numbered and open until a train has connected in this browser (`paired` in local storage), then they fold into *New train? Pair it with this device first*. Choose train opens the browser's chooser, which no page can replace or label: Web Bluetooth only hands a page a device picked there, and a page can't list the system's paired devices. The Windows steps are the ones that worked on 2026-12-13: switch the trains off, Add device → Bluetooth, switch one train on while Windows searches, pick *DUPLO Train* (under *Show all devices* if needed), one beep, Done; the train then shows as *Not connected* under Other devices.

If the train connects but answers nothing within 4 seconds, the cab says so and points to pairing. Mac and iOS can't pair a BLE device by hand, so whether they work depends on the hub asking for security itself; that's untested.

## How it works

- **Add a train** opens the browser's Bluetooth chooser (filtered to the LEGO hub service `00001623-…` or LEGO's manufacturer id `0x0397`). Each train gets its own cab; add as many as you like.
- Chrome's chooser can't hide or label trains that are already added (every train is *DUPLO Train* with the same advertisement, and `exclusionFilters` can't match one device). So picking a train that's already here doesn't add it again: the page says which train it is, highlights its cab and explains how to get the other one listed. If a train comes back under a new browser device id, the two cabs merge once it reports its hub address.
- After connecting it subscribes to the tile reader, motor events, speedometer and voltage, asks for the battery, the low-voltage alert, the hub's permanent address (`0x0D`) and the speaker volume, exactly as the integration does. The requests go out 50 ms apart, and any subscription the hub doesn't confirm (or the volume, if it doesn't answer) is sent again up to three times, 1.5 s apart.
- **Name and colour:** tap the name plate. The colour (None, Yellow, Green, Red, Blue, Orange, Purple, Pink) tints the cab's roof, number plate and top, like the integration's **Train colour** setting; a train whose name mentions a colour starts with it.
- A train's settings are stored under its permanent hub address, so they follow it across power cycles and its random Bluetooth addresses.
- **Stay connected** (on by default) reconnects whenever the train wakes: with `watchAdvertisements()` where the browser has it, otherwise by retrying with backoff while the page is visible. Turn it off to hand the train to the LEGO app or Home Assistant; the train accepts one connection at a time.
- **After a reload** every train that was on the page comes back with its saved name, colour, tiles and battery, and a **Connect** button. Chrome doesn't give a page its Bluetooth devices back after a reload (`getDevices()` needs an experimental flag), so the train has to be picked in the chooser again; it then takes its own cab's place, whichever cab's Connect was pressed. Where `getDevices()` works, the trains reconnect by themselves. Removing a train (the bin) takes it off the page but keeps its name, colour and tiles for when it's added again.
- The screen is kept awake while a train is connected.
- Writes are queued, since Web Bluetooth allows one GATT operation at a time. The throttle sends at most one speed every 200 ms while dragging, always ending with the latest value. As in the HA card, the first 10 % of the lever's travel either side of the centre is a dead zone that means stop (let go there, it springs back to the centre); past it the travel covers 5 to 100 %, and ▲/▼ step 5 %.
- Custom sound upload is left out: through the Home Assistant integration it could leave a train in update mode until the LEGO app repaired it.

`window.duploTrains` in the console holds the trains; each has `frames`, the last 200 frames in both directions.

## Files

| File | What |
|---|---|
| `index.html` | The page, its styles and the help |
| `js/protocol.js` | LWP3 frames and parsing |
| `js/train.js` | One train over Web Bluetooth |
| `js/cab.js` | The `<duplo-cab>` element |
| `js/store.js` | `localStorage` settings |
| `js/demo.js` | Pretend trains for `?demo` |
| `js/app.js` | Adding, restoring and removing trains |
| `sw.js`, `manifest.webmanifest` | Offline use and "Add to home screen" |
| `CNAME` | The GitHub Pages custom domain |

## Develop

No build step. Serve the folder and open `http://localhost:8765/?demo`:

```sh
npm run serve     # or: python -m http.server 8765
npm test          # protocol and store tests (node --test)
```

## Hosting

GitHub Pages serves the `main` branch root, with `CNAME` set to `duplo-trains.madorsky.net`. DNS (GoDaddy) has one record:

| Type | Name | Value |
|---|---|---|
| CNAME | `duplo-trains` | `kostamadorsky.github.io` |

Then tick **Enforce HTTPS** under Settings → Pages once GitHub has issued the certificate.

Not made or endorsed by the LEGO Group. LEGO and DUPLO are trademarks of the LEGO Group.
