"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { navigation } from "./navigation";

const isActive = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

export function SideLinks() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {navigation.map(({ href, label, icon: Icon }) => {
        const active = isActive(path, href);
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}
            className={`flex min-h-11 items-center gap-3 rounded-lg px-3 font-medium transition-colors ${active ? "bg-cap text-ink" : "text-white/85 hover:bg-white/10 hover:text-white"}`}>
            <Icon size={20} strokeWidth={1.9} aria-hidden />{label}
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomLinks() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
      {navigation.filter((item) => item.bottom).map(({ href, short, icon: Icon }) => {
        const active = isActive(path, href);
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}
            className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium ${active ? "text-forest" : "text-muted"}`}>
            <span className={`rounded-full px-3.5 py-0.5 ${active ? "bg-cap text-ink" : ""}`}><Icon size={21} strokeWidth={1.9} aria-hidden /></span>
            {short}
          </Link>
        );
      })}
    </nav>
  );
}

export function TopLinks() {
  const path = usePathname();
  return (
    <nav aria-label="Account" className="flex">
      {navigation.filter((item) => !item.bottom).map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} aria-label={label} aria-current={isActive(path, href) ? "page" : undefined}
          className={`grid size-11 place-items-center rounded-lg ${isActive(path, href) ? "bg-cap" : ""}`}>
          <Icon size={21} strokeWidth={1.9} aria-hidden />
        </Link>
      ))}
    </nav>
  );
}
