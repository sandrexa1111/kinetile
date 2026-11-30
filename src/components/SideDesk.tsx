import { useState } from "react";
import { EEA_CLOUD_NOTE, FALLBACK_CLOUD_MODEL, HYDROGEN_CLOUD_MODEL, NEON_CLOUD_MODEL, sourceBadge, type AppCheckConfig } from "../ai/policy.ts";
import { FloorEditor } from "./FloorEditor.tsx";
import type { SavedLab } from "../domain/lab.ts";
import { RECORDED_MISSIONS, type RecordedMission } from "../domain/recordedMissions.ts";
import { FIXTURE_CARDS, FIXTURE_PROVENANCE } from "../domain/fixtures.ts";
import { SEEDED_MISSIONS } from "../domain/missions.ts";
import type { InferenceSource, Mission } from "../domain/types.ts";
import type { FixtureSequence } from "../domain/fixtures.ts";
import type { CapabilityReport } from "../ai/capability.ts";
import type { PhotoSlot } from "../studio/useStudio.ts";

export function SideDesk({
  mission,
  missionSource,
  missionDetail,
  customMission,
  planDistance,
  onChoose,
  difficulty,
  onDifficulty,
  trainerRequest,
  onTrainerRequest,
  onGenerate,
  generating,
  generationErrors,
  generationNote,
  cloudModel,
  cloudLive,
  onRecorded,
  answeredModel,
  firebaseReady,
  appCheck,
  onRejectSample,
  capability,
  onRefreshCapability,
  photo,
  onFile,
  onShowFixture,
  onEnterKey,
  onRead,
  reading,
  readError,
  readWarnings,
  fixtures,
  labs,
  labNote,
  onSaveLab,
  onOpenLab,
  onDeleteLab,
  onInstallFloor,
}: {
  mission: Mission;
  missionSource: InferenceSource;
  missionDetail: string;
  customMission: Mission | null;
  planDistance: number;
  onChoose: (mission: Mission, source: InferenceSource, detail: string) => void;
  difficulty: "intro" | "floor" | "delivery";
  onDifficulty: (value: "intro" | "floor" | "delivery") => void;
  trainerRequest: string;
  onTrainerRequest: (value: string) => void;
  onGenerate: () => void;
  generating: boolean;
  generationErrors: string[];
  generationNote: string | null;
  cloudModel: string;
  cloudLive: boolean;
  onRecorded: (item: RecordedMission) => void;
  answeredModel: string | null;
  firebaseReady: boolean;
  appCheck: AppCheckConfig;
  onRejectSample: () => void;
  capability: CapabilityReport | null;
  onRefreshCapability: () => void;
  photo: PhotoSlot | null;
  onFile: (file: File) => void;
  onShowFixture: (sequence: FixtureSequence) => void;
  onEnterKey: (sequence: FixtureSequence) => void;
  onRead: () => void;
  reading: string | null;
  readError: string | null;
  readWarnings: string[];
  fixtures: FixtureSequence[];
  labs: SavedLab[];
  labNote: string | null;
  onSaveLab: () => void;
  onOpenLab: (id: string) => void;
  onDeleteLab: (id: string) => void;
  onInstallFloor: (mission: Mission) => void;
}) {
  const [editorOpen, setEditorOpen] = useState(false);
  const floorBadge = sourceBadge(missionSource);
  const canRead = Boolean(photo) && Boolean(capability?.canAttempt) && firebaseReady && !reading;
  return (
    <aside className="desk">
      <section className="panel">
        <div className="panel-top">
          <div>
            <p className="eyebrow">Floor</p>
            <h2>{mission.title}</h2>
          </div>
          <span className={`badge source-${missionSource}`} title={floorBadge.detail}>
            {floorBadge.label}
            {missionSource === "cloud-gemini" && answeredModel ? ` · ${answeredModel}` : ""}
            {missionSource === "recorded" && answeredModel ? ` · ${answeredModel}` : ""}
          </span>
        </div>
        <p>{mission.briefing}</p>
        <p className="quiet">{mission.trainerNote}</p>
        <p className="quiet">{missionDetail}</p>
        <p className="meta">
          {mission.kind === "deliver" ? "Deliver the crate" : "Reach the bay"}
          {" · "}
          {Number.isFinite(planDistance) ? `shortest route ${planDistance} steps` : "no route"}
          {" · "}
          limit {mission.maxSteps}
        </p>
        <div className="row-actions">
          <button type="button" className="btn small primary" onClick={() => setEditorOpen((open) => !open)}>New floor</button>
          <button type="button" className="btn small" onClick={onSaveLab}>Save to My lab</button>
        </div>
        {editorOpen ? <FloorEditor onSave={onInstallFloor} onClose={() => setEditorOpen(false)} /> : null}
        {labNote ? <p className="quiet">{labNote}</p> : null}
        <section className="my-lab" aria-label="My lab">
          <h3>My lab</h3>
          {labs.length === 0 ? <p className="quiet">Nothing saved on this computer yet.</p> : (
            <ul className="mission-list">
              {labs.map((lab) => (
                <li key={lab.id}>
                  <strong>{lab.title}</strong>
                  <span className="quiet">{lab.program.length} cards</span>
                  <div className="row-actions">
                    <button type="button" className="btn tiny" onClick={() => onOpenLab(lab.id)}>Open</button>
                    <button type="button" className="btn tiny ghost" onClick={() => onDeleteLab(lab.id)}>Delete</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <ul className="mission-list">
          {SEEDED_MISSIONS.map((item) => (
            <li key={item.id}>
              <button type="button" className={item.id === mission.id ? "active" : ""} onClick={() => onChoose(item, "built-in", "Shipped with the studio. No model call.")}>
                <strong>{item.title}</strong>
                <span>Built-in</span>
              </button>
            </li>
          ))}
          {customMission && (
            <li>
              <button type="button" className={customMission.id === mission.id ? "active" : ""} onClick={() => onChoose(customMission, "cloud-gemini", missionDetail)}>
                <strong>{customMission.title}</strong>
                <span>Cloud Gemini</span>
              </button>
            </li>
          )}
        </ul>
      </section>

      <section className="panel" id="recorded-missions">
        {cloudLive ? (
          <>
            <p className="eyebrow">New floor</p>
            <h2>Ask Cloud Gemini</h2>
            <p className="quiet">
              Live order is {NEON_CLOUD_MODEL}, then {HYDROGEN_CLOUD_MODEL}, then {cloudModel}. A 429 or 403 from Neon falls through and says Neon needs Blaze. {FALLBACK_CLOUD_MODEL} is asked only after the last candidate returns a server error. The panel shows response modelVersion, and only names Neon when that field says so.
            </p>
          </>
        ) : (
          <>
            <p className="eyebrow">Recorded</p>
            <h2>Recorded Gemini missions</h2>
            <p className="quiet">{EEA_CLOUD_NOTE}</p>
            <ul className="mission-list">
              {RECORDED_MISSIONS.map((item) => (
                <li key={item.id}>
                  <button type="button" onClick={() => onRecorded(item)}>
                    <strong>{item.mission.title}</strong>
                    <span>Recorded</span>
                  </button>
                  <p className="quiet">
                    {item.modelVersion} · {item.recordedAt}
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
        {cloudLive && (
        <>
        <label className="field">
          Difficulty
          <select value={difficulty} onChange={(event) => onDifficulty(event.target.value as "intro" | "floor" | "delivery")}>
            <option value="intro">Intro lane</option>
            <option value="floor">Floor with racks</option>
            <option value="delivery">Crate delivery</option>
          </select>
        </label>
        <label className="field">
          Note for the trainer
          <input value={trainerRequest} onChange={(event) => onTrainerRequest(event.target.value)} placeholder="A tight turn beside bay two" />
        </label>
        <div className="row-actions">
          <button type="button" className="btn primary" onClick={onGenerate} disabled={!firebaseReady || generating}>
            {generating ? "Asking…" : "Generate a floor"}
          </button>
        </div>
        </>
        )}
        {generationNote && <p className="ok-note">{generationNote}</p>}
        {generationErrors.length > 0 && (
          <div className="warn" role="alert">
            <strong>Floor rejected</strong>
            <ul>{generationErrors.map((error) => <li key={error}>{error}</li>)}</ul>
          </div>
        )}
        <div className="row-actions">
          <button type="button" className="btn ghost" onClick={onRejectSample}>Reject a bad sample</button>
        </div>
        <p className="quiet">{appCheck.note}</p>
      </section>

      <section className="panel">
        <p className="eyebrow">Photograph</p>
        <h2>Read the paper row</h2>
        <p className="quiet">{capability ? capability.summary : "Checking this browser…"}</p>
        {capability && capability.reasons.length > 0 && (
          <ul className="reasons">{capability.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
        )}
        <button type="button" className="btn tiny" onClick={onRefreshCapability}>Check again</button>
        <label
          className="drop"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const file = event.dataTransfer.files[0];
            if (file) onFile(file);
          }}
        >
          <input
            type="file"
            accept="image/png,image/jpeg,.png,.jpg,.jpeg"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onFile(file);
            }}
          />
          <span>{photo ? photo.name : "Drop a PNG or JPEG, including a synthetic row or the card sheet."}</span>
        </label>
        {photo && <img className="preview" src={photo.url} alt={photo.fixtureId ? "Synthetic fixture loaded for reading" : "Photograph loaded for reading"} />}
        <button type="button" className="btn primary" onClick={onRead} disabled={!canRead}>
          {reading ?? "Read cards on this device"}
        </button>
        {!capability?.canAttempt && <p className="quiet">The read button stays off until multimodal Nano is actually available. Nothing is invented in its place.</p>}
        {readError && <div className="warn" role="alert">{readError}</div>}
        {readWarnings.length > 0 && <ul className="reasons">{readWarnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}
        <h3>Synthetic fixtures</h3>
        <p className="quiet">{FIXTURE_PROVENANCE}</p>
        <ul className="fixtures">
          {fixtures.map((fixture) => (
            <li key={fixture.id}>
              <img src={fixture.file} alt="" />
              <div>
                <strong>{fixture.title}</strong>
                <p>{fixture.caption}</p>
                <div className="row-actions">
                  <button type="button" className="btn tiny" onClick={() => onShowFixture(fixture)}>Load image</button>
                  <button type="button" className="btn tiny" onClick={() => onEnterKey(fixture)}>Enter printed key</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <div className="card-links">
          <a href="/fixtures/sheet.png" target="_blank" rel="noreferrer">Printable card sheet</a>
          <a href="/fixtures/sheet.pdf" target="_blank" rel="noreferrer">Sheet PDF</a>
          {FIXTURE_CARDS.map((card) => (
            <a key={card.id} href={card.file} target="_blank" rel="noreferrer">{card.title}</a>
          ))}
        </div>
      </section>
    </aside>
  );
}
