import Link from "next/link";

export function Header() {
  return (
    <header className="header">
      <div className="wrap header-row">
        <Link href="/" className="brand" aria-label="Clerk home">
          <span className="brand-mark" aria-hidden="true">C</span>
          <span>Clerk</span>
        </Link>
        <nav aria-label="Main">
          <Link href="/#job">The job</Link>
          <Link href="/#evidence">Evidence</Link>
          <Link href="/#policy">Policy</Link>
          <Link href="/#ledger">Ledger</Link>
          <Link href="/docs">Docs</Link>
        </nav>
      </div>
    </header>
  );
}
