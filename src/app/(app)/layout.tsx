import { AppShell } from "@/components/app-shell";
import { ChatsProvider } from "@/components/chats-provider";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <ChatsProvider><AppShell>{children}</AppShell></ChatsProvider>;
}
