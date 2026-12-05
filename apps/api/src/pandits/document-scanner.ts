import { Inject, Injectable, Optional } from "@nestjs/common";
import { connect, type Socket } from "node:net";

export type MalwareScanVerdict =
  | { status: "clean"; engine: "clamav"; signature: string }
  | { status: "infected"; engine: "clamav"; signature: string }
  | { status: "scan_failed"; engine: "clamav"; reason: string };

export interface MalwareScanner {
  scan(source: AsyncIterable<Uint8Array>): Promise<MalwareScanVerdict>;
}

type ClamAvOptions = {
  host?: string;
  port?: number;
  timeoutMs?: number;
  maxBytes?: number;
};

const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;

/**
 * ClamAV clamd INSTREAM adapter.
 *
 * It fails closed when clamd is not configured, unavailable, times out,
 * returns an unknown response, or the input exceeds the configured limit.
 * The adapter is wired into the quarantined upload flow; uploads remain feature-flagged off by default.
 */
@Injectable()
export class ClamAvScanner implements MalwareScanner {
  private readonly host: string | undefined;
  private readonly port: number;
  private readonly timeoutMs: number;
  private readonly maxBytes: number;

  constructor(@Optional() @Inject("CLAMAV_OPTIONS") options: ClamAvOptions = {}) {
    this.host = options.host ?? process.env.CLAMAV_HOST;
    this.port = options.port ?? Number(process.env.CLAMAV_PORT ?? 3310);
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  }

  isConfigured(): boolean {
    return !!this.host && Number.isInteger(this.port) && this.port >= 1 && this.port <= 65535;
  }

  async scan(source: AsyncIterable<Uint8Array>): Promise<MalwareScanVerdict> {
    if (!this.host || !Number.isInteger(this.port) || this.port < 1 || this.port > 65535) {
      return { status: "scan_failed", engine: "clamav", reason: "scanner_not_configured" };
    }

    let socket: Socket | undefined;
    try {
      socket = await this.connect();
      await this.write(socket, Buffer.from("zINSTREAM\0", "ascii"));

      let totalBytes = 0;
      for await (const chunk of source) {
        if (!(chunk instanceof Uint8Array) || chunk.byteLength === 0) continue;
        totalBytes += chunk.byteLength;
        if (totalBytes > this.maxBytes) {
          socket.destroy();
          return { status: "scan_failed", engine: "clamav", reason: "file_too_large" };
        }
        const header = Buffer.alloc(4);
        header.writeUInt32BE(chunk.byteLength, 0);
        await this.write(socket, header);
        await this.write(socket, Buffer.from(chunk));
      }

      const response = this.readResponse(socket);
      await this.write(socket, Buffer.alloc(4));
      socket.end();
      const line = await response;
      if (line === "stream: OK") {
        return { status: "clean", engine: "clamav", signature: "OK" };
      }
      const infected = /^stream: (.+) FOUND$/.exec(line);
      if (infected) {
        return { status: "infected", engine: "clamav", signature: infected[1] };
      }
      return { status: "scan_failed", engine: "clamav", reason: "unrecognized_scanner_response" };
    } catch {
      socket?.destroy();
      return { status: "scan_failed", engine: "clamav", reason: "scanner_unavailable_or_protocol_error" };
    }
  }

  private connect(): Promise<Socket> {
    return new Promise((resolve, reject) => {
      const socket = connect({ host: this.host, port: this.port });
      const timer = setTimeout(() => {
        socket.destroy(new Error("ClamAV connection timeout"));
      }, this.timeoutMs);
      socket.once("connect", () => {
        clearTimeout(timer);
        resolve(socket);
      });
      socket.once("error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
    });
  }

  private readResponse(socket: Socket): Promise<string> {
    return new Promise((resolve, reject) => {
      let response = "";
      const timer = setTimeout(() => {
        socket.destroy(new Error("ClamAV response timeout"));
        reject(new Error("ClamAV response timeout"));
      }, this.timeoutMs);
      socket.on("data", (chunk: Buffer) => {
        response += chunk.toString("utf8");
        const newline = response.indexOf("\n");
        const nul = response.indexOf("\0");
        const terminator = newline < 0 ? nul : nul < 0 ? newline : Math.min(newline, nul);
        if (terminator >= 0) {
          clearTimeout(timer);
          resolve(response.slice(0, terminator));
        }
      });
      socket.once("error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
      socket.once("close", () => {
        if (!response.includes("\n") && !response.includes("\0")) {
          clearTimeout(timer);
          reject(new Error("ClamAV closed without a complete response"));
        }
      });
    });
  }

  private async write(socket: Socket, data: Buffer): Promise<void> {
    if (!socket.write(data)) {
      await new Promise<void>((resolve, reject) => {
        socket.once("drain", resolve);
        socket.once("error", reject);
      });
    }
  }
}
