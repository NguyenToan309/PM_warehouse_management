import { describe, expect, it } from "vitest";
import {
  createFlowJob,
  evaluateFlowPose,
  FULL_CYCLE_ORDER,
  getFlowTrajectoryPoints,
  INBOUND_ORDER,
  OUTBOUND_ORDER,
  STAGE_DURATIONS_SEC,
  stepFlowJob,
} from "../flow/flowMachine";

describe("Vinamilk 6-Stage Flow State Machine (SPEC §3.4)", () => {
  it("pauses cleanly when speed is 0", () => {
    const start = createFlowJob("job-1", "INBOUND", "A03-B04-L2");
    const paused = stepFlowJob(start, 2.0, 0);
    expect(paused).toEqual(start);
  });

  it("progresses through all INBOUND stages in exact sequence until STORED", () => {
    let job = createFlowJob("in-1", "INBOUND", "A03-B04-L2");
    const visited = new Set<string>([job.stage]);

    for (let i = 0; i < 60; i += 1) {
      job = stepFlowJob(job, 0.5, 1.0);
      visited.add(job.stage);
    }

    expect(Array.from(visited)).toEqual(INBOUND_ORDER);
    expect(job.stage).toBe("STORED");
  });

  it("progresses through all OUTBOUND stages in exact sequence until SHIPPED", () => {
    let job = createFlowJob("out-1", "OUTBOUND", "A05-B02-L3");
    const visited = new Set<string>([job.stage]);

    for (let i = 0; i < 80; i += 1) {
      job = stepFlowJob(job, 0.5, 1.0);
      visited.add(job.stage);
    }

    expect(Array.from(visited)).toEqual(OUTBOUND_ORDER);
    expect(job.stage).toBe("SHIPPED");
  });

  it("evaluates pose matching target cell crane aisle during CRANE_STORE", () => {
    let job = createFlowJob("in-2", "INBOUND", "A04-B06-L5");
    const totalToCrane =
      STAGE_DURATIONS_SEC.CONVEYOR_IN +
      STAGE_DURATIONS_SEC.RFID_SCAN +
      STAGE_DURATIONS_SEC.QC_WRAP +
      STAGE_DURATIONS_SEC.LGV_TO_PD +
      0.2;
    job = stepFlowJob(job, totalToCrane, 1.0);
    expect(job.stage).toBe("CRANE_STORE");
    const pose = evaluateFlowPose(job);
    expect(pose.craneOwnedByJob).toBe(true);
    expect(pose.position[0]).toBeCloseTo(6.0, 4); // crane aisle 1 center for A04
    expect(pose.cameraHint.target[1]).toBeGreaterThan(0);
  });

  it("activates RFID flash during RFID_SCAN, spins on QC_WRAP, and builds valid polylines", () => {
    let job = createFlowJob("in-3", "INBOUND", "A01-B01-L1");
    job = stepFlowJob(job, STAGE_DURATIONS_SEC.CONVEYOR_IN + 0.3, 1.0);
    expect(job.stage).toBe("RFID_SCAN");
    expect(evaluateFlowPose(job).rfidFlash).toBe(true);

    job = stepFlowJob(job, STAGE_DURATIONS_SEC.RFID_SCAN + 1.5, 1.0);
    expect(job.stage).toBe("QC_WRAP");
    expect(evaluateFlowPose(job).spinAngleY).toBeGreaterThan(0);

    expect(getFlowTrajectoryPoints("INBOUND", "A01-B01-L1").length).toBeGreaterThanOrEqual(7);
    expect(getFlowTrajectoryPoints("OUTBOUND", "A05-B02-L3").length).toBeGreaterThanOrEqual(8);
    expect(getFlowTrajectoryPoints("FULL_CYCLE", "A01-B01-L1").length).toBeGreaterThanOrEqual(15);
  });

  it("completes the continuous 4-step FULL_CYCLE through AUDIT_SCAN until SHIPPED", () => {
    let job = createFlowJob("full-1", "FULL_CYCLE", "A02-B03-L2");
    const visited: string[] = [job.stage];
    let sawAuditPulse = false;

    for (let i = 0; i < 100; i += 1) {
      job = stepFlowJob(job, 0.5, 1.0);
      if (visited[visited.length - 1] !== job.stage) visited.push(job.stage);
      if (job.stage === "AUDIT_SCAN") {
        sawAuditPulse = evaluateFlowPose(job).auditPulse;
      }
    }

    expect(visited).toEqual(FULL_CYCLE_ORDER);
    expect(sawAuditPulse).toBe(true);
    expect(job.stage).toBe("SHIPPED");
  });
});
