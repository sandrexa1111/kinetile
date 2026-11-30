import { HYDROGEN_CLOUD_MODEL, sourceBadge } from "./ai/policy.ts";
import { ComparisonPanel } from "./components/ComparisonPanel.tsx";
import { Floor } from "./components/Floor.tsx";
import { LabPanel } from "./components/LabPanel.tsx";
import { SequenceRail } from "./components/SequenceRail.tsx";
import { SideDesk } from "./components/SideDesk.tsx";
import { useStudio } from "./studio/useStudio.ts";

export default function App() {
  const studio = useStudio();
  const nano = sourceBadge("on-device-nano");
  const cloud = sourceBadge("cloud-gemini");
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <p className="eyebrow">The Physical Intelligence Laboratory</p>
          <h1>KINETILE</h1>
          <p className="lede">Program reality. Simulate possibilities.</p>
        </div>
        <ol className="steps">
          <li><span>1</span> Program</li>
          <li><span>2</span> Failure</li>
          <li><span>3</span> Repair</li>
          <li><span>4</span> Stress test</li>
        </ol>
        <div className="pills">
          <p className={studio.capability?.multimodalReady ? "pill ready" : "pill"} title={nano.detail}>
            <strong>Nano</strong>
            {studio.capability ? studio.capability.summary : "Checking this browser…"}
          </p>
          <p className="pill" title={cloud.detail}>
            <strong>Cloud</strong>
            {studio.missionSource === "recorded" && studio.answeredModel
              ? `Recorded · modelVersion ${studio.answeredModel}`
              : studio.missionSource === "cloud-gemini" && studio.answeredModel
                ? `Answered by ${studio.answeredModel}`
                : studio.backend.cloudLive
                  ? `${HYDROGEN_CLOUD_MODEL}, then ${studio.backend.cloudModel}`
                  : `Recorded missions. Live generation is off.`}
          </p>
          <p
            className={studio.appCheckStatus?.phase === "token obtained" ? "pill ready" : "pill"}
            title={studio.appCheckStatus?.detail ?? "Asking App Check for a token."}
          >
            <strong>App Check</strong>
            {studio.appCheckStatus ? studio.appCheckStatus.phase : "Checking…"}
          </p>
          <p className="pill" title={studio.missionDetail}>
            <strong>Floor</strong>
            {sourceBadge(studio.missionSource).label}
            {studio.missionSource === "cloud-gemini" && studio.answeredModel ? ` · ${studio.answeredModel}` : ""}
            {studio.missionSource === "recorded" && studio.answeredModel ? ` · ${studio.answeredModel}` : ""}
          </p>
        </div>
      </header>
      <main className="shell">
        <SideDesk
          mission={studio.mission}
          missionSource={studio.missionSource}
          missionDetail={studio.missionDetail}
          customMission={studio.customMission}
          planDistance={studio.plan.distance}
          onChoose={studio.chooseMission}
          difficulty={studio.difficulty}
          onDifficulty={studio.setDifficulty}
          trainerRequest={studio.trainerRequest}
          onTrainerRequest={studio.setTrainerRequest}
          onGenerate={() => void studio.generate()}
          generating={studio.generating}
          generationErrors={studio.generationErrors}
          generationNote={studio.generationNote}
          cloudModel={studio.backend.cloudModel}
          cloudLive={studio.backend.cloudLive}
          onRecorded={studio.installRecorded}
          answeredModel={studio.answeredModel}
          firebaseReady={studio.backend.firebase.ok}
          appCheck={studio.backend.appCheck}
          onRejectSample={studio.rejectSample}
          capability={studio.capability}
          onRefreshCapability={studio.refreshCapability}
          photo={studio.photo}
          onFile={(file) => void studio.onFile(file)}
          onShowFixture={(fixture) => void studio.showFixture(fixture)}
          onEnterKey={studio.enterFixtureKey}
          onRead={() => void studio.readPhoto()}
          reading={studio.reading}
          readError={studio.readError}
          readWarnings={studio.readWarnings}
          fixtures={studio.fixtures}
        />
        <div className="stage">
          <Floor
            mission={studio.mission}
            pose={studio.pose}
            result={studio.result}
            cursor={studio.cursor}
            playing={studio.playing}
            onRun={studio.run}
            onStep={studio.step}
            onReplay={studio.replay}
            onReset={studio.resetView}
            onExperiment={studio.runExperiment}
            failedRun={studio.failedRun}
            repairedRun={studio.repairedRun}
            divergeIndex={studio.divergeIndex}
          />
          <LabPanel
            mission={studio.mission}
            result={studio.result}
            planDistance={studio.plan.distance}
            repair={studio.repair}
            stress={studio.stress}
            stressSubject={studio.stressSubject}
            onApplyRepair={studio.applyRepair}
            onStress={studio.runStress}
          />
          <ComparisonPanel comparison={studio.comparison} />
        </div>
        <SequenceRail
          tiles={studio.tiles}
          source={studio.sequenceSource}
          detail={studio.sequenceDetail}
          selectedId={studio.selectedId}
          result={studio.result}
          cursor={studio.cursor}
          onSelect={studio.setSelectedId}
          onAdd={studio.addCommand}
          onChange={studio.updateSelected}
          onRemove={studio.removeTile}
          onReorder={studio.reorder}
          onClear={studio.clearTiles}
          onTrainee={studio.loadTrainee}
          onPlanner={studio.loadPlanner}
          traineeAvailable={Boolean(studio.seeded)}
          plannerDistance={studio.plan.distance}
          onFocusStep={studio.focusStep}
        />
      </main>
    </div>
  );
}
