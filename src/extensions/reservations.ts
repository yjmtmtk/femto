import { z } from "zod";

const identifier = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
export const cancellation = z.strictObject({
  reservationId: identifier,
  requestId: identifier,
});
export type Cancellation = z.infer<typeof cancellation>;
export type Receipt = {
  reservationId: string;
  sessionId: string;
  quantity: number;
  eventId: string;
};
export type Cancel = (actor: string, input: Cancellation) => Promise<Receipt>;
export const actionName = "cancel-reservation";
