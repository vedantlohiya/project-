import {
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  AlertCircle,
  AlertTriangle,
  Box,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crosshair,
  DoorOpen,
  Flame,
  Grid,
  Info,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RotateCcw,
  RotateCw,
  Route,
  Save,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import type {
  EventDetail,
  VenueElement,
  VenueElementType,
  VenueLayout,
} from "../../types/operations";
import { resetVenueLayout, saveVenueLayout } from "../../lib/api";
import { formatRelativeTimestamp } from "../../lib/format";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";

interface VenueDigitalTwinTabProps {
  event: EventDetail;
  onLayoutSaved: () => Promise<void>;
  onNotify: (tone: "success" | "error" | "info", text: string) => void;
}

const ELEMENT_META: Record<
  VenueElementType,
  {
    label: string;
    fill2d: string;
    stroke: string;
    isoTop: string;
    isoLeft: string;
    isoRight: string;
    defaultW: number;
    defaultD: number;
    defaultH: number;
    defaultSeats?: number;
  }
> = {
  stage: {
    label: "Main Stage",
    fill2d: "#242722",
    stroke: "#242722",
    isoTop: "#3A3E37",
    isoLeft: "#242722",
    isoRight: "#181A17",
    defaultW: 10,
    defaultD: 4.5,
    defaultH: 2.6,
  },
  seating: {
    label: "Seating",
    fill2d: "#E9ECE4",
    stroke: "#565E4A",
    isoTop: "#D5DDD0",
    isoLeft: "#9EA892",
    isoRight: "#78816A",
    defaultW: 8,
    defaultD: 7,
    defaultH: 0.9,
    defaultSeats: 180,
  },
  entrance: {
    label: "Entrance",
    fill2d: "#ECE9E0",
    stroke: "#242722",
    isoTop: "#DFDCD2",
    isoLeft: "#B7B3A6",
    isoRight: "#8E8A7E",
    defaultW: 5,
    defaultD: 1.5,
    defaultH: 2.4,
  },
  exit: {
    label: "Emergency Exit",
    fill2d: "#F7E8E3",
    stroke: "#D76543",
    isoTop: "#F0C3B4",
    isoLeft: "#D76543",
    isoRight: "#B5492B",
    defaultW: 1.5,
    defaultD: 3,
    defaultH: 2.4,
  },
  catering: {
    label: "Catering",
    fill2d: "#F6EDE0",
    stroke: "#A97126",
    isoTop: "#EAD4B3",
    isoLeft: "#C89249",
    isoRight: "#A97126",
    defaultW: 4,
    defaultD: 6,
    defaultH: 2.0,
  },
  equipment: {
    label: "Equipment",
    fill2d: "#E3E7EA",
    stroke: "#485863",
    isoTop: "#C6D0D6",
    isoLeft: "#7D8E99",
    isoRight: "#566570",
    defaultW: 4.5,
    defaultD: 2.5,
    defaultH: 1.6,
  },
};

function snapHalf(v: number): number {
  return Math.round(v * 2) / 2;
}

function getEffectiveBox(el: VenueElement) {
  const rotated = el.rotation === 90 || el.rotation === 270;
  return {
    x: el.x,
    y: el.y,
    w: rotated ? el.depth : el.width,
    d: rotated ? el.width : el.depth,
  };
}

function boxesIntersect(
  a: { x: number; y: number; w: number; d: number },
  b: { x: number; y: number; w: number; d: number },
  margin = 0
): boolean {
  return (
    a.x - margin < b.x + b.w &&
    a.x + a.w + margin > b.x &&
    a.y - margin < b.y + b.d &&
    a.y + a.d + margin > b.y
  );
}

type WarningSeverity = "critical" | "high" | "medium" | "low";
type WarningKind = "exit_clearance" | "exit_overlap" | "capacity" | "density" | "overlap";

interface RawVenueWarning {
  id: string;
  severity: WarningSeverity;
  kind: WarningKind;
  priorityRank: number;
  title: string;
  text: string;
  elementIds: string[];
  elementLabels: string[];
  groupKey?: string;
  groupTitle?: string;
  isVenueWide?: boolean;
}

interface GroupedVenueWarning {
  id: string;
  severity: WarningSeverity;
  kind: WarningKind;
  priorityRank: number;
  title: string;
  summary: string;
  count: number;
  isGroup: boolean;
  elementIds: string[];
  isVenueWide?: boolean;
  items: RawVenueWarning[];
}

const SEVERITY_ORDER: WarningSeverity[] = ["critical", "high", "medium", "low"];

const SEVERITY_RANK: Record<WarningSeverity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const SEVERITY_STYLE: Record<
  WarningSeverity,
  {
    label: string;
    badgeBg: string;
    badgeText: string;
    badgeBorder: string;
    tileAccent: string;
    dot: string;
  }
> = {
  critical: {
    label: "Critical",
    badgeBg: "bg-[#F7E8E3]",
    badgeText: "text-[#B5492B]",
    badgeBorder: "border-[#E3B5A6]",
    tileAccent: "text-[#B5492B]",
    dot: "bg-[#D76543]",
  },
  high: {
    label: "High",
    badgeBg: "bg-[#F8ECE4]",
    badgeText: "text-[#9A4D22]",
    badgeBorder: "border-[#E6C5AE]",
    tileAccent: "text-[#9A4D22]",
    dot: "bg-[#C86D3B]",
  },
  medium: {
    label: "Medium",
    badgeBg: "bg-[#F6EDE0]",
    badgeText: "text-[#8B5A19]",
    badgeBorder: "border-[#E5D0B1]",
    tileAccent: "text-[#8B5A19]",
    dot: "bg-[#A97126]",
  },
  low: {
    label: "Low",
    badgeBg: "bg-[#E9ECE4]",
    badgeText: "text-[#4A523F]",
    badgeBorder: "border-[#C9D1BE]",
    tileAccent: "text-[#4A523F]",
    dot: "bg-[#78816A]",
  },
};

function classifyOverlapSeverity(a: VenueElementType, b: VenueElementType): WarningSeverity {
  if (a === "exit" || b === "exit") return "critical";
  const primaryTypes: VenueElementType[] = ["stage", "entrance", "seating"];
  const aPrimary = primaryTypes.includes(a);
  const bPrimary = primaryTypes.includes(b);
  if (aPrimary && bPrimary) return "high";
  if (aPrimary || bPrimary) return "medium";
  return "low";
}

function getOverlapPairKey(a: VenueElementType, b: VenueElementType): {
  key: string;
  title: string;
} {
  const ordered = [a, b].sort();
  const labelA = ELEMENT_META[ordered[0]].label;
  const labelB = ELEMENT_META[ordered[1]].label;
  const title =
    ordered[0] === ordered[1]
      ? `${labelA} Overlaps`
      : `${labelA} & ${labelB} Overlaps`;
  return {
    key: `overlap-${ordered[0]}-${ordered[1]}`,
    title,
  };
}

function segmentIntersectsBox(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  box: { x: number; y: number; w: number; d: number }
): boolean {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  return (
    maxX > box.x + 0.1 &&
    minX < box.x + box.w - 0.1 &&
    maxY > box.y + 0.1 &&
    minY < box.y + box.d - 0.1
  );
}

interface HeatCell {
  x: number;
  y: number;
  w: number;
  d: number;
  level: "critical" | "high" | "medium" | "clear";
}

interface ExitRoutePath {
  id: string;
  fromId: string;
  fromLabel: string;
  toId: string;
  toLabel: string;
  points: [number, number][];
  blocked: boolean;
  blockedPoint: [number, number] | null;
}

export function VenueDigitalTwinTab({
  event,
  onLayoutSaved,
  onNotify,
}: VenueDigitalTwinTabProps) {
  const [layout, setLayout] = useState<VenueLayout>(() => ({
    ...event.venue_layout,
    elements: event.venue_layout.elements.map((e) => ({ ...e })),
  }));
  const [viewMode, setViewMode] = useState<"2d" | "3d">("2d");
  const [isoAngle, setIsoAngle] = useState<0 | 90 | 180 | 270>(0);
  const [selectedId, setSelectedId] = useState<string | null>(
    event.venue_layout.elements[0]?.id ?? null
  );
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showExitRoutes, setShowExitRoutes] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // Safety dashboard UI state
  const [warningSeverityFilter, setWarningSeverityFilter] = useState<
    "all" | WarningSeverity
  >("all");
  const [showAllWarnings, setShowAllWarnings] = useState(false);
  const [expandedGroupIds, setExpandedGroupIds] = useState<Record<string, boolean>>({});
  const [activeWarningId, setActiveWarningId] = useState<string | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const warningsSectionRef = useRef<HTMLElement | null>(null);
  const dragRef = useRef<{
    id: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const selectedElement =
    layout.elements.find((el) => el.id === selectedId) ?? null;

  const diagnostics = useMemo(() => {
    const roomArea = Math.max(1, layout.width_meters * layout.depth_meters);
    let occupiedArea = 0;
    let totalSeats = 0;
    const seatingIds: string[] = [];

    for (const el of layout.elements) {
      const box = getEffectiveBox(el);
      occupiedArea += box.w * box.d;
      if (el.type === "seating") {
        totalSeats += el.seats ?? Math.round(box.w * box.d * 2.2);
        seatingIds.push(el.id);
      }
    }

    const utilizationPct = Math.min(100, Math.round((occupiedArea / roomArea) * 100));
    const expected = event.summary.expected_attendees;
    const seatCoveragePct =
      expected > 0 ? Math.min(100, Math.round((totalSeats / expected) * 100)) : 100;
    const densityPerSqm = Number((expected / roomArea).toFixed(2));
    const sqmPerPerson = expected > 0 ? Number((roomArea / expected).toFixed(2)) : 0;

    const issueElementIds = new Set<string>();
    const warnings: RawVenueWarning[] = [];

    // Underlying validation logic preserved intact
    if (totalSeats < expected) {
      warnings.push({
        id: "cap-shortfall",
        severity: "high",
        kind: "capacity",
        priorityRank: 2,
        title: "Seating Capacity Shortfall",
        text: `Planned seating (${totalSeats}) is ${expected - totalSeats} seats below expected attendance (${expected}).`,
        elementIds: seatingIds,
        elementLabels: layout.elements
          .filter((e) => e.type === "seating")
          .map((e) => e.label),
      });
    }

    if (densityPerSqm > 1.35) {
      warnings.push({
        id: "density-high",
        severity: "medium",
        kind: "density",
        priorityRank: 4,
        title: "High Crowd Density",
        text: `Overcrowding risk: ${densityPerSqm} guests/m² (${sqmPerPerson} m²/person). Expand venue area or reduce headcount.`,
        elementIds: seatingIds,
        elementLabels: [],
        isVenueWide: true,
      });
    }

    const boxes = layout.elements.map((el) => ({ el, box: getEffectiveBox(el) }));
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const A = boxes[i];
        const B = boxes[j];
        if (boxesIntersect(A.box, B.box, -0.05)) {
          issueElementIds.add(A.el.id);
          issueElementIds.add(B.el.id);
          const isExitOverlap = A.el.type === "exit" || B.el.type === "exit";
          const exitItem = A.el.type === "exit" ? A : B;
          const otherItem = A.el.type === "exit" ? B : A;
          const severity = classifyOverlapSeverity(A.el.type, B.el.type);
          const pairInfo = getOverlapPairKey(A.el.type, B.el.type);

          warnings.push({
            id: `ov-${A.el.id}-${B.el.id}`,
            severity,
            kind: isExitOverlap ? "exit_overlap" : "overlap",
            priorityRank: isExitOverlap
              ? 0
              : severity === "high"
                ? 3
                : severity === "medium"
                  ? 5
                  : 6,
            title: isExitOverlap
              ? `${exitItem.el.label} Direct Obstruction`
              : `${A.el.label} & ${B.el.label} Overlap`,
            text: `Zone overlap between ${A.el.label} and ${B.el.label}.`,
            elementIds: [A.el.id, B.el.id],
            elementLabels: [A.el.label, B.el.label],
            groupKey: isExitOverlap
              ? `exit-obstruction-${exitItem.el.id}`
              : pairInfo.key,
            groupTitle: isExitOverlap
              ? `${exitItem.el.label} Obstruction & Clearance`
              : pairInfo.title,
          });
        } else if (A.el.type === "exit" || B.el.type === "exit") {
          const exitItem = A.el.type === "exit" ? A : B;
          const otherItem = A.el.type === "exit" ? B : A;
          if (otherItem.el.type !== "exit" && boxesIntersect(exitItem.box, otherItem.box, 1.8)) {
            issueElementIds.add(exitItem.el.id);
            issueElementIds.add(otherItem.el.id);
            warnings.push({
              id: `exit-${exitItem.el.id}-${otherItem.el.id}`,
              severity: "critical",
              kind: "exit_clearance",
              priorityRank: 1,
              title: `${exitItem.el.label} Clearance Blocked`,
              text: `${exitItem.el.label} clearance corridor (1.8m) is obstructed by ${otherItem.el.label}.`,
              elementIds: [exitItem.el.id, otherItem.el.id],
              elementLabels: [exitItem.el.label, otherItem.el.label],
              groupKey: `exit-obstruction-${exitItem.el.id}`,
              groupTitle: `${exitItem.el.label} Obstruction & Clearance`,
            });
          }
        }
      }
    }

    // Exact raw warning counts by severity (never reduced)
    const severityCounts: Record<WarningSeverity, number> = {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
    };
    for (const w of warnings) {
      severityCounts[w.severity] += 1;
    }

    // Group similar overlap warnings and same-exit obstructions for compact display
    // while keeping every single underlying warning accessible and counted accurately.
    const groupedMap = new Map<string, RawVenueWarning[]>();
    const standalone: RawVenueWarning[] = [];

    for (const w of warnings) {
      if (w.groupKey) {
        const list = groupedMap.get(w.groupKey) ?? [];
        list.push(w);
        groupedMap.set(w.groupKey, list);
      } else {
        standalone.push(w);
      }
    }

    const displayWarnings: GroupedVenueWarning[] = [];

    for (const w of standalone) {
      displayWarnings.push({
        id: w.id,
        severity: w.severity,
        kind: w.kind,
        priorityRank: w.priorityRank,
        title: w.title,
        summary: w.text,
        count: 1,
        isGroup: false,
        elementIds: w.elementIds,
        isVenueWide: w.isVenueWide,
        items: [w],
      });
    }

    for (const [groupKey, list] of groupedMap.entries()) {
      list.sort((a, b) => a.priorityRank - b.priorityRank);
      if (list.length === 1) {
        const w = list[0];
        displayWarnings.push({
          id: w.id,
          severity: w.severity,
          kind: w.kind,
          priorityRank: w.priorityRank,
          title: w.title,
          summary: w.text,
          count: 1,
          isGroup: false,
          elementIds: w.elementIds,
          isVenueWide: w.isVenueWide,
          items: [w],
        });
      } else {
        const top = list[0];
        const uniqueIds = Array.from(new Set(list.flatMap((i) => i.elementIds)));
        const uniqueLabels = Array.from(new Set(list.flatMap((i) => i.elementLabels)));
        const previewLabels = uniqueLabels.slice(0, 4).join(", ");
        const remainingLabels = uniqueLabels.length > 4 ? ` +${uniqueLabels.length - 4} more` : "";
        const isExitGroup =
          top.kind === "exit_clearance" || top.kind === "exit_overlap";

        displayWarnings.push({
          id: `grp-${groupKey}`,
          severity: top.severity,
          kind: top.kind,
          priorityRank: top.priorityRank,
          title: top.groupTitle ?? top.title,
          summary: isExitGroup
            ? `${list.length} obstructions affecting 1.8m egress clearance (${previewLabels}${remainingLabels}).`
            : `${list.length} zone overlaps across ${uniqueIds.length} elements (${previewLabels}${remainingLabels}).`,
          count: list.length,
          isGroup: true,
          elementIds: uniqueIds,
          items: list,
        });
      }
    }

    // Sort: Emergency exit obstructions/clearances first, then severity, then count descending
    displayWarnings.sort((a, b) => {
      if (a.priorityRank !== b.priorityRank) return a.priorityRank - b.priorityRank;
      if (SEVERITY_RANK[a.severity] !== SEVERITY_RANK[b.severity]) {
        return SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
      }
      return b.count - a.count;
    });

    // Identify blocked exits from actual exit clearance & direct exit overlap warnings
    const blockedExitIds = new Set<string>();
    for (const w of warnings) {
      if (w.kind === "exit_clearance" || w.kind === "exit_overlap") {
        for (const id of w.elementIds) {
          const el = layout.elements.find((e) => e.id === id);
          if (el?.type === "exit") blockedExitIds.add(el.id);
        }
      }
    }

    // Emergency Exit Route Visualization: compute nearest egress routes from seating/stage to emergency exits
    const exitBoxes = boxes.filter((b) => b.el.type === "exit");
    const seatingBoxes = boxes.filter((b) => b.el.type === "seating");
    const routeSources =
      seatingBoxes.length > 0
        ? seatingBoxes
        : boxes.filter((b) => b.el.type === "stage");

    const exitRoutes: ExitRoutePath[] = [];
    if (exitBoxes.length > 0) {
      for (const src of routeSources) {
        const sx = src.box.x + src.box.w / 2;
        const sy = src.box.y + src.box.d / 2;

        // Nearest emergency exit by Euclidean distance
        let nearest = exitBoxes[0];
        let bestDist = Infinity;
        for (const ex of exitBoxes) {
          const exCx = ex.box.x + ex.box.w / 2;
          const exCy = ex.box.y + ex.box.d / 2;
          const d = Math.hypot(exCx - sx, exCy - sy);
          if (d < bestDist) {
            bestDist = d;
            nearest = ex;
          }
        }

        const exX = nearest.box.x + nearest.box.w / 2;
        const exY = nearest.box.y + nearest.box.d / 2;

        const obstacles = boxes.filter(
          (b) =>
            b.el.id !== src.el.id &&
            b.el.id !== nearest.el.id &&
            b.el.type !== "entrance"
        );

        const evalLPath = (midX: number, midY: number) => {
          let hits = 0;
          let hitPt: [number, number] | null = null;
          for (const obs of obstacles) {
            if (
              segmentIntersectsBox(sx, sy, midX, midY, obs.box) ||
              segmentIntersectsBox(midX, midY, exX, exY, obs.box)
            ) {
              hits += 1;
              if (!hitPt) {
                hitPt = [obs.box.x + obs.box.w / 2, obs.box.y + obs.box.d / 2];
              }
            }
          }
          return { hits, hitPt };
        };

        const optA = evalLPath(exX, sy);
        const optB = evalLPath(sx, exY);
        const useA = optA.hits <= optB.hits;
        const midPt: [number, number] = useA ? [exX, sy] : [sx, exY];
        const chosen = useA ? optA : optB;
        const exitBlocked = blockedExitIds.has(nearest.el.id);
        const isBlocked = chosen.hits > 0 || exitBlocked;

        exitRoutes.push({
          id: `route-${src.el.id}-${nearest.el.id}`,
          fromId: src.el.id,
          fromLabel: src.el.label,
          toId: nearest.el.id,
          toLabel: nearest.el.label,
          points: [
            [sx, sy],
            midPt,
            [exX, exY],
          ],
          blocked: isBlocked,
          blockedPoint: chosen.hitPt ?? (exitBlocked ? [exX, exY] : null),
        });
      }
    }

    const blockedRoutesCount = exitRoutes.filter((r) => r.blocked).length;
    const clearRoutesCount = exitRoutes.length - blockedRoutesCount;
    const blockedPathwaysCount = Math.max(blockedExitIds.size, blockedRoutesCount);

    // Safety Heatmap: 2m × 2m spatial grid computed strictly from real overlaps, exit obstructions, and crowd density
    const heatCells: HeatCell[] = [];
    const step = 2;
    const isCrowdRisk = densityPerSqm > 1.35 || totalSeats < expected;
    for (let gx = 0; gx < layout.width_meters; gx += step) {
      for (let gy = 0; gy < layout.depth_meters; gy += step) {
        const cw = Math.min(step, layout.width_meters - gx);
        const cd = Math.min(step, layout.depth_meters - gy);
        const cellBox = { x: gx, y: gy, w: cw, d: cd };

        let overlapCount = 0;
        let inDenseSeating = false;
        let inBlockedExitZone = false;
        let inClearExitZone = false;

        for (const item of boxes) {
          if (boxesIntersect(cellBox, item.box, -0.05)) {
            overlapCount += 1;
            if (item.el.type === "seating" && isCrowdRisk) {
              inDenseSeating = true;
            }
          }
          if (item.el.type === "exit" && boxesIntersect(cellBox, item.box, 1.8)) {
            if (blockedExitIds.has(item.el.id)) {
              inBlockedExitZone = true;
            } else {
              inClearExitZone = true;
            }
          }
        }

        if (inBlockedExitZone || overlapCount >= 3) {
          heatCells.push({ x: gx, y: gy, w: cw, d: cd, level: "critical" });
        } else if (overlapCount === 2) {
          heatCells.push({ x: gx, y: gy, w: cw, d: cd, level: "high" });
        } else if (inDenseSeating) {
          heatCells.push({ x: gx, y: gy, w: cw, d: cd, level: "medium" });
        } else if (inClearExitZone) {
          heatCells.push({ x: gx, y: gy, w: cw, d: cd, level: "clear" });
        }
      }
    }

    return {
      roomArea,
      totalSeats,
      seatCoveragePct,
      utilizationPct,
      densityPerSqm,
      sqmPerPerson,
      issueElementIds,
      blockedExitIds,
      exitCount: exitBoxes.length,
      exitRoutes,
      blockedRoutesCount,
      clearRoutesCount,
      blockedPathwaysCount,
      heatCells,
      warnings,
      severityCounts,
      displayWarnings,
    };
  }, [layout, event.summary.expected_attendees]);

  // Smart Element Selection: warnings associated specifically with the currently selected element
  const selectedElementWarnings = useMemo(() => {
    if (!selectedElement) return [];
    return diagnostics.warnings.filter((w) =>
      w.elementIds.includes(selectedElement.id)
    );
  }, [selectedElement, diagnostics.warnings]);

  // Resolve currently highlighted warning (supports clicking either a grouped row or a sub-warning)
  const activeWarningHighlight = useMemo(() => {
    if (!activeWarningId) return null;
    for (const grp of diagnostics.displayWarnings) {
      if (grp.id === activeWarningId) {
        return {
          id: grp.id,
          title: grp.title,
          severity: grp.severity,
          elementIds: new Set(grp.elementIds),
          isVenueWide: Boolean(grp.isVenueWide),
        };
      }
      for (const sub of grp.items) {
        if (sub.id === activeWarningId) {
          return {
            id: sub.id,
            title: sub.title,
            severity: sub.severity,
            elementIds: new Set(sub.elementIds),
            isVenueWide: Boolean(sub.isVenueWide),
          };
        }
      }
    }
    return null;
  }, [activeWarningId, diagnostics.displayWarnings]);

  const filteredDisplayWarnings = useMemo(() => {
    if (warningSeverityFilter === "all") return diagnostics.displayWarnings;
    return diagnostics.displayWarnings.filter(
      (w) => w.severity === warningSeverityFilter
    );
  }, [diagnostics.displayWarnings, warningSeverityFilter]);

  const filteredRawCount = useMemo(
    () => filteredDisplayWarnings.reduce((sum, g) => sum + g.count, 0),
    [filteredDisplayWarnings]
  );

  const visibleDisplayWarnings = showAllWarnings
    ? filteredDisplayWarnings
    : filteredDisplayWarnings.slice(0, 5);

  const hiddenGroupCount = Math.max(
    0,
    filteredDisplayWarnings.length - visibleDisplayWarnings.length
  );

  const hasGroupedWarnings = filteredDisplayWarnings.some((g) => g.isGroup);
  const allGroupsExpanded =
    hasGroupedWarnings &&
    filteredDisplayWarnings
      .filter((g) => g.isGroup)
      .every((g) => Boolean(expandedGroupIds[g.id]));

  const isExpandedView =
    filteredDisplayWarnings.length > 5
      ? showAllWarnings
      : allGroupsExpanded;

  function handleToggleViewAll() {
    if (isExpandedView) {
      setShowAllWarnings(false);
      setExpandedGroupIds({});
    } else {
      setShowAllWarnings(true);
      const nextExpanded: Record<string, boolean> = {};
      for (const g of filteredDisplayWarnings) {
        if (g.isGroup) nextExpanded[g.id] = true;
      }
      setExpandedGroupIds(nextExpanded);
    }
  }

  function toggleWarningSelection(
    warningId: string,
    elementIds: string[]
  ) {
    setActiveWarningId((prev) => {
      if (prev === warningId) return null;
      if (elementIds.length > 0) {
        setSelectedId(elementIds[0]);
      }
      return warningId;
    });
  }

  function toggleGroupExpand(groupId: string) {
    setExpandedGroupIds((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  }

  function updateElement(id: string, patch: Partial<VenueElement>) {
    setLayout((prev) => ({
      ...prev,
      elements: prev.elements.map((el) => {
        if (el.id !== id) return el;
        const next = { ...el, ...patch };
        const box = getEffectiveBox(next);
        next.x = snapHalf(Math.max(0, Math.min(prev.width_meters - box.w, next.x)));
        next.y = snapHalf(Math.max(0, Math.min(prev.depth_meters - box.d, next.y)));
        return next;
      }),
    }));
    setDirty(true);
  }

  function handleAddElement(type: VenueElementType) {
    const meta = ELEMENT_META[type];
    const count = layout.elements.filter((e) => e.type === type).length + 1;
    const newEl: VenueElement = {
      id: `el-${type}-${Date.now()}`,
      type,
      label: `${meta.label} ${count}`,
      x: snapHalf(Math.max(1, (layout.width_meters - meta.defaultW) / 2)),
      y: snapHalf(Math.max(1, (layout.depth_meters - meta.defaultD) / 2)),
      width: Math.min(meta.defaultW, layout.width_meters - 1),
      depth: Math.min(meta.defaultD, layout.depth_meters - 1),
      height: meta.defaultH,
      rotation: 0,
      seats: meta.defaultSeats,
    };
    setLayout((prev) => ({ ...prev, elements: [...prev.elements, newEl] }));
    setSelectedId(newEl.id);
    setInspectorOpen(true);
    setDirty(true);
  }

  function handleDeleteElement(id: string) {
    setLayout((prev) => ({
      ...prev,
      elements: prev.elements.filter((el) => el.id !== id),
    }));
    if (selectedId === id) {
      setSelectedId(null);
    }
    setDirty(true);
  }

  function handleRotateSelected() {
    if (!selectedElement) return;
    const nextRot = ((selectedElement.rotation + 90) % 360) as 0 | 90 | 180 | 270;
    updateElement(selectedElement.id, { rotation: nextRot });
  }

  async function handleSave() {
    setSaving(true);
    try {
      const saved = await saveVenueLayout(event.summary.id, layout);
      setLayout(saved);
      setDirty(false);
      await onLayoutSaved();
      onNotify("success", "Venue layout saved.");
    } catch (err: unknown) {
      onNotify("error", err instanceof Error ? err.message : "Failed to save layout.");
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    setSaving(true);
    try {
      const fresh = await resetVenueLayout(event.summary.id);
      setLayout(fresh);
      setSelectedId(fresh.elements[0]?.id ?? null);
      setDirty(false);
      await onLayoutSaved();
      onNotify("info", "Layout reset to venue default.");
    } catch (err: unknown) {
      onNotify("error", err instanceof Error ? err.message : "Failed to reset layout.");
    } finally {
      setSaving(false);
    }
  }

  // 2D SVG Coordinate Mapping
  const svgPad = 38;
  const pxPerMeter = 20;
  const vbW = layout.width_meters * pxPerMeter + svgPad * 2;
  const vbH = layout.depth_meters * pxPerMeter + svgPad * 2;

  function clientToMeters(clientX: number, clientY: number) {
    const svg = svgRef.current;
    if (!svg) return { mx: 0, my: 0 };
    const rect = svg.getBoundingClientRect();
    const sx = ((clientX - rect.left) / rect.width) * vbW;
    const sy = ((clientY - rect.top) / rect.height) * vbH;
    return {
      mx: (sx - svgPad) / pxPerMeter,
      my: (sy - svgPad) / pxPerMeter,
    };
  }

  function handlePointerDownEl(e: ReactPointerEvent, el: VenueElement) {
    e.stopPropagation();
    setSelectedId(el.id);
    const { mx, my } = clientToMeters(e.clientX, e.clientY);
    dragRef.current = {
      id: el.id,
      offsetX: mx - el.x,
      offsetY: my - el.y,
    };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  }

  function handlePointerMoveSvg(e: ReactPointerEvent) {
    if (!dragRef.current) return;
    const { id, offsetX, offsetY } = dragRef.current;
    const { mx, my } = clientToMeters(e.clientX, e.clientY);
    updateElement(id, {
      x: snapHalf(mx - offsetX),
      y: snapHalf(my - offsetY),
    });
  }

  function handlePointerUpSvg() {
    dragRef.current = null;
  }

  // Isometric 3D Projection Math tuned for tall wide viewport
  const isoScene = useMemo(() => {
    const W = layout.width_meters;
    const D = layout.depth_meters;
    const rotatedRoom = isoAngle === 90 || isoAngle === 270;
    const rw = rotatedRoom ? D : W;
    const rd = rotatedRoom ? W : D;

    const rotPt = (x: number, y: number): [number, number] => {
      if (isoAngle === 0) return [x, y];
      if (isoAngle === 90) return [D - y, x];
      if (isoAngle === 180) return [W - x, D - y];
      return [y, W - x];
    };

    const span = Math.max(rw + rd, 32);
    const scaleX = Math.min(14.5, 430 / span);
    const scaleY = scaleX * 0.54;
    const scaleZ = scaleX * 1.15;
    const originX = 430 + ((rd - rw) * scaleX) / 2;
    const originY = 92;

    const project = (rx: number, ry: number, rz: number): [number, number] => [
      originX + (rx - ry) * scaleX,
      originY + (rx + ry) * scaleY - rz * scaleZ,
    ];

    const floorPts = [
      project(0, 0, 0),
      project(rw, 0, 0),
      project(rw, rd, 0),
      project(0, rd, 0),
    ]
      .map((p) => p.join(","))
      .join(" ");

    const backWallLeft = [
      project(0, 0, 0),
      project(rw, 0, 0),
      project(rw, 0, 3.2),
      project(0, 0, 3.2),
    ]
      .map((p) => p.join(","))
      .join(" ");

    const backWallRight = [
      project(0, 0, 0),
      project(0, rd, 0),
      project(0, rd, 3.2),
      project(0, 0, 3.2),
    ]
      .map((p) => p.join(","))
      .join(" ");

    const prisms = layout.elements
      .map((el) => {
        const box = getEffectiveBox(el);
        const corners = [
          rotPt(box.x, box.y),
          rotPt(box.x + box.w, box.y),
          rotPt(box.x + box.w, box.y + box.d),
          rotPt(box.x, box.y + box.d),
        ];
        const minX = Math.min(...corners.map((c) => c[0]));
        const maxX = Math.max(...corners.map((c) => c[0]));
        const minY = Math.min(...corners.map((c) => c[1]));
        const maxY = Math.max(...corners.map((c) => c[1]));
        const h = el.height;

        const top = [
          project(minX, minY, h),
          project(maxX, minY, h),
          project(maxX, maxY, h),
          project(minX, maxY, h),
        ]
          .map((p) => p.join(","))
          .join(" ");

        const leftFace = [
          project(minX, maxY, 0),
          project(maxX, maxY, 0),
          project(maxX, maxY, h),
          project(minX, maxY, h),
        ]
          .map((p) => p.join(","))
          .join(" ");

        const rightFace = [
          project(maxX, minY, 0),
          project(maxX, maxY, 0),
          project(maxX, maxY, h),
          project(maxX, minY, h),
        ]
          .map((p) => p.join(","))
          .join(" ");

        const labelPos = project((minX + maxX) / 2, (minY + maxY) / 2, h);
        const depthKey = (minX + maxX) / 2 + (minY + maxY) / 2;

        return { el, top, leftFace, rightFace, labelPos, depthKey };
      })
      .sort((a, b) => a.depthKey - b.depthKey);

    const gridLines: { x1: number; y1: number; x2: number; y2: number }[] = [];
    for (let x = 4; x < rw; x += 4) {
      const [x1, y1] = project(x, 0, 0);
      const [x2, y2] = project(x, rd, 0);
      gridLines.push({ x1, y1, x2, y2 });
    }
    for (let y = 4; y < rd; y += 4) {
      const [x1, y1] = project(0, y, 0);
      const [x2, y2] = project(rw, y, 0);
      gridLines.push({ x1, y1, x2, y2 });
    }

    const isoHeatPolys = diagnostics.heatCells.map((cell) => {
      const corners = [
        rotPt(cell.x, cell.y),
        rotPt(cell.x + cell.w, cell.y),
        rotPt(cell.x + cell.w, cell.y + cell.d),
        rotPt(cell.x, cell.y + cell.d),
      ];
      const pts = corners
        .map(([cx, cy]) => project(cx, cy, 0.03).join(","))
        .join(" ");
      return { pts, level: cell.level };
    });

    const isoRoutes = diagnostics.exitRoutes.map((route) => {
      const pts = route.points
        .map(([rx, ry]) => {
          const [px, py] = rotPt(rx, ry);
          return project(px, py, 0.1).join(",");
        })
        .join(" ");
      const endRaw = rotPt(
        route.points[route.points.length - 1][0],
        route.points[route.points.length - 1][1]
      );
      const endPt = project(endRaw[0], endRaw[1], 0.15);
      return { id: route.id, pts, blocked: route.blocked, endPt };
    });

    return {
      floorPts,
      backWallLeft,
      backWallRight,
      prisms,
      gridLines,
      isoHeatPolys,
      isoRoutes,
    };
  }, [layout, isoAngle, diagnostics.heatCells, diagnostics.exitRoutes]);

  const inputClass =
    "w-full bg-[#FAF9F5] border border-[#DCD9D0] rounded-[6px] px-2.5 py-1.5 text-xs text-[#242722] font-mono-num focus:outline-none focus:border-[#242722]";

  return (
    <div className="space-y-5">
      {/* 4. Venue Validation Summary Dashboard */}
      <section
        aria-label="Venue validation summary"
        className="surface-card grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-[#DCD9D0] overflow-hidden"
      >
        {/* Venue Capacity */}
        <div className="p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#62665E]">
              Venue Capacity
            </span>
            <span className="font-mono-num text-[10px] text-[#53574F]">
              {diagnostics.seatCoveragePct}%
            </span>
          </div>
          <div
            className={`mt-1 font-mono-num text-xl font-medium ${
              diagnostics.totalSeats < event.summary.expected_attendees
                ? "text-[#D76543]"
                : "text-[#565E4A]"
            }`}
          >
            {diagnostics.totalSeats}
            <span className="text-xs text-[#62665E]">
              /{event.summary.expected_attendees}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full bg-[#ECE9E0] rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                diagnostics.totalSeats < event.summary.expected_attendees
                  ? "bg-[#D76543]"
                  : "bg-[#78816A]"
              }`}
              style={{ width: `${diagnostics.seatCoveragePct}%` }}
            />
          </div>
        </div>

        {/* Total Elements */}
        <div className="p-4 border-l border-[#DCD9D0] lg:border-l-0">
          <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#62665E]">
            Total Elements
          </span>
          <div className="mt-1 font-mono-num text-xl font-medium text-[#242722]">
            {layout.elements.length}
            <span className="text-xs text-[#62665E] font-normal"> zones</span>
          </div>
          <div className="font-mono-num text-[11px] text-[#62665E]">
            {diagnostics.exitCount} {diagnostics.exitCount === 1 ? "exit" : "exits"} ·{" "}
            {diagnostics.roomArea} m² ({layout.width_meters}×{layout.depth_meters}m)
          </div>
        </div>

        {/* Blocked Pathways */}
        <div className="p-4">
          <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#62665E]">
            Blocked Pathways
          </span>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`font-mono-num text-xl font-medium ${
                diagnostics.blockedPathwaysCount > 0 ? "text-[#D76543]" : "text-[#565E4A]"
              }`}
            >
              {diagnostics.blockedPathwaysCount}
            </span>
            <span className="text-xs text-[#62665E]">
              {diagnostics.blockedPathwaysCount === 0 ? "all clear" : "obstructed"}
            </span>
          </div>
          <div className="font-mono-num text-[11px] text-[#62665E]">
            {diagnostics.clearRoutesCount}/{diagnostics.exitRoutes.length} egress routes clear
          </div>
        </div>

        {/* Space Utilization & Crowd Density */}
        <div className="p-4 border-l border-[#DCD9D0] lg:border-l-0">
          <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#62665E]">
            Density &amp; Space
          </span>
          <div
            className={`mt-1 font-mono-num text-xl font-medium ${
              diagnostics.densityPerSqm > 1.35 ? "text-[#A97126]" : "text-[#242722]"
            }`}
          >
            {diagnostics.densityPerSqm}
            <span className="text-xs text-[#62665E]"> /m²</span>
          </div>
          <div className="font-mono-num text-[11px] text-[#62665E]">
            {diagnostics.utilizationPct}% utilized · {diagnostics.sqmPerPerson} m²/guest
          </div>
        </div>

        {/* Unresolved Warnings */}
        <div className="p-4 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#62665E]">
              Unresolved Warnings
            </span>
            {diagnostics.warnings.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  warningsSectionRef.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "nearest",
                  })
                }
                className="font-mono-num text-[10px] text-[#B5492B] hover:underline cursor-pointer"
              >
                Inspect
              </button>
            )}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {diagnostics.warnings.length === 0 ? (
              <Badge tone="olive">
                <CheckCircle2 className="w-3.5 h-3.5" />
                0 Warnings
              </Badge>
            ) : (
              <Badge
                tone={diagnostics.severityCounts.critical > 0 ? "burnt" : "ochre"}
              >
                {diagnostics.severityCounts.critical > 0 ? (
                  <ShieldAlert className="w-3.5 h-3.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" />
                )}
                {diagnostics.warnings.length} Active
              </Badge>
            )}
          </div>
          {diagnostics.warnings.length > 0 && (
            <div className="mt-1 font-mono-num text-[10px] text-[#53574F]">
              C:{diagnostics.severityCounts.critical} · H:{diagnostics.severityCounts.high} ·
              M:{diagnostics.severityCounts.medium} · L:{diagnostics.severityCounts.low}
            </div>
          )}
        </div>
      </section>

      {/* Main Full-Width Spatial Canvas + Collapsible Inspector Panel */}
      <div className="flex flex-col xl:flex-row gap-5 items-stretch">
        <div className="flex-1 min-w-0 surface-card overflow-hidden flex flex-col">
          {/* Primary Toolbar */}
          <div className="px-4 py-3 border-b border-[#DCD9D0] bg-[#F4F2EC]/75 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 bg-[#ECE9E0] p-1 rounded-[7px] border border-[#DCD9D0]">
                <button
                  type="button"
                  onClick={() => setViewMode("2d")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-[5px] transition-colors cursor-pointer whitespace-nowrap ${
                    viewMode === "2d"
                      ? "bg-[#FAF9F5] text-[#242722] shadow-xs"
                      : "text-[#53574F] hover:text-[#242722]"
                  }`}
                >
                  <Grid className="w-3.5 h-3.5" />
                  2D Floorplan
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("3d")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-[5px] transition-colors cursor-pointer whitespace-nowrap ${
                    viewMode === "3d"
                      ? "bg-[#FAF9F5] text-[#242722] shadow-xs"
                      : "text-[#53574F] hover:text-[#242722]"
                  }`}
                >
                  <Box className="w-3.5 h-3.5" />
                  3D Isometric
                </button>
              </div>

              {viewMode === "3d" && (
                <div className="flex items-center gap-1 bg-[#ECE9E0] p-1 rounded-[7px] border border-[#DCD9D0]">
                  {(
                    [
                      [0, "NE"],
                      [90, "SE"],
                      [180, "SW"],
                      [270, "NW"],
                    ] as const
                  ).map(([deg, label]) => (
                    <button
                      key={deg}
                      type="button"
                      onClick={() => setIsoAngle(deg)}
                      className={`px-2 py-0.5 font-mono-num text-[11px] rounded-[4px] cursor-pointer ${
                        isoAngle === deg
                          ? "bg-[#242722] text-[#FAF9F5]"
                          : "text-[#53574F] hover:text-[#242722]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowHeatmap((v) => !v)}
                aria-pressed={showHeatmap}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  showHeatmap
                    ? "bg-[#F7E8E3] border-[#D76543] text-[#B5492B]"
                    : "bg-[#FAF9F5] border-[#DCD9D0] text-[#53574F] hover:text-[#242722]"
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                Safety Heatmap
              </button>

              <button
                type="button"
                onClick={() => setShowExitRoutes((v) => !v)}
                aria-pressed={showExitRoutes}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  showExitRoutes
                    ? "bg-[#E9ECE4] border-[#78816A] text-[#4A523F]"
                    : "bg-[#FAF9F5] border-[#DCD9D0] text-[#53574F] hover:text-[#242722]"
                }`}
              >
                <Route className="w-3.5 h-3.5" />
                Exit Routes
              </button>

              <Button
                size="sm"
                variant={inspectorOpen ? "primary" : "secondary"}
                onClick={() => setInspectorOpen((open) => !open)}
              >
                {inspectorOpen ? (
                  <PanelRightClose className="w-3.5 h-3.5" />
                ) : (
                  <PanelRightOpen className="w-3.5 h-3.5" />
                )}
                {inspectorOpen ? "Hide Editor" : "Edit Zones"}
              </Button>

              <Button
                size="sm"
                variant="secondary"
                disabled={saving}
                onClick={handleReset}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </Button>
              <Button
                size="sm"
                variant={dirty ? "accent" : "primary"}
                disabled={saving}
                onClick={handleSave}
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? "Saving..." : dirty ? "Save Layout *" : "Save Layout"}
              </Button>
            </div>
          </div>

          {/* Zone Quick-Add Bar */}
          <div className="px-4 py-2.5 border-b border-[#DCD9D0] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#62665E] mr-1">
                Add:
              </span>
              {(Object.keys(ELEMENT_META) as VenueElementType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleAddElement(type)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[#DCD9D0] bg-[#FAF9F5] hover:bg-[#ECE9E0] text-[#242722] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3 h-3 text-[#62665E]" />
                  {ELEMENT_META[type].label}
                </button>
              ))}
            </div>
          </div>

          {/* 3. Smart Element Selection Strip (Properties + Associated Warnings) */}
          {selectedElement && (
            <div className="px-4 py-2.5 border-b border-[#DCD9D0] bg-[#F4F2EC]/90 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-[2px] border shrink-0"
                    style={{
                      backgroundColor: ELEMENT_META[selectedElement.type].fill2d,
                      borderColor: ELEMENT_META[selectedElement.type].stroke,
                    }}
                  />
                  <span className="font-medium text-[#242722] truncate">
                    {selectedElement.label}
                  </span>
                  <span className="font-mono-num text-[10px] uppercase tracking-[0.06em] px-1.5 py-0.5 rounded-[4px] bg-[#ECE9E0] text-[#53574F] border border-[#DCD9D0]">
                    {ELEMENT_META[selectedElement.type].label}
                  </span>
                  <span className="font-mono-num text-[11px] text-[#53574F]">
                    {selectedElement.width}×{selectedElement.depth}×{selectedElement.height}m ·
                    ({selectedElement.x}m, {selectedElement.y}m) · {selectedElement.rotation}°
                  </span>
                  {selectedElement.type === "seating" && (
                    <span className="font-mono-num text-[11px] text-[#4A523F] font-medium">
                      · {selectedElement.seats ?? 0} seats
                    </span>
                  )}
                  {selectedElementWarnings.length === 0 ? (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] bg-[#E9ECE4] border border-[#C9D1BE] text-[#4A523F] font-mono-num text-[10px]">
                      <CheckCircle2 className="w-3 h-3" />
                      Clear
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[4px] bg-[#F7E8E3] border border-[#E3B5A6] text-[#B5492B] font-mono-num text-[10px] font-medium">
                      <AlertTriangle className="w-3 h-3" />
                      {selectedElementWarnings.length}{" "}
                      {selectedElementWarnings.length === 1 ? "Warning" : "Warnings"}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleRotateSelected}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] border border-[#DCD9D0] bg-[#FAF9F5] hover:bg-[#ECE9E0] text-[11px] font-medium text-[#242722] cursor-pointer"
                  >
                    <RotateCw className="w-3 h-3" />
                    Rotate
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectorOpen((open) => !open)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] border border-[#DCD9D0] bg-[#FAF9F5] hover:bg-[#ECE9E0] text-[11px] font-medium text-[#242722] cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3 h-3 text-[#B5492B]" />
                    {inspectorOpen ? "Hide Editor" : "Edit Properties"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(null);
                      setActiveWarningId(null);
                    }}
                    aria-label="Clear selected element"
                    className="p-1 rounded-[5px] text-[#62665E] hover:text-[#242722] hover:bg-[#ECE9E0] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {selectedElementWarnings.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="font-mono-num text-[10px] uppercase tracking-[0.06em] text-[#62665E]">
                    Zone Issues:
                  </span>
                  {selectedElementWarnings.slice(0, 3).map((w) => {
                    const style = SEVERITY_STYLE[w.severity];
                    const isFocused = activeWarningId === w.id;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => toggleWarningSelection(w.id, w.elementIds)}
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[5px] border text-[11px] transition-colors cursor-pointer ${
                          isFocused
                            ? "bg-[#242722] text-[#FAF9F5] border-[#242722]"
                            : `${style.badgeBg} ${style.badgeText} ${style.badgeBorder} hover:brightness-95`
                        }`}
                      >
                        <span className="font-mono-num uppercase text-[9px] font-semibold">
                          {style.label}
                        </span>
                        <span className="truncate max-w-[260px]">{w.text}</span>
                      </button>
                    );
                  })}
                  {selectedElementWarnings.length > 3 && (
                    <button
                      type="button"
                      onClick={() =>
                        warningsSectionRef.current?.scrollIntoView({
                          behavior: "smooth",
                          block: "nearest",
                        })
                      }
                      className="font-mono-num text-[11px] text-[#B5492B] hover:underline cursor-pointer"
                    >
                      +{selectedElementWarnings.length - 3} more
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Expanded Tall 2D / 3D Canvas */}
          <div className="p-4 sm:p-5 bg-[#F4F2EC]/55 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#62665E] mb-2">
              <span>
                {viewMode === "2d"
                  ? "Drag any zone directly to reposition (0.5m grid snap) · Double-click to open editor"
                  : "Click any 3D volume to select · Use NE/SE/SW/NW to orbit perspective"}
              </span>
              <span className="font-mono-num">
                {event.summary.venue_name}
                {layout.saved_at
                  ? ` · Saved ${formatRelativeTimestamp(layout.saved_at)}`
                  : ""}
              </span>
            </div>

            {activeWarningHighlight && (
              <div className="mb-2.5 px-3 py-1.5 rounded-[7px] bg-[#FAF9F5] border border-[#D76543] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-2 text-[#242722]">
                  <Crosshair className="w-3.5 h-3.5 text-[#D76543] shrink-0" />
                  <span>
                    Highlighting affected zones:{" "}
                    <strong className="font-medium">{activeWarningHighlight.title}</strong>
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveWarningId(null)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#53574F] hover:text-[#242722] cursor-pointer"
                >
                  Clear highlight
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            {viewMode === "2d" ? (
              <svg
                ref={svgRef}
                viewBox={`0 0 ${vbW} ${vbH}`}
                className="w-full h-[460px] lg:h-[540px] bg-[#FAF9F5] border border-[#DCD9D0] rounded-[8px] select-none touch-none"
                onPointerMove={handlePointerMoveSvg}
                onPointerUp={handlePointerUpSvg}
                onPointerLeave={handlePointerUpSvg}
                onClick={() => {
                  setSelectedId(null);
                  setActiveWarningId(null);
                }}
              >
                <defs>
                  <pattern
                    id="venue-grid"
                    width={pxPerMeter * 2}
                    height={pxPerMeter * 2}
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d={`M ${pxPerMeter * 2} 0 L 0 0 0 ${pxPerMeter * 2}`}
                      fill="none"
                      stroke="#ECE9E0"
                      strokeWidth="1"
                    />
                  </pattern>
                  <pattern
                    id="hazard-hatch"
                    width="8"
                    height="8"
                    patternTransform="rotate(45 0 0)"
                    patternUnits="userSpaceOnUse"
                  >
                    <line
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="8"
                      stroke="#D76543"
                      strokeWidth="1.5"
                      strokeOpacity="0.45"
                    />
                  </pattern>
                  <marker
                    id="exit-arrow-clear"
                    viewBox="0 0 10 10"
                    refX="7"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#565E4A" />
                  </marker>
                  <marker
                    id="exit-arrow-blocked"
                    viewBox="0 0 10 10"
                    refX="7"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#B5492B" />
                  </marker>
                </defs>

                <rect
                  x={svgPad}
                  y={svgPad}
                  width={layout.width_meters * pxPerMeter}
                  height={layout.depth_meters * pxPerMeter}
                  fill="url(#venue-grid)"
                  stroke={activeWarningHighlight?.isVenueWide ? "#A97126" : "#242722"}
                  strokeWidth={activeWarningHighlight?.isVenueWide ? "3" : "2"}
                />

                {/* 1. Safety Heatmap Layer (2D Floorplan) */}
                {showHeatmap &&
                  diagnostics.heatCells.map((cell, idx) => (
                    <rect
                      key={`heat-${idx}`}
                      x={svgPad + cell.x * pxPerMeter}
                      y={svgPad + cell.y * pxPerMeter}
                      width={cell.w * pxPerMeter}
                      height={cell.d * pxPerMeter}
                      fill={
                        cell.level === "critical"
                          ? "#D76543"
                          : cell.level === "high"
                            ? "#D76543"
                            : cell.level === "medium"
                              ? "#A97126"
                              : "#78816A"
                      }
                      fillOpacity={
                        cell.level === "critical"
                          ? 0.28
                          : cell.level === "high"
                            ? 0.19
                            : cell.level === "medium"
                              ? 0.14
                              : 0.08
                      }
                      pointerEvents="none"
                    />
                  ))}

                {/* Dimension Rulers */}
                <text
                  x={svgPad + (layout.width_meters * pxPerMeter) / 2}
                  y={svgPad - 12}
                  textAnchor="middle"
                  className="fill-[#53574F] font-mono-num text-[11px]"
                >
                  {layout.width_meters}m Width
                </text>
                <text
                  x={15}
                  y={svgPad + (layout.depth_meters * pxPerMeter) / 2}
                  textAnchor="middle"
                  transform={`rotate(-90 15 ${svgPad + (layout.depth_meters * pxPerMeter) / 2})`}
                  className="fill-[#53574F] font-mono-num text-[11px]"
                >
                  {layout.depth_meters}m Depth
                </text>

                {layout.elements.map((el) => {
                  const meta = ELEMENT_META[el.type];
                  const box = getEffectiveBox(el);
                  const rx = svgPad + box.x * pxPerMeter;
                  const ry = svgPad + box.y * pxPerMeter;
                  const rw = box.w * pxPerMeter;
                  const rh = box.d * pxPerMeter;
                  const isSelected = el.id === selectedId;
                  const hasIssue = diagnostics.issueElementIds.has(el.id);
                  const isHighlighted = activeWarningHighlight
                    ? activeWarningHighlight.elementIds.has(el.id) ||
                      activeWarningHighlight.isVenueWide
                    : false;
                  const isDimmed =
                    Boolean(activeWarningHighlight) &&
                    !activeWarningHighlight?.isVenueWide &&
                    !isHighlighted;

                  return (
                    <g
                      key={el.id}
                      opacity={isDimmed ? 0.3 : 1}
                      className="cursor-grab active:cursor-grabbing transition-opacity duration-150"
                      onPointerDown={(e) => handlePointerDownEl(e, el)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(el.id);
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(el.id);
                        setInspectorOpen(true);
                      }}
                    >
                      {/* Exit 1.8m safety clearance zone */}
                      {el.type === "exit" && (
                        <rect
                          x={rx - 1.8 * pxPerMeter}
                          y={ry - 1.8 * pxPerMeter}
                          width={rw + 3.6 * pxPerMeter}
                          height={rh + 3.6 * pxPerMeter}
                          rx={6}
                          fill={hasIssue ? "url(#hazard-hatch)" : "#78816A"}
                          fillOpacity={hasIssue ? 1 : 0.08}
                          stroke={hasIssue ? "#D76543" : "#78816A"}
                          strokeDasharray="4 3"
                          strokeWidth={isHighlighted ? 2.4 : hasIssue ? 1.5 : 1}
                          pointerEvents="none"
                        />
                      )}

                      {/* Active warning focus frame */}
                      {isHighlighted && !activeWarningHighlight?.isVenueWide && (
                        <rect
                          x={rx - 4}
                          y={ry - 4}
                          width={rw + 8}
                          height={rh + 8}
                          rx={6}
                          fill="none"
                          stroke="#B5492B"
                          strokeWidth="2.5"
                          strokeDasharray="5 3"
                          pointerEvents="none"
                        />
                      )}

                      <rect
                        x={rx}
                        y={ry}
                        width={rw}
                        height={rh}
                        rx={4}
                        fill={meta.fill2d}
                        stroke={
                          isHighlighted
                            ? "#B5492B"
                            : hasIssue
                              ? "#D76543"
                              : isSelected
                                ? "#242722"
                                : meta.stroke
                        }
                        strokeWidth={isHighlighted ? 3 : isSelected || hasIssue ? 2.5 : 1.5}
                      />

                      <text
                        x={rx + rw / 2}
                        y={ry + rh / 2 + (el.type === "seating" ? -4 : 4)}
                        textAnchor="middle"
                        className={`text-[11px] font-medium pointer-events-none ${
                          el.type === "stage" ? "fill-[#FAF9F5]" : "fill-[#242722]"
                        }`}
                      >
                        {el.label.length > 20 ? `${el.label.slice(0, 19)}…` : el.label}
                      </text>

                      {el.type === "seating" && (
                        <text
                          x={rx + rw / 2}
                          y={ry + rh / 2 + 12}
                          textAnchor="middle"
                          className="fill-[#565E4A] font-mono-num text-[10px] pointer-events-none"
                        >
                          {el.seats ?? 0} seats · {box.w}×{box.d}m
                        </text>
                      )}

                      {showExitRoutes && el.type === "exit" && (
                        <g pointerEvents="none">
                          <rect
                            x={rx + rw / 2 - 26}
                            y={ry - 16}
                            width={52}
                            height={14}
                            rx={3}
                            fill={
                              diagnostics.blockedExitIds.has(el.id)
                                ? "#B5492B"
                                : "#565E4A"
                            }
                          />
                          <text
                            x={rx + rw / 2}
                            y={ry - 6}
                            textAnchor="middle"
                            className="fill-[#FAF9F5] font-mono-num text-[8.5px] font-semibold"
                          >
                            {diagnostics.blockedExitIds.has(el.id)
                              ? "BLOCKED"
                              : "EXIT OK"}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}

                {/* 2. Emergency Exit Route Visualization Layer (2D Floorplan) */}
                {showExitRoutes &&
                  diagnostics.exitRoutes.map((route) => {
                    const polyPts = route.points
                      .map(([x, y]) => `${svgPad + x * pxPerMeter},${svgPad + y * pxPerMeter}`)
                      .join(" ");
                    const startPt = route.points[0];
                    return (
                      <g key={route.id} pointerEvents="none">
                        <polyline
                          points={polyPts}
                          fill="none"
                          stroke={route.blocked ? "#B5492B" : "#565E4A"}
                          strokeWidth={route.blocked ? 2.4 : 2}
                          strokeDasharray={route.blocked ? "6 4" : "5 4"}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          markerEnd={
                            route.blocked
                              ? "url(#exit-arrow-blocked)"
                              : "url(#exit-arrow-clear)"
                          }
                          opacity={0.9}
                        />
                        <circle
                          cx={svgPad + startPt[0] * pxPerMeter}
                          cy={svgPad + startPt[1] * pxPerMeter}
                          r={3.5}
                          fill={route.blocked ? "#B5492B" : "#565E4A"}
                          stroke="#FAF9F5"
                          strokeWidth="1.2"
                        />
                        {route.blocked && route.blockedPoint && (
                          <g
                            transform={`translate(${
                              svgPad + route.blockedPoint[0] * pxPerMeter
                            }, ${svgPad + route.blockedPoint[1] * pxPerMeter})`}
                          >
                            <circle
                              r={7}
                              fill="#B5492B"
                              stroke="#FAF9F5"
                              strokeWidth="1.5"
                            />
                            <path
                              d="M -2.5 -2.5 L 2.5 2.5 M 2.5 -2.5 L -2.5 2.5"
                              stroke="#FAF9F5"
                              strokeWidth="1.6"
                              strokeLinecap="round"
                            />
                          </g>
                        )}
                      </g>
                    );
                  })}
              </svg>
            ) : (
              <svg
                viewBox="0 0 860 520"
                className="w-full h-[460px] lg:h-[540px] bg-[#FAF9F5] border border-[#DCD9D0] rounded-[8px] select-none"
                onClick={() => {
                  setSelectedId(null);
                  setActiveWarningId(null);
                }}
              >
                <polygon
                  points={isoScene.backWallLeft}
                  fill="#ECE9E0"
                  stroke="#C9C5BA"
                  strokeWidth="1"
                />
                <polygon
                  points={isoScene.backWallRight}
                  fill="#E3DFD4"
                  stroke="#C9C5BA"
                  strokeWidth="1"
                />
                <polygon
                  points={isoScene.floorPts}
                  fill="#F4F2EC"
                  stroke={activeWarningHighlight?.isVenueWide ? "#A97126" : "#242722"}
                  strokeWidth={activeWarningHighlight?.isVenueWide ? "2.5" : "1.5"}
                />
                {isoScene.gridLines.map((ln, idx) => (
                  <line
                    key={idx}
                    x1={ln.x1}
                    y1={ln.y1}
                    x2={ln.x2}
                    y2={ln.y2}
                    stroke="#DCD9D0"
                    strokeWidth="0.9"
                  />
                ))}

                {/* 1. Safety Heatmap Layer (3D Isometric Floor Projection) */}
                {showHeatmap &&
                  isoScene.isoHeatPolys.map((poly, idx) => (
                    <polygon
                      key={`iso-heat-${idx}`}
                      points={poly.pts}
                      fill={
                        poly.level === "critical" || poly.level === "high"
                          ? "#D76543"
                          : poly.level === "medium"
                            ? "#A97126"
                            : "#78816A"
                      }
                      fillOpacity={
                        poly.level === "critical"
                          ? 0.3
                          : poly.level === "high"
                            ? 0.2
                            : poly.level === "medium"
                              ? 0.14
                              : 0.08
                      }
                      pointerEvents="none"
                    />
                  ))}

                {/* 2. Emergency Exit Route Layer (3D Isometric Floor Projection) */}
                {showExitRoutes &&
                  isoScene.isoRoutes.map((route) => (
                    <g key={`iso-${route.id}`} pointerEvents="none">
                      <polyline
                        points={route.pts}
                        fill="none"
                        stroke={route.blocked ? "#B5492B" : "#565E4A"}
                        strokeWidth={route.blocked ? 2.2 : 1.8}
                        strokeDasharray="5 3"
                        opacity={0.9}
                      />
                      <circle
                        cx={route.endPt[0]}
                        cy={route.endPt[1]}
                        r={3.5}
                        fill={route.blocked ? "#B5492B" : "#565E4A"}
                        stroke="#FAF9F5"
                        strokeWidth="1.2"
                      />
                    </g>
                  ))}

                {isoScene.prisms.map(({ el, top, leftFace, rightFace, labelPos }) => {
                  const meta = ELEMENT_META[el.type];
                  const isSelected = el.id === selectedId;
                  const hasIssue = diagnostics.issueElementIds.has(el.id);
                  const isHighlighted = activeWarningHighlight
                    ? activeWarningHighlight.elementIds.has(el.id) ||
                      activeWarningHighlight.isVenueWide
                    : false;
                  const isDimmed =
                    Boolean(activeWarningHighlight) &&
                    !activeWarningHighlight?.isVenueWide &&
                    !isHighlighted;
                  const strokeCol = isHighlighted
                    ? "#B5492B"
                    : hasIssue
                      ? "#D76543"
                      : isSelected
                        ? "#242722"
                        : "#53574F";
                  const strokeW = isHighlighted ? 2.8 : isSelected || hasIssue ? 2.2 : 1;

                  return (
                    <g
                      key={el.id}
                      opacity={isDimmed ? 0.3 : 1}
                      className="cursor-pointer transition-opacity duration-150"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(el.id);
                      }}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(el.id);
                        setInspectorOpen(true);
                      }}
                    >
                      <polygon
                        points={leftFace}
                        fill={isHighlighted || hasIssue ? "#E28B70" : meta.isoLeft}
                        stroke={strokeCol}
                        strokeWidth={strokeW}
                      />
                      <polygon
                        points={rightFace}
                        fill={isHighlighted || hasIssue ? "#C65533" : meta.isoRight}
                        stroke={strokeCol}
                        strokeWidth={strokeW}
                      />
                      <polygon
                        points={top}
                        fill={isHighlighted || hasIssue ? "#F5C6B7" : meta.isoTop}
                        stroke={strokeCol}
                        strokeWidth={strokeW}
                      />
                      <text
                        x={labelPos[0]}
                        y={labelPos[1] - 4}
                        textAnchor="middle"
                        className={`text-[10.5px] font-medium pointer-events-none ${
                          el.type === "stage" ? "fill-[#FAF9F5]" : "fill-[#242722]"
                        }`}
                      >
                        {el.label.length > 18 ? `${el.label.slice(0, 17)}…` : el.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}

            {/* Compact Zone, Heatmap & Exit Route Legend */}
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#53574F]">
              {(Object.keys(ELEMENT_META) as VenueElementType[]).map((type) => (
                <span key={type} className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-[2px] border"
                    style={{
                      backgroundColor: ELEMENT_META[type].fill2d,
                      borderColor: ELEMENT_META[type].stroke,
                    }}
                  />
                  {ELEMENT_META[type].label}
                </span>
              ))}
              {showExitRoutes && (
                <>
                  <span className="inline-flex items-center gap-1.5 text-[#4A523F]">
                    <span className="w-4 border-t-2 border-dashed border-[#565E4A]" />
                    Clear Exit Route
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#B5492B]">
                    <span className="w-4 border-t-2 border-dashed border-[#B5492B]" />
                    Blocked Route / Exit
                  </span>
                </>
              )}
              {showHeatmap && (
                <span className="inline-flex items-center gap-1.5 text-[#B5492B]">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#D76543]/30 border border-[#D76543]/60" />
                  High-Risk Heat Zone
                </span>
              )}
            </div>
          </div>

          {/* Compact Safety & Capacity Warnings Dashboard */}
          <section
            ref={warningsSectionRef}
            aria-label="Active safety and capacity warnings"
            className="border-t border-[#DCD9D0] bg-[#FAF9F5]"
          >
            {diagnostics.warnings.length === 0 ? (
              <div className="px-4 sm:px-5 py-3.5 bg-[#E9ECE4]/55 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-medium text-[#4A523F]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    All venue safety, egress clearance, and seating capacity checks are clear.
                  </span>
                </div>
                <span className="font-mono-num text-[11px] text-[#565E4A]">0 warnings</span>
              </div>
            ) : (
              <div className="p-4 sm:p-5 space-y-4">
                {/* Summary Header + Severity Counts */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-editorial text-[20px] leading-tight font-medium text-[#242722]">
                        Active Safety &amp; Capacity Warnings
                      </h3>
                      <span className="font-mono-num text-xs font-medium px-2 py-0.5 rounded-[5px] bg-[#ECE9E0] text-[#242722] border border-[#DCD9D0]">
                        {diagnostics.warnings.length} total
                      </span>
                    </div>
                    <p className="text-xs text-[#62665E] mt-0.5">
                      Grouped by conflict type · Click any warning to highlight affected zones on the floorplan
                    </p>
                  </div>

                  {/* Interactive Severity Count Tiles (All / Critical / High / Medium / Low) */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
                    {SEVERITY_ORDER.map((sev) => {
                      const style = SEVERITY_STYLE[sev];
                      const count = diagnostics.severityCounts[sev];
                      const isActive = warningSeverityFilter === sev;
                      return (
                        <button
                          key={sev}
                          type="button"
                          onClick={() => {
                            setWarningSeverityFilter((prev) => (prev === sev ? "all" : sev));
                            setShowAllWarnings(false);
                          }}
                          className={`px-3 py-2 rounded-[7px] border text-left transition-colors cursor-pointer min-w-[84px] ${
                            isActive
                              ? "border-[#242722] bg-[#242722] text-[#FAF9F5]"
                              : "border-[#DCD9D0] bg-[#F4F2EC]/80 hover:bg-[#ECE9E0]/80 text-[#242722]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`font-mono-num text-[10px] uppercase tracking-[0.08em] ${
                                isActive ? "text-[#C9C5BA]" : "text-[#62665E]"
                              }`}
                            >
                              {style.label}
                            </span>
                            <span
                              aria-hidden="true"
                              className={`w-2 h-2 rounded-full ${style.dot}`}
                            />
                          </div>
                          <div
                            className={`font-mono-num text-base font-semibold leading-tight mt-0.5 ${
                              isActive
                                ? "text-[#FAF9F5]"
                                : count > 0
                                  ? style.tileAccent
                                  : "text-[#787C73]"
                            }`}
                          >
                            {count}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Filter Controls Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-[#ECE9E0]">
                  <div className="flex flex-wrap items-center gap-1 bg-[#ECE9E0] p-1 rounded-[7px] border border-[#DCD9D0]">
                    <button
                      type="button"
                      onClick={() => {
                        setWarningSeverityFilter("all");
                        setShowAllWarnings(false);
                      }}
                      className={`px-2.5 py-1 text-xs font-medium rounded-[5px] transition-colors cursor-pointer whitespace-nowrap ${
                        warningSeverityFilter === "all"
                          ? "bg-[#FAF9F5] text-[#242722] shadow-xs"
                          : "text-[#53574F] hover:text-[#242722]"
                      }`}
                    >
                      All ({diagnostics.warnings.length})
                    </button>
                    {SEVERITY_ORDER.map((sev) => (
                      <button
                        key={sev}
                        type="button"
                        onClick={() => {
                          setWarningSeverityFilter(sev);
                          setShowAllWarnings(false);
                        }}
                        className={`px-2.5 py-1 text-xs font-medium rounded-[5px] transition-colors cursor-pointer whitespace-nowrap ${
                          warningSeverityFilter === sev
                            ? "bg-[#FAF9F5] text-[#242722] shadow-xs"
                            : "text-[#53574F] hover:text-[#242722]"
                        }`}
                      >
                        {SEVERITY_STYLE[sev].label} ({diagnostics.severityCounts[sev]})
                      </button>
                    ))}
                  </div>

                  <span className="font-mono-num text-[11px] text-[#62665E]">
                    Showing {visibleDisplayWarnings.length} of {filteredDisplayWarnings.length}{" "}
                    {filteredDisplayWarnings.length === 1 ? "issue group" : "issue groups"}
                  </span>
                </div>

                {/* Prioritized Compact Warning List */}
                {filteredDisplayWarnings.length === 0 ? (
                  <div className="p-4 rounded-[8px] border border-[#DCD9D0] bg-[#F4F2EC]/60 flex flex-wrap items-center justify-between gap-2 text-xs text-[#53574F]">
                    <span>
                      No {SEVERITY_STYLE[warningSeverityFilter as WarningSeverity].label.toLowerCase()} severity warnings detected.
                    </span>
                    <button
                      type="button"
                      onClick={() => setWarningSeverityFilter("all")}
                      className="font-medium text-[#242722] underline decoration-[#C9C5BA] underline-offset-2 hover:decoration-[#D76543] cursor-pointer"
                    >
                      View all warnings
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-[#DCD9D0] border border-[#DCD9D0] rounded-[8px] overflow-hidden bg-[#FAF9F5]">
                    {visibleDisplayWarnings.map((entry) => {
                      const style = SEVERITY_STYLE[entry.severity];
                      const isExitPriority =
                        entry.kind === "exit_clearance" || entry.kind === "exit_overlap";
                      const isSelected = activeWarningId === entry.id;
                      const isExpanded = Boolean(expandedGroupIds[entry.id]);

                      const SeverityIcon = isExitPriority
                        ? DoorOpen
                        : entry.severity === "critical"
                          ? ShieldAlert
                          : entry.severity === "high"
                            ? AlertTriangle
                            : entry.severity === "medium"
                              ? AlertCircle
                              : Info;

                      return (
                        <div
                          key={entry.id}
                          className={`transition-colors ${
                            isExitPriority
                              ? isSelected
                                ? "bg-[#F7E8E3] border-l-[3px] border-l-[#B5492B]"
                                : "bg-[#F7E8E3]/55 hover:bg-[#F7E8E3]/80 border-l-[3px] border-l-[#D76543]"
                              : isSelected
                                ? "bg-[#ECE9E0]/85 border-l-[3px] border-l-[#242722]"
                                : "hover:bg-[#F4F2EC]/80"
                          }`}
                        >
                          <div className="px-3.5 sm:px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <button
                              type="button"
                              onClick={() =>
                                toggleWarningSelection(entry.id, entry.elementIds)
                              }
                              className="flex items-start gap-3 text-left flex-1 min-w-0 cursor-pointer"
                            >
                              <SeverityIcon
                                className={`w-4 h-4 shrink-0 mt-0.5 ${style.tileAccent}`}
                              />
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`inline-flex items-center px-1.5 py-0.5 rounded-[4px] border font-mono-num text-[10px] font-medium uppercase tracking-[0.04em] ${style.badgeBg} ${style.badgeText} ${style.badgeBorder}`}
                                  >
                                    {style.label}
                                  </span>
                                  {isExitPriority && (
                                    <span className="inline-flex items-center px-1.5 py-0.5 rounded-[4px] bg-[#B5492B] text-[#FAF9F5] font-mono-num text-[10px] font-medium uppercase tracking-[0.04em]">
                                      Egress Priority
                                    </span>
                                  )}
                                  {entry.isGroup && (
                                    <span className="font-mono-num text-[11px] font-medium text-[#242722] bg-[#ECE9E0] border border-[#DCD9D0] px-1.5 py-0.5 rounded-[4px]">
                                      {entry.count} warnings
                                    </span>
                                  )}
                                  <span className="text-[13px] font-medium text-[#242722]">
                                    {entry.title}
                                  </span>
                                </div>
                                <p className="text-xs text-[#4D5149] leading-relaxed">
                                  {entry.summary}
                                </p>
                              </div>
                            </button>

                            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                              <button
                                type="button"
                                onClick={() =>
                                  toggleWarningSelection(entry.id, entry.elementIds)
                                }
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-[5px] text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                                  isSelected
                                    ? "bg-[#242722] text-[#FAF9F5] border-[#242722]"
                                    : "bg-[#FAF9F5] text-[#4D5149] border-[#DCD9D0] hover:border-[#242722] hover:text-[#242722]"
                                }`}
                              >
                                <Crosshair className="w-3 h-3" />
                                {isSelected ? "Highlighted" : "Locate"}
                              </button>

                              {entry.isGroup && (
                                <button
                                  type="button"
                                  onClick={() => toggleGroupExpand(entry.id)}
                                  aria-expanded={isExpanded}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] text-[11px] font-medium text-[#53574F] hover:text-[#242722] hover:bg-[#ECE9E0]/70 transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  {isExpanded ? (
                                    <>
                                      Hide
                                      <ChevronUp className="w-3.5 h-3.5" />
                                    </>
                                  ) : (
                                    <>
                                      Details ({entry.count})
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    </>
                                  )}
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Expandable Individual Warning Pairs inside a Group */}
                          {entry.isGroup && isExpanded && (
                            <div className="px-4 pb-3 pt-1 ml-7 border-t border-[#DCD9D0]/70 space-y-1.5">
                              {entry.items.map((sub) => {
                                const subSelected = activeWarningId === sub.id;
                                return (
                                  <button
                                    key={sub.id}
                                    type="button"
                                    onClick={() =>
                                      toggleWarningSelection(sub.id, sub.elementIds)
                                    }
                                    className={`w-full text-left px-2.5 py-1.5 rounded-[5px] text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                      subSelected
                                        ? "bg-[#242722] text-[#FAF9F5]"
                                        : "bg-[#F4F2EC]/90 hover:bg-[#ECE9E0] text-[#242722]"
                                    }`}
                                  >
                                    <span className="truncate">{sub.text}</span>
                                    <span
                                      className={`font-mono-num text-[10px] shrink-0 ${
                                        subSelected ? "text-[#DCD9D0]" : "text-[#62665E]"
                                      }`}
                                    >
                                      {subSelected ? "Selected" : "Highlight"}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Functional View All / Show Less Toggle */}
                {(filteredDisplayWarnings.length > 5 || hasGroupedWarnings) && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="text-[11px] text-[#62665E]">
                      {isExpandedView
                        ? `Showing all ${filteredRawCount} individual ${
                            filteredRawCount === 1 ? "warning" : "warnings"
                          } across ${filteredDisplayWarnings.length} ${
                            filteredDisplayWarnings.length === 1 ? "category" : "categories"
                          }.`
                        : hiddenGroupCount > 0
                          ? `Showing top 5 highest-priority categories (${hiddenGroupCount} more hidden · ${filteredRawCount} total warnings).`
                          : `Grouped view active (${filteredRawCount} total warnings organized into ${filteredDisplayWarnings.length} categories).`}
                    </span>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={handleToggleViewAll}
                    >
                      {isExpandedView ? (
                        <>
                          <ChevronUp className="w-3.5 h-3.5" />
                          Show Less
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-3.5 h-3.5" />
                          View All ({filteredRawCount})
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Collapsible Right Inspector Panel */}
        {inspectorOpen && (
          <aside className="w-full xl:w-80 shrink-0 space-y-4 animate-panel">
            <div className="surface-card p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#DCD9D0] pb-2">
                <h3 className="font-editorial text-lg font-medium text-[#242722]">
                  Venue Dimensions
                </h3>
                <button
                  type="button"
                  onClick={() => setInspectorOpen(false)}
                  aria-label="Close editor panel"
                  className="text-xs text-[#62665E] hover:text-[#242722] cursor-pointer"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[#53574F] mb-1">
                    Width (m)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={80}
                    step={1}
                    value={layout.width_meters}
                    onChange={(e) => {
                      const val = Math.max(10, Math.min(80, Number(e.target.value) || 10));
                      setLayout((prev) => ({ ...prev, width_meters: val }));
                      setDirty(true);
                    }}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#53574F] mb-1">
                    Depth (m)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={60}
                    step={1}
                    value={layout.depth_meters}
                    onChange={(e) => {
                      const val = Math.max(10, Math.min(60, Number(e.target.value) || 10));
                      setLayout((prev) => ({ ...prev, depth_meters: val }));
                      setDirty(true);
                    }}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            <div className="surface-card p-4 space-y-3.5">
              <div className="flex items-center justify-between border-b border-[#DCD9D0] pb-2">
                <h3 className="font-editorial text-lg font-medium text-[#242722]">
                  Zone Properties
                </h3>
                {selectedElement && (
                  <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#62665E]">
                    {ELEMENT_META[selectedElement.type].label}
                  </span>
                )}
              </div>

              {!selectedElement ? (
                <p className="text-xs text-[#62665E] py-4">
                  Click any zone on the floorplan or 3D view to edit dimensions, rotation, or seating capacity.
                </p>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] text-[#53574F] mb-1">
                      Zone Label
                    </label>
                    <input
                      type="text"
                      value={selectedElement.label}
                      onChange={(e) =>
                        updateElement(selectedElement.id, { label: e.target.value })
                      }
                      className="w-full bg-[#FAF9F5] border border-[#DCD9D0] rounded-[6px] px-2.5 py-1.5 text-xs text-[#242722] focus:outline-none focus:border-[#242722]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-[#53574F] mb-1">
                        X Position (m)
                      </label>
                      <input
                        type="number"
                        step={0.5}
                        min={0}
                        value={selectedElement.x}
                        onChange={(e) =>
                          updateElement(selectedElement.id, {
                            x: Number(e.target.value) || 0,
                          })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#53574F] mb-1">
                        Y Position (m)
                      </label>
                      <input
                        type="number"
                        step={0.5}
                        min={0}
                        value={selectedElement.y}
                        onChange={(e) =>
                          updateElement(selectedElement.id, {
                            y: Number(e.target.value) || 0,
                          })
                        }
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] text-[#53574F] mb-1">
                        Width (m)
                      </label>
                      <input
                        type="number"
                        step={0.5}
                        min={1}
                        max={layout.width_meters}
                        value={selectedElement.width}
                        onChange={(e) =>
                          updateElement(selectedElement.id, {
                            width: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#53574F] mb-1">
                        Depth (m)
                      </label>
                      <input
                        type="number"
                        step={0.5}
                        min={1}
                        max={layout.depth_meters}
                        value={selectedElement.depth}
                        onChange={(e) =>
                          updateElement(selectedElement.id, {
                            depth: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#53574F] mb-1">
                        Height (m)
                      </label>
                      <input
                        type="number"
                        step={0.2}
                        min={0.5}
                        max={8}
                        value={selectedElement.height}
                        onChange={(e) =>
                          updateElement(selectedElement.id, {
                            height: Math.max(0.5, Number(e.target.value) || 1),
                          })
                        }
                        className={inputClass}
                      />
                    </div>
                  </div>

                  {selectedElement.type === "seating" && (
                    <div>
                      <label className="block text-[11px] text-[#53574F] mb-1">
                        Seating Capacity
                      </label>
                      <input
                        type="number"
                        step={10}
                        min={10}
                        value={selectedElement.seats ?? 0}
                        onChange={(e) =>
                          updateElement(selectedElement.id, {
                            seats: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className={inputClass}
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#DCD9D0]">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={handleRotateSelected}
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      Rotate ({selectedElement.rotation}°)
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDeleteElement(selectedElement.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-[#D76543]" />
                      Remove
                    </Button>
                  </div>

                  {/* Associated Warnings for Selected Element */}
                  <div className="pt-3 border-t border-[#DCD9D0] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#62665E]">
                        Associated Warnings
                      </span>
                      <span
                        className={`font-mono-num text-[11px] font-medium ${
                          selectedElementWarnings.length > 0
                            ? "text-[#B5492B]"
                            : "text-[#565E4A]"
                        }`}
                      >
                        {selectedElementWarnings.length}
                      </span>
                    </div>
                    {selectedElementWarnings.length === 0 ? (
                      <p className="text-xs text-[#565E4A] bg-[#E9ECE4]/60 border border-[#C9D1BE] rounded-[6px] px-2.5 py-2 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        No warnings on this zone.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                        {selectedElementWarnings.map((w) => {
                          const style = SEVERITY_STYLE[w.severity];
                          const isSelected = activeWarningId === w.id;
                          return (
                            <button
                              key={w.id}
                              type="button"
                              onClick={() => toggleWarningSelection(w.id, w.elementIds)}
                              className={`w-full text-left p-2 rounded-[6px] border text-[11px] leading-snug transition-colors cursor-pointer ${
                                isSelected
                                  ? "bg-[#242722] text-[#FAF9F5] border-[#242722]"
                                  : `${style.badgeBg} ${style.badgeBorder} text-[#242722] hover:brightness-95`
                              }`}
                            >
                              <span
                                className={`font-mono-num text-[9px] uppercase font-semibold block mb-0.5 ${
                                  isSelected ? "text-[#DCD9D0]" : style.badgeText
                                }`}
                              >
                                {style.label}
                              </span>
                              {w.text}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
