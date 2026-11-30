import { commandLabel, directionLabel } from "../domain/motion.ts";
import type { Mission, RobotState, RunResult } from "../domain/types.ts";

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
        </div>
      </div>
      <div className="legend">
        <span><i className="swatch rack" /> Rack</span>
        <span><i className="swatch bay" /> Bay</span>
        <span><i className="swatch carton" /> Crate</span>
        <span><i className="swatch vehicle" /> Vehicle</span>
      </div>
      <div className="controls">
        <button type="button" className="btn primary" onClick={onRun}>Run the floor</button>
        <button type="button" className="btn" onClick={onStep}>Step</button>
        <button type="button" className="btn" onClick={onReplay} disabled={!result}>Replay</button>
        <button type="button" className="btn ghost" onClick={onReset} disabled={!result}>Back to start</button>
      </div>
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
