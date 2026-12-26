import { Bell, Compass, House, Luggage, MessageCircle, Settings, UserRound, UsersRound } from "lucide-react";

export const navigation = [
  { href: "/dashboard", label: "Dashboard", short: "Home", icon: House, bottom: true },
  { href: "/trips", label: "My Trips", short: "My Trips", icon: Luggage, bottom: true },
  { href: "/group-trips", label: "Group Trips", short: "Groups", icon: UsersRound, bottom: true },
  { href: "/explore", label: "Explore", short: "Explore", icon: Compass, bottom: true },
  { href: "/notifications", label: "Notifications", short: "Alerts", icon: Bell, bottom: false },
  { href: "/messages", label: "Messages", short: "Chat", icon: MessageCircle, bottom: true },
  { href: "/profile", label: "My Profile", short: "Profile", icon: UserRound, bottom: false },
  { href: "/settings", label: "Settings", short: "Settings", icon: Settings, bottom: false },
] as const;
