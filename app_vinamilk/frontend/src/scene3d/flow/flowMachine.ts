import { CELL_BY_ID, PALLET_SIZE, RGV_RAIL_Z, type CellLayout } from "../layout";

export type FlowStage =
  | "CONVEYOR_IN"
  | "RFID_SCAN"
  | "QC_WRAP"
  | "LGV_TO_PD"
  | "CRANE_STORE"
  | "STORED"
  | "CRANE_RETRIEVE"
  | "RGV_TO_PK"
  | "PICK"
  | "PACK"
  | "STAGING"
  | "LOAD_TRUCK"
  | "SHIPPED";

export interface FlowJob {
  id: string;
  kind: "INBOUND" | "OUTBOUND";
  cellId: string;
  stage: FlowStage;
  stageT: number; // 0..1
}

export const INBOUND_ORDER: FlowStage[] = [
  "CONVEYOR_IN",
  "RFID_SCAN",
  "QC_WRAP",
  "LGV_TO_PD",
  "CRANE_STORE",
  "STORED",
];

export const OUTBOUND_ORDER: FlowStage[] = [
  "CRANE_RETRIEVE",
  "RGV_TO_PK",
  "PICK",
  "PACK",
  "STAGING",
  "LOAD_TRUCK",
  "SHIPPED",
];

export const STAGE_DURATIONS_SEC: Record<FlowStage, number> = {
  CONVEYOR_IN: 3.5,
  RFID_SCAN: 1.5,
  QC_WRAP: 2.8,
  LGV_TO_PD: 5.5,
  CRANE_STORE: 5.5,
  STORED: 0.01,
  CRANE_RETRIEVE: 5.5,
  RGV_TO_PK: 4.0,
  PICK: 2.5,
  PACK: 2.5,
  STAGING: 2.0,
  LOAD_TRUCK: 3.5,
  SHIPPED: 0.01,
};

export function createFlowJob(
  id: string,
  kind: "INBOUND" | "OUTBOUND",
  cellId: string
): FlowJob {
  return {
    id,
    kind,
    cellId,
    stage: kind === "INBOUND" ? "CONVEYOR_IN" : "CRANE_RETRIEVE",
    stageT: 0,
  };
}

export function stepFlowJob(job: FlowJob, dtSeconds: number, speed: number): FlowJob {
  if (speed <= 0 || dtSeconds <= 0) return job;
  if (job.stage === "STORED" || job.stage === "SHIPPED") return job;

  const order = job.kind === "INBOUND" ? INBOUND_ORDER : OUTBOUND_ORDER;
  const idx = order.indexOf(job.stage);
  if (idx < 0) return job;

  let stageIdx = idx;
  let stageT = job.stageT;
  let remSec = dtSeconds * speed;

  while (remSec > 0 && stageIdx < order.length - 1) {
    const curStage = order[stageIdx];
    const dur = STAGE_DURATIONS_SEC[curStage];
    const timeToFinish = (1 - stageT) * dur;
    if (remSec >= timeToFinish) {
      remSec -= timeToFinish;
      stageIdx += 1;
      stageT = 0;
      const nextStage = order[stageIdx];
      if (nextStage === "STORED" || nextStage === "SHIPPED") {
        return { ...job, stage: nextStage, stageT: 1 };
      }
    } else {
      stageT += remSec / dur;
      remSec = 0;
    }
  }

  return {
    ...job,
    stage: order[stageIdx],
    stageT: Math.min(1, stageT),
  };
}

export interface FlowPose {
  position: [number, number, number];
  wrapScaleY: number;
  rfidFlash: boolean;
  craneOwnedByJob: boolean;
  lgvTarget?: [number, number, number];
  rgvTargetX?: number;
  visible: boolean;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Pure pose computation for the active demo pallet & associated equipment (SPEC §3.4). */
export function evaluateFlowPose(job: FlowJob): FlowPose {
  const fallbackCell: CellLayout = CELL_BY_ID.get("A01-B01-L1")!;
  const cell = CELL_BY_ID.get(job.cellId) || fallbackCell;
  const t = job.stageT;

  switch (job.stage) {
    case "CONVEYOR_IN":
      return {
        position: [lerp(-22.0, -15.0, t), 0.78, -8.8],
        wrapScaleY: 0,
        rfidFlash: false,
        craneOwnedByJob: false,
        visible: true,
      };
    case "RFID_SCAN":
      return {
        position: [lerp(-15.0, -13.2, t), 0.78, -8.8],
        wrapScaleY: 0,
        rfidFlash: t < 0.75,
        craneOwnedByJob: false,
        visible: true,
      };
    case "QC_WRAP": {
      const wrapScale = Math.min(1, t * 1.15);
      return {
        position: [lerp(-12.5, -4.5, Math.min(1, t * 1.5)), 0.78, -8.8],
        wrapScaleY: wrapScale,
        rfidFlash: false,
        craneOwnedByJob: false,
        visible: true,
      };
    }
    case "LGV_TO_PD": {
      // Phase 0..0.45: Z from -8.8 -> -4.6; 0.45..0.8: X from -4.5 -> craneX; 0.8..1: Z -> -1.5
      let x = -4.5;
      let z = -8.8;
      if (t < 0.4) {
        z = lerp(-8.8, -4.6, t / 0.4);
      } else if (t < 0.8) {
        x = lerp(-4.5, cell.craneX, (t - 0.4) / 0.4);
        z = -4.6;
      } else {
        x = cell.craneX;
        z = lerp(-4.6, -1.5, (t - 0.8) / 0.2);
      }
      return {
        position: [x, 0.52, z],
        wrapScaleY: 1,
        rfidFlash: false,
        craneOwnedByJob: false,
        lgvTarget: [x, 0, z],
        visible: true,
      };
    }
    case "CRANE_STORE": {
      if (t < 0.75) {
        const p = t / 0.75;
        return {
          position: [cell.craneX, lerp(0.55, cell.y + PALLET_SIZE.y / 2, p), lerp(-1.5, cell.z, p)],
          wrapScaleY: 1,
          rfidFlash: false,
          craneOwnedByJob: true,
          visible: true,
        };
      }
      const p = (t - 0.75) / 0.25;
      return {
        position: [lerp(cell.craneX, cell.x, p), cell.y + PALLET_SIZE.y / 2, cell.z],
        wrapScaleY: 1,
        rfidFlash: false,
        craneOwnedByJob: true,
        visible: true,
      };
    }
    case "STORED":
      return {
        position: [cell.x, cell.y + PALLET_SIZE.y / 2, cell.z],
        wrapScaleY: 1,
        rfidFlash: false,
        craneOwnedByJob: false,
        visible: false,
      };
    case "CRANE_RETRIEVE": {
      if (t < 0.25) {
        const p = t / 0.25;
        return {
          position: [lerp(cell.x, cell.craneX, p), cell.y + PALLET_SIZE.y / 2, cell.z],
          wrapScaleY: 1,
          rfidFlash: false,
          craneOwnedByJob: true,
          visible: true,
        };
      }
      const p = (t - 0.25) / 0.75;
      return {
        position: [cell.craneX, lerp(cell.y + PALLET_SIZE.y / 2, 0.55, p), lerp(cell.z, 10.2, p)],
        wrapScaleY: 1,
        rfidFlash: false,
        craneOwnedByJob: true,
        visible: true,
      };
    }
    case "RGV_TO_PK": {
      const x = lerp(cell.craneX, 3.0, t);
      return {
        position: [x, 0.55, RGV_RAIL_Z],
        wrapScaleY: 1,
        rfidFlash: false,
        craneOwnedByJob: false,
        rgvTargetX: x,
        visible: true,
      };
    }
    case "PICK":
      return {
        position: [lerp(2.0, 6.0, t), 0.78, 14.5],
        wrapScaleY: 1,
        rfidFlash: false,
        craneOwnedByJob: false,
        visible: true,
      };
    case "PACK":
      return {
        position: [lerp(6.0, 11.5, t), 0.78, 14.5],
        wrapScaleY: 1,
        rfidFlash: false,
        craneOwnedByJob: false,
        visible: true,
      };
    case "STAGING":
      return {
        position: [lerp(11.5, 15.0, t), 0.5, 16.5],
        wrapScaleY: 1,
        rfidFlash: false,
        craneOwnedByJob: false,
        visible: true,
      };
    case "LOAD_TRUCK":
      return {
        position: [15.0, 1.35, lerp(17.5, 22.0, t)],
        wrapScaleY: 1,
        rfidFlash: false,
        craneOwnedByJob: false,
        visible: true,
      };
    case "SHIPPED":
    default:
      return {
        position: [15.0, 1.35, 22.0],
        wrapScaleY: 1,
        rfidFlash: false,
        craneOwnedByJob: false,
        visible: false,
      };
  }
}

export const STAGE_LABELS_VI: Record<FlowStage, string> = {
  CONVEYOR_IN: "B1: Băng chuyền nhập hàng (RC)",
  RFID_SCAN: "B1: Quét RFID / Barcode tự động",
  QC_WRAP: "B1: Kiểm định QC & Quấn màng co",
  LGV_TO_PD: "B2: Robot LGV chở vào trạm P&D",
  CRANE_STORE: "B2: Crane Exyz đưa lên kệ AS/RS",
  STORED: "B2: Đã lưu kho an toàn",
  CRANE_RETRIEVE: "B4: Crane Exyz lấy hàng theo FEFO",
  RGV_TO_PK: "B4: Xe điện RGV chuyển ra PK",
  PICK: "B4: Soạn hàng theo đơn (PK)",
  PACK: "B4: Đóng gói & Dán nhãn (PA)",
  STAGING: "B4: Tập kết cửa xuất / JIT (SG)",
  LOAD_TRUCK: "B4: Xếp lên Container lạnh (SH)",
  SHIPPED: "B4: Hoàn tất xuất kho",
};
