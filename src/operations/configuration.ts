import { credentials } from "../core/access.ts";
import { actionName } from "../extensions/reservations.ts";
import { collection, customer } from "./customers.ts";
export const configuration = credentials.refine((entries) =>
  entries.every(
    (actor) =>
      (!actor.actions || actor.actions.every((name) => name === actionName)) &&
      actor.grants.every(
        (g) =>
          g.collection === collection &&
          (!g.fields ||
            (g.fields.every((field) => Object.hasOwn(customer.shape, field)) &&
              (!g.allow.includes("search") ||
                g.fields.some((f) => f === "name" || f === "city")) &&
              (!g.allow.includes("create") || g.fields.includes("name")) &&
              (!g.allow.includes("update") ||
                g.fields.some((field) => !g.where || field !== "assignedTo")))),
      ),
  ),
);
