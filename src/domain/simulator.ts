import { explainIllegal, initialState, isSuccess, transition } from "./motion.ts";
import type { Command, Mission, RunResult, StepTrace } from "./types.ts";

/**
 * Run a program on a mission. Pure and deterministic: the same mission and
 * commands always produce the same trace. Nothing here calls a model.
 */
export function runProgram(mission: Mission, commands: Array<Command | null>): RunResult {
  let state = initialState(mission);
  const steps: StepTrace[] = [];

  const finish = (outcome: RunResult["outcome"], failingIndex: number | null, message: string): RunResult => ({
    steps,
    outcome,
    failingIndex,
    message,
    final: state,
  });

  if (commands.length === 0) {
    return finish("incomplete", null, "There is no program on the table yet.");
  }

  for (let index = 0; index < commands.length; index += 1) {
    const command = commands[index];
    const before = { ...state };

    if (index >= mission.maxSteps) {
      const message = `Card ${index + 1} exceeds this floor's ${mission.maxSteps}-step limit.`;
      steps.push({
        index,
        command,
        before,
        after: before,
        status: "fault",
        message,
        blocked: null,
        outOfBounds: false,
      });
      return finish("fault", index, message);
    }

    if (command == null) {
      const message = `Card ${index + 1} is unreadable. The floor will not guess.`;
      steps.push({
        index,
        command: null,
        before,
        after: before,
        status: "fault",
        message,
        blocked: null,
        outOfBounds: false,
      });
      return finish("fault", index, message);
    }

    const next = transition(mission, state, command);
    if (!next) {
      const illegal = explainIllegal(mission, state, command, index);
      steps.push({
        index,
        command,
        before,
        after: before,
        status: illegal.status,
        message: illegal.message,
        blocked: illegal.blocked,
        outOfBounds: illegal.outOfBounds,
      });
      return finish(illegal.status, index, illegal.message);
    }

    const message =
      command === "pick" ? `Card ${index + 1}: crate picked up.` : command === "drop" ? `Card ${index + 1}: crate set in the bay.` : `Card ${index + 1}: ok.`;
    state = next;
    steps.push({
      index,
      command,
      before,
      after: { ...next },
      status: "ok",
      message,
      blocked: null,
      outOfBounds: false,
    });
  }

  if (isSuccess(mission, state)) {
    const message =
      mission.kind === "deliver"
        ? "The crate is in the bay and the vehicle is home."
        : "The vehicle reached the bay.";
    return finish("success", null, message);
  }

  return finish(
    "incomplete",
    null,
    mission.kind === "deliver"
      ? "The program ended before the crate was in the bay with the vehicle home."
      : "The program ended before the vehicle reached the bay.",
  );
}
