# Desi Roads | Phone steering wheel plan

28 December 2026. PW-01 and PW-02 are built and pass scripted checks. Neither has been checked in a browser or on a phone. The PC wheel is on hold until Cloudflare access is available. See [infra ticket 05](../infra-changes-needed/05-phone-wheel-pairing.md).

**Owner decision:** one QR code, same Wi-Fi only, no relay, and Cloudflare's free plan only.

Goal: scan a QR code on the PC, turn the phone like a truck's steering wheel, and be driving within 15 seconds. No app or account.

Phones used as controllers are common, and Bharat Truck Simulator already has one. Ours should stand out through a faster start and a wheel that matches the player's own truck. Do not claim to be first. Leave out the office chair mode, which is that game's signature.

## 1. What the player does

**On a PC**

1. Choose **Use phone as wheel** in the start panel or pause menu.
2. Scan the QR code. The dialog also has a **Copy link** button.
3. On the phone, tap **Start steering** and allow motion access if asked.
4. Hold the phone sideways like a wheel. The current angle becomes straight ahead.
5. The PC shows "Phone connected" and closes the dialog.

**On a phone, without a PC**

Set **Steering** to **Tilt** in the pause menu. The left and right buttons are replaced by one **Centre** button. Gas and Brake stay where they are.

## 2. Phone screen

Landscape, with both thumbs resting on the pedals.

```text
+--------------------------------------------------------------+
| DESI ROADS        [Centre] [Camera] [Lights] [Pause]   o LIVE |
|                                                              |
|                      .-----------.                           |
|  +-------+         /   garland     \              +-------+  |
|  |       |        |   +---------+   |             |       |  |
|  | BRAKE |        |---|  (icon) |---|             |  GAS  |  |
|  |       |        |   |  horn   |   |             |       |  |
|  +-------+         \  +---------+  /              +-------+  |
|                      '-----------'                           |
|                     46 km/h    GEAR 4                        |
+--------------------------------------------------------------+
```

- The drawn wheel stays level with the horizon as the phone turns, so the player can see the steering angle.
- The hub is the horn. It shows only the game's horn icon (Lucide `megaphone`), with no visible text and a screen reader label. Hold Brake after stopping to reverse, as in the game.
- Pause opens the pause menu on the PC. Loads, maps and settings also stay on the PC.
- If the phone is upright, the page draws itself sideways. iPhones cannot lock rotation from a web page, so the layout must not jump when the phone turns.

## 3. Design system

The interface stays charcoal and white. Colour comes only from the player's truck.

| Part | Use |
| --- | --- |
| Background | `--charcoal-deep` |
| Button groups | `--charcoal` with a 12px radius, like `.top-controls` |
| Buttons | `.hud-btn` with Lucide icons and labels. White when on, `#c8c8c8` when pressed |
| Pedals | `.touch-btn` made larger, with a 10px radius and at least 96px wide |
| Brand | White `.game-brand` plate with its two rivets |
| Text | Outfit for words. JetBrains Mono for speed, gear and labels |
| Speed | Same style as `.speed-readout` |
| Main button | `.btn-primary-action` |
| Motion | `--ease`, and respect reduced motion |
| Wheel | SVG matching the cab: dark rim, steel spokes, painted hub |
| Truck art | Hub uses the player's paint colour. The flower garland (mala) appears only if the truck wears one |

These styles are inside `index.html`. Move the colour tokens and shared button rules to `src/ui/controls.css` and use that file on both pages. The game must look the same afterwards.

All new text goes through `t()` and needs Hindi and Marathi versions. The phone uses the language set on the PC.

## 4. How it works

| Topic | Decision | Reason |
| --- | --- | --- |
| Angle | Direction of gravity from `devicemotion`, minus the centred angle | Works while the phone is held upright. The usual tilt angles jump in that position. |
| Steering feel | Full lock at 35 degrees on the phone alone and 50 as a PC wheel, 2 degree dead zone, gentle near the centre | Starting values. Phone-only values are in `CONFIG.tilt`. Tune on real phones. |
| Smoothing | Skip the keyboard smoothing in `InputManager` | `CarController` already smooths steering. Doing it twice feels slow. |
| Connection | WebRTC directly between phone and PC | Lowest delay, and driving costs nothing to run. |
| Pairing | A small Cloudflare Worker and Durable Object pass the connection details, then close | The phone needs a way to reply to the PC. One scan, with no webcam. |
| No relay | If the direct connection fails, show "Connect both devices to the same home Wi-Fi or phone hotspot" | A relay would carry all steering and use up the free plan. |
| Messages | The full control state, 30 times a second | A lost message is corrected by the next one. Button presses use counters so none are lost. |
| PC to phone | Speed, gear, pause state, language, truck art and crash strength | Everything the phone screen needs. |
| QR code | One small library, loaded when the dialog opens | Normal players do not download it. |

`InputManager` gets one new method for steering, throttle and horn from an outside source. Tilt and the paired phone both use it. The keyboard keeps working and wins while a key is held.

**New files**

- `src/core/TiltSteering.ts`: motion permission, centring and angle
- `src/core/PhoneLink.ts`: pairing and messages, used by both devices
- `src/ui/PhoneWheel.ts`: QR dialog on the PC
- `src/ui/controls.css`: shared design styles
- `wheel/index.html` and `src/wheel.ts`: phone page, without Three.js
- `worker/`: pairing service

## 5. Safety and privacy

- No message for 0.5 seconds: release the gas and brake gently. After 2 seconds: pause and show **Reconnect** and **Use keyboard**.
- Locking the phone, taking a call or leaving the page releases every control at once.
- The QR link holds a random 128-bit code after `#`, so it does not reach server logs as part of the page address. Codes expire after 10 minutes if unused and accept one phone.
- The Worker accepts connections only from our site and limits message size and rate. The PC checks and clamps every value.
- Motion data is used for steering and not stored. A direct connection shows each device the other's network address. Add both facts to `/privacy/`.
- Keep the phone screen awake where the browser allows it. Vibrate on crashes on supported Android browsers. Safari on iPhone has no web vibration.

## 6. Cost

Target: nothing. Cloudflare is used only while connecting. Steering goes directly from phone to PC, so driving time does not count.

[Cloudflare's free plan](https://developers.cloudflare.com/durable-objects/platform/pricing/) allows 100,000 Durable Object requests a day. At an estimated 5 requests per connection, that is about 20,000 connections a day. Past the limit, requests fail until 00:00 UTC. Show "Phone wheel is busy" and keep the keyboard working. Stay on the free plan so there is no usage bill.

## 7. Tickets

| ID | Ticket | Size | Depends on | Done when |
| --- | --- | --- | --- | --- |
| PW-01 | Move shared styles to `controls.css` | S | - | The game looks the same at desktop and phone sizes |
| PW-02 | Add tilt steering and an outside input source | M | - | Tilt works on a phone, centres correctly, and buttons remain the default |
| PW-03 | Tune the feel on real phones | S | PW-02 | One iPhone and one mid-range Android can hold a lane at 60 km/h and take the ghat bends |
| PW-04 | Build the phone page | M | PW-01, PW-02 | Layout works on small phones in all three languages and does not flip while steering |
| PW-05 | Build the pairing Worker | S | Cloudflare access | Two devices exchange connection details. Expired and reused codes are refused |
| PW-06 | Add the QR dialog and direct connection | L | PW-04, PW-05 | On the same Wi-Fi, a new player goes from QR code to driving within 15 seconds |
| PW-07 | Handle blocked networks and the daily limit | S | PW-06 | Each case shows a clear message, and the keyboard keeps working |
| PW-08 | Handle lost connections | S | PW-06 | Locking the phone mid-drive never leaves the gas on, and reconnecting takes one tap |
| PW-09 | Match the truck and add crash vibration | S | PW-06 | Changing paint or garland on the PC changes the phone wheel |
| PW-10 | Update the handbook, privacy page and homepage FAQ | S | PW-07, PW-08 | Every claim matches the released feature |
| PW-11 | Record a 15-second launch clip | S | PW-09 | Shows scan, steer and horn in one take, using audio we have rights to |

**Check before release:** `npm run build` passes, delay on shared Wi-Fi is under 80 ms from phone movement to steering input, and no controls stay stuck after 20 forced disconnects. Browser tests run only when requested.

**Search page:** keep the phone page out of search. Check demand for "phone as steering wheel" terms before building a separate guide page.

**You need to do:** deploy the Worker on Cloudflare at `desiroads.space/api/wheel/*` after PW-05, and test on real phones for PW-03. Motion access needs HTTPS, so phone tests need a preview deployment.

## 8. Not in the first version

Office chair mode, several phones on one PC, separate gas and brake tilt, physical wheels such as the Logitech G29, and driving views on the phone.
