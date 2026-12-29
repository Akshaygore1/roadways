# 05 Set up phone wheel pairing

**Priority** P2 · **Where** Cloudflare Workers & Pages · **Status** Deployed 29 December 2026. Physical device checks pending

The player scans one QR code on the PC, and the phone becomes the steering wheel. Both devices must be on the same Wi-Fi or phone hotspot.

Cloudflare exchanges WebRTC connection details while they connect. Steering then goes directly from phone to PC, so driving uses no Cloudflare requests.

## Before building

- [x] Get access to the Cloudflare account that holds `desiroads.space`.
- [x] Confirm the account is on the **Workers Free** plan. Do not upgrade it for this feature.
- [ ] Test tilt steering on a real phone (PW-03) using a preview deployment.

## Build

The code tickets are PW-04 to PW-08 in the [phone wheel plan](../models/phone-wheel-plan.md).

- [x] Create a Worker in `worker/` with one SQLite-backed Durable Object class. The free plan supports only that type.
- [x] Give each QR code its own room. Allow one PC and one phone, and expire unused codes after 10 minutes.
- [x] Close the room as soon as the devices connect.
- [x] Accept connections only from `https://desiroads.space`. No preview addresses are approved. Limit message size and rate.
- [x] Do not log codes or connection details.
- [x] Never send steering through the Worker.

## Deploy

- [x] Run `npx wrangler login`, then `npx wrangler deploy` from `worker/`.
- [x] Add the route `desiroads.space/api/wheel/*` to the Worker.
- [x] Deploy the game with the phone page at `/wheel/`.
- [x] Update `/privacy/` before release.

## Done when

- One scan connects an iPhone and an Android phone to a PC on the same Wi-Fi.
- Ten minutes of driving adds no Durable Object requests after pairing.
- An expired or already used code is refused.
- A blocked network shows "Connect both devices to the same home Wi-Fi or phone hotspot", and the keyboard still works.
- Locking the phone while driving releases the gas.

## Cost

Workers Free has no usage charges. [Cloudflare limits](https://developers.cloudflare.com/durable-objects/platform/pricing/) include 100,000 requests and 13,000 GB-s daily. The Worker keeps rooms active until pairing or expiry. At 128 MB each, 15-second rooms would use the duration allowance in roughly 6,770 pairings. Unused codes held for 10 minutes use much more of the allowance. Other account usage reduces capacity. New pairings may fail until 05:30 IST when limits reset.
