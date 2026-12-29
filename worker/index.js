import { DurableObject } from 'cloudflare:workers';

const MAX_BYTES = 32768;
const ROOM_MS = 10 * 60 * 1000;
const reject = status => new Response(null, { status });
const token = () => crypto.getRandomValues(new Uint8Array(16))
  .reduce((hex, byte) => hex + byte.toString(16).padStart(2, '0'), '');

export default {
  async fetch(request, env) {
    if (request.headers.get('Origin') !== 'https://desiroads.space') return reject(403);
    const path = new URL(request.url).pathname;
    const create = path === '/api/wheel/create' && request.method === 'GET'
      && request.headers.get('Upgrade') === 'websocket';
    const join = path === '/api/wheel/join' && request.method === 'GET'
      && request.headers.get('Upgrade') === 'websocket';
    if (!create && !join) return reject(404);

    const key = request.headers.get('CF-Connecting-IP') ?? 'local';
    if (!(await env.PAIRING_LIMIT.limit({ key })).success) return reject(429);
    const code = create ? token() : request.headers.get('Sec-WebSocket-Protocol');
    if (!/^[a-f0-9]{32}$/.test(code)) return reject(400);
    const headers = new Headers(request.headers);
    headers.set('X-Wheel-Code', code);
    return env.ROOMS.getByName(code).fetch(new Request(request, { headers }));
  },
};

export class WheelRoom extends DurableObject {
  fetch(request) {
    if (new URL(request.url).pathname === '/api/wheel/create') {
      const [client, pc] = Object.values(new WebSocketPair());
      pc.accept();
      this.pc = pc;
      this.expires = Date.now() + ROOM_MS;
      this.timer = setTimeout(() => this.close(), ROOM_MS);
      pc.addEventListener('close', () => this.close());
      pc.addEventListener('error', () => this.close());
      pc.addEventListener('message', event => this.offer(event.data, request.headers.get('X-Wheel-Code')));
      return new Response(null, { status: 101, webSocket: client });
    }
    if (!this.pc || !this.sdp || Date.now() >= this.expires) return reject(410);
    const [client, phone] = Object.values(new WebSocketPair());
    phone.accept();
    this.phone = phone;
    phone.send(this.sdp);
    this.sdp = null;
    phone.addEventListener('close', () => this.close());
    phone.addEventListener('error', () => this.close());
    phone.addEventListener('message', event => {
      if (this.pc && validSdp(event.data) && Date.now() < this.expires) this.pc.send(event.data);
      this.close();
    });
    return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': request.headers.get('X-Wheel-Code') } });
  }

  offer(data, code) {
    if (!this.pc || this.sdp || this.phone || !validSdp(data)) return this.close();
    this.sdp = data;
    this.pc.send(code);
  }

  close() {
    clearTimeout(this.timer);
    this.pc?.close(1000);
    this.phone?.close(1000);
    this.pc = this.phone = this.sdp = null;
  }
}

function validSdp(data) {
  return typeof data === 'string' && data.startsWith('v=0\r\n')
    && data.length <= MAX_BYTES && new TextEncoder().encode(data).length <= MAX_BYTES;
}
