import assert from "node:assert/strict";
import test from "node:test";
import { typescriptLoader } from "./helpers/load-typescript.mjs";

test("hot reload reuses the current client but replaces an instance from an older generated schema", async () => {
  const previousEnvironment = process.env.NODE_ENV;
  const previousClient = globalThis.prisma;
  const previousConstructor = globalThis.prismaConstructor;
  let disconnected = 0;
  class OldClient {
    fields = ["time"];
    async $disconnect() { disconnected++; }
  }
  class RegeneratedClient extends OldClient {
    fields = ["time", "endTime"];
  }
  function reload(Client) {
    return typescriptLoader({
      "@prisma/adapter-neon": { PrismaNeon: class {} },
      "@/generated/prisma/client": { PrismaClient: Client },
    })("db/prisma.ts").prisma;
  }

  try {
    process.env.NODE_ENV = "development";
    // Simulate the running app's legacy cache, which has no constructor marker.
    globalThis.prisma = new OldClient();
    delete globalThis.prismaConstructor;
    const current = reload(RegeneratedClient);
    assert.ok(current.fields.includes("endTime"));
    assert.equal(disconnected, 1);
    assert.equal(reload(RegeneratedClient), current);
    assert.equal(disconnected, 1);

    class NextGeneratedClient extends RegeneratedClient {}
    const next = reload(NextGeneratedClient);
    assert.notEqual(next, current);
    assert.equal(disconnected, 2);
    assert.equal(reload(NextGeneratedClient), next);

    process.env.NODE_ENV = "production";
    assert.notEqual(reload(NextGeneratedClient), next);
    assert.equal(globalThis.prisma, next);
  } finally {
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
    if (previousClient === undefined) delete globalThis.prisma;
    else globalThis.prisma = previousClient;
    if (previousConstructor === undefined) delete globalThis.prismaConstructor;
    else globalThis.prismaConstructor = previousConstructor;
  }
});
