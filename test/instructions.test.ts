import { afterEach, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../src/server.js";
import { API_MODULES } from "../src/tools/docs.js";

const LIMIT = 4096;

const clients: Client[] = [];

async function connect(oauth: boolean): Promise<Client> {
  const [clientT, serverT] = InMemoryTransport.createLinkedPair();
  const server = createServer({ oauth });
  const client = new Client({ name: "instructions-test", version: "0" });
  await server.connect(serverT);
  await client.connect(clientT);
  clients.push(client);
  return client;
}

afterEach(async () => {
  await Promise.all(clients.splice(0).map((c) => c.close()));
});

describe.each([false, true])("server texts with oauth %s", (oauth) => {
  it("lists exactly the modules get_api_reference takes", async () => {
    const instructions = (await connect(oauth)).getInstructions() ?? "";
    expect(instructions.split("\n")).toContain(`API reference modules (get_api_reference): ${API_MODULES.join(", ")}.`);
  });

  it("keeps the instructions and every tool description within what Claude Code keeps", async () => {
    const client = await connect(oauth);
    expect((client.getInstructions() ?? "").length).toBeLessThanOrEqual(LIMIT);
    const { tools } = await client.listTools();
    for (const tool of tools) expect(tool.description?.length ?? 0, tool.name).toBeLessThanOrEqual(LIMIT);
  });
});
