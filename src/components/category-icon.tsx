import {
  Bike,
  Camera,
  Car,
  Drill,
  HardHat,
  type LucideIcon,
  Music,
  Package,
  PartyPopper,
  Shirt,
  Sofa,
  Speaker,
  Tent,
  Tractor,
  Truck,
  Tv,
  Wrench,
} from "lucide-react";

/** Allow-listed icon names for categories (admins pick one of these keys). */
export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  package: Package,
  drill: Drill,
  wrench: Wrench,
  hardhat: HardHat,
  truck: Truck,
  car: Car,
  bike: Bike,
  camera: Camera,
  speaker: Speaker,
  music: Music,
  tv: Tv,
  party: PartyPopper,
  tent: Tent,
  sofa: Sofa,
  shirt: Shirt,
  tractor: Tractor,
};

export function CategoryIcon({ name, className }: { name: string; className?: string }) {
  const Icon = CATEGORY_ICONS[name] ?? Package;
  return <Icon className={className} aria-hidden />;
}
