import { Glyph } from "./Glyph.tsx";
import { commandLabel } from "../domain/motion.ts";
import { sourceBadge } from "../ai/policy.ts";
import { COMMANDS, type Command, type InferenceSource, type RunResult } from "../domain/types.ts";
import type { StudioTile } from "../studio/useStudio.ts";

export function SequenceRail({
  tiles,
  source,
  detail,
  selectedId,
  result,
  cursor,
  onSelect,
  onAdd,
  onChange,
  onRemove,
  onReorder,
  onMove,
  onShare,
  onExport,
  shareNote,
  onClear,
  onTrainee,
  onPlanner,
  traineeAvailable,
  plannerDistance,
  onFocusStep,
}: {
  tiles: StudioTile[];
  source: InferenceSource;
  detail: string;
  selectedId: string | null;
  result: RunResult | null;
  cursor: number;
  onSelect: (id: string) => void;
  onAdd: (command: Command) => void;
  onChange: (command: Command) => void;
  onRemove: (id: string) => void;
  onReorder: (fromId: string, toId: string) => void;
  onMove: (id: string, direction: -1 | 1) => void;
  onShare: () => void;
  onExport: () => void;
  shareNote: string | null;
  onClear: () => void;
  onTrainee: () => void;
  onPlanner: () => void;
  traineeAvailable: boolean;
  plannerDistance: number;
  onFocusStep: (index: number) => void;
}) {
  const badge = sourceBadge(source);
  const failing = result?.failingIndex;
  return (
    <section className="rail" aria-label="Instruction cards">
      <header className="rail-head">
        <div>
          <p className="eyebrow">Program</p>
          <h2>Cards on the table</h2>
        </div>
        <span className={`badge source-${source}`} title={badge.detail}>{badge.label}</span>
      </header>
      <p className="quiet">{detail}</p>
      <div className="row-actions">
        <button type="button" className="btn small" onClick={onTrainee} disabled={!traineeAvailable}>Load trainee cards</button>
        <button type="button" className="btn small" onClick={onPlanner} disabled={!Number.isFinite(plannerDistance)}>Lay planner route</button>
        <button type="button" className="btn ghost small" onClick={onClear} disabled={tiles.length === 0}>Clear</button>
        <button type="button" className="btn small" onClick={onShare}>Share</button>
        <button type="button" className="btn small" onClick={onExport}>Export run report</button>
      </div>
      {shareNote ? <p className="quiet">{shareNote}</p> : null}
      <p className="quiet">Keys: F forward, L left, R right, B reverse, P pick, D drop. Enter runs. Backspace deletes. Arrow keys move the selected card.</p>
      {tiles.length === 0 ? (
        <div className="empty-cards">
          <span className="ghost-card" />
          <span className="ghost-card" />
          <span className="ghost-card" />
          <p>Add a tile, load the trainee’s first attempt, or photograph a row of paper cards.</p>
        </div>
      ) : (
        <ol className="tiles">
          {tiles.map((tile, index) => {
            const failed = failing === index && cursor > index;
            return (
              <li key={tile.id}>
                <article
                  className={`paper-tile ${tile.status} ${selectedId === tile.id ? "selected" : ""} ${failed ? "failed" : ""}`}
                  draggable
                  onDragStart={(event) => event.dataTransfer.setData("text/plain", tile.id)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    onReorder(event.dataTransfer.getData("text/plain"), tile.id);
                  }}
                >
                  <button type="button" className="tile-hit" onClick={() => onSelect(tile.id)}>
                    <span className="tile-no">{index + 1}</span>
                    <Glyph command={tile.command} />
                    <strong>{commandLabel(tile.command)}</strong>
                    <em>{statusLabel(tile.status)}</em>
                  </button>
                  <button type="button" className="tile-x" aria-label={`Remove card ${index + 1}`} onClick={() => onRemove(tile.id)}>×</button>
                  <div className="tile-moves">
                    <button type="button" aria-label={`Move card ${index + 1} earlier`} disabled={index === 0} onClick={() => onMove(tile.id, -1)}>←</button>
                    <button type="button" aria-label={`Move card ${index + 1} later`} disabled={index === tiles.length - 1} onClick={() => onMove(tile.id, 1)}>→</button>
                  </div>
                </article>
              </li>
            );
          })}
        </ol>
      )}
      <div className="palette" aria-label="Digital tiles">
        {COMMANDS.map((command) => (
          <button key={command} type="button" className="chip" onClick={() => onAdd(command)}>
            <Glyph command={command} />
            {commandLabel(command)}
          </button>
        ))}
      </div>
      {selectedId && (
        <div className="edit-row">
          <span>Change the selected card</span>
          {COMMANDS.map((command) => (
            <button key={command} type="button" className="btn tiny" onClick={() => onChange(command)}>{commandLabel(command)}</button>
          ))}
        </div>
      )}
      <details className="trace-fold">
        <summary>Execution trace</summary>
      {result && result.steps.length > 0 ? (
        <ol className="timeline">
          {result.steps.map((step) => (
            <li key={step.index}>
              <button
                type="button"
                className={`${step.status} ${cursor === step.index + 1 ? "current" : ""}`}
                onClick={() => onFocusStep(step.index)}
              >
                <span>{step.index + 1}</span>
                <strong>{commandLabel(step.command)}</strong>
                <em>{step.message}</em>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="quiet">Run the floor and each card lands here, including the one that fails.</p>
      )}
      </details>
    </section>
  );
}

function statusLabel(status: StudioTile["status"]): string {
  switch (status) {
    case "recognized":
      return "Read";
    case "uncertain":
      return "Uncertain";
    case "unreadable":
      return "Unreadable";
    case "ambiguous":
      return "Ambiguous";
    case "edited":
      return "Hand";
  }
}
