import { useCallback, useEffect, useMemo, useState } from "react";
import { createCloudClient, createImageClient, readStudioBackend, refreshAppCheckStatus, type AppCheckRuntimeStatus, type StudioBackend } from "../ai/firebaseRuntime.ts";
import { requestMission } from "../ai/generateMission.ts";
import { probeOnDeviceCapability, type CapabilityReport } from "../ai/capability.ts";
import { recognizeCards } from "../ai/recognize.ts";
import { shortestPath } from "../domain/bfs.ts";
import { compareAttempts, type AttemptSnapshot, type Comparison } from "../domain/compare.ts";
import { FIXTURE_SEQUENCES, type FixtureSequence } from "../domain/fixtures.ts";
import { decodeShare, readLabs, removeLab, upsertLab, writeLabs, type SavedLab } from "../domain/lab.ts";
import { SEEDED_MISSIONS } from "../domain/missions.ts";
import { RECORDED_MISSIONS, type RecordedMission } from "../domain/recordedMissions.ts";
import { initialState } from "../domain/motion.ts";
import { verifiedRepair, type VerifiedRepair } from "../domain/repair.ts";
import { runProgram } from "../domain/simulator.ts";
import { stressAddedRacks, type StressReport } from "../domain/stress.ts";
import type { Command, InferenceSource, Mission, ParsedTile, RobotState, RunResult, TileReadStatus } from "../domain/types.ts";
import { validateMission } from "../domain/validate.ts";
import { fileToInlineImage, type InlineImage } from "./images.ts";

export interface StudioTile {
  id: string;
  command: Command | null;
  status: TileReadStatus | "edited";
  confidence: number | null;
  note: string;
  raw: string;
}

export interface PhotoSlot {
  name: string;
  url: string;
  image: InlineImage;
  fixtureId: string | null;
}

const INVALID_SAMPLE = {
  id: "off-the-map",
  title: "Off the map",
  briefing: "A sample payload whose bay sits outside the floor.",
  trainerNote: "",
  kind: "navigate",
  width: 5,
  height: 4,
  start: { x: 0, y: 1, facing: "E" },
  goal: { x: 20, y: 1 },
  walls: [],
  crate: null,
  dock: null,
  maxSteps: 12,
};

function envRecord(): Record<string, string | undefined> {
  const env = import.meta.env;
  return {
    ...(env as unknown as Record<string, string | undefined>),
    VITE_RECAPTCHA_SITE_KEY: env.VITE_RECAPTCHA_SITE_KEY,
    VITE_APPCHECK_DEBUG: env.VITE_APPCHECK_DEBUG,
    VITE_CLOUD_LIVE: env.VITE_CLOUD_LIVE,
  };
}

function uid(): string {
  return `tile-${Math.random().toString(36).slice(2, 9)}`;
}

function handTile(command: Command | null, note: string, status: StudioTile["status"] = "edited"): StudioTile {
  return { id: uid(), command, status, confidence: null, note, raw: command ?? "" };
}

function fromParsed(tile: ParsedTile): StudioTile {
  return {
    id: uid(),
    command: tile.command,
    status: tile.status,
    confidence: tile.confidence,
    note: tile.note,
    raw: tile.raw,
  };
}

interface BootState {
  mission: Mission;
  missionSource: InferenceSource;
  missionDetail: string;
  tiles: StudioTile[];
  sequenceDetail: string;
  shareError: string | null;
}

function readBoot(): BootState {
  const fallback: BootState = {
    mission: SEEDED_MISSIONS[0],
    missionSource: "built-in",
    missionDetail: "Shipped with the studio. No model call.",
    tiles: [],
    sequenceDetail: "No program on the table yet.",
    shareError: null,
  };
  if (typeof window === "undefined" || !window.location.hash.startsWith("#lab=")) return fallback;
  const decoded = decodeShare(window.location.hash);
  if (!decoded.ok) return { ...fallback, shareError: decoded.error };
  return {
    mission: decoded.mission,
    missionSource: "manual",
    missionDetail: "Opened from a shared link. Checked again in this browser.",
    tiles: decoded.program.map((command) => handTile(command, "From a shared link.")),
    sequenceDetail: "Program from a shared link.",
    shareError: null,
  };
}

function browserStore(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function commandsOf(tiles: StudioTile[]): Array<Command | null> {
  return tiles.map((tile) => (tile.command && tile.status !== "ambiguous" && tile.status !== "unreadable" ? tile.command : null));
}

export function poseAt(mission: Mission, result: RunResult | null, cursor: number): RobotState {
  if (!result || cursor <= 0) return initialState(mission);
  return result.steps[Math.min(cursor, result.steps.length) - 1]?.after ?? initialState(mission);
}

export function useStudio() {
  const backend = useMemo<StudioBackend>(() => readStudioBackend(envRecord()), []);
  const [boot] = useState(readBoot);
  const [mission, setMission] = useState<Mission>(boot.mission);
  const [missionSource, setMissionSource] = useState<InferenceSource>(boot.missionSource);
  const [missionDetail, setMissionDetail] = useState(boot.missionDetail);
  const [customMission, setCustomMission] = useState<Mission | null>(null);
  const [tiles, setTiles] = useState<StudioTile[]>(boot.tiles);
  const [sequenceSource, setSequenceSource] = useState<InferenceSource>("manual");
  const [sequenceDetail, setSequenceDetail] = useState(boot.sequenceDetail);
  const [shareError, setShareError] = useState<string | null>(boot.shareError);
  const [labs, setLabs] = useState<SavedLab[]>(() => {
    const store = browserStore();
    return store ? readLabs(store) : [];
  });
  const [labNote, setLabNote] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [baseline, setBaseline] = useState<AttemptSnapshot | null>(null);
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [capability, setCapability] = useState<CapabilityReport | null>(null);
  const [photo, setPhoto] = useState<PhotoSlot | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [readWarnings, setReadWarnings] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);
  const [generationErrors, setGenerationErrors] = useState<string[]>([]);
  const [generationNote, setGenerationNote] = useState<string | null>(null);
  const [answeredModel, setAnsweredModel] = useState<string | null>(null);
  const [stress, setStress] = useState<StressReport | null>(null);
  const [stressSubject, setStressSubject] = useState<string | null>(null);
  const [bfsRun, setBfsRun] = useState<RunResult | null>(null);
  const [modelVersion, setModelVersion] = useState<string | null>(null);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [appCheckStatus, setAppCheckStatus] = useState<AppCheckRuntimeStatus | null>(null);
  const [difficulty, setDifficulty] = useState<"intro" | "floor" | "delivery">("floor");
  const [trainerRequest, setTrainerRequest] = useState("");

  const plan = useMemo(() => shortestPath(mission), [mission]);
  const repair = useMemo<VerifiedRepair | null>(() => {
    if (!baseline || baseline.result.outcome === "success") return null;
    return verifiedRepair(mission, baseline.commands);
  }, [baseline, mission]);
  const seeded = SEEDED_MISSIONS.find((item) => item.id === mission.id) ?? null;

  useEffect(() => {
    let cancelled = false;
    void probeOnDeviceCapability().then((report) => {
      if (!cancelled) setCapability(report);
    });
    void refreshAppCheckStatus(envRecord()).then((status) => {
      if (!cancelled) setAppCheckStatus(status);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!playing || !result) return;
    if (cursor >= result.steps.length) {
      setPlaying(false);
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setCursor((value) => value + 1), reduce ? 0 : 460);
    return () => window.clearTimeout(timer);
  }, [playing, cursor, result]);

  const clearRun = useCallback(() => {
    setResult(null);
    setCursor(0);
    setPlaying(false);
    setBaseline(null);
    setComparison(null);
    setStress(null);
    setStressSubject(null);
    setBfsRun(null);
  }, []);

  const markManual = useCallback((detail: string) => {
    setSequenceSource("manual");
    setSequenceDetail(detail);
  }, []);

  const chooseMission = useCallback(
    (next: Mission, source: InferenceSource, detail: string) => {
      setMission(next);
      setMissionSource(source);
      setMissionDetail(detail);
      clearRun();
    },
    [clearRun],
  );

  const replaceTiles = useCallback((next: StudioTile[], source: InferenceSource, detail: string) => {
    setTiles(next);
    setSequenceSource(source);
    setSequenceDetail(detail);
    setSelectedId(next[0]?.id ?? null);
    setResult(null);
    setCursor(0);
    setPlaying(false);
    setComparison(null);
  }, []);

  const loadTrainee = useCallback(() => {
    if (!seeded) return;
    replaceTiles(
      seeded.traineeAttempt.map((command) => handTile(command, "Trainee card. Typed with the floor, not recognized from a photograph.")),
      "manual",
      "Trainee attempt shipped with this floor. Typed, not recognized.",
    );
  }, [replaceTiles, seeded]);

  const loadPlanner = useCallback(() => {
    if (!plan.solvable) return;
    replaceTiles(
      plan.commands.map((command) => handTile(command, "Computed by the deterministic planner. No model wrote this card.")),
      "manual",
      `Deterministic planner. Shortest route is ${plan.distance} steps. Not a model reading.`,
    );
  }, [plan, replaceTiles]);

  const addCommand = useCallback(
    (command: Command) => {
      const tile = handTile(command, "Added by hand.");
      setTiles((current) => [...current, tile]);
      setSelectedId(tile.id);
      markManual("Built by hand with digital tiles.");
    },
    [markManual],
  );

  const updateSelected = useCallback(
    (command: Command) => {
      if (!selectedId) return;
      setTiles((current) => current.map((tile) => (tile.id === selectedId ? { ...tile, command, status: "edited", note: "Edited by hand." } : tile)));
      markManual("You changed a card. The program on the table is manual.");
    },
    [markManual, selectedId],
  );

  const removeTile = useCallback(
    (id: string) => {
      setTiles((current) => current.filter((tile) => tile.id !== id));
      if (selectedId === id) setSelectedId(null);
      markManual("Edited by hand. The program on the table is manual.");
    },
    [markManual, selectedId],
  );

  const reorder = useCallback(
    (fromId: string, toId: string) => {
      if (!fromId || fromId === toId) return;
      setTiles((current) => {
        const from = current.findIndex((tile) => tile.id === fromId);
        const to = current.findIndex((tile) => tile.id === toId);
        if (from < 0 || to < 0) return current;
        const next = [...current];
        const [moved] = next.splice(from, 1);
        if (!moved) return current;
        next.splice(to, 0, moved);
        return next;
      });
      markManual("Reordered by hand. The program on the table is manual.");
    },
    [markManual],
  );

  const moveTile = useCallback(
    (id: string, direction: -1 | 1) => {
      setTiles((current) => {
        const from = current.findIndex((tile) => tile.id === id);
        const to = from + direction;
        if (from < 0 || to < 0 || to >= current.length) return current;
        const next = [...current];
        const [moved] = next.splice(from, 1);
        if (!moved) return current;
        next.splice(to, 0, moved);
        return next;
      });
      markManual("Reordered by hand. The program on the table is manual.");
    },
    [markManual],
  );

  const installFloor = useCallback(
    (next: Mission) => {
      chooseMission(next, "manual", "Drawn in the floor editor. BFS checked it in this browser.");
      replaceTiles([], "manual", "New floor. The table is clear.");
      const entry: SavedLab = {
        id: next.id,
        title: next.title,
        savedAt: new Date().toISOString(),
        mission: next,
        program: [],
      };
      setLabs((current) => {
        const saved = upsertLab(current, entry);
        const store = browserStore();
        if (store) writeLabs(store, saved);
        return saved;
      });
      setLabNote("Saved in My lab on this computer.");
    },
    [chooseMission, replaceTiles],
  );

  const saveCurrentLab = useCallback(() => {
    const program: Command[] = [];
    for (const tile of tiles) {
      if (!tile.command || tile.status === "ambiguous" || tile.status === "unreadable") {
        setLabNote("Replace unreadable cards before saving.");
        return;
      }
      program.push(tile.command);
    }
    const entry: SavedLab = {
      id: mission.id.startsWith("custom-") || mission.id.startsWith("saved-") ? mission.id : `saved-${mission.id}`,
      title: mission.title,
      savedAt: new Date().toISOString(),
      mission,
      program,
    };
    setLabs((current) => {
      const saved = upsertLab(current, entry);
      const store = browserStore();
      if (store) writeLabs(store, saved);
      return saved;
    });
    setLabNote("Saved in My lab on this computer.");
  }, [mission, tiles]);

  const openLab = useCallback(
    (id: string) => {
      const lab = labs.find((item) => item.id === id);
      if (!lab) return;
      chooseMission(lab.mission, "manual", "Opened from My lab on this computer.");
      replaceTiles(
        lab.program.map((command) => handTile(command, "Saved in My lab.")),
        "manual",
        "Program saved in My lab.",
      );
      setLabNote(null);
    },
    [chooseMission, labs, replaceTiles],
  );

  const deleteSavedLab = useCallback((id: string) => {
    setLabs((current) => {
      const next = removeLab(current, id);
      const store = browserStore();
      if (store) writeLabs(store, next);
      return next;
    });
  }, []);

  const run = useCallback(() => {
    const commands = commandsOf(tiles);
    const runResult = runProgram(mission, commands);
    const snap: AttemptSnapshot = {
      commands,
      result: runResult,
      source: sequenceSource,
      label: runResult.outcome === "success" ? "Later run" : "Failed run",
    };
    setResult(runResult);
    setCursor(0);
    setPlaying(runResult.steps.length > 0);
    setComparison(baseline ? compareAttempts(baseline, snap) : null);
    if (runResult.outcome !== "success") setBaseline(snap);
  }, [baseline, mission, sequenceSource, tiles]);

  const step = useCallback(() => {
    setPlaying(false);
    if (!result) {
      const runResult = runProgram(mission, commandsOf(tiles));
      setResult(runResult);
      setCursor(runResult.steps.length > 0 ? 1 : 0);
      if (runResult.outcome !== "success") {
        setBaseline({
          commands: commandsOf(tiles),
          result: runResult,
          source: sequenceSource,
          label: "Failed run",
        });
      }
      return;
    }
    setCursor((value) => Math.min(result.steps.length, value + 1));
  }, [mission, result, sequenceSource, tiles]);

  const replay = useCallback(() => {
    if (!result) return;
    setCursor(0);
    setPlaying(true);
  }, [result]);

  const applyRepair = useCallback(() => {
    if (!repair?.found || !repair.commands || !baseline) return;
    const next = repair.commands.map((command) => handTile(command, "Applied from a verified repair."));
    setTiles(next);
    setSelectedId(next[0]?.id ?? null);
    markManual(repair.label);
    const runResult = repair.result ?? runProgram(mission, repair.commands);
    setResult(runResult);
    setCursor(0);
    setPlaying(runResult.steps.length > 0);
    setComparison(compareAttempts(baseline, { commands: repair.commands, result: runResult, source: "manual", label: "Verified repair" }));
    setStress(null);
    setStressSubject(null);
  }, [baseline, markManual, mission, repair]);

  const runStress = useCallback(() => {
    setStressSubject("the program on the table");
    setStress(stressAddedRacks(mission, commandsOf(tiles)));
  }, [mission, tiles]);

  const runExperiment = useCallback(() => {
    const floor = SEEDED_MISSIONS.find((item) => item.id === "aisle-three") ?? SEEDED_MISSIONS[0];
    if (!floor) return;
    const nextTiles = floor.traineeAttempt.map((command) => handTile(command, "Trainee card for the first experiment."));
    const runResult = runProgram(floor, floor.traineeAttempt);
    const repairNow = verifiedRepair(floor, floor.traineeAttempt);
    setMission(floor);
    setMissionSource("built-in");
    setMissionDetail("First experiment. Aisle Three. The repair comes from the search, not from a saved answer.");
    setTiles(nextTiles);
    setSelectedId(nextTiles[0]?.id ?? null);
    setSequenceSource("manual");
    setSequenceDetail("Trainee attempt on Aisle Three. Typed with the floor, not recognized.");
    setResult(runResult);
    setCursor(runResult.steps.length);
    setPlaying(false);
    setBaseline({ commands: floor.traineeAttempt, result: runResult, source: "manual", label: "Trainee" });
    setComparison(null);
    setBfsRun(null);
    if (repairNow.found && repairNow.commands) {
      setStress(stressAddedRacks(floor, repairNow.commands));
      setStressSubject("verified repair on Aisle Three");
    } else {
      setStress(null);
      setStressSubject(null);
    }
  }, []);

  const useShortestRoute = useCallback(() => {
    const route = shortestPath(mission);
    if (!route.solvable) return;
    const runResult = runProgram(mission, route.commands);
    setBfsRun(runResult);
    setStress(stressAddedRacks(mission, route.commands));
    setStressSubject("verified shortest route (BFS)");
  }, [mission]);

  const installRecorded = useCallback(
    (item: RecordedMission) => {
      const validation = validateMission(item.mission);
      if (!validation.ok || !validation.mission || !validation.plan) {
        setGenerationErrors(validation.errors.length > 0 ? validation.errors : ["This recorded mission failed the local check."]);
        setGenerationNote(null);
        return;
      }
      setAnsweredModel(item.modelVersion);
      setModelVersion(item.modelVersion);
      setCloudNotice(null);
      setGenerationErrors([]);
      setGenerationNote(
        `Recorded ${item.recordedAt}. Requested ${item.requestedModel}. Response modelVersion: ${item.modelVersion}. BFS ${validation.plan.distance} steps.`,
      );
      chooseMission(
        validation.mission,
        "recorded",
        `Recorded ${item.recordedAt}. Requested ${item.requestedModel}. Response modelVersion: ${item.modelVersion}. BFS checked in this browser: ${validation.plan.distance} steps.`,
      );
    },
    [chooseMission],
  );

  const resetView = useCallback(() => {
    setCursor(0);
    setPlaying(false);
  }, []);

  const focusStep = useCallback((index: number) => {
    setPlaying(false);
    setCursor(index + 1);
  }, []);

  const adoptPhoto = useCallback(async (file: Blob, name: string, fixtureId: string | null) => {
    const image = await fileToInlineImage(file, file.type || "image/png");
    const url = URL.createObjectURL(file);
    setPhoto((current) => {
      if (current?.url.startsWith("blob:")) URL.revokeObjectURL(current.url);
      return { name, url, image, fixtureId };
    });
    setReadError(null);
    setReadWarnings([]);
  }, []);

  const onFile = useCallback(
    async (file: File) => {
      try {
        await adoptPhoto(file, file.name, null);
      } catch (error) {
        setReadError(error instanceof Error ? error.message : "That file could not be read.");
      }
    },
    [adoptPhoto],
  );

  const showFixture = useCallback(
    async (sequence: FixtureSequence) => {
      try {
        const response = await fetch(sequence.file);
        if (!response.ok) throw new Error("The synthetic fixture image is missing from this build.");
        const blob = await response.blob();
        await adoptPhoto(blob, sequence.title, sequence.id);
      } catch (error) {
        setReadError(error instanceof Error ? error.message : "Could not load the fixture.");
      }
    },
    [adoptPhoto],
  );

  const enterFixtureKey = useCallback(
    (sequence: FixtureSequence) => {
      replaceTiles(
        sequence.tiles.map((tile) =>
          handTile(
            tile.command,
            tile.status === "unreadable"
              ? "Synthetic fixture key: this card is an unreadable smudge. Not a model reading."
              : "Synthetic fixture key. Not a model reading.",
            tile.status === "unreadable" ? "unreadable" : "edited",
          ),
        ),
        "manual",
        "Entered from the printed key of a synthetic fixture. No model read this image.",
      );
    },
    [replaceTiles],
  );

  const readPhoto = useCallback(async () => {
    if (!photo || !capability) return;
    setReading("Starting on-device Nano…");
    setReadError(null);
    setReadWarnings([]);
    const outcome = await recognizeCards({
      mimeType: photo.image.mimeType,
      base64: photo.image.base64,
      client: backend.firebase.ok ? createImageClient(envRecord(), (value) => setReading(`Downloading the on-device model… ${Math.round(value * 100)}%`)) : null,
      capability,
      firebaseConfigured: backend.firebase.ok,
    });
    setReading(null);
    if (!outcome.ok) {
      setReadError(outcome.error);
      return;
    }
    replaceTiles(outcome.tiles.map(fromParsed), outcome.source, outcome.detail);
    setReadWarnings(outcome.warnings);
  }, [backend.firebase.ok, capability, photo, replaceTiles]);

  const generate = useCallback(async () => {
    setGenerating(true);
    setGenerationErrors([]);
    setGenerationNote(null);
    const outcome = await requestMission({
      client: backend.firebase.ok ? createCloudClient(envRecord()) : null,
      firebaseConfigured: backend.firebase.ok,
      difficulty,
      note: trainerRequest,
    });
    setGenerating(false);
    if (!outcome.ok) {
      setGenerationErrors(outcome.errors);
      return;
    }
    setCustomMission(outcome.mission);
    setAnsweredModel(outcome.modelVersion);
    setModelVersion(outcome.modelVersion);
    setCloudNotice(outcome.notices[0] ?? null);
    chooseMission(outcome.mission, "cloud-gemini", outcome.detail);
    setGenerationNote(outcome.detail);
  }, [backend.firebase.ok, chooseMission, difficulty, trainerRequest]);

  const rejectSample = useCallback(() => {
    const validation = validateMission(INVALID_SAMPLE);
    setGenerationErrors(validation.errors);
    setGenerationNote("Local sample of a bad payload. No model was called, and the floor was not installed.");
  }, []);

  const refreshCapability = useCallback(() => {
    setCapability(null);
    void probeOnDeviceCapability().then(setCapability);
  }, []);

  useEffect(() => {
    const applyHash = () => {
      const hash = window.location.hash;
      if (!hash.startsWith("#lab=")) return;
      const decoded = decodeShare(hash);
      if (!decoded.ok) {
        setShareError(decoded.error);
        return;
      }
      setShareError(null);
      chooseMission(decoded.mission, "manual", "Opened from a shared link. Checked again in this browser.");
      replaceTiles(
        decoded.program.map((command) => handTile(command, "From a shared link.")),
        "manual",
        "Program from a shared link.",
      );
    };
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, [chooseMission, replaceTiles]);

  useEffect(() => {
    const shortcuts: Record<string, Command> = {
      f: "forward",
      l: "turn_left",
      r: "turn_right",
      b: "reverse",
      p: "pick",
      d: "drop",
    };
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
      const typed = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      const command = shortcuts[typed];
      if (command) {
        event.preventDefault();
        addCommand(command);
        return;
      }
      if (event.key === "Enter") {
        if (target && (target.tagName === "BUTTON" || target.tagName === "A" || target.tagName === "SUMMARY")) return;
        event.preventDefault();
        run();
        return;
      }
      if (event.key === "Backspace" || event.key === "Delete") {
        event.preventDefault();
        if (selectedId) {
          removeTile(selectedId);
          return;
        }
        setTiles((current) => current.slice(0, -1));
        markManual("Edited by hand. The program on the table is manual.");
        return;
      }
      if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && selectedId) {
        event.preventDefault();
        moveTile(selectedId, event.key === "ArrowLeft" ? -1 : 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [addCommand, markManual, moveTile, removeTile, run, selectedId]);

  return {
    backend,
    mission,
    missionSource,
    missionDetail,
    customMission,
    seeded,
    plan,
    tiles,
    sequenceSource,
    sequenceDetail,
    selectedId,
    setSelectedId,
    result,
    cursor,
    setCursor,
    playing,
    comparison,
    repair,
    stress,
    stressSubject,
    applyRepair,
    runStress,
    runExperiment,
    useShortestRoute,
    installRecorded,
    bfsRun,
    recorded: RECORDED_MISSIONS,
    failedRun: baseline && baseline.result.outcome !== "success" ? baseline.result : null,
    repairedRun: repair?.found ? repair.result : null,
    divergeIndex: repair?.found ? (repair.changes[0]?.index ?? null) : null,
    capability,
    appCheckStatus,
    photo,
    reading,
    readError,
    readWarnings,
    generating,
    generationErrors,
    generationNote,
    answeredModel,
    modelVersion,
    cloudNotice,
    difficulty,
    setDifficulty,
    trainerRequest,
    setTrainerRequest,
    chooseMission,
    labs,
    labNote,
    shareError,
    saveCurrentLab,
    installFloor,
    openLab,
    deleteSavedLab,
    moveTile,
    loadTrainee,
    loadPlanner,
    addCommand,
    updateSelected,
    removeTile,
    reorder,
    clearTiles: () => replaceTiles([], "manual", "The table is clear."),
    run,
    step,
    replay,
    resetView,
    focusStep,
    onFile,
    showFixture,
    enterFixtureKey,
    readPhoto,
    generate,
    rejectSample,
    refreshCapability,
    fixtures: FIXTURE_SEQUENCES,
    pose: poseAt(mission, result, cursor),
  };
}
