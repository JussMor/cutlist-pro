export type PanelRole =
  | "side"
  | "top"
  | "bottom"
  | "back"
  | "shelf"
  | "door"
  | "divider"
  | "drawer-front"
  | "drawer-side"
  | "drawer-back"
  | "drawer-bottom";

export interface BandingEdges {
  top: boolean;
  bottom: boolean;
  left: boolean;
  right: boolean;
}

export type GrainDirection = "horizontal" | "vertical" | "none";

export interface Panel {
  id: string;
  label: string;
  role: PanelRole;
  moduleId?: string;
  parentModuleId?: string;
  qty: number;
  L: number;
  W: number;
  banding: BandingEdges;
  stockSheetId?: number | null;
  grainDirection?: GrainDirection;
}

export interface StockSheet {
  odooId: number;
  name: string;
  qty: number;
  pricePerSheet: number;
  L: number;
  W: number;
  material: string;
}

export type GuillotineSplitPreference =
  | "vertical-first"
  | "horizontal-first"
  | "short-side-first"
  | "auto-best";

export interface CutStep {
  order: number;
  panelId: string;
  split: "vertical-first" | "horizontal-first";
  orientation: "vertical" | "horizontal";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  length: number;
}

export interface OptimizeRequestOptions {
  splitPreference?: GuillotineSplitPreference;
  /** Trimmed off every edge of each sheet before cutting (cm). */
  trimCm?: number;
}

export interface OptimizerComparisonEntry {
  splitPreference: "vertical-first" | "horizontal-first" | "short-side-first";
  sheetsUsed: number;
  wastePercent: number;
  totalCuts: number;
  totalCutLength: number;
}

export interface CutResultOptimizerMeta {
  requestedSplitPreference: GuillotineSplitPreference;
  appliedSplitPreference:
    | "vertical-first"
    | "horizontal-first"
    | "short-side-first";
  compared?: OptimizerComparisonEntry[];
}

export interface PlacedPanel {
  panelId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotated: boolean;
}

export interface PlacedSheet {
  sheet: StockSheet;
  placed: PlacedPanel[];
  cutSteps?: CutStep[];
}

export interface CostBreakdown {
  material: number;
  cutting: number;
  banding: number;
  margin: number;
  total: number;
}

export interface CutResult {
  sheets: PlacedSheet[];
  stats: {
    sheetsUsed: number;
    totalArea: number;
    wastedArea: number;
    wastePercent: number;
    totalCuts: number;
    totalCutLength: number;
    totalBandingLength: number;
    unplacedPanels: number;
  };
  totalCost?: CostBreakdown;
  optimizer?: CutResultOptimizerMeta;
}

export interface PricingConfig {
  costPerCut: number;
  costPerBandingMeter: number;
  bandingType: string;
  kerfCm: number;
  fitClearanceCm: number;
  trimAllowanceCm: number;
  backInsetCm: number;
  doorSystem: "overlay" | "inset";
  doorRevealCm: number;
  hingeCupDiameterMm: 35 | 26;
  drawerSystem: "side-mount" | "undermount";
  drawerSideClearanceCm: number;
  marginPercent: number;
}

export type MaterialMode = "single" | "mixed";
