import { Injectable, type ExecutionContext } from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";
import type { Socket } from "socket.io";

@Injectable()
export class TransportThrottlerGuard extends ThrottlerGuard {
  protected override getRequestResponse(context: ExecutionContext) {
    if (context.getType() !== "ws") return super.getRequestResponse(context);

    const { address, headers } = context.switchToWs().getClient<Socket>().handshake;
    // Socket events have a client address but no HTTP response to write rate-limit headers to.
    return { req: { ip: address, headers }, res: {} };
  }
}
