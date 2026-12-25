import { Injectable } from "@angular/core";
import {
  PROBABLE_WAFFLE_SAVE_DATA_KEY,
  type ProbableWaffleGameInstanceData
} from "@fuzzy-waddle/probable-waffle-protocol";
import { GameSaveCodecServiceInterface } from "./game-save-codec.service.interface";

const IV_LENGTH = 12;
const GZIP_MAGIC_0 = 0x1f;
const GZIP_MAGIC_1 = 0x8b;
const BASE64_CHUNK_SIZE = 0x8000;

/** AES-GCM codec (with gzip compression) used to deter casual editing and keep large replay payloads compact. */
@Injectable({ providedIn: "root" })
export class GameSaveCodecService implements GameSaveCodecServiceInterface {
  async encode(data: ProbableWaffleGameInstanceData): Promise<string> {
    const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
    const jsonBytes = new TextEncoder().encode(
      JSON.stringify(data, (_key, value) => (value instanceof Map ? [...value.entries()] : value))
    );
    const plaintext = await this.compress(jsonBytes);
    const ciphertext = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      await this.importKey(),
      plaintext as BufferSource
    );
    const combined = new Uint8Array(iv.length + ciphertext.byteLength);
    combined.set(iv, 0);
    combined.set(new Uint8Array(ciphertext), iv.length);
    return this.toBase64(combined);
  }

  async decode(encodedData: string): Promise<ProbableWaffleGameInstanceData> {
    const bytes = this.fromBase64(encodedData);
    const iv = bytes.slice(0, IV_LENGTH);
    const ciphertext = bytes.slice(IV_LENGTH);
    const decrypted = new Uint8Array(
      await crypto.subtle.decrypt({ name: "AES-GCM", iv }, await this.importKey(), ciphertext)
    );
    const jsonBytes = await this.decompressIfGzipped(decrypted);
    return JSON.parse(new TextDecoder().decode(jsonBytes)) as ProbableWaffleGameInstanceData;
  }

  private async compress(bytes: Uint8Array): Promise<Uint8Array> {
    if (typeof CompressionStream === "undefined") return bytes;
    const stream = new CompressionStream("gzip");
    return this.transformBytes(stream, bytes);
  }

  private async decompressIfGzipped(bytes: Uint8Array): Promise<Uint8Array> {
    if (bytes.length < 2 || bytes[0] !== GZIP_MAGIC_0 || bytes[1] !== GZIP_MAGIC_1) {
      return bytes;
    }
    if (typeof DecompressionStream === "undefined") {
      throw new Error("Compressed save payloads require DecompressionStream support");
    }
    const stream = new DecompressionStream("gzip");
    return this.transformBytes(stream, bytes);
  }

  /** Reads concurrently with writing so payloads larger than the stream buffer never deadlock on backpressure. */
  private async transformBytes(
    stream: TransformStream<BufferSource, Uint8Array>,
    bytes: Uint8Array
  ): Promise<Uint8Array> {
    const readPromise = this.readAll(stream.readable);
    const writer = stream.writable.getWriter();
    const writePromise = writer.write(bytes as BufferSource).then(() => writer.close());
    const [, output] = await Promise.all([writePromise, readPromise]);
    return output;
  }

  private async readAll(readable: ReadableStream<Uint8Array>): Promise<Uint8Array> {
    const reader = readable.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.byteLength;
    }
    const output = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      output.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return output;
  }

  private async importKey(): Promise<CryptoKey> {
    const bytes = PROBABLE_WAFFLE_SAVE_DATA_KEY.match(/.{2}/g)?.map((byte) => Number.parseInt(byte, 16));
    if (!bytes) throw new Error("The save-data key is invalid");
    return crypto.subtle.importKey("raw", new Uint8Array(bytes), "AES-GCM", false, ["encrypt", "decrypt"]);
  }

  private toBase64(bytes: Uint8Array): string {
    const parts: string[] = [];
    for (let index = 0; index < bytes.length; index += BASE64_CHUNK_SIZE) {
      parts.push(String.fromCharCode(...bytes.subarray(index, index + BASE64_CHUNK_SIZE)));
    }
    return btoa(parts.join(""));
  }

  private fromBase64(value: string): Uint8Array {
    return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
  }
}
