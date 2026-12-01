# Clerk

My ops agent on Celo. Clerk checks the vendors my live projects depend on, pays for what each check needs and leaves a receipt for every cent, without ever holding my passwords or my treasury key.

* **Signs in without the password.** Clerk opens my vendor dashboards through Agent Vault. It only ever holds placeholder tokens.
* **Pays per request over x402.** Data and compute are paid one request at a time in USD₮ through Celo's native x402 facilitator.
* **Spends from my wallet, inside my limits.** Clerk acts from my Altana smart agentic wallet with a session key I grant: a daily cap, a contract allowlist and an expiry, enforced on chain and revocable in one transaction.

Built for Agents Open for Business on Celo mainnet. Site: https://clerk.kutluhaneth.com

## Status

Live on Celo mainnet. Three setup transactions are out, each carries my tag and each was checked on chain:

* I registered my ERC-8004 identity as agent 10204, with the agent URI at clerk.kutluhaneth.com/agent.json.
* I deployed ClerkLedger at 0xe77648F2C7D3D3fc998a0A2520474AE6D77D26DC and set its USD₮ daily limit.
* I granted the session key its cap, allowlist and expiry.
* I registered the session key in Altana KeyStore so any third party can verify it.

Addresses and hashes are in `deployments/celo.json`. The three stages run from `agent/scripts/mainnet.ts`, one per run, and each one needs `CLERK_MAINNET=1`. Altana's grantSession does not tag by itself, so `agent/src/setup.ts` puts my tag on every intent it sends and refuses to send one without it.

## Layout

| Path | What it is |
| --- | --- |
| `agent/` | TypeScript agent: attribution guard, wallet clients, Altana client, payment policy, job model |
| `contracts/` | `ClerkLedger`, the receipt book with its own daily budget, and its Foundry tests |
| `web/` | Next.js site for clerk.kutluhaneth.com and the ERC-8004 registration file at `/agent.json` |

## Wallets

| Role | Address |
| --- | --- |
| Agent wallet, Altana, EIP-7702 | `0x3F6463b5A95b19A8ACE3364809a050B46a6d7600` |
| Session key, holds no funds | `0x3b1ff7666173A39e9681CAfadEa30d3f4A1E6F21` |

Keys are loaded at runtime from files outside the repo and are never printed or committed.

## Attribution

Every Celo mainnet transaction carries my ERC-8021 tag `celo_bdf6714bcd7b`.

* viem clients are built only through `createClerkWalletClient`, which adds the tag with `withAttribution`.
* `guardedTransport` wraps the RPC transport and refuses any transaction that does not end with the tag, before it leaves the process.
* Celo mainnet stays locked unless a run sets `CLERK_MAINNET=1`.
* The Altana client sets `appCode` to the same tag, so relayed intents carry it too, and `confirmTagged` reads the first transaction back with `verifyTx` and stops the run if the tag is missing.

## Run

```sh
# contracts
cd contracts && forge test

# agent
cd agent && npm install && npm test && npm run typecheck
npm run whoami   # read only: public addresses and balances

# site
cd web && npm install && npm run build
```

## Tests

* `contracts`: 13 tests, unit, fuzz and three invariants. 100% line, statement, branch and function coverage of `ClerkLedger`.
* `agent`: 16 tests covering the tag suffix, the transport guard, the mainnet lock, the Altana client and the payment policy.

## License

MIT
