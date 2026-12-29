# Phone wheel pairing (PW-05)

Run `wrangler dev --local` from this directory. Only clients with Origin
`https://desiroads.space` are accepted. Preview origins still need approval.
The configured route applies on deployment. Confirm Workers Free before deploying.

1. The PC opens a WebSocket to `/api/wheel/create`. After WebRTC ICE gathering
   completes, send the raw offer SDP as one text frame. The first reply is a
   random 32-character lowercase hex code. Put it in the fragment of the
   phone link (`/wheel/#<code>.<language>`).
2. The phone opens `new WebSocket('wss://desiroads.space/api/wheel/join', code)`.
   The code travels in the WebSocket subprotocol header. Keep that header,
   the link fragment and SDP out of logs.
3. The phone receives the offer SDP and sends the complete answer SDP once
   ICE gathering finishes. The PC receives that answer as its second frame.
   Both sockets close. Use the direct WebRTC data channel for all controls.

Each side can send one SDP of up to 32 KiB. Rooms live in memory for up to
10 minutes from creation. A disconnect or Worker restart requires a new code.
A missing, claimed or expired room returns HTTP 410. The handshake limit is
30 requests per IP per minute per Cloudflare location. Browser WebSocket
errors do not expose HTTP status codes to the page.

Production verification used Chrome with emulated motion and a direct data channel.
Physical device pairing, quota exhaustion and expiry timing still need verification.
