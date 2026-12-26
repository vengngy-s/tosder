import Link from "next/link";
import { asset } from "@/lib/asset";

/** The light version, with white lettering, is for the blue panel and dark backgrounds. */
export function Logo({ href = "/", light = false }: { href?: string; light?: boolean }) {
  const image = (file: string, className = "") => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={asset(file)} alt="Tosder" width={546} height={144} className={`h-11 w-auto ${className}`} />
  );
  return (
    <Link href={href} className="inline-block shrink-0 rounded-lg">
      {light ? image("/logo-light.png") : <>{image("/logo.png", "dark:hidden")}{image("/logo-light.png", "hidden dark:block")}</>}
    </Link>
  );
}
