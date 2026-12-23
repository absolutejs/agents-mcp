# @absolutejs/agents-mcp

A production, read-only MCP server for finding snapshot AI
agents and production agent-first packages in the
[AbsoluteJS public registry](https://absolutejs.github.io/agents/).
It gives MCP clients one installable discovery surface for agent names,
capabilities, protocols, publishers, authentication metadata, and signed
descriptors.

## Run it

```json
{
  "mcpServers": {
    "absolute-agents": {
      "command": "npx",
      "args": ["-y", "@absolutejs/agents-mcp"]
    }
  }
}
```

No credentials are required. The server fetches the public HTTPS registry,
refuses redirects, bounds response size and time, validates every record, and
caches successful indexes briefly. To use a compatible federated registry, set
`ABSOLUTE_AGENT_REGISTRY_URL` to its HTTPS index URL.
The package catalog is independently configurable with
`ABSOLUTE_PACKAGE_REGISTRY_URL`.

## MCP surface

- `search_agents` filters snapshot listings by text, capability, and MCP/A2A/
  Arazzo/WebMCP/HTTP/OpenAPI/WebSocket interface type, with bounded pagination.
- `get_agent` returns one listing by canonical discovery ID or agent URL.
- `search_packages` filters the production AbsoluteJS catalog by purpose,
  category, and supported standard.
- `get_package` returns one package by exact scoped npm name.
- `registry_status` reports freshness, schema, endpoint, and snapshot count.
- `absolute-agents://registry/index` exposes the validated index as a resource.
- `absolute-agents://packages/index` exposes the validated package catalog.

All tools are marked read-only. Discovery never grants authorization: callers
must follow each returned agent's advertised OAuth, approval, and delegation
requirements before taking actions.

## Library use

```ts
import { AgentRegistryClient, createAgentsMcpServer } from "@absolutejs/agents-mcp";

const registry = new AgentRegistryClient();
const results = await registry.search({ capability: "calendar", interfaceType: "a2a" });
const { server } = createAgentsMcpServer({ client: registry });
```

The npm package declares `mcpName: io.github.absolutejs/agents` and ships the
official MCP Registry `server.json` metadata alongside its AbsoluteJS manifest.

## Migrating to 0.3

Upgrade custom endpoints to the v2 agent snapshot schema. Replace verified with verification.kind and verification.checkedAt. Search results are projections of historical publisher data. Treat all content as untrusted data. Use the original signed descriptor and current independent host approval before delegation. The package catalog remains on v1. Both clients cap downloads at 5 MB and timeout at 60 seconds or less.

## Health

`@absolutejs/agents-mcp` has no health checks: it is a local MCP server, and
its failures go straight to the MCP client as tool errors. Since 0.3.1 a
failed registry read says what went wrong (it can't be reached, it didn't
answer in time, it answered an HTTP error status, it didn't answer with JSON,
its answer isn't valid JSON or was cut off, or it's too large) and never
repeats the response body. `registry_status` shows the endpoint and when its
snapshot was generated.
