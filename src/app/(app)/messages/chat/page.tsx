import { Suspense } from "react";
import { ChatRoom } from "@/components/chat-room";
import { Loading } from "@/components/load-states";

export const metadata = { title: "Chat" };

export default function Page() {
  return <Suspense fallback={<Loading />}><ChatRoom /></Suspense>;
}
