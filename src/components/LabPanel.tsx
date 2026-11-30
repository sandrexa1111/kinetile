import { commandLabel } from "../domain/motion.ts";
import type { CardEdit, VerifiedRepair } from "../domain/repair.ts";
import type { StressReport } from "../domain/stress.ts";
import type { Mission, RunResult } from "../domain/types.ts";

export function LabPanel({
  mission,
  result,
  planDistance,
  repair,
  stress,
  stressSubject,
  onApplyRepair,
  onStress,
  onUseRoute,
  routeActive,
}: {
  mission: Mission;
  result: RunResult | null;
  planDistance: number;
  repair: VerifiedRepair | null;
  stress: StressReport | null;
  stressSubject: string | null;
  onApplyRepair: () => void;
  onStress: () => void;
  onUseRoute: () => void;
  routeActive: boolean;
}) {
  if (!result) return null;
  return (
    <section className="lab" aria-label="Laboratory">
      <div className="scorecard">
        <div>
          <strong>{result ? result.outcome : "—"}</strong>
          <span>Last outcome</span>
        </div>
        <div>
          <strong>{result?.failingIndex != null ? result.failingIndex + 1 : "—"}</strong>
          <span>Failing card</span>
        </div>
        <div>
          <strong>{Number.isFinite(planDistance) ? planDistance : "—"}</strong>
          <span>BFS steps</span>
        </div>
        <div>
          <strong>{repair ? repair.examined : "—"}</strong>
          <span>Repair sims</span>
        </div>
        <div>
          <strong>{repair?.found ? repair.edits : repair ? "none" : "—"}</strong>
          <span>Verified edits</span>
        </div>
        <div>
          <strong>{stress?.originalSucceeded ? `${stress.pass}/${stress.tested}` : "—"}</strong>
          <span>Stress pass</span>
        </div>
      </div>

      <article className="panel" id="repair-diff">
        <p className="eyebrow">Diagnosis</p>
        <h2>Verified repair</h2>
        {repair ? (
          <>
            <p>{repair.label}</p>
            <p className="quiet">
              Shortest route {repair.optimalLength ?? "—"} steps.
              {repair.excess != null ? ` This repair is ${repair.excess} step${repair.excess === 1 ? "" : "s"} over that route.` : ""}
              {` Search examined ${repair.examined} programs${repair.exhaustive ? " and finished the ≤2 edit space." : "."}`}
            </p>
            {repair.found && repair.changes.length > 0 ? (
              <ol className="diff-list">
                {repair.changes.map((change) => (
                  <li key={`${change.op}-${change.index}-${change.command}`}>{editText(change)}</li>
                ))}
              </ol>
            ) : (
              <p className="quiet">No repaired program inside two edits.</p>
            )}
            {!repair.found && (
              <button type="button" className="btn" onClick={onUseRoute}>
                {routeActive ? "Shortest route is on the floor" : "Use verified shortest route (BFS)"}
              </button>
            )}
            {repair.found && (
              <button type="button" className="btn primary" onClick={onApplyRepair}>
                Apply repair
              </button>
            )}
          </>
        ) : (
          <p className="quiet">Run a program that fails. The repair search starts from that failure.</p>
        )}
      </article>

      <article className="panel" id="stress-result">
        <p className="eyebrow">Stress test</p>
        <h2>One added rack</h2>
        <button type="button" className="btn" onClick={onStress}>
          Stress the program on the table
        </button>
        {stress && (
          <div className="stress-body">
            <p>
              {stressSubject ? `Subject: ${stressSubject}. ` : ""}
              {stress.scope}.
            </p>
            {stress.originalSucceeded ? (
              <>
                <p className="stress-counts">
                  Tested {stress.tested}. Pass {stress.pass}. Fail {stress.fail}.
                </p>
                {stress.counterexample ? (
                  <>
                    <p>
                      First counterexample: column {stress.counterexample.cell.x + 1}, row {stress.counterexample.cell.y + 1}. Card{" "}
                      {stress.counterexample.failingIndex + 1}. {stress.counterexample.message}
                    </p>
                    <MiniMap mission={mission} bad={stress.counterexample.cell} />
                  </>
                ) : (
                  <p>No counterexample. Every solvable single-rack variation still reached the goal.</p>
                )}
              </>
            ) : (
              <p>This program does not succeed, so the stress test did not count racks. Tested 0. Pass 0. Fail 0.</p>
            )}
          </div>
        )}
      </article>

      <details className="panel">
        <summary>Execution trace</summary>
        {result && result.steps.length > 0 ? (
          <table className="trace">
            <thead>
              <tr>
                <th>Card</th>
                <th>Instruction</th>
                <th>Status</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {result.steps.map((step) => (
                <tr key={step.index}>
                  <td>{step.index + 1}</td>
                  <td>{commandLabel(step.command)}</td>
                  <td>{step.status}</td>
                  <td>{step.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="quiet">No trace yet.</p>
        )}
      </details>
    </section>
  );
}

function editText(change: CardEdit): string {
  const card = change.index + 1;
  if (change.op === "replace") return `Card ${card}: ${commandLabel(change.from)} → ${commandLabel(change.command)}`;
  if (change.op === "insert") return `Insert ${commandLabel(change.command)} before card ${card}`;
  return `Delete card ${card} (${commandLabel(change.command)})`;
}

function MiniMap({ mission, bad }: { mission: Mission; bad: { x: number; y: number } }) {
  const cells = [];
  for (let y = 0; y < mission.height; y += 1) {
    for (let x = 0; x < mission.width; x += 1) {
      const rack = mission.walls.some((wall) => wall.x === x && wall.y === y);
      const hit = bad.x === x && bad.y === y;
      const start = mission.start.x === x && mission.start.y === y;
      cells.push(<i key={`${x},${y}`} className={hit ? "bad" : rack ? "rack" : start ? "start" : ""} />);
    }
  }
  return (
    <div className="minimap" style={{ gridTemplateColumns: `repeat(${mission.width}, 1fr)` }} aria-hidden="true">
      {cells}
    </div>
  );
}
