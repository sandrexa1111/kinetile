import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { commandLabel, directionLabel } from "../domain/motion.ts";
import type { Cell, Mission, RobotState, RunResult } from "../domain/types.ts";

export function Floor({
  mission,
  pose,
  result,
  cursor,
  playing,
  onRun,
  onStep,
  onReplay,
  onReset,
  onExperiment,
  failedRun = null,
  repairedRun = null,
  divergeIndex = null,
  traceKind = null,
}: {
  mission: Mission;
  pose: RobotState;
  result: RunResult | null;
  cursor: number;
  playing: boolean;
  onRun: () => void;
  onStep: () => void;
  onReplay: () => void;
  onReset: () => void;
  onExperiment: () => void;
  failedRun?: RunResult | null;
  repairedRun?: RunResult | null;
  divergeIndex?: number | null;
  traceKind?: "repair" | "bfs" | null;
}) {
  const active = result && cursor > 0 ? result.steps[cursor - 1] : null;
  const visited = new Set<string>([`${mission.start.x},${mission.start.y}`]);
  if (result) {
    for (let index = 0; index < cursor; index += 1) {
      const step = result.steps[index];
      if (step) visited.add(`${step.after.x},${step.after.y}`);
    }
  }
  const cells = [];
  for (let y = 0; y < mission.height; y += 1) {
    for (let x = 0; x < mission.width; x += 1) {
      const wall = mission.walls.some((cell) => cell.x === x && cell.y === y);
      const bay = mission.goal.x === x && mission.goal.y === y;
      const dock = mission.dock?.x === x && mission.dock.y === y;
      const crate = mission.crate?.x === x && mission.crate.y === y && !pose.carrying && !pose.delivered;
      const blocked = active?.blocked?.x === x && active.blocked.y === y;
      const trail = visited.has(`${x},${y}`) && !wall;
      const classes = ["cell"];
      if (wall) classes.push("wall");
      if (bay || dock) classes.push("bay");
      if (crate) classes.push("crate");
      if (trail && !bay) classes.push("trail");
      if (blocked) classes.push("blocked");
      cells.push(
        <div key={`${x}-${y}`} className={classes.join(" ")} role="gridcell" aria-label={cellLabel(wall, bay, crate, x, y)}>
          {crate && <span className="carton" aria-hidden="true" />}
          {(bay || dock) && pose.delivered && <span className="carton seated" aria-hidden="true" />}
          {bay && <span className="bay-mark">Bay</span>}
        </div>,
      );
    }
  }

  const tone = !result ? "idle" : playing && cursor < result.steps.length ? "running" : result.outcome;
  const floorRef = useRef<HTMLDivElement>(null);
  const ghost = useGhost(floorRef, mission.width, failedRun, repairedRun, divergeIndex);

  return (
    <section className="stage-card" aria-label="Training floor">
      <div className={`banner ${tone}`} role="status">
        <p>{bannerCopy(result, playing, cursor)}</p>
        {active?.status === "collision" || active?.status === "fault" ? <strong>Stops on card {active.index + 1}</strong> : null}
      </div>
      <div className="table">
        <span className="screw" />
        <span className="screw" />
        <span className="screw" />
        <span className="screw" />
        <div
          className="floor"
          ref={floorRef}
          role="grid"
          aria-label={`${mission.title}, ${mission.width} by ${mission.height}`}
          style={{
            gridTemplateColumns: `repeat(${mission.width}, minmax(0, 1fr))`,
            ["--cols" as string]: String(mission.width),
            ["--rows" as string]: String(mission.height),
          }}
        >
          {cells}
          <div className="robot" style={{ ["--x" as string]: String(pose.x), ["--y" as string]: String(pose.y) }}>
            <div className={`agv face-${pose.facing} ${active?.status === "collision" ? "shake" : ""}`} aria-label={`Vehicle facing ${directionLabel(pose.facing)}`}>
              <i />
            </div>
          </div>
          {ghost.node}
        </div>
      </div>
      <div className="legend">
        <span><i className="swatch rack" /> Rack</span>
        <span><i className="swatch bay" /> Bay</span>
        <span><i className="swatch carton" /> Crate</span>
        <span><i className="swatch vehicle" /> Vehicle</span>
        <span><i className="swatch fail-line" /> Failed trace</span>
        <span><i className="swatch fix-line" /> {traceKind === "bfs" ? "Shortest route (BFS)" : "Repaired trace"}</span>
      </div>
      {failedRun || repairedRun ? (
        <label className="scrub">
          Trace scrubber
          <input
            type="range"
            min={0}
            max={Math.max(failedRun?.steps.length ?? 0, repairedRun?.steps.length ?? 0)}
            value={ghost.scrub}
            onChange={(event) => ghost.setScrub(Number(event.target.value))}
          />
        </label>
      ) : null}
      <div className="controls">
        <button type="button" className="btn primary experiment" onClick={onExperiment}>Run your first experiment</button>
      </div>
      <details className="more-controls">
        <summary>Step, replay, reset</summary>
        <div className="controls">
          <button type="button" className="btn" onClick={onRun}>Run the floor</button>
          <button type="button" className="btn" onClick={onStep}>Step</button>
          <button type="button" className="btn" onClick={onReplay} disabled={!result}>Replay</button>
          <button type="button" className="btn ghost" onClick={onReset} disabled={!result}>Back to start</button>
        </div>
      </details>
    </section>
  );
}

function cellLabel(wall: boolean, bay: boolean, crate: boolean, x: number, y: number): string {
  const place = `column ${x + 1}, row ${y + 1}`;
  if (wall) return `Rack, ${place}`;
  if (crate && bay) return `Crate on the bay, ${place}`;
  if (crate) return `Crate, ${place}`;
  if (bay) return `Bay, ${place}`;
  return `Open floor, ${place}`;
}

function bannerCopy(result: RunResult | null, playing: boolean, cursor: number): string {
  if (!result) return "The bay is painted. The vehicle is waiting for a program.";
  if (playing && cursor < result.steps.length) {
    const step = result.steps[cursor];
    return step ? `Card ${step.index + 1}: ${commandLabel(step.command)}` : result.message;
  }
  if (cursor === 0 && result.steps.length > 0 && !playing) return "Ready at the start mark. Run the floor, or step one card at a time.";
  return result.message;
}

function useGhost(
  floorRef: React.RefObject<HTMLDivElement | null>,
  width: number,
  failedRun: RunResult | null,
  repairedRun: RunResult | null,
  divergeIndex: number | null,
) {
  const limit = Math.max(failedRun?.steps.length ?? 0, repairedRun?.steps.length ?? 0);
  const [scrub, setScrub] = useState(limit);
  const [box, setBox] = useState<{ width: number; height: number; centers: Map<string, { x: number; y: number }> } | null>(null);

  useEffect(() => {
    setScrub(limit);
  }, [limit, failedRun, repairedRun]);

  useLayoutEffect(() => {
    const floor = floorRef.current;
    if (!floor) return;
    const measure = () => {
      const rect = floor.getBoundingClientRect();
      const centers = new Map<string, { x: number; y: number }>();
      floor.querySelectorAll(".cell").forEach((cell, index) => {
        const cellRect = cell.getBoundingClientRect();
        const x = index % width;
        const y = Math.floor(index / width);
        centers.set(`${x},${y}`, {
          x: cellRect.left - rect.left + cellRect.width / 2,
          y: cellRect.top - rect.top + cellRect.height / 2,
        });
      });
      setBox({ width: rect.width, height: rect.height, centers });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(floor);
    return () => observer.disconnect();
  }, [floorRef, width, failedRun, repairedRun, limit]);

  if (!box || box.width === 0) return { node: null, scrub, setScrub };

  const failed = traceGeometry(failedRun, scrub, box.centers);
  const repaired = traceGeometry(repairedRun, scrub, box.centers);
  const diverge = divergeIndex != null && divergeIndex < scrub ? pointAt(failedRun, divergeIndex, box.centers) : null;

  const node = (
    <svg className="trace-overlay" viewBox={`0 0 ${box.width} ${box.height}`} aria-hidden="true">
      {failed.points && <polyline className="ghost-fail" points={failed.points} />}
      {repaired.points && <polyline className="ghost-fix" points={repaired.points} />}
      {failed.mark && <Cross x={failed.mark.x} y={failed.mark.y} />}
      {diverge && <circle className="ghost-mark" cx={diverge.x} cy={diverge.y} r={11} />}
    </svg>
  );
  return { node, scrub, setScrub };
}

function traceGeometry(result: RunResult | null, scrub: number, centers: Map<string, { x: number; y: number }>) {
  if (!result || result.steps.length === 0) return { points: "", mark: null as { x: number; y: number } | null };
  const spots: Array<{ x: number; y: number }> = [];
  const start = centers.get(`${result.steps[0].before.x},${result.steps[0].before.y}`);
  if (start) spots.push(start);
  let mark: { x: number; y: number } | null = null;
  for (const step of result.steps) {
    if (step.index >= scrub) break;
    if (step.status === "collision" || step.status === "fault") {
      const cell = step.blocked ?? step.before;
      mark = centers.get(`${cell.x},${cell.y}`) ?? null;
      break;
    }
    const next = centers.get(`${step.after.x},${step.after.y}`);
    if (next) spots.push(next);
  }
  return { points: spots.map((spot) => `${spot.x},${spot.y}`).join(" "), mark };
}

function pointAt(result: RunResult | null, index: number, centers: Map<string, { x: number; y: number }>) {
  const step = result?.steps[index];
  if (!step) return null;
  return centers.get(`${step.before.x},${step.before.y}`) ?? null;
}

function Cross({ x, y }: Cell) {
  return (
    <g className="ghost-x">
      <line x1={x - 7} y1={y - 7} x2={x + 7} y2={y + 7} />
      <line x1={x + 7} y1={y - 7} x2={x - 7} y2={y + 7} />
    </g>
  );
}
