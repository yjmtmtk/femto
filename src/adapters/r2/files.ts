import type { R2Bucket } from "@cloudflare/workers-types";
import type { Files } from "../../operations/action.ts";
export function files(bucket: R2Bucket): Files {
  return {
    async put(key, content) {
      await bucket.put(key, content, {
        httpMetadata: { contentType: "text/plain;charset=utf-8" },
      });
    },
    async get(key) {
      const file = await bucket.get(key);
      if (!file) throw new Error("Missing attachment");
      return file.text();
    },
  };
}
