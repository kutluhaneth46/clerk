# Clerk

My ops agent on Celo. Clerk checks the vendors my live projects depend on, pays for what each check needs and leaves a receipt for every cent, without ever holding my passwords or my treasury key.

* **Signs in without the password.** Clerk opens my vendor dashboards through Agent Vault. It only ever holds placeholder tokens.
* **Pays per request over x402.** Data and compute are paid one request at a time in USD₮ through Celo's native x402 facilitator.
* **Spends from my wallet, inside my limits.** Clerk acts from my Altana smart agentic wallet with a session key I grant: a daily cap, a contract allowlist and an expiry, enforced on chain and revocable in one transaction.

Built for Agents Open for Business on Celo mainnet. Site: https://clerk.kutluhaneth.com

## Status

Live on Celo mainnet. Every transaction below was checked on chain. The ones from my Altana agent wallet each carry my tag.

* I registered my ERC-8004 identity as agent 10204, with the agent URI at clerk.kutluhaneth.com/agent.json.
* I deployed ClerkLedger at 0xe77648F2C7D3D3fc998a0A2520474AE6D77D26DC and set its USD₮ daily limit.
* I granted the session key its cap, allowlist and expiry, then registered it in Altana KeyStore.
* I signed in to huggingface.co through Agent Vault. Clerk only held placeholder tokens and never saw the password.
* I paid 0.01 USD₮ for a Chainstack Celo RPC call over x402 on Buy, from the Agent Vault wallet. Receipt: [0x7559874ed14b17a26cc650eb7def39ef5481468bd7548cbb5302e1bc07f2aab6](https://celoscan.io/tx/0x7559874ed14b17a26cc650eb7def39ef5481468bd7548cbb5302e1bc07f2aab6).
* Finding: I also called a YouTube transcript route priced at 0.103 USD₮, above the Agent Vault card's 0.10 per payment cap. After I approved that new seller, Agent Vault settled the payment instead of refusing it. Receipt: [0x9cb04c499d7776ca4e115533a1a5f58496b45c2a79e1c7d07417bb2fad360e07](https://celoscan.io/tx/0x9cb04c499d7776ca4e115533a1a5f58496b45c2a79e1c7d07417bb2fad360e07).
* That is why Clerk enforces its own 0.05 USD₮ per request cap first. I quoted the same 0.103 route with a 0.05 max, Clerk refused it locally with over_request_cap, no pay request was sent, and the Agent Vault balance stayed 0.237 USD₮.
* I approved a 0.50 USD₮ cap for Permit2 and set Permit2 as the session key's signature checker: [0x2bda607eb98f9a9bc1436fddc99a955526e6dc48cc49b3271cd58968baf3a080](https://celoscan.io/tx/0x2bda607eb98f9a9bc1436fddc99a955526e6dc48cc49b3271cd58968baf3a080).
* I revoked the session key on the account and in KeyStore, in one tagged transaction: [0xf57fc9f0e9056ef6f4975b4cac60e88f196e13d836865c3c9d34aa33e4ef2f94](https://celoscan.io/tx/0xf57fc9f0e9056ef6f4975b4cac60e88f196e13d836865c3c9d34aa33e4ef2f94). KeyStore now reports the key as invalid.

Addresses and hashes are in `deployments/celo.json`. Mainnet stages run from `agent/scripts/mainnet.ts`, one per run, and each one needs `CLERK_MAINNET=1`. Altana's grantSession and revokeSession do not tag by themselves, so `agent/src/setup.ts` puts my tag on every intent they send and refuses to send one without it. Agent Vault sign in and Buy payments run from `agent/scripts/av-signin.ts` and `agent/scripts/av-pay.ts`. The pay script quotes the route from the public Buy catalog and runs Clerk's policy first; a quote over the cap never reaches a pay request.

## Verify

A judge can check the live run without spending anything.

1. Open https://clerk.kutluhaneth.com and read the Evidence cards. The named user is KutluhanETH.
2. Open each Celoscan link. Transactions from the Altana agent wallet carry the tag `celo_bdf6714bcd7b`.
3. Open https://clerk.kutluhaneth.com/agent.json for ERC-8004 agent 10204.
4. The Agent Vault sign in used huggingface.co. Clerk only held placeholder tokens and never saw the password.
5. The 0.01 USD₮ Chainstack payment and the 0.103 USD₮ finding sit on the Agent Vault wallet. Clerk's own 0.05 cap refusal spent nothing, because no pay request was sent.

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
| Agent Vault wallet, Buy payments only | `0xfbd76edf2e43c20626c299d340f37aab80882473` |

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
