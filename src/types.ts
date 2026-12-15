export interface PromptPreset {
  id: string;
  name: string;
  family: "anima" | "sdxl" | "any" | string;
  prompt: string;
  negativePrompt: string;
  width: number;
  height: number;
  steps: number;
  cfgScale: number;
  samplingMethod: string;
  scheduler: string;
  clipSkip: number;
  hiresEnabled: boolean;
  faceFixEnabled: boolean;
  handFixEnabled: boolean;
}

export interface AppConfig {
  engineDir: string;
  modelDirs: string[];
  upscalerDir: string;
  outputDir: string;
  filenameTemplate: string;
  language: "en" | "zh-TW" | "ja" | string;
  port: number;
  mcpEnabled: boolean;
  mcpPort: number;
  extraArgs: string[];
  offloadToCpu: boolean;
  vaeOnCpu: boolean;
  clipOnCpu: boolean;
  flashAttn: boolean;
  presets: PromptPreset[];
}

export interface ServerStatus {
  state: "stopped" | "starting" | "ready" | "error";
  port: number;
  baseUrl: string;
  error: string | null;
  enginePath: string;
}

export interface ModelFileEntry {
  id: string;
  name: string;
  category: string;
  root?: string;
  relative_path?: string;
  path?: string;
}

export interface RecipeSlot {
  id: string;
  label?: string;
  required?: boolean;
  categories?: string[];
}

export interface RecipeEntry {
  id: string;
  name: string;
  description?: string;
  size_multiple?: number;
  slots: RecipeSlot[];
  defaults?: {
    width?: number;
    height?: number;
    steps?: number;
    cfg_scale?: number;
    sampling_method?: string;
    scheduler?: string;
  };
  effective_features?: Record<string, boolean>;
}

export interface LoraInfo {
  name: string;
  path: string;
  display_path?: string;
}

export interface UpscalerInfo {
  name: string;
  model: boolean;
}

export interface CapabilitiesData {
  samplers?: string[];
  schedulers?: string[];
  preview_modes?: string[];
  loras?: LoraInfo[];
  upscalers?: UpscalerInfo[];
  limits?: {
    max_batch_count?: number;
    max_width?: number;
    max_height?: number;
  };
}

export interface CatalogResponse {
  recipes: { recipes?: RecipeEntry[]; errors?: string[] };
  files: { files?: ModelFileEntry[]; errors?: string[] };
  capabilities: CapabilitiesData;
  modelStatus: {
    state?: string;
    recipe?: string | null;
    models?: Record<string, string>;
  };
  detectorsReady: {
    face: boolean;
    hand: boolean;
  };
}

export interface LoraSelection {
  path: string;
  multiplier: number;
}

export interface HiresOptions {
  enabled: boolean;
  upscaler: string;
  scale: number;
  steps: number;
  denoisingStrength: number;
  upscaleTileSize: number;
}

export interface DetailerOptions {
  enabled: boolean;
  confidence: number;
  denoisingStrength: number;
  steps: number;
  padding: number;
  cropSize: number;
  maxDetections: number;
  promptOverride: string;
}

export interface GenerationMeta {
  prompt: string;
  negativePrompt: string;
  recipe: string;
  modelLabel: string;
  modelSlots: Record<string, string>;
  width: number;
  height: number;
  steps: number;
  cfgScale: number;
  samplingMethod: string;
  scheduler: string;
  clipSkip: number;
  seed: number;
  batchCount: number;
  strength: number;
  loras: LoraSelection[];
  createdAt: string;
  elapsedMs?: number | null;
  hiresEnabled?: boolean;
  facesFixed?: number;
  handsFixed?: number;
  upscaledWith?: string | null;
  controlNetLabel?: string | null;
  controlType?: string | null;
  controlStrength?: number | null;
}

export interface GenerateRequest {
  prompt: string;
  negativePrompt: string;
  recipe: string;
  modelLabel: string;
  modelSlots: Record<string, string>;
  width: number;
  height: number;
  steps: number;
  cfgScale: number;
  samplingMethod: string;
  scheduler: string;
  clipSkip: number;
  seed: number;
  batchCount: number;
  loras: LoraSelection[];
  initImage: string | null;
  maskImage: string | null;
  refImages: string[];
  controlImage: string | null;
  controlStrength: number | null;
  controlType: string | null;
  strength: number;
  preview: string;
  hires: HiresOptions | null;
  faceFix: DetailerOptions | null;
  handFix: DetailerOptions | null;
}

export interface RefineRequest {
  filePath: string;
  recipe: string;
  modelLabel: string;
  modelSlots: Record<string, string>;
  prompt: string;
  negativePrompt: string;
  cfgScale: number;
  samplingMethod: string;
  scheduler: string;
  clipSkip: number;
  seed: number;
  loras: LoraSelection[];
  faceFix: DetailerOptions | null;
  handFix: DetailerOptions | null;
  upscaler: string | null;
  upscaleTileSize: number | null;
}

export interface RefineResponse {
  item: GalleryItem;
  facesFixed: number;
  handsFixed: number;
  upscaled: boolean;
}

export interface McpInfo {
  enabled: boolean;
  url: string;
  snippet: string;
  tools: string[];
}

export interface GalleryItem {
  id: string;
  filePath: string;
  fileName: string;
  createdAt: string;
  meta: GenerationMeta | null;
}

export interface PollJobResponse {
  raw: {
    id?: string;
    status?: "queued" | "loading" | "generating" | "completed" | "failed" | "cancelled";
    stage?: string;
    progress?: {
      completed?: number | null;
      total?: number | null;
      unit?: string | null;
      step?: number;
      steps?: number;
      percent?: number;
      stage?: string;
      detail?: string;
    };
    preview?: {
      b64_json?: string;
      step?: number;
      total_steps?: number;
      pass?: number;
    } | string | null;
    error?: { code?: string; message?: string } | null;
    queue_position?: number;
  };
  savedItems: GalleryItem[];
}

export type ModelFamilyGroup = "anima" | "sdxl" | "qwen" | "other";

export interface SmartModelOption {
  key: string;
  label: string;
  family: ModelFamilyGroup;
  recipeId: string;
  primarySlot: "model" | "diffusion_model";
  fileId: string;
  defaultSlots: Record<string, string>;
  defaults: {
    width: number;
    height: number;
    steps: number;
    cfgScale: number;
    samplingMethod: string;
    scheduler: string;
    clipSkip: number;
  };
}

export interface ControlNetOption {
  id: string;
  label: string;
  rawName: string;
  isUnion: boolean;
  defaultType: string;
}

export function formatControlNetOption(f: ModelFileEntry): ControlNetOption {
  const parts = f.name.replace(/\\/g, "/").split("/").filter(Boolean);
  const last = parts[parts.length - 1] ?? f.name;
  let label = last.replace(/\.(safetensors|gguf|ckpt|pt|pth)$/i, "");
  if (
    /^diffusion_pytorch_model/i.test(label) &&
    parts.length >= 2
  ) {
    label = parts[parts.length - 2];
  }
  const hay = `${f.id} ${f.name}`.toLowerCase();
  const isUnion = hay.includes("union") || hay.includes("promax");
  let defaultType = "openpose";
  if (hay.includes("openpose") || hay.includes("pose")) defaultType = "openpose";
  else if (hay.includes("scribble") || hay.includes("sketch")) defaultType = "scribble";
  else if (hay.includes("canny")) defaultType = "canny";
  else if (hay.includes("lineart")) defaultType = "anime_lineart";
  else if (hay.includes("depth")) defaultType = "depth";
  else if (hay.includes("normal")) defaultType = "normal";
  else if (hay.includes("tile")) defaultType = "tile";
  return {
    id: f.id,
    label,
    rawName: f.name,
    isUnion,
    defaultType,
  };
}

export function buildSmartModels(catalog: CatalogResponse): {
  models: SmartModelOption[];
  vaes: ModelFileEntry[];
  textEncoders: ModelFileEntry[];
  controlNets: ControlNetOption[];
  loras: LoraInfo[];
  upscalers: UpscalerInfo[];
} {
  const files = catalog.files?.files ?? [];
  const checkpoints = files.filter((f) => f.category === "checkpoints");
  const diffModels = files.filter((f) => f.category === "diffusion_models");
  const vaes = files.filter((f) => f.category === "vae");
  const textEncoders = files.filter(
    (f) => f.category === "text_encoders" || f.category === "clip"
  );
  const controlNets = files
    .filter((f) => f.category === "controlnet")
    .map(formatControlNetOption);
  const loras = catalog.capabilities?.loras ?? [];
  const upscalers = catalog.capabilities?.upscalers ?? [];

  const findFile = (list: ModelFileEntry[], patterns: RegExp[]) => {
    for (const pat of patterns) {
      const hit = list.find((f) => pat.test(f.name) || pat.test(f.id));
      if (hit) return hit.id;
    }
    return "";
  };

  const animaLlm = findFile(textEncoders, [/qwen[_-]?3[_-]?0\.?6b/i, /qwen3/i]);
  const animaVae = findFile(vaes, [/qwen[_-]?image[_-]?vae/i, /wan[_-]?2\.?1[_-]?vae/i]);
  const qwen21Llm = findFile(textEncoders, [/qwen3\.5|qwen[_-]?image[_-]?2\.1/i, /qwen3vl/i]);
  const qwen21Vae = findFile(vaes, [/qwen[_-]?image[_-]?2\.1[_-]?vae/i, /qwen[_-]?image[_-]?vae/i]);

  const models: SmartModelOption[] = [];

  for (const f of diffModels) {
    const lower = f.name.toLowerCase();
    const isQwen = lower.includes("qwen");
    if (!isQwen) {
      const slots: Record<string, string> = { diffusion_model: f.id };
      if (animaLlm) slots.llm = animaLlm;
      if (animaVae) slots.vae = animaVae;
      models.push({
        key: f.id,
        label: f.name.replace(/\.(safetensors|gguf|ckpt)$/i, ""),
        family: "anima",
        recipeId: "anima",
        primarySlot: "diffusion_model",
        fileId: f.id,
        defaultSlots: slots,
        defaults: {
          width: 832,
          height: 1216,
          steps: 24,
          cfgScale: 4.5,
          samplingMethod: "euler",
          scheduler: "discrete",
          clipSkip: -1,
        },
      });
    } else {
      const slots: Record<string, string> = { diffusion_model: f.id };
      if (qwen21Llm) slots.llm = qwen21Llm;
      if (qwen21Vae) slots.vae = qwen21Vae;
      models.push({
        key: f.id,
        label: f.name.replace(/\.(safetensors|gguf|ckpt)$/i, ""),
        family: "qwen",
        recipeId: lower.includes("2.1") ? "qwen-image-21" : "qwen-image",
        primarySlot: "diffusion_model",
        fileId: f.id,
        defaultSlots: slots,
        defaults: {
          width: 1024,
          height: 1024,
          steps: 20,
          cfgScale: lower.includes("2.1") ? 1.0 : 4.0,
          samplingMethod: "euler",
          scheduler: "discrete",
          clipSkip: -1,
        },
      });
    }
  }

  for (const f of checkpoints) {
    models.push({
      key: f.id,
      label: f.name.replace(/\.(safetensors|gguf|ckpt)$/i, ""),
      family: "sdxl",
      recipeId: "sdxl-checkpoint",
      primarySlot: "model",
      fileId: f.id,
      defaultSlots: { model: f.id },
      defaults: {
        width: 832,
        height: 1216,
        steps: 24,
        cfgScale: 5.5,
        samplingMethod: "euler_a",
        scheduler: "karras",
        clipSkip: 2,
      },
    });
  }

  return { models, vaes, textEncoders, controlNets, loras, upscalers };
}
