import { CELL_BY_ID, PALLET_SIZE, RGV_RAIL_Z, type CellLayout } from "../layout";

export type FlowStage =
  | "CONVEYOR_IN"
  | "RFID_SCAN"
  | "QC_WRAP"
  | "LGV_TO_PD"
  | "CRANE_STORE"
  | "STORED"
  | "AUDIT_SCAN"
  | "CRANE_RETRIEVE"
  | "RGV_TO_PK"
  | "PICK"
  | "PACK"
  | "STAGING"
  | "LOAD_TRUCK"
  | "SHIPPED";

export type FlowKind = "INBOUND" | "OUTBOUND" | "FULL_CYCLE";

export interface FlowJob {
  id: string;
  kind: FlowKind;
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

export const FULL_CYCLE_ORDER: FlowStage[] = [
  "CONVEYOR_IN",
  "RFID_SCAN",
  "QC_WRAP",
  "LGV_TO_PD",
  "CRANE_STORE",
  "AUDIT_SCAN",
  "CRANE_RETRIEVE",
  "RGV_TO_PK",
  "PICK",
  "PACK",
  "STAGING",
  "LOAD_TRUCK",
  "SHIPPED",
];

export const STAGE_DURATIONS_SEC: Record<FlowStage, number> = {
  CONVEYOR_IN: 2.2,
  RFID_SCAN: 1.6,
  QC_WRAP: 2.6,
  LGV_TO_PD: 3.4,
  CRANE_STORE: 3.6,
  STORED: 0.01,
  AUDIT_SCAN: 3.2,
  CRANE_RETRIEVE: 3.6,
  RGV_TO_PK: 2.6,
  PICK: 1.8,
  PACK: 1.8,
  STAGING: 1.8,
  LOAD_TRUCK: 2.6,
  SHIPPED: 0.01,
};

function getOrderForKind(kind: FlowKind): FlowStage[] {
  if (kind === "INBOUND") return INBOUND_ORDER;
  if (kind === "OUTBOUND") return OUTBOUND_ORDER;
  return FULL_CYCLE_ORDER;
}

export function createFlowJob(id: string, kind: FlowKind, cellId: string): FlowJob {
  return {
    id,
    kind,
    cellId,
    stage: kind === "OUTBOUND" ? "CRANE_RETRIEVE" : "CONVEYOR_IN",
    stageT: 0,
  };
}

export function stepFlowJob(job: FlowJob, dtSeconds: number, speed: number): FlowJob {
  if (speed <= 0 || dtSeconds <= 0) return job;
  if (job.stage === "STORED" || job.stage === "SHIPPED") return job;

  const order = getOrderForKind(job.kind);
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
  auditPulse: boolean;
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

/** Pure pose + Follow-Cam vantage computation for 4-step / 6-stage Inbound & Outbound demos. */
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
        auditPulse: false,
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
        auditPulse: false,
        craneOwnedByJob: false,
        cameraHint: { position: [-18.5, 4.8, -14.8], target: [-14.8, 1.5, -8.8] },
        visible: true,
      };
    }
    case "QC_WRAP": {
      const slideT = Math.min(1, t / 0.35);
      const wrapT = Math.max(0, (t - 0.35) / 0.65);
      const px = lerp(-13.2, -4.5, slideT);
      return {
        position: [px, 0.78, -8.8],
        spinAngleY: wrapT * Math.PI * 4,
        wrapScaleY: wrapT,
        rfidFlash: false,
        auditPulse: false,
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
        auditPulse: false,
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
        auditPulse: false,
        craneOwnedByJob: true,
        cameraHint: {
          position: [cell.craneX - 6.5, Math.max(6.5, py + 3.5), -11.5],
          target: [cell.x, py, cell.z],
        },
        visible: true,
      };
    }
    case "AUDIT_SCAN": {
      const camX = cell.sideFromCrane < 0 ? cell.craneX + 0.4 : cell.craneX - 0.4;
      return {
        position: [cell.x, cell.y, cell.z],
        spinAngleY: 0,
        wrapScaleY: 1,
        rfidFlash: false,
        auditPulse: true,
        craneOwnedByJob: false,
        cameraHint: {
          position: [camX - 3.5, Math.max(3.5, cell.y + 3.0), cell.z - 5.5],
          target: [cell.x, cell.y + 0.7, cell.z],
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
        auditPulse: false,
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
        auditPulse: false,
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
        auditPulse: false,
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
        auditPulse: false,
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
        auditPulse: false,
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
        auditPulse: false,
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
        auditPulse: false,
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
        auditPulse: false,
        craneOwnedByJob: false,
        cameraHint: { position: [24, 9.5, 32], target: [11, 2.0, 21] },
        visible: false,
      };
  }
}

export function getFlowTrajectoryPoints(
  kind: FlowKind,
  cellId: string
): Array<[number, number, number]> {
  const cell = CELL_BY_ID.get(cellId) || CELL_BY_ID.get("A01-B01-L1")!;
  const inPts: Array<[number, number, number]> = [
    [-22.0, 0.85, -8.8],
    [-15.0, 0.85, -8.8],
    [-4.5, 0.85, -8.8],
    [-4.5, 0.4, -4.6],
    [cell.craneX, 0.4, -4.6],
    [cell.craneX, 0.4, -1.5],
    [cell.craneX, cell.y + 0.25, cell.z],
    [cell.x, cell.y + 0.25, cell.z],
  ];
  const outPts: Array<[number, number, number]> = [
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

  if (kind === "INBOUND") return inPts;
  if (kind === "OUTBOUND") return outPts;
  return [...inPts, ...outPts.slice(1)];
}

export const STAGE_LABELS_VI: Record<FlowStage, string> = {
  CONVEYOR_IN: "B1: Tiếp nhận hàng tại Cửa Nhập (RC) — Lập Phiếu 01-VT",
  RFID_SCAN: "B1: Cổng RFID tự động đọc EPC, Barcode EAN-13 & HSD",
  QC_WRAP: "B1: Kiểm định nhiệt độ QC (2–6°C) & Quấn màng co Pallet",
  LGV_TO_PD: "B2: Robot dẫn đường laser LGV đưa pallet tới đầu dãy kệ",
  CRANE_STORE: "B2: Stacker Crane Exyz xếp pallet lên ô kệ AS/RS & ghi S08-DNN",
  STORED: "B2: Đã lưu kho an toàn theo quy tắc FEFO / ABC",
  AUDIT_SCAN: "B3: Quét RFID kiểm kho đối chiếu Sổ sách vs Thực tế (IRA % — 05-VT)",
  CRANE_RETRIEVE: "B4: Stacker Crane lấy đúng lô hết hạn trước (FEFO) ra khỏi kệ",
  RGV_TO_PK: "B4: Xe ray điện RGV vận chuyển nhanh ra phân khu soạn hàng",
  PICK: "B4: Soạn hàng theo Lệnh xuất kho (PK)",
  PACK: "B4: Đóng gói & Dán nhãn xuất khẩu (PA)",
  STAGING: "B4: Tập kết làn JIT chờ xếp xe (SG)",
  LOAD_TRUCK: "B4: Xếp pallet lên Container lạnh Vinamilk & Lập 02-VT / Load Plan",
  SHIPPED: "B4: Hoàn tất quy trình khép kín Nhập → Lưu → Kiểm → Xuất kho!",
};

export const STAGE_TO_MASTER_STEP: Record<FlowStage, 1 | 2 | 3 | 4> = {
  CONVEYOR_IN: 1,
  RFID_SCAN: 1,
  QC_WRAP: 1,
  LGV_TO_PD: 2,
  CRANE_STORE: 2,
  STORED: 2,
  AUDIT_SCAN: 3,
  CRANE_RETRIEVE: 4,
  RGV_TO_PK: 4,
  PICK: 4,
  PACK: 4,
  STAGING: 4,
  LOAD_TRUCK: 4,
  SHIPPED: 4,
};

export const MASTER_4_STEPS = [
  { step: 1 as const, label: "Bước 1: Nhập kho (01-VT)" },
  { step: 2 as const, label: "Bước 2: Lưu kho AS/RS (S08-DNN)" },
  { step: 3 as const, label: "Bước 3: Kiểm kho IRA (05-VT)" },
  { step: 4 as const, label: "Bước 4: Xuất kho & Cont (02-VT)" },
];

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

export const FULL_CYCLE_CHIPS: Array<{ stage: FlowStage; short: string }> = [
  { stage: "CONVEYOR_IN", short: "1. Nhập RC" },
  { stage: "RFID_SCAN", short: "2. RFID" },
  { stage: "QC_WRAP", short: "3. QC Co màng" },
  { stage: "LGV_TO_PD", short: "4. LGV" },
  { stage: "CRANE_STORE", short: "5. Crane Cất" },
  { stage: "AUDIT_SCAN", short: "6. Kiểm kho IRA" },
  { stage: "CRANE_RETRIEVE", short: "7. Crane Lấy" },
  { stage: "RGV_TO_PK", short: "8. Ray RGV" },
  { stage: "PICK", short: "9. Soạn PK" },
  { stage: "PACK", short: "10. Đóng gói PA" },
  { stage: "STAGING", short: "11. Tập kết JIT" },
  { stage: "LOAD_TRUCK", short: "12. Lên Cont Lạnh" },
];
