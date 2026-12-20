export class Guid {
  private readonly uuid: string;

  constructor() {
    // getRandomValues is also available on HTTP origins used for local play.
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
    const view = new DataView(bytes.buffer);
    // Set the UUID v4 version and RFC 9562 variant bits.
    view.setUint8(6, (view.getUint8(6) & 0x0f) | 0x40);
    view.setUint8(8, (view.getUint8(8) & 0x3f) | 0x80);

    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    this.uuid = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  get value(): string {
    return this.uuid;
  }
}
