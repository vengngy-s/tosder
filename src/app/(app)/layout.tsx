import { AppShell } from "@/components/app-shell";
import { ChatsProvider } from "@/components/chats-provider";
import { LocationProvider } from "@/components/location-provider";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <ChatsProvider><LocationProvider><AppShell>{children}</AppShell></LocationProvider></ChatsProvider>;
}
