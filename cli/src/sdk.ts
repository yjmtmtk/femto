import { client } from "./client.js";
export { ApiError, type Operation, type Description } from "./client.js";

export type CustomerData = {
  name: string;
  city?: string;
  assignedTo?: string;
  referrerId?: string;
};
export type Cursor = { createdAt: string; id: string };
export type Page<T> = { items: T[]; nextCursor: Cursor | null };
export interface Customer {
  id: string;
  collection: "customers";
  version: number;
  data: Partial<CustomerData>;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  relations?: {
    referrer: { id: string; data: Partial<Omit<CustomerData, "referrerId">> };
  };
}

export function createFemto(options: { token: string; url?: string }) {
  const api = client({ FEMTO_TOKEN: options.token, FEMTO_URL: options.url });
  return {
    describe: api.describe,
    customers: {
      page: (
        options: {
          limit?: number;
          cursor?: Cursor;
          filter?: { field: "name" | "city"; equals: string };
        } = {},
      ): Promise<Page<Customer>> =>
        api.run("customers", "records.page", undefined, options),
      list: (): Promise<Customer[]> => api.run("customers", "records.list"),
      get: (id: string): Promise<Customer> =>
        api.run("customers", "records.get", id),
      search: (field: "name" | "city", equals: string): Promise<Customer[]> =>
        api.run("customers", "records.search", undefined, { field, equals }),
      create: (data: CustomerData): Promise<Customer> =>
        api.run("customers", "records.create", undefined, { data }),
      update: (
        id: string,
        version: number,
        data: Partial<CustomerData>,
      ): Promise<Customer> =>
        api.run("customers", "records.update", id, { version, data }),
    },
    run: (name: string, input: Record<string, unknown>): Promise<unknown> =>
      api.run("actions", name, undefined, input),
  };
}
