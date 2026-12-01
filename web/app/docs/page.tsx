import type { Metadata } from "next";
import { CLERK, celoscan } from "@/lib/clerk";

export const metadata: Metadata = { title: "Docs · Clerk" };

export default function Docs() {
  return (
    <section className="section docs">
      <div className="wrap narrow">
        <p className="eyebrow">Docs</p>
        <h1>How Clerk works</h1>

        <h2>Wallets</h2>
        <p>
          Clerk has one agent wallet for everything: my Altana smart agentic wallet at <code>{CLERK.agentWallet}</code>. It is an
          EIP-7702 account, so I keep custody. Clerk never sees that key. It signs with a separate session key,{" "}
          <code>{CLERK.sessionKey}</code>, which holds no funds and only works inside the limits I grant.
        </p>

        <h2>Attribution</h2>
        <p>
          Every Celo mainnet call carries my ERC-8021 tag <code>{CLERK.tag}</code>. The tag is added in one place, where the
          wallet client is built, and a guard wraps the transport so any transaction without it is refused before it leaves the
          process. Calls through the Altana relay carry the same tag inside the signed intent. After the first transaction, Clerk
          reads it back with <code>verifyTx</code> and stops if the tag is missing.
        </p>

        <h2>Policy</h2>
        <ul>
          <li>Daily cap: {CLERK.policy.dailyCap}</li>
          <li>Per request cap: {CLERK.policy.perRequest}</li>
          <li>Expiry: {CLERK.policy.expiry}</li>
          <li>Relay fees: {CLERK.policy.fees}</li>
          <li>Allowlist: {CLERK.policy.allowlist.join(", ")}</li>
        </ul>
        <p>
          The same limits are checked three times: by Clerk before it signs, by the Altana wallet on chain, and by ClerkLedger,
          which keeps its own daily budget and records each payment once.
        </p>

        <h2>ClerkLedger</h2>
        <p>
          A small contract that stores one receipt per job: vendor, token, amount, payment reference and a hash of the report.
          A job id and a payment reference can each be used once, and the owner can pause it. 13 Foundry tests, including fuzz
          and invariant runs, cover every line.
        </p>

        <h2>Identity</h2>
        <p>
          Clerk is registered on the ERC-8004 Identity Registry on Celo at <code>{CLERK.identityRegistry}</code>, from the agent
          wallet. Its registration file is at <a href="/agent.json">/agent.json</a>.
        </p>

        <h2>Agent Vault</h2>
        <p>
          Clerk signs in to vendor sites through Agent Vault. I pointed it at huggingface.co. Agent Vault types the login,
          Clerk only ever holds placeholder tokens, and it never sees the password.
        </p>
        <p>
          Buy marketplace payments also go through Agent Vault, from a custodial wallet that can only pay Buy routes. I paid
          0.01 USD₮ for a Chainstack Celo RPC call over x402. Clerk now quotes every Buy route from the public catalog and
          checks that price against its own 0.05 USD₮ per request cap before any pay request is created. I ran the same
          0.103 USD₮ YouTube transcript quote with a 0.05 max; Clerk refused it with over_request_cap, no payment was
          created, and nothing was spent.
        </p>
        <p>
          Finding: earlier, after the first approval for that YouTube seller, Agent Vault settled a 0.103 USD₮ payment
          even though the agent card&apos;s per payment cap is 0.10. That is why Clerk enforces its own cap first. The
          settlement and the later Clerk refusal are both listed on the home page.
        </p>

        <h2>How to verify</h2>
        <p>
          A judge can follow this without spending anything. Open the Evidence cards on the home page, then open each
          Celoscan link. Confirm the Altana agent wallet transactions carry the tag <code>{CLERK.tag}</code>. Confirm
          agent #{CLERK.erc8004AgentId} at <a href="/agent.json">/agent.json</a>. The huggingface.co sign in used
          placeholder tokens only. Clerk refused the 0.103 USD₮ quote locally, so that refusal has no transaction hash
          and the Agent Vault balance did not move.
        </p>

        <h2>Status</h2>
        <p>
          Live on Celo mainnet. ClerkLedger is at <a href={celoscan(CLERK.ledger)}><code>{CLERK.ledger}</code></a> and Clerk is
          agent #{CLERK.erc8004AgentId} in the Identity Registry. I granted the session key, registered it in Altana KeyStore,
          approved a 0.50 USD₮ cap for Permit2, then revoked the key on the account and in KeyStore. The home page lists
          every transaction, and each one from my agent wallet carries my tag. The session is now revoked.
        </p>
      </div>
    </section>
  );
}
