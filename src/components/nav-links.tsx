"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { isCounted, UnreadBadge, UnreadText } from "./chats-provider";
import { navigation } from "./navigation";

const isActive = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

export function SideLinks() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {navigation.map(({ href, label, icon: Icon }) => {
        const active = isActive(path, href);
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}
            className={`flex min-h-10 items-center gap-3 rounded-lg px-3 font-semibold transition-colors ${active ? "bg-white text-navy" : "text-white hover:bg-white/15"}`}>
            <Icon size={20} strokeWidth={1.9} aria-hidden />{label}{isCounted(href) && <><UnreadText link={href} /><UnreadBadge link={href} className="ml-auto" /></>}
          </Link>
        );
      })}
    </nav>
  );
}

export function BottomLinks() {
  const path = usePathname();
  // A chat needs the bottom of the screen for writing. Its arrow leads back.
  if (isActive(path, "/messages/chat")) return null;
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
      {navigation.filter((item) => item.bottom).map(({ href, short, icon: Icon }) => {
        const active = isActive(path, href);
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}
            className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium ${active ? "text-link" : "text-muted"}`}>
            <span className={`relative rounded-full px-3.5 py-0.5 ${active ? "bg-cap text-night" : ""}`}><Icon size={21} strokeWidth={1.9} aria-hidden />{isCounted(href) && <UnreadBadge link={href} className="absolute -top-1.5 left-7" />}</span>
            <span>{short}{isCounted(href) && <UnreadText link={href} />}</span>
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
        <Link key={href} href={href} aria-current={isActive(path, href) ? "page" : undefined}
          className={`relative grid size-11 place-items-center rounded-lg ${isActive(path, href) ? "bg-cap text-night" : ""}`}>
          <Icon size={21} strokeWidth={1.9} aria-hidden /><span className="sr-only">{label}{isCounted(href) && <UnreadText link={href} />}</span>
          {isCounted(href) && <UnreadBadge link={href} className="absolute right-0 top-0" />}
        </Link>
      ))}
    </nav>
  );
}
