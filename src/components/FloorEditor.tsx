import { useMemo, useState } from "react";
import { editorStatus, faceStart, missionFromDraft, newDraft, placeBay, placeStart, resizeDraft, toggleRack, type FloorDraft } from "../domain/lab.ts";
import { DIRECTIONS, type Direction, type Mission } from "../domain/types.ts";

const SIZES = [5, 6, 7, 8, 9];

export function FloorEditor({ onSave, onClose }: { onSave: (mission: Mission) => void; onClose: () => void }) {
  const [draft, setDraft] = useState<FloorDraft>(() => newDraft(6, 5));
  const [title, setTitle] = useState("Custom floor");
  const [tool, setTool] = useState<"rack" | "start" | "bay">("rack");
  const [error, setError] = useState<string | null>(null);
  const status = useMemo(() => editorStatus(draft), [draft]);

  const paint = (x: number, y: number) => {
    const cell = { x, y };
    setError(null);
    setDraft((current) => {
      if (tool === "start") return placeStart(current, cell);
      if (tool === "bay") return placeBay(current, cell);
      return toggleRack(current, cell);
    });
  };

  const save = () => {
    const built = missionFromDraft(draft, title, `custom-${Date.now().toString(36)}`);
    if (!built.ok) {
      setError(built.error);
      return;
    }
    onSave(built.mission);
    onClose();
  };

  return (
    <div className="editor">
      <p className="quiet">Click a cell. This editor runs on this computer, with no network.</p>
      <div className="editor-sizes">
        <label>
          Columns
          <select aria-label="Columns" value={draft.width} onChange={(event) => setDraft((current) => resizeDraft(current, Number(event.target.value), current.height))}>
            {SIZES.map((size) => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
        </label>
        <label>
          Rows
          <select aria-label="Rows" value={draft.height} onChange={(event) => setDraft((current) => resizeDraft(current, current.width, Number(event.target.value)))}>
            {SIZES.map((size) => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="row-actions" role="group" aria-label="Editor tool">
        <button type="button" className={tool === "rack" ? "btn tiny primary" : "btn tiny"} onClick={() => setTool("rack")}>Rack</button>
        <button type="button" className={tool === "start" ? "btn tiny primary" : "btn tiny"} onClick={() => setTool("start")}>Start</button>
        <button type="button" className={tool === "bay" ? "btn tiny primary" : "btn tiny"} onClick={() => setTool("bay")}>Bay</button>
      </div>
      <div className="row-actions" role="group" aria-label="Starting heading">
        {DIRECTIONS.map((facing) => (
          <button key={facing} type="button" className={draft.start.facing === facing ? "btn tiny primary" : "btn tiny"} onClick={() => setDraft((current) => faceStart(current, facing as Direction))}>
            {facing}
          </button>
        ))}
      </div>
      <div className="editor-grid" style={{ gridTemplateColumns: `repeat(${draft.width}, minmax(0, 1fr))` }}>
        {Array.from({ length: draft.height }, (_, y) =>
          Array.from({ length: draft.width }, (_, x) => {
            const rack = draft.walls.some((wall) => wall.x === x && wall.y === y);
            const start = draft.start.x === x && draft.start.y === y;
            const bay = draft.goal.x === x && draft.goal.y === y;
            const name = start ? `start facing ${draft.start.facing}` : bay ? "bay" : rack ? "rack" : "open";
            return (
              <button
                key={`${x}-${y}`}
                type="button"
                className={`cell-btn${rack ? " rack" : ""}${start ? " start" : ""}${bay ? " bay" : ""}`}
                aria-label={`Column ${x + 1}, row ${y + 1}, ${name}`}
                onClick={() => paint(x, y)}
              >
                {start ? draft.start.facing : bay ? "B" : ""}
              </button>
            );
          }),
        )}
      </div>
      <p className={status.solvable ? "editor-status ok" : "editor-status bad"} role="status">{status.label}</p>
      <label className="field">
        Name
        <input aria-label="Floor name" value={title} maxLength={80} onChange={(event) => setTitle(event.target.value)} />
      </label>
      {error ? <p className="warn">{error}</p> : null}
      <div className="row-actions">
        <button type="button" className="btn small primary" onClick={save} disabled={!status.solvable}>Save floor</button>
        <button type="button" className="btn ghost small" onClick={onClose}>Close editor</button>
      </div>
    </div>
  );
}
