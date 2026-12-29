export const networkError = 'Connect both devices to the same home Wi-Fi or phone hotspot';
export const pairingError = 'Pairing unavailable or expired. Try a new link.';
export const disconnected = 'Phone disconnected';

export interface Dashboard {
  speed: number;
  gear: number;
  paused: boolean;
  paint: string;
  garland: string;
  impact: number;
  language: string;
}

export interface Controls {
  steering: number;
  throttle: number;
  camera: number;
  lights: number;
  horn: number;
  pause: number;
}

/** Exchange complete SDP once. No STUN or TURN servers, and no driving data on the socket. */
export class PhoneLink {
  private readonly peer = new RTCPeerConnection({ iceServers: [] });
  private socket?: WebSocket;
  private channel?: RTCDataChannel;
  private timer = 0;
  private closed = false;
  private exchanged = false;

  constructor(
    private readonly receive: (message: Record<string, unknown>) => void,
    private readonly failed: (reason: string) => void
  ) {}

  public start(code: string | null, showCode?: (code: string) => void): void {
    this.timeout(15000, pairingError);
    const url = new URL(code ? '/api/wheel/join' : '/api/wheel/create', location.href);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = this.socket = new WebSocket(url, code ? [code] : []);
    if (code) {
      this.peer.ondatachannel = event => this.bind(event.channel);
    } else {
      this.bind(this.peer.createDataChannel('wheel', { ordered: true, maxRetransmits: 0 }));
      socket.onopen = () => void this.describe(socket);
    }
    socket.onclose = () => {
      if (!this.exchanged) this.fail(code ? pairingError : 'Phone wheel is busy. Try again later.');
    };
    socket.onmessage = event => {
      if (this.closed) return;
      if (!code && /^[a-f0-9]{32}$/.test(event.data)) {
        this.timeout(600000, pairingError);
        showCode?.(event.data);
        return;
      }
      this.exchanged = true;
      this.timeout(15000, networkError);
      void this.describe(socket, event.data, !!code);
    };
  }

  private async describe(socket: WebSocket, sdp?: string, answering = false): Promise<void> {
    try {
      if (sdp) {
        await this.peer.setRemoteDescription({ type: answering ? 'offer' : 'answer', sdp });
        if (!answering) return;
      }
      await this.peer.setLocalDescription();
      const send = () => {
        if (this.peer.iceGatheringState !== 'complete' || this.closed) return;
        this.peer.onicegatheringstatechange = null;
        socket.send(this.peer.localDescription!.sdp);
      };
      this.peer.onicegatheringstatechange = send;
      send();
    } catch {
      this.fail(networkError);
    }
  }

  private bind(channel: RTCDataChannel): void {
    this.channel = channel;
    channel.onopen = () => this.timeout(5000, disconnected);
    channel.onclose = () => this.fail(disconnected);
    channel.onmessage = event => {
      if (this.closed || typeof event.data !== 'string' || event.data.length > 512) return;
      window.clearTimeout(this.timer);
      let message: unknown;
      try {
        message = JSON.parse(event.data);
      } catch {
        this.fail(disconnected);
        return;
      }
      if (message && typeof message === 'object') this.receive(message as Record<string, unknown>);
    };
  }

  public send(state: Controls | Dashboard): void {
    if (this.channel?.readyState === 'open' && !this.channel.bufferedAmount) this.channel.send(JSON.stringify(state));
  }

  private timeout(ms: number, reason: string): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.fail(reason), ms);
  }

  private fail(reason: string): void {
    if (this.closed) return;
    this.close();
    this.failed(reason);
  }

  public close(): void {
    this.closed = true;
    window.clearTimeout(this.timer);
    this.socket?.close();
    this.peer.close();
  }
}
