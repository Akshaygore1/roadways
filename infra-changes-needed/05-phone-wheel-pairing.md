# 05 Set up phone wheel pairing

**Priority** P2 · **Where** Cloudflare Workers & Pages · **Status** On hold until Cloudflare access is available

The player scans one QR code on the PC, and the phone becomes the steering wheel. Both devices must be on the same Wi-Fi or phone hotspot.

Cloudflare only passes the phone's reply to the PC while they connect. Steering then goes directly from phone to PC, so driving uses no Cloudflare requests.

## Before building

- [ ] Get access to the Cloudflare account that holds `desiroads.space`.
- [ ] Confirm the account is on the **Workers Free** plan. Do not upgrade it for this feature.
- [ ] Test tilt steering on a real phone (PW-03) using a preview deployment.

## Build

The code tickets are PW-04 to PW-08 in the [phone wheel plan](../models/phone-wheel-plan.md).

- [ ] Create a Worker in `worker/` with one SQLite-backed Durable Object class. The free plan supports only that type.
- [ ] Give each QR code its own room. Allow one PC and one phone, and expire unused codes after 10 minutes.
- [ ] Close the room as soon as the devices connect.
- [ ] Accept connections only from `https://desiroads.space` and approved preview addresses. Limit message size and rate.
- [ ] Do not log codes or connection details.
- [ ] Never send steering through the Worker.

## Deploy

- [ ] Run `npx wrangler login`, then `npx wrangler deploy` from `worker/`.
- [ ] Add the route `desiroads.space/api/wheel/*` to the Worker.
- [ ] Deploy the game with the phone page at `/wheel/`.
- [ ] Update `/privacy/` before release.

## Done when

- One scan connects an iPhone and an Android phone to a PC on the same Wi-Fi.
- Ten minutes of driving adds no Durable Object requests after pairing.
- An expired or already used code is refused.
- A blocked network shows "Connect both devices to the same home Wi-Fi or phone hotspot", and the keyboard still works.
- Locking the phone while driving releases the gas.

## Cost

Expected cost is ₹0. The [free plan](https://developers.cloudflare.com/durable-objects/platform/pricing/) allows 100,000 Durable Object requests a day, or about 20,000 connections at an estimated 5 requests each. Past the limit, new phone connections fail until 00:00 UTC (5:30 am in India).
