import { forms } from "../extensions/forms.ts";
import { actionName, cancellation } from "../extensions/reservations.ts";
import { news } from "../extensions/news.ts";
import { action } from "./action.ts";
export const actions = [
  action(
    actionName,
    "予約を取り消して返席する。再送時は同じ requestId を指定する",
    cancellation,
    "write",
    {
      type: "Receipt",
      fields: ["reservationId", "sessionId", "quantity", "eventId"],
    },
    ({ actor, cancel }, input) => cancel(actor.id, input),
  ),
  ...news,
  ...forms,
];
