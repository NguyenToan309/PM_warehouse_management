// Compile-time type contract guard for WarehouseScene3D (frozen at M0).
// Do not modify unless SPEC_3D_DIGITAL_TWIN.md bumps version.
import type { ComponentProps } from "react";
import type {
  ColorMode,
  DemoTask,
  WarehouseScene3D,
} from "../../components/scene3d/WarehouseScene3D";
import type { WarehouseLocation } from "../../types/wms";

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
  ? true
  : false;
type Expect<T extends true> = T;

type FrozenProps = {
  locations: WarehouseLocation[];
  selectedLocation: WarehouseLocation | null;
  matchedLocationIds: Set<number>;
  focusLocation: WarehouseLocation | null;
  colorMode: ColorMode;
  levelFilter: string;
  showLabels: boolean;
  isPlaying: boolean;
  speed: number;
  demoTask: DemoTask | null;
  onSelectLocation: (loc: WarehouseLocation) => void;
};

export type _WarehouseScene3DContract = Expect<
  Equal<ComponentProps<typeof WarehouseScene3D>, FrozenProps>
>;
