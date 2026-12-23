import { readFile, writeFile } from "node:fs/promises";
const root = new URL("../", import.meta.url);
const read = (name: string) => readFile(new URL(name, root), "utf8");
// Keep the package independent of untracked files and local configuration.
const files = [
  "migrations/0001_records.sql",
  "migrations/0002_reservations.sql",
  "migrations/0003_audit.sql",
  "scripts/dev.ts",
  "scripts/local.ts",
  "scripts/migrate.ts",
  "scripts/keys.ts",
  "src/adapters/d1/reservations.ts",
  "src/adapters/d1/store.ts",
  "src/adapters/http/index.ts",
  "src/adapters/r2/files.ts",
  "src/core/access.ts",
  "src/core/page.ts",
  "src/core/records.ts",
  "src/extensions/forms.ts",
  "src/extensions/news.ts",
  "src/extensions/reservations.ts",
  "src/operations/action.ts",
  "src/operations/actions.ts",
  "src/operations/configuration.ts",
  "src/operations/customers.ts",
  "src/operations/index.ts",
  "src/operations/keys.ts",
  "src/operations/relations.ts",
  "src/worker.ts",
  "examples/access.json",
  "examples/env.sh",
  "examples/welcome.ts.txt",
  "docs/operations.md",
  "tsconfig.json",
  ".gitignore",
];
const template: Record<string, string> = {};
for (const file of files) template[file] = await read(file);
const pkg = JSON.parse(await read("package.json"));
const lock = JSON.parse(await read("package-lock.json"));
const pinned = (deps: object) =>
  Object.fromEntries(
    Object.keys(deps).map((name) => [
      name,
      lock.packages["node_modules/" + name].version,
    ]),
  );
template["package.json"] =
  JSON.stringify(
    {
      name: "femto-project",
      private: true,
      type: "module",
      femtoProject: 1,
      engines: pkg.engines,
      scripts: { dev: "node scripts/dev.ts", check: "tsc --noEmit" },
      dependencies: pinned(pkg.dependencies),
      devDependencies: pinned(pkg.devDependencies),
    },
    null,
    2,
  ) + "\n";
template["README.md"] =
  "# Femto project\n\nNode.js 24 で npm install、npm run check、npm run dev を実行します。開発用の顧客操作キーは .local/dev.token にあります。Git に追加しないでください。設定の詳細は [運用ガイド](docs/operations.md) を参照してください。\n";
await writeFile(
  new URL("cli/dist/starter.json", root),
  JSON.stringify(template),
);
