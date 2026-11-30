export interface CapabilityReport {
  promptApiPresent: boolean;
  availability: string | null;
  multimodalReady: boolean;
  canAttempt: boolean;
  summary: string;
  reasons: string[];
  checkedAt: string | null;
}

const FLAG = "chrome://flags/#prompt-api-for-gemini-nano-multimodal-input";

export function interpretPromptApi(input: {
  hasLanguageModel: boolean;
  availability: string | null;
  error?: string | null;
}): Omit<CapabilityReport, "checkedAt"> {
  if (!input.hasLanguageModel) {
    return {
      promptApiPresent: false,
      availability: null,
      multimodalReady: false,
      canAttempt: false,
      summary: "On-device Nano is unavailable in this browser.",
      reasons: [
        "The Chrome Prompt API (window.LanguageModel) is not exposed.",
        "Card photographs need desktop Chrome 139 or newer, opened at http://localhost or another secure origin.",
        `Enable ${FLAG}, restart Chrome, and confirm the on-device model is downloaded.`,
        "KINETILE will not invent a reading.",
      ],
    };
  }

  if (input.error) {
    return {
      promptApiPresent: true,
      availability: null,
      multimodalReady: false,
      canAttempt: false,
      summary: "The Prompt API is present, but the multimodal check failed.",
      reasons: [input.error, "No photograph will be sent, and no reading will be invented."],
    };
  }

  const availability = input.availability;
  if (availability === "available") {
    return {
      promptApiPresent: true,
      availability,
      multimodalReady: true,
      canAttempt: true,
      summary: "Multimodal Gemini Nano is available on this device.",
      reasons: ["LanguageModel.availability() reported available for text and image input."],
    };
  }
  if (availability === "downloadable" || availability === "downloading") {
    return {
      promptApiPresent: true,
      availability,
      multimodalReady: false,
      canAttempt: true,
      summary:
        availability === "downloading"
          ? "Gemini Nano is downloading. A reading starts only after you click, and only when the model is ready."
          : "Gemini Nano can be downloaded on this device, but it is not ready yet.",
      reasons: [
        "The first Read click calls initializeDeviceModel() after your gesture. That may take several minutes.",
        "Until a real on-device response arrives, the sequence stays empty.",
      ],
    };
  }
  if (availability === "unavailable") {
    return {
      promptApiPresent: true,
      availability,
      multimodalReady: false,
      canAttempt: false,
      summary: "Multimodal Gemini Nano is unavailable.",
      reasons: [
        `Enable ${FLAG} and restart Chrome.`,
        "availability() returned unavailable for image input. KINETILE will not pretend otherwise and will not send the photograph to the cloud.",
      ],
    };
  }

  return {
    promptApiPresent: true,
    availability,
    multimodalReady: false,
    canAttempt: false,
    summary: "On-device Nano did not report a usable state.",
    reasons: [
      availability ? `Unexpected availability value “${availability}”.` : "availability() returned nothing.",
      "The photograph will not be read until the check reports available, downloadable, or downloading.",
    ],
  };
}

interface LanguageModelLike {
  availability: (options?: unknown) => Promise<unknown>;
}

export async function probeOnDeviceCapability(): Promise<CapabilityReport> {
  const checkedAt = new Date().toISOString();
  const host = globalThis as { LanguageModel?: LanguageModelLike };
  const languageModel = host.LanguageModel;
  if (!languageModel || typeof languageModel.availability !== "function") {
    return { ...interpretPromptApi({ hasLanguageModel: false, availability: null }), checkedAt };
  }
  try {
    const availability = await languageModel.availability({
      expectedInputs: [
        { type: "text", languages: ["en"] },
        { type: "image" },
      ],
      expectedOutputs: [{ type: "text", languages: ["en"] }],
    });
    return {
      ...interpretPromptApi({
        hasLanguageModel: true,
        availability: typeof availability === "string" ? availability : null,
      }),
      checkedAt,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ...interpretPromptApi({ hasLanguageModel: true, availability: null, error: message }), checkedAt };
  }
}
