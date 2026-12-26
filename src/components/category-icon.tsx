import { BedDouble, Bike, Bus, CableCar, Car, Footprints, Landmark, type LucideIcon, MapPin, Music, Plane, Ship, ShoppingBag, TrainFront, TramFront, Trees, Utensils } from "lucide-react";
import type { Item } from "@/lib/itinerary";

const icons: Record<string, LucideIcon> = { attraction: Landmark, restaurant: Utensils, accommodation: BedDouble, transportation: Car, shopping: ShoppingBag, entertainment: Music, outdoor: Trees, other: MapPin };
const modeIcons: Record<string, LucideIcon> = { flight: Plane, train: TrainFront, bus: Bus, metro: TramFront, cable: CableCar, boat: Ship, motorbike: Bike, walk: Footprints };

export function CategoryIcon({ item, size }: { item: Pick<Item, "category" | "details">; size: number }) {
  const Icon = (item.category === "transportation" && modeIcons[item.details.mode ?? ""]) || icons[item.category];
  return <Icon size={size} aria-hidden />;
}
