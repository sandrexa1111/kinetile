import { commandLabel } from "../domain/motion.ts";
import type { Comparison } from "../domain/compare.ts";

export function ComparisonPanel({ comparison }: { comparison: Comparison | null }) {
  if (!comparison) {
    return (
      <section className="compare idle">
        <h2>Failed run against the correction</h2>
        <p>Run a program that collides or faults. Change a card, run it again, and the two rows sit here.</p>
      </section>
    );
  }
  const { failed, later, changedIndices, firstDivergence, corrected } = comparison;
  return (
    <section className="compare">
      <header>
        <h2>{corrected ? "Corrected" : "Still failing"}</h2>
        <p>
          {firstDivergence == null
            ? "The cards match. The floor result is what changed."
            : `The programs first differ at card ${firstDivergence + 1}: ${commandLabel(failed.commands[firstDivergence] ?? null)} became ${commandLabel(later.commands[firstDivergence] ?? null)}.`}
        </p>
      </header>
      <div className="compare-grid">
        <RunRow label={failed.result.outcome === "success" ? "Earlier run" : "Failed"} commands={failed.commands} changed={changedIndices} message={failed.result.message} />
        <RunRow label={corrected ? "Corrected" : "Later run"} commands={later.commands} changed={changedIndices} message={later.result.message} />
      </div>
    </section>
  );
}

function RunRow({
  label,
  commands,
  changed,
  message,
}: {
  label: string;
  commands: Comparison["failed"]["commands"];
  changed: number[];
  message: string;
}) {
  return (
    <div>
      <h3>{label}</h3>
      <ol>
        {commands.map((command, index) => (
          <li key={`${label}-${index}`} className={changed.includes(index) ? "changed" : ""}>
            <span>{index + 1}</span>
            {commandLabel(command)}
          </li>
        ))}
      </ol>
      <p>{message}</p>
    </div>
  );
}
