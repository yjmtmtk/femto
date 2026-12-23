import type { D1Database } from "@cloudflare/workers-types";
import { Failure } from "../../core/records.ts";
import {
  actionName,
  type Cancel,
  type Receipt,
} from "../../extensions/reservations.ts";

export function cancellations(db: D1Database): Cancel {
  return async (actor, { reservationId, requestId }) => {
    // Only the winning attempt inserts its fresh event ID. A replay reads the original receipt.
    const attempt = crypto.randomUUID();
    const key = [actor, actionName, requestId];
    const result = await db.batch<Receipt>([
      db
        .prepare(
          `INSERT INTO seat_returns(event_id,reservation_id,session_id,quantity,actor,operation,request_id)
 SELECT ?,id,session_id,quantity,?,?,? FROM reservations WHERE id=? AND state='active'
 ON CONFLICT(actor,operation,request_id) DO NOTHING`,
        )
        .bind(attempt, ...key, reservationId),
      db
        .prepare(
          `UPDATE reservations SET state='cancelled'
 WHERE id=(SELECT reservation_id FROM seat_returns WHERE event_id=?)`,
        )
        .bind(attempt),
      db
        .prepare(
          `UPDATE sessions SET available=available+(SELECT quantity FROM seat_returns WHERE event_id=?)
 WHERE id=(SELECT session_id FROM seat_returns WHERE event_id=?)`,
        )
        .bind(attempt, attempt),
      db
        .prepare(
          `INSERT INTO outbox(event_id,kind)
 SELECT event_id,'reservation.cancelled' FROM seat_returns WHERE event_id=?`,
        )
        .bind(attempt),
      db
        .prepare(
          `SELECT reservation_id AS reservationId,session_id AS sessionId,quantity,event_id AS eventId
 FROM seat_returns WHERE actor=? AND operation=? AND request_id=?`,
        )
        .bind(...key),
    ]);
    const receipt = result.at(-1)?.results[0];
    if (!receipt || receipt.reservationId !== reservationId)
      throw new Failure("conflict");
    return receipt;
  };
}

export type CancellationEvent = Receipt & { kind: string; attempts: number };
export async function deliverNext(
  db: D1Database,
  send: (event: CancellationEvent) => Promise<void>,
  now = Date.now(),
) {
  // A lease allows another worker to retry after failures or process exit.
  const claim = await db
    .prepare(
      `UPDATE outbox SET attempts=attempts+1,lease_until=?
 WHERE event_id=(SELECT event_id FROM outbox WHERE delivered_at IS NULL AND lease_until<=? ORDER BY lease_until,event_id LIMIT 1)
 RETURNING event_id AS eventId,kind,attempts`,
    )
    .bind(now + 60000, now)
    .first<Pick<CancellationEvent, "eventId" | "kind" | "attempts">>();
  if (!claim) return false;
  const receipt = await db
    .prepare(
      "SELECT reservation_id AS reservationId,session_id AS sessionId,quantity FROM seat_returns WHERE event_id=?",
    )
    .bind(claim.eventId)
    .first<Omit<Receipt, "eventId">>();
  if (!receipt) throw new Error("Missing receipt");
  await send({ ...receipt, ...claim });
  await db
    .prepare("UPDATE outbox SET delivered_at=? WHERE event_id=? AND attempts=?")
    .bind(now, claim.eventId, claim.attempts)
    .run();
  return true;
}
