import assert from "node:assert/strict";
import test from "node:test";
import { typescriptLoader } from "./helpers/load-typescript.mjs";

test("hot reload reuses each generated client class's instance and never disconnects another", async () => {
  const previousEnvironment = process.env.NODE_ENV;
  const previousClients = globalThis.prismaClients;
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
    delete globalThis.prismaClients;
    const old = reload(OldClient);
    assert.equal(reload(OldClient), old);
    // A regenerated schema gets its own client with the new fields.
    const current = reload(RegeneratedClient);
    assert.notEqual(current, old);
    assert.ok(current.fields.includes("endTime"));
    assert.equal(reload(RegeneratedClient), current);
    // Pages and route handlers load separate copies of the module: one bundle
    // making its client must not end the pool another bundle still uses.
    assert.equal(reload(OldClient), old);
    assert.equal(disconnected, 0);

    process.env.NODE_ENV = "production";
    assert.notEqual(reload(RegeneratedClient), current);
  } finally {
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
    if (previousClients === undefined) delete globalThis.prismaClients;
    else globalThis.prismaClients = previousClients;
  }
});
