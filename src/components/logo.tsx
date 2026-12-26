import Link from "next/link";

export function Logo({ href = "/", light = false }: { href?: string; light?: boolean }) {
  return (
    <Link href={href} className={`inline-flex items-center gap-2.5 font-display text-2xl font-bold tracking-tight ${light ? "text-white" : "text-ink"}`}>
      <svg viewBox="0 0 20 25" className="h-7" aria-hidden>
        <path d="M1 24V10a9 9 0 0 1 18 0v14z" fill="#fff" stroke="#12312c" strokeWidth="1.6" />
        <path d="M1 11v-1a9 9 0 0 1 18 0v1z" fill="#ffc62b" stroke="#12312c" strokeWidth="1.6" />
        <path d="M6 15h8M10 15v6" stroke="#12312c" strokeWidth="2.2" />
      </svg>
      Tosder
    </Link>
  );
}
