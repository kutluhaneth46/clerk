import { CLERK, celoscan, celoscanTx, evidence, refusals, setupTxs, short } from "@/lib/clerk";

const rails = [
  {
    n: "01",
    title: "Signs in without the password",
    body: "Clerk opens my vendor dashboards through Agent Vault. Agent Vault types the login, Clerk only ever holds placeholder tokens, so a leaked prompt leaks nothing.",
    tone: "blue",
  },
  {
    n: "02",
    title: "Pays per request over x402",
    body: "When a check needs data or compute, Clerk pays for that one request in USD₮ on Celo through the native x402 facilitator. No accounts, no monthly plan.",
    tone: "red",
  },
  {
    n: "03",
    title: "Spends from my wallet, inside my limits",
    body: "Clerk acts from my Altana smart agentic wallet with a session key I grant: a daily cap, a contract allowlist and an expiry, enforced on chain. One transaction revokes it.",
    tone: "mint",
  },
];

export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
          <div>
            <p className="eyebrow">Agents Open for Business · Celo mainnet</p>
            <h1>
              Clerk does my vendor ops.
              <br />
              <span className="hl">It can&apos;t overspend.</span>
            </h1>
            <p className="lede">
              I run a handful of live projects and every one of them depends on vendors: hosting, data, RPC, model APIs. Clerk is
              the agent that checks them, pays for what the check needs and leaves a receipt for every cent, without ever holding
              my passwords or my treasury key.
            </p>
            <div className="cta-row">
              <a className="btn btn-primary" href="#evidence">See the evidence</a>
              <a className="btn" href={CLERK.repo} target="_blank" rel="noreferrer">Read the code</a>
            </div>
          </div>
          <Receipt />
        </div>
      </section>

      <section id="job" className="section">
        <div className="wrap">
          <p className="eyebrow">The job</p>
          <h2>A real user, a real job: KutluhanETH, every week.</h2>
          <div className="rails">
            {rails.map((r) => (
              <article key={r.n} className={`rail rail-${r.tone}`}>
                <span className="rail-n">{r.n}</span>
                <h3>{r.title}</h3>
                <p>{r.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="evidence" className="section">
        <div className="wrap">
          <p className="eyebrow">Evidence</p>
          <h2>Live on Celo mainnet, checked end to end.</h2>
          <p className="lede ev-lede">
            Named user KutluhanETH. Clerk signed in, paid, refused an over cap quote, and was revoked, all on Celo mainnet.
            Open any hash on Celoscan. Every transaction from my Altana agent wallet carries the tag {CLERK.tag}.
          </p>
          <div className="ev-grid">
            {evidence.map((e) => (
              <article key={e.title} className={`ev ev-${e.tone}`}>
                <span className="ev-status">{e.status}</span>
                <h3>{e.title}</h3>
                <p>{e.body}</p>
                {"hash" in e && e.hash ? (
                  <a className="ev-hash" href={celoscanTx(e.hash)} target="_blank" rel="noreferrer">
                    {short(e.hash)}
                  </a>
                ) : null}
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="policy" className="section section-ink">
        <div className="wrap policy-grid">
          <div>
            <p className="eyebrow eyebrow-light">Policy</p>
            <h2>The limits live on chain, not in a prompt.</h2>
            <p>
              Clerk checks every payment against the same policy before it signs, and the Altana wallet checks it again on chain.
              When Clerk hits the cap the payment is refused and the run stops. When I revoke the session, the next call reverts.
            </p>
          </div>
          <dl className="policy-card">
            <div><dt>Daily cap</dt><dd>{CLERK.policy.dailyCap}</dd></div>
            <div><dt>Per request</dt><dd>{CLERK.policy.perRequest}</dd></div>
            <div><dt>Expiry</dt><dd>{CLERK.policy.expiry}</dd></div>
            <div><dt>Relay fees</dt><dd>{CLERK.policy.fees}</dd></div>
            <div><dt>Allowlist</dt><dd>{CLERK.policy.allowlist.join(" · ")}</dd></div>
            <div><dt>Session</dt><dd><span className="pill">{CLERK.sessionUntil}</span></dd></div>
          </dl>
        </div>
      </section>

      <section id="ledger" className="section">
        <div className="wrap">
          <p className="eyebrow">Ledger</p>
          <h2>Every transaction carries my tag.</h2>
          <div className="ids">
            <Id label="Agent wallet" value={CLERK.agentWallet} href={celoscan(CLERK.agentWallet)} note="Altana smart agentic wallet" />
            <Id label="Session key" value={CLERK.sessionKey} note="Signs for Clerk, holds no funds" />
            <Id label="Attribution tag" value={CLERK.tag} note="ERC-8021, on every mainnet call" mono />
            <Id
              label="ERC-8004 identity"
              value={CLERK.erc8004AgentId ? `#${CLERK.erc8004AgentId}` : "Pending"}
              href={celoscan(CLERK.identityRegistry)}
              note="Identity Registry on Celo"
            />
            <Id label="ClerkLedger" value={CLERK.ledger} href={celoscan(CLERK.ledger)} note="One receipt per job, on Celo" />
            <Id label="Agent Vault wallet" value={CLERK.agentVaultWallet} href={celoscan(CLERK.agentVaultWallet)} note="Buy payments only" />
          </div>
          <div className="empty">
            <p><strong>Live on Celo mainnet.</strong> I signed in to huggingface.co through Agent Vault without seeing the password. Transactions from my Altana agent wallet each carry my tag. Clerk quotes every Buy route and refuses it locally when the price is over its 0.05 USD₮ per request cap, before any pay request is created. A 0.103 USD₮ YouTube transcript quote was refused that way, with no spend.</p>
            <ol className="txs">
              {setupTxs.map((t) => (
                <li key={t.hash}>
                  <span>{t.label}</span>
                  <a href={celoscanTx(t.hash)} target="_blank" rel="noreferrer">{short(t.hash)}</a>
                </li>
              ))}
              {refusals.map((t) => (
                <li key={t.at}>
                  <span>{t.label}. Spend {t.spend}, no pay request sent, {t.at}.</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>
    </>
  );
}

function Id({ label, value, note, href, mono }: { label: string; value: string; note: string; href?: string; mono?: boolean }) {
  const shown = value.startsWith("0x") && value.length === 42 ? short(value) : value;
  return (
    <div className="id">
      <span className="id-label">{label}</span>
      {href ? (
        <a className={`id-value ${mono ? "mono" : ""}`} href={href} target="_blank" rel="noreferrer" title={value}>
          {shown}
        </a>
      ) : (
        <span className={`id-value ${mono ? "mono" : ""}`} title={value}>{shown}</span>
      )}
      <span className="id-note">{note}</span>
    </div>
  );
}

function Receipt() {
  return (
    <figure className="receipt" aria-label="Receipt of a live Clerk run">
      <div className="receipt-head">
        <span>CLERK · OPS RUN</span>
        <span>LIVE</span>
      </div>
      <ul>
        <li><span>Sign in · huggingface.co</span><span className="ok">via Agent Vault</span></li>
        <li><span>x402 · Chainstack Celo RPC</span><span>0.01 USD₮</span></li>
        <li><span>x402 · YouTube transcript, Clerk 0.05 cap</span><span className="no">refused</span></li>
        <li><span>Finding · Agent Vault card cap 0.10</span><span>0.103 USD₮ paid</span></li>
        <li><span>Permit2 · capped allowance</span><span>0.50 USD₮</span></li>
        <li><span>Session key</span><span className="no">revoked</span></li>
      </ul>
      <div className="receipt-total">
        <span>Paid over x402</span>
        <span>0.113 USD₮</span>
      </div>
      <p className="receipt-foot">tag {CLERK.tag}</p>
    </figure>
  );
}
