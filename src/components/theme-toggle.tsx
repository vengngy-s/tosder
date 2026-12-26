"use client";
import { Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { onDeviceChange, readTheme, saveTheme } from "@/lib/device";

const themes = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

export function ThemeToggle({ onPanel = false }: { onPanel?: boolean }) {
  const current = useSyncExternalStore(onDeviceChange, readTheme, () => "system");
  return (
    <div role="group" aria-label="Theme" className={`grid grid-cols-3 gap-1 rounded-xl p-1 ${onPanel ? "bg-black/20" : "bg-mist"}`}>
      {themes.map(({ value, label, icon: Icon }) => {
        const active = current === value;
        const idle = onPanel ? "text-white hover:bg-white/15" : "text-ink hover:bg-card/60";
        return (
          <button key={value} type="button" aria-pressed={active} onClick={() => saveTheme(value)}
            className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg text-xs font-semibold ${active ? "bg-white text-navy" : idle}`}>
            <Icon size={16} aria-hidden />{label}
          </button>
        );
      })}
    </div>
  );
}
