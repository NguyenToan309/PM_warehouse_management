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

// Crisp ~14-16s cycle at 1x speed so live demos feel responsive
export const STAGE_DURATIONS_SEC: Record<FlowStage, number> = {
  CONVEYOR_IN: 2.2,
  RFID_SCAN: 1.6,
  QC_WRAP: 2.6,
  LGV_TO_PD: 3.4,
  CRANE_STORE: 3.8,
  STORED: 0.01,
  CRANE_RETRIEVE: 3.8,
  RGV_TO_PK: 2.6,
  PICK: 1.8,
  PACK: 1.8,
  STAGING: 1.8,
  LOAD_TRUCK: 2.6,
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
  spinAngleY: number;
  wrapScaleY: number;
  rfidFlash: boolean;
  craneOwnedByJob: boolean;
  lgvTarget?: [number, number, number];
  rgvTargetX?: number;
  cameraHint: {
    position: [number, number, number];
    target: [number, number, number];
  };
  visible: boolean;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Pure pose + Follow-Cam vantage computation for 6-stage Inbound/Outbound demos. */
export function evaluateFlowPose(job: FlowJob): FlowPose {
  const fallbackCell: CellLayout = CELL_BY_ID.get("A01-B01-L1")!;
  const cell = CELL_BY_ID.get(job.cellId) || fallbackCell;
  const t = job.stageT;

  switch (job.stage) {
    case "CONVEYOR_IN": {
      const px = lerp(-22.0, -15.2, t);
      return {
        position: [px, 0.78, -8.8],
        spinAngleY: 0,
        wrapScaleY: 0,
        rfidFlash: false,
        craneOwnedByJob: false,
        cameraHint: { position: [-23, 6.2, -16.5], target: [px + 2, 1.4, -8.8] },
        visible: true,
      };
    }
    case "RFID_SCAN": {
      const px = lerp(-15.2, -13.2, t);
      return {
        position: [px, 0.78, -8.8],
        spinAngleY: 0,
        wrapScaleY: 0,
        rfidFlash: true,
        craneOwnedByJob: false,
        cameraHint: { position: [-18.5, 4.8, -14.8], target: [-14.8, 1.5, -8.8] },
        visible: true,
      };
    }
    case "QC_WRAP": {
      // Slide to turntable (0..0.35), then spin 2 full turns while wrapping film upward (0.35..1.0)
      const slideT = Math.min(1, t / 0.35);
      const wrapT = Math.max(0, (t - 0.35) / 0.65);
      const px = lerp(-13.2, -4.5, slideT);
      return {
        position: [px, 0.78, -8.8],
        spinAngleY: wrapT * Math.PI * 4,
        wrapScaleY: wrapT,
        rfidFlash: false,
        craneOwnedByJob: false,
        cameraHint: { position: [-10.5, 5.2, -15.5], target: [-5.5, 1.3, -8.8] },
        visible: true,
      };
    }
    case "LGV_TO_PD": {
      let x = -4.5;
      let z = -8.8;
      if (t < 0.35) {
        z = lerp(-8.8, -4.6, t / 0.35);
      } else if (t < 0.75) {
        x = lerp(-4.5, cell.craneX, (t - 0.35) / 0.4);
        z = -4.6;
      } else {
        x = cell.craneX;
        z = lerp(-4.6, -1.5, (t - 0.75) / 0.25);
      }
      return {
        position: [x, 0.52, z],
        spinAngleY: 0,
        wrapScaleY: 1,
        rfidFlash: false,
        craneOwnedByJob: false,
        lgvTarget: [x, 0, z],
        cameraHint: { position: [x - 7, 9.5, z - 9.5], target: [x, 1.2, z + 1.5] },
        visible: true,
      };
    }
    case "CRANE_STORE": {
      const px = t < 0.75 ? cell.craneX : lerp(cell.craneX, cell.x, (t - 0.75) / 0.25);
      const py =
        t < 0.75
          ? lerp(0.55, cell.y + PALLET_SIZE.y / 2, t / 0.75)
          : cell.y + PALLET_SIZE.y / 2;
      const pz = t < 0.75 ? lerp(-1.5, cell.z, t / 0.75) : cell.z;
      return {
        position: [px, py, pz],
        spinAngleY: 0,
        wrapScaleY: 1,
        rfidFlash: false,
        craneOwnedByJob: true,
        cameraHint: {
          position: [cell.craneX - 6.5, Math.max(6.5, py + 3.5), -11.5],
          target: [cell.x, py, cell.z],
        },
        visible: true,
      };
    }
    case "STORED":
      return {
        position: [cell.x, cell.y + PALLET_SIZE.y / 2, cell.z],
        spinAngleY: 0,
        wrapScaleY: 1,
        rfidFlash: false,
        craneOwnedByJob: false,
        cameraHint: {
          position: [cell.craneX - 6.5, Math.max(6.5, cell.y + 3.5), -11.5],
          target: [cell.x, cell.y + 0.8, cell.z],
        },
        visible: false,
      };
    case "CRANE_RETRIEVE": {
      const px = t < 0.25 ? lerp(cell.x, cell.craneX, t / 0.25) : cell.craneX;
      const py =
        t < 0.25
          ? cell.y + PALLET_SIZE.y / 2
          : lerp(cell.y + PALLET_SIZE.y / 2, 0.55, (t - 0.25) / 0.75);
      const pz = t < 0.25 ? cell.z : lerp(cell.z, 10.2, (t - 0.25) / 0.75);
      return {
        position: [px, py, pz],
        spinAngleY: 0,
        wrapScaleY: 1,
        rfidFlash: false,
        craneOwnedByJob: true,
        cameraHint: {
          position: [cell.craneX - 5.5, Math.max(7.5, py + 3.5), 18.5],
          target: [cell.craneX, Math.max(2.0, py), Math.max(2.0, pz)],
        },
        visible: true,
      };
    }
    case "RGV_TO_PK": {
      const x = lerp(cell.craneX, 2.5, t);
      return {
        position: [x, 0.55, RGV_RAIL_Z],
        spinAngleY: 0,
        wrapScaleY: 1,
        rfidFlash: false,
        craneOwnedByJob: false,
        rgvTargetX: x,
        cameraHint: { position: [x - 4, 7.5, 20.5], target: [x, 1.2, RGV_RAIL_Z] },
        visible: true,
      };
    }
    case "PICK": {
      const x = lerp(1.5, 6.0, t);
      return {
        position: [x, 0.78, 14.5],
        spinAngleY: 0,
        wrapScaleY: 1,
        rfidFlash: false,
        craneOwnedByJob: false,
        cameraHint: { position: [-4, 7.0, 22.5], target: [x + 1, 1.2, 14.5] },
        visible: true,
      };
    }
    case "PACK": {
      const x = lerp(6.0, 11.5, t);
      return {
        position: [x, 0.78, 14.5],
        spinAngleY: t * Math.PI * 2,
        wrapScaleY: 1,
        rfidFlash: false,
        craneOwnedByJob: false,
        cameraHint: { position: [8.5, 7.0, 23.0], target: [x, 1.2, 14.5] },
        visible: true,
      };
    }
    case "STAGING": {
      const x = lerp(11.5, 15.0, t);
      return {
        position: [x, 0.5, 16.8],
        spinAngleY: 0,
        wrapScaleY: 1,
        rfidFlash: false,
        craneOwnedByJob: false,
        cameraHint: { position: [21, 7.2, 24.5], target: [14.5, 1.2, 17.5] },
        visible: true,
      };
    }
    case "LOAD_TRUCK": {
      const z = lerp(17.5, 22.4, t);
      return {
        position: [15.0, 1.35, z],
        spinAngleY: 0,
        wrapScaleY: 1,
        rfidFlash: false,
        craneOwnedByJob: false,
        cameraHint: { position: [23.5, 7.0, 28.5], target: [15.0, 1.6, 20.5] },
        visible: true,
      };
    }
    case "SHIPPED":
    default:
      return {
        position: [15.0, 1.35, 22.4],
        spinAngleY: 0,
        wrapScaleY: 1,
        rfidFlash: false,
        craneOwnedByJob: false,
        cameraHint: { position: [24, 9.5, 32], target: [11, 2.0, 21] },
        visible: false,
      };
  }
}

export function getFlowTrajectoryPoints(
  kind: "INBOUND" | "OUTBOUND",
  cellId: string
): Array<[number, number, number]> {
  const cell = CELL_BY_ID.get(cellId) || CELL_BY_ID.get("A01-B01-L1")!;
  if (kind === "INBOUND") {
    return [
      [-22.0, 0.85, -8.8],
      [-15.0, 0.85, -8.8],
      [-4.5, 0.85, -8.8],
      [-4.5, 0.4, -4.6],
      [cell.craneX, 0.4, -4.6],
      [cell.craneX, 0.4, -1.5],
      [cell.craneX, cell.y + 0.25, cell.z],
      [cell.x, cell.y + 0.25, cell.z],
    ];
  }
  return [
    [cell.x, cell.y + 0.25, cell.z],
    [cell.craneX, cell.y + 0.25, cell.z],
    [cell.craneX, 0.4, 10.2],
    [cell.craneX, 0.45, RGV_RAIL_Z],
    [2.5, 0.45, RGV_RAIL_Z],
    [1.5, 0.85, 14.5],
    [11.5, 0.85, 14.5],
    [15.0, 0.55, 16.8],
    [15.0, 1.35, 22.4],
  ];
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

export const INBOUND_CHIPS: Array<{ stage: FlowStage; short: string }> = [
  { stage: "CONVEYOR_IN", short: "1. Nhập RC" },
  { stage: "RFID_SCAN", short: "2. Quét RFID" },
  { stage: "QC_WRAP", short: "3. QC & Co màng" },
  { stage: "LGV_TO_PD", short: "4. LGV chuyển" },
  { stage: "CRANE_STORE", short: "5. Crane cất kệ" },
  { stage: "STORED", short: "6. Hoàn tất" },
];

export const OUTBOUND_CHIPS: Array<{ stage: FlowStage; short: string }> = [
  { stage: "CRANE_RETRIEVE", short: "1. Crane lấy FEFO" },
  { stage: "RGV_TO_PK", short: "2. Ray RGV" },
  { stage: "PICK", short: "3. Soạn PK" },
  { stage: "PACK", short: "4. Đóng gói PA" },
  { stage: "STAGING", short: "5. Tập kết JIT" },
  { stage: "LOAD_TRUCK", short: "6. Lên Cont lạnh" },
];
