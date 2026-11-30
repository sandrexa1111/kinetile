import { useState } from "react";
import { HYDROGEN_CLOUD_MODEL, NEON_CLOUD_MODEL, sourceBadge } from "./ai/policy.ts";
import { ComparisonPanel } from "./components/ComparisonPanel.tsx";
import { FirstGuide } from "./components/FirstGuide.tsx";
import { Floor } from "./components/Floor.tsx";
import { LabPanel } from "./components/LabPanel.tsx";
import { SequenceRail } from "./components/SequenceRail.tsx";
import { SideDesk } from "./components/SideDesk.tsx";
import { buildRunReport, dismissGuide, encodeShare, guideDismissed } from "./domain/lab.ts";
import type { Command } from "./domain/types.ts";
import { useStudio } from "./studio/useStudio.ts";

export default function App() {
  const studio = useStudio();
  const [guideOn, setGuideOn] = useState(() => {
    try {
      return !guideDismissed(window.localStorage);
    } catch {
      return true;
    }
  });
  const [shareNote, setShareNote] = useState<string | null>(studio.shareError);
  const nano = sourceBadge("on-device-nano");
  const cloud = sourceBadge("cloud-gemini");
  const phase = studio.result ? 3 : studio.tiles.length > 0 ? 2 : 1;
  const corrected = studio.repair?.found ? studio.repair.result : studio.bfsRun;
  const traceKind = studio.repair?.found ? "repair" : studio.bfsRun ? "bfs" : null;

  const share = async () => {
    const program: Command[] = [];
    for (const tile of studio.tiles) {
      if (!tile.command || tile.status === "ambiguous" || tile.status === "unreadable") {
        setShareNote("Replace unreadable cards before sharing.");
        return;
      }
      program.push(tile.command);
    }
    const encoded = encodeShare(studio.mission, program);
    if (!encoded.ok) {
      setShareNote(encoded.error);
      return;
    }
    const url = `${window.location.origin}${window.location.pathname}${window.location.search}${encoded.hash}`;
    try {
      await navigator.clipboard.writeText(url);
      setShareNote("Link copied.");
    } catch {
      setShareNote(url);
    }
  };

  const exportReport = () => {
    const report = buildRunReport({
      exportedAt: new Date().toISOString(),
      floor: studio.mission,
      program: studio.tiles.map((tile) => tile.command),
      result: studio.result,
      repair: studio.repair,
      stress: studio.stress,
    });
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "kinetile-run-report.json";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const dismiss = () => {
    try {
      dismissGuide(window.localStorage);
    } catch {
      /* the guide still closes for this visit */
    }
    setGuideOn(false);
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <p className="eyebrow">The Physical Intelligence Laboratory</p>
          <h1>KINETILE</h1>
          <p className="lede">Program reality. Simulate possibilities.</p>
        </div>
        <ol className="steps" aria-label="Load, run, repair">
          {["Load", "Run", "Repair"].map((label, index) => (
            <li key={label} className={phase === index + 1 ? "now" : phase > index + 1 ? "done" : ""}>
              <span>{index + 1}</span> {label}
            </li>
          ))}
        </ol>
        <div className="pills">
          <p className={studio.capability?.multimodalReady ? "pill ready" : "pill"} title={nano.detail}>
            <strong>Nano</strong>
            {studio.capability ? studio.capability.summary : "Checking this browser…"}
          </p>
          <p className="pill" title={cloud.detail}>
            <strong>Cloud</strong>
            {studio.cloudNotice
              ? studio.cloudNotice
              : studio.modelVersion
                ? `modelVersion ${studio.modelVersion}`
                : studio.backend.cloudLive
                  ? `${NEON_CLOUD_MODEL}, then ${HYDROGEN_CLOUD_MODEL}`
                  : "Recorded missions"}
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
            {studio.modelVersion ? ` · ${studio.modelVersion}` : ""}
          </p>
        </div>
      </header>
      {guideOn ? <FirstGuide onDismiss={dismiss} /> : null}
      {studio.shareError && !shareNote ? <p className="warn share-warn">{studio.shareError}</p> : null}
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
          labs={studio.labs}
          labNote={studio.labNote}
          onSaveLab={studio.saveCurrentLab}
          onOpenLab={studio.openLab}
          onDeleteLab={studio.deleteSavedLab}
          onInstallFloor={studio.installFloor}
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
            repairedRun={corrected}
            divergeIndex={studio.divergeIndex}
            traceKind={traceKind}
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
            onUseRoute={studio.useShortestRoute}
            routeActive={traceKind === "bfs"}
          />
          {studio.comparison ? <ComparisonPanel comparison={studio.comparison} /> : null}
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
          onMove={studio.moveTile}
          onShare={() => void share()}
          onExport={exportReport}
          shareNote={shareNote}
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
