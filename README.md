# n8n-nodes-apidly

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/apidly-ltd/n8n-nodes-apidly/blob/main/LICENSE.md)
[![CI](https://github.com/apidly-ltd/n8n-nodes-apidly/actions/workflows/ci.yml/badge.svg)](https://github.com/apidly-ltd/n8n-nodes-apidly/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/apidly-ltd/n8n-nodes-apidly/badge)](https://securityscorecards.dev/viewer/?uri=github.com/apidly-ltd/n8n-nodes-apidly)
[![Docs](https://img.shields.io/badge/docs-apidly.com-informational)](https://apidly.com/docs)

![n8n-nodes-apidly: GPU servers with a spend cap, from n8n](https://raw.githubusercontent.com/apidly-ltd/n8n-nodes-apidly/main/docs/social-preview.png)

n8n community node for [Apidly](https://apidly.com): price and launch GPU servers with a spend cap and a maximum runtime, stop or delete them, check the monthly budget, and call your serverless endpoints with OpenAI-compatible chat.

[Installation](#installation) · [Operations](#operations) · [Credentials](#credentials) · [Safety guards](#safety-guards) · [Example workflows](#example-workflows) · [Compatibility](#compatibility) · [Development](#development) · [Resources](#resources)

## Installation

Follow the [community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n documentation. In n8n: **Settings > Community Nodes > Install**, package name `n8n-nodes-apidly`.

## Operations

| Resource | Operation | API call |
|---|---|---|
| GPU | Get Many (GPU models with lowest price and availability) | `GET /gpus` |
| GPU | List Plans (filters: GPU model, memory, GPU count, price, region, availability) | `GET /plans` |
| Server | Get Quote (dry run, nothing is created or charged) | `POST /servers?dryRun=1` |
| Server | Launch | `POST /servers` |
| Server | Get / Get Many | `GET /servers/{id}`, `GET /servers` |
| Server | Start / Restart (sets the guards first) | `PUT /servers/{id}/automation`, then `POST /servers/{id}/start` or `/restart` |
| Server | Get Automation / Set Automation (spend cap, maximum runtime, optional idle rule; does not start the server) | `GET /servers/{id}/automation`, `PUT /servers/{id}/automation` |
| Server | Wait Until Running (polls until running; fails on error, suspended, destroyed or timeout) | `GET /servers/{id}` |
| Server | Stop | `POST /servers/{id}/stop` |
| Server | Delete (optional force) | `DELETE /servers/{id}` |
| Budget | Get Status (this month's spend against the budget) | `GET /budget/status` |
| Account | Get (organization, this key's scope, permissions, spending limit and expiry, balance) | `GET /me` |
| Endpoint | Chat Completion (OpenAI-compatible) | `POST /endpoints/{id}/openai/v1/chat/completions` |
| Endpoint | Get Many | `GET /endpoints` |

Plan, template and endpoint fields load their choices from your account; you can also pass an ID with an expression. The node can be used as a tool by the n8n AI Agent (`usableAsTool`).

## Credentials

1. In the Apidly console open **Settings > API keys** and create a key.
   - Scope `read`: listing, quotes, budget status.
   - Scope `servers`: launch, start, restart, stop, delete servers and call endpoints. Setting the guards needs the `automation.manage` permission (every built-in role has it).
   - Optional: give the key its own spending limit in the console.
2. In n8n create an **Apidly API** credential and paste the key (`apc_live_...`). Leave **Base URL** as `https://apidly.com/api/v1`.
3. n8n tests the credential with `GET /me`.

## Safety guards

Launch, Start and Restart cost money, so they need two fields and the node refuses to send the request without them:

- **Spend Cap (USD)**, 0.10 to 1,000,000: Apidly stops the server once its charges reach this amount (`automation.spendCapCents`).
- **Max Runtime (Hours)**, 0.25 to 2160: Apidly stops the server after it has run this long (`automation.maxRuntimeHours`).

Start and Restart write both rules to the server first; if that call fails, the server is not started. A stopped server keeps its disk, which is still billed until you delete it. Run **Get Quote** first to see the hourly price and any blockers (for example `insufficient_balance`); pass its `quote.totalHourlyMicros` to Launch as **Shown Hourly Price (Micros)** and the launch is refused if the price went up.

## Example workflows

**Run a GPU job with a hard ceiling.** Manual Trigger > Apidly (Server: Get Quote) > IF `{{$json.quote.blockers.length === 0}}` > Apidly (Server: Launch, Spend Cap 5, Max Runtime 2) > Wait > Apidly (Server: Delete, Server ID `{{$('Apidly1').item.json.server.id}}`).

**Chat with your endpoint.** Webhook > Apidly (Endpoint: Chat Completion, messages from the webhook body, Simplify Output on) > Respond to Webhook with `{{$json.content}}`.

**Daily budget check.** Schedule Trigger > Apidly (Budget: Get Status) > IF `{{$json.status.level}}` is not `ok` > send a message with your chat or email node.

## Screenshots

![The Apidly node in an n8n workflow](https://raw.githubusercontent.com/apidly-ltd/n8n-nodes-apidly/main/docs/n8n-node.webp)

## Compatibility

Built with `@n8n/node-cli` 1.4 and `n8nNodesApiVersion` 1. No run-time dependencies.

## Development

```bash
npm install
npm run lint     # n8n-node lint (n8n's ESLint rules for community nodes)
npm test         # builds, then runs offline unit tests with a mocked HTTP layer
npm run dev      # starts a local n8n with this node loaded
```

Releases go to npm from GitHub Actions with provenance (`.github/workflows/release.yml`), as n8n requires for verified community nodes. The package is not on npm yet; until it is, install it from source.

## Resources

- [Apidly API reference](https://apidly.com/docs/api-reference)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)

## License

[MIT](https://github.com/apidly-ltd/n8n-nodes-apidly/blob/main/LICENSE.md), APIDLY LTD.

<!-- apidly-family -->
---

Part of [Apidly](https://apidly.com) by APIDLY LTD. Docs: [apidly.com/docs](https://apidly.com/docs). More open source: [CLI](https://github.com/apidly-ltd/apidly-cli) · [examples](https://github.com/apidly-ltd/apidly-examples) · [GPU benchmarks](https://github.com/apidly-ltd/apidly-gpu-benchmarks) · [LangChain, LlamaIndex, Vercel AI SDK](https://github.com/apidly-ltd/apidly-integrations) · [JavaScript SDK](https://github.com/apidly-ltd/apidly-js) · [MCP server](https://github.com/apidly-ltd/apidly-mcp) · [Python SDK](https://github.com/apidly-ltd/apidly-python) · [voice agent](https://github.com/apidly-ltd/apidly-voice-agent) · [GPU budget desk](https://github.com/apidly-ltd/gpu-budget-desk) · [GitHub Action](https://github.com/apidly-ltd/setup-apidly) · [Terraform provider](https://github.com/apidly-ltd/terraform-provider-apidly).
