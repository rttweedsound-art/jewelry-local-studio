export const LOCAL_WORKFLOW_PRESETS = [
  {
    id: 'flux2-klein',
    label: 'FLUX.2 Klein 4B Image Edit (Apache 2.0 · 8–12 GB VRAM)',
    shortLabel: 'FLUX.2 Klein 4B',
    recommended: true,
    defaultSteps: 4,
    defaultCfg: 1.0,
    defaultUnet: 'flux-2-klein-4b-fp8.safetensors',
    defaultClip: 'qwen_3_4b.safetensors',
    defaultVae: 'flux2-vae.safetensors',
    descTh: 'แนะนำ — เจนเร็วมาก (4 steps), รองรับ 2 ภาพอ้างอิง ใช้เชิงพาณิชย์ได้',
    descEn: 'Recommended — Very fast (4 steps), dual-image reference edit, Apache 2.0',
  },
  {
    id: 'qwen-edit-2509',
    label: 'Qwen-Image-Edit 2509 Dual-Image (Apache 2.0 · 12–16 GB VRAM)',
    shortLabel: 'Qwen Edit 2509',
    recommended: false,
    defaultSteps: 20,
    defaultCfg: 4.0,
    defaultUnet: 'qwen_image_edit_2509_fp8_e4m3fn.safetensors',
    defaultClip: 'qwen_2.5_vl_7b_fp8_scaled.safetensors',
    defaultVae: 'qwen_image_vae.safetensors',
    descTh: 'เก็บรายละเอียดเพชร หนามเตย และตัวเรือนแม่นยำสูง (20 steps)',
    descEn: 'High-fidelity prong, pavé, and metal tone retention (20 steps)',
  },
  {
    id: 'custom',
    label: 'Custom Workflow JSON (นำเข้าจาก ComfyUI → Export API)',
    shortLabel: 'Custom Workflow',
    recommended: false,
    defaultSteps: 0,
    defaultCfg: 0,
    defaultUnet: '',
    defaultClip: '',
    defaultVae: '',
    descTh: 'ใช้ไฟล์ Export (API) จาก ComfyUI ของคุณเอง (FLUX 3, Qwen 2.1, Kontext ฯลฯ)',
    descEn: 'Use your own ComfyUI Export (API) workflow JSON',
  },
];

export const MODEL_DOWNLOAD_PACKS = [
  {
    id: 'flux2-klein-4b',
    presetId: 'flux2-klein',
    title: 'FLUX.2 Klein 4B (Apache 2.0 · แนะนำ)',
    sizeNote: '~10 GB total · การ์ดจอ 8–12 GB VRAM / Mac RAM 24 GB+',
    files: [
      {
        label: 'UNET (flux-2-klein-4b-fp8.safetensors)',
        subdir: 'diffusion_models',
        filename: 'flux-2-klein-4b-fp8.safetensors',
        url: 'https://huggingface.co/Comfy-Org/flux2-klein/resolve/main/split_files/diffusion_models/flux-2-klein-4b-fp8.safetensors',
      },
      {
        label: 'Text Encoder (qwen_3_4b.safetensors)',
        subdir: 'text_encoders',
        filename: 'qwen_3_4b.safetensors',
        url: 'https://huggingface.co/Comfy-Org/flux2-klein/resolve/main/split_files/text_encoders/qwen_3_4b.safetensors',
      },
      {
        label: 'VAE (flux2-vae.safetensors)',
        subdir: 'vae',
        filename: 'flux2-vae.safetensors',
        url: 'https://huggingface.co/Comfy-Org/flux2-klein/resolve/main/split_files/vae/flux2-vae.safetensors',
      },
    ],
  },
  {
    id: 'qwen-edit-2509',
    presetId: 'qwen-edit-2509',
    title: 'Qwen-Image-Edit 2509 (Apache 2.0)',
    sizeNote: '~28 GB total · การ์ดจอ 12–16 GB+ VRAM',
    files: [
      {
        label: 'UNET (qwen_image_edit_2509_fp8_e4m3fn.safetensors)',
        subdir: 'diffusion_models',
        filename: 'qwen_image_edit_2509_fp8_e4m3fn.safetensors',
        url: 'https://huggingface.co/Comfy-Org/Qwen-Image-Edit_ComfyUI/resolve/main/split_files/diffusion_models/qwen_image_edit_2509_fp8_e4m3fn.safetensors',
      },
      {
        label: 'Text Encoder (qwen_2.5_vl_7b_fp8_scaled.safetensors)',
        subdir: 'text_encoders',
        filename: 'qwen_2.5_vl_7b_fp8_scaled.safetensors',
        url: 'https://huggingface.co/Comfy-Org/Qwen-Image-Edit_ComfyUI/resolve/main/split_files/text_encoders/qwen_2.5_vl_7b_fp8_scaled.safetensors',
      },
      {
        label: 'VAE (qwen_image_vae.safetensors)',
        subdir: 'vae',
        filename: 'qwen_image_vae.safetensors',
        url: 'https://huggingface.co/Comfy-Org/Qwen-Image-Edit_ComfyUI/resolve/main/split_files/vae/qwen_image_vae.safetensors',
      },
    ],
  },
];

export const DEFAULT_NEGATIVE_PROMPT =
  'flat pasted sticker, floating ring, distorted hands, extra fingers, deformed jewelry, wrong metal color, blurry gemstones, low quality, text, watermark, logo, duplicate jewelry';

const FLUX2_KLEIN_TEMPLATE = {
  '1': {
    class_type: 'UNETLoader',
    inputs: {
      unet_name: 'flux-2-klein-4b-fp8.safetensors',
      weight_dtype: 'default',
    },
    _meta: { title: 'Load Diffusion Model (FLUX.2 Klein 4B)' },
  },
  '2': {
    class_type: 'CLIPLoader',
    inputs: {
      clip_name: 'qwen_3_4b.safetensors',
      type: 'flux2',
      device: 'default',
    },
    _meta: { title: 'Load CLIP (Qwen 3 4B)' },
  },
  '3': {
    class_type: 'VAELoader',
    inputs: {
      vae_name: 'flux2-vae.safetensors',
    },
    _meta: { title: 'Load VAE (FLUX.2)' },
  },
  '10': {
    class_type: 'LoadImage',
    inputs: {
      image: '{{JEWELRY_IMAGE}}',
      upload: 'image',
    },
    _meta: { title: 'Jewelry Image (Image 1)' },
  },
  '11': {
    class_type: 'LoadImage',
    inputs: {
      image: '{{REFERENCE_IMAGE}}',
      upload: 'image',
    },
    _meta: { title: 'Model / Scene Image (Image 2)' },
  },
  '12': {
    class_type: 'ImageScaleToTotalPixels',
    inputs: {
      image: ['10', 0],
      upscale_method: 'lanczos',
      megapixels: 1,
    },
    _meta: { title: 'Scale Jewelry Image' },
  },
  '13': {
    class_type: 'ImageScaleToTotalPixels',
    inputs: {
      image: ['11', 0],
      upscale_method: 'lanczos',
      megapixels: 1,
    },
    _meta: { title: 'Scale Reference Image' },
  },
  '14': {
    class_type: 'VAEEncode',
    inputs: {
      pixels: ['12', 0],
      vae: ['3', 0],
    },
    _meta: { title: 'Encode Jewelry Reference' },
  },
  '15': {
    class_type: 'VAEEncode',
    inputs: {
      pixels: ['13', 0],
      vae: ['3', 0],
    },
    _meta: { title: 'Encode Model/Scene Reference' },
  },
  '20': {
    class_type: 'CLIPTextEncode',
    inputs: {
      clip: ['2', 0],
      text: '{{PROMPT}}',
    },
    _meta: { title: 'Positive Prompt' },
  },
  '21': {
    class_type: 'ConditioningZeroOut',
    inputs: {
      conditioning: ['20', 0],
    },
    _meta: { title: 'Zero Out Negative Conditioning' },
  },
  '22': {
    class_type: 'ReferenceLatent',
    inputs: {
      conditioning: ['20', 0],
      latent: ['14', 0],
    },
    _meta: { title: 'Attach Jewelry Ref (Pos)' },
  },
  '23': {
    class_type: 'ReferenceLatent',
    inputs: {
      conditioning: ['22', 0],
      latent: ['15', 0],
    },
    _meta: { title: 'Attach Model/Scene Ref (Pos)' },
  },
  '24': {
    class_type: 'ReferenceLatent',
    inputs: {
      conditioning: ['21', 0],
      latent: ['14', 0],
    },
    _meta: { title: 'Attach Jewelry Ref (Neg)' },
  },
  '25': {
    class_type: 'ReferenceLatent',
    inputs: {
      conditioning: ['24', 0],
      latent: ['15', 0],
    },
    _meta: { title: 'Attach Model/Scene Ref (Neg)' },
  },
  '30': {
    class_type: 'EmptyFlux2LatentImage',
    inputs: {
      width: '{{WIDTH}}',
      height: '{{HEIGHT}}',
      batch_size: 1,
    },
    _meta: { title: 'Empty FLUX.2 Latent' },
  },
  '31': {
    class_type: 'Flux2Scheduler',
    inputs: {
      steps: 4,
      width: '{{WIDTH}}',
      height: '{{HEIGHT}}',
    },
    _meta: { title: 'FLUX.2 Scheduler' },
  },
  '32': {
    class_type: 'KSamplerSelect',
    inputs: {
      sampler_name: 'euler',
    },
    _meta: { title: 'Select Sampler' },
  },
  '33': {
    class_type: 'RandomNoise',
    inputs: {
      noise_seed: '{{SEED}}',
    },
    _meta: { title: 'Random Noise' },
  },
  '34': {
    class_type: 'CFGGuider',
    inputs: {
      model: ['1', 0],
      positive: ['23', 0],
      negative: ['25', 0],
      cfg: 1.0,
    },
    _meta: { title: 'CFG Guider' },
  },
  '35': {
    class_type: 'SamplerCustomAdvanced',
    inputs: {
      noise: ['33', 0],
      guider: ['34', 0],
      sampler: ['32', 0],
      sigmas: ['31', 0],
      latent_image: ['30', 0],
    },
    _meta: { title: 'Sampler Custom Advanced' },
  },
  '40': {
    class_type: 'VAEDecode',
    inputs: {
      samples: ['35', 0],
      vae: ['3', 0],
    },
    _meta: { title: 'VAE Decode' },
  },
  '41': {
    class_type: 'SaveImage',
    inputs: {
      images: ['40', 0],
      filename_prefix: 'jewelry_local_studio',
    },
    _meta: { title: 'Save Image' },
  },
};

const QWEN_EDIT_2509_TEMPLATE = {
  '1': {
    class_type: 'UNETLoader',
    inputs: {
      unet_name: 'qwen_image_edit_2509_fp8_e4m3fn.safetensors',
      weight_dtype: 'default',
    },
    _meta: { title: 'Load Diffusion Model (Qwen Image Edit 2509)' },
  },
  '2': {
    class_type: 'CLIPLoader',
    inputs: {
      clip_name: 'qwen_2.5_vl_7b_fp8_scaled.safetensors',
      type: 'qwen_image',
      device: 'default',
    },
    _meta: { title: 'Load CLIP (Qwen 2.5 VL 7B)' },
  },
  '3': {
    class_type: 'VAELoader',
    inputs: {
      vae_name: 'qwen_image_vae.safetensors',
    },
    _meta: { title: 'Load VAE (Qwen Image)' },
  },
  '4': {
    class_type: 'ModelSamplingAuraFlow',
    inputs: {
      model: ['1', 0],
      shift: 3,
    },
    _meta: { title: 'Model Sampling AuraFlow' },
  },
  '5': {
    class_type: 'CFGNorm',
    inputs: {
      model: ['4', 0],
      strength: 1,
    },
    _meta: { title: 'CFG Norm' },
  },
  '10': {
    class_type: 'LoadImage',
    inputs: {
      image: '{{JEWELRY_IMAGE}}',
      upload: 'image',
    },
    _meta: { title: 'Jewelry Image (Image 1)' },
  },
  '11': {
    class_type: 'LoadImage',
    inputs: {
      image: '{{REFERENCE_IMAGE}}',
      upload: 'image',
    },
    _meta: { title: 'Model / Scene Image (Image 2)' },
  },
  '12': {
    class_type: 'ImageScaleToTotalPixels',
    inputs: {
      image: ['10', 0],
      upscale_method: 'lanczos',
      megapixels: 1,
    },
    _meta: { title: 'Scale Jewelry Image' },
  },
  '13': {
    class_type: 'ImageScaleToTotalPixels',
    inputs: {
      image: ['11', 0],
      upscale_method: 'lanczos',
      megapixels: 1,
    },
    _meta: { title: 'Scale Reference Image' },
  },
  '20': {
    class_type: 'TextEncodeQwenImageEditPlus',
    inputs: {
      clip: ['2', 0],
      vae: ['3', 0],
      image1: ['12', 0],
      image2: ['13', 0],
      prompt: '{{PROMPT}}',
    },
    _meta: { title: 'Positive Prompt' },
  },
  '21': {
    class_type: 'TextEncodeQwenImageEditPlus',
    inputs: {
      clip: ['2', 0],
      vae: ['3', 0],
      image1: ['12', 0],
      image2: ['13', 0],
      prompt: '{{NEGATIVE_PROMPT}}',
    },
    _meta: { title: 'Negative Prompt' },
  },
  '30': {
    class_type: 'EmptySD3LatentImage',
    inputs: {
      width: '{{WIDTH}}',
      height: '{{HEIGHT}}',
      batch_size: 1,
    },
    _meta: { title: 'Empty SD3 Latent' },
  },
  '35': {
    class_type: 'KSampler',
    inputs: {
      model: ['5', 0],
      positive: ['20', 0],
      negative: ['21', 0],
      latent_image: ['30', 0],
      seed: '{{SEED}}',
      steps: 20,
      cfg: 4.0,
      sampler_name: 'euler',
      scheduler: 'simple',
      denoise: 1.0,
    },
    _meta: { title: 'KSampler' },
  },
  '40': {
    class_type: 'VAEDecode',
    inputs: {
      samples: ['35', 0],
      vae: ['3', 0],
    },
    _meta: { title: 'VAE Decode' },
  },
  '41': {
    class_type: 'SaveImage',
    inputs: {
      images: ['40', 0],
      filename_prefix: 'jewelry_local_studio',
    },
    _meta: { title: 'Save Image' },
  },
};

function deepClone(val) {
  return JSON.parse(JSON.stringify(val));
}

export function getTemplateWorkflow(presetId) {
  if (presetId === 'qwen-edit-2509') return deepClone(QWEN_EDIT_2509_TEMPLATE);
  return deepClone(FLUX2_KLEIN_TEMPLATE);
}

export function computeComfyDimensions(aspectRatio) {
  switch (aspectRatio) {
    case '9:16':
      return { width: 768, height: 1344 };
    case '4:5':
      return { width: 896, height: 1120 };
    case '3:4':
      return { width: 896, height: 1152 };
    case '4:3':
      return { width: 1152, height: 896 };
    case '16:9':
      return { width: 1344, height: 768 };
    default:
      return { width: 1024, height: 1024 };
  }
}

const SAMPLER_CLASSES = new Set([
  'KSampler',
  'KSamplerAdvanced',
  'CFGGuider',
  'DualCFGGuider',
  'BasicGuider',
  'SamplerCustomAdvanced',
]);
const SEED_NODE_CLASSES = new Set([
  'KSampler',
  'KSamplerAdvanced',
  'RandomNoise',
  'Seed',
  'Seed (rgthree)',
]);
const SAVE_IMAGE_CLASSES = new Set(['SaveImage', 'SaveImageAdvanced', 'PreviewImage']);
const PASSTHROUGH_RE =
  /^(ReferenceLatent|FluxGuidance|ConditioningCombine|ConditioningConcat|ConditioningSetArea|ConditioningSetAreaPercentage|ConditioningAverage|ConditioningZeroOut|ControlNetApply|ControlNetApplyAdvanced|ControlNetApplySD3|SetReferenceLatent|SetReferenceMultiLatent)/i;
const TEXT_ENCODER_RE = /(CLIPTextEncode|TextEncodeQwenImageEdit|TextEncode|PrimitiveString|String)/i;
const JEWELRY_TITLE_RE =
  /(jewelry|product|ring|item|earring|necklace|bracelet|image\s*1|img\s*1|เครื่องประดับ)/i;
const REFERENCE_TITLE_RE =
  /(model|reference|scene|hand|ear|neck|wrist|target|backdrop|image\s*2|img\s*2|ตัวแบบ|ฉาก)/i;

function isLinkRef(val) {
  return (
    Array.isArray(val) &&
    val.length >= 2 &&
    (typeof val[0] === 'string' || typeof val[0] === 'number')
  );
}

function sortedEntries(wf) {
  return Object.entries(wf).sort(([a], [b]) => {
    const na = Number(a);
    const nb = Number(b);
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
    return a.localeCompare(b);
  });
}

function parseWorkflowObject(input) {
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return { ok: false, errorCode: 'EMPTY', errorMessage: 'Workflow JSON is empty' };
    try {
      return { ok: true, obj: JSON.parse(trimmed) };
    } catch (err) {
      return {
        ok: false,
        errorCode: 'INVALID_JSON',
        errorMessage: `Invalid JSON: ${err?.message || 'parse error'}`,
      };
    }
  }
  if (input && typeof input === 'object' && !Array.isArray(input)) {
    return { ok: true, obj: input };
  }
  return { ok: false, errorCode: 'INVALID_JSON', errorMessage: 'Workflow must be a JSON object' };
}

function resolvePromptFieldOnNode(wf, startId, visited = new Set()) {
  const id = String(startId);
  if (visited.has(id)) return null;
  visited.add(id);

  const node = wf[id];
  if (!node || typeof node !== 'object') return null;
  const inputs = node.inputs && typeof node.inputs === 'object' ? node.inputs : {};
  const classType = String(node.class_type || '');

  for (const field of ['prompt', 'text', 'value', 'string']) {
    if (isLinkRef(inputs[field])) {
      const resolved = resolvePromptFieldOnNode(wf, inputs[field][0], visited);
      if (resolved) return resolved;
    }
  }

  if (PASSTHROUGH_RE.test(classType) || classType.startsWith('ControlNetApply')) {
    for (const key of ['conditioning', 'positive', 'conditioning_1', 'conditioning_to']) {
      if (isLinkRef(inputs[key])) {
        const resolved = resolvePromptFieldOnNode(wf, inputs[key][0], visited);
        if (resolved) return resolved;
      }
    }
  }

  if (typeof inputs.prompt === 'string') return { nodeId: id, field: 'prompt' };
  if (typeof inputs.text === 'string') return { nodeId: id, field: 'text' };
  if (typeof inputs.t5xxl === 'string' || typeof inputs.clip_l === 'string') {
    const fields = [];
    if (typeof inputs.t5xxl === 'string') fields.push('t5xxl');
    if (typeof inputs.clip_l === 'string') fields.push('clip_l');
    return { nodeId: id, field: fields[0], extraFields: fields.slice(1) };
  }
  if (typeof inputs.value === 'string') return { nodeId: id, field: 'value' };
  if (typeof inputs.string === 'string') return { nodeId: id, field: 'string' };
  return null;
}

function findPositivePromptTarget(wf) {
  const entries = sortedEntries(wf);
  for (const [id, node] of entries) {
    const inputs = node?.inputs || {};
    for (const [key, val] of Object.entries(inputs)) {
      if (typeof val === 'string' && val.includes('{{PROMPT}}')) {
        return { nodeId: id, field: key, fromPlaceholder: true };
      }
    }
  }

  for (const [, node] of entries) {
    if (!SAMPLER_CLASSES.has(String(node?.class_type || ''))) continue;
    const inputs = node?.inputs || {};
    for (const key of ['positive', 'conditioning']) {
      if (isLinkRef(inputs[key])) {
        const found = resolvePromptFieldOnNode(wf, inputs[key][0]);
        if (found) return found;
      }
    }
  }

  for (const [, node] of entries) {
    if (node?.class_type === 'SamplerCustomAdvanced' && isLinkRef(node?.inputs?.guider)) {
      const guider = wf[String(node.inputs.guider[0])];
      if (guider?.inputs) {
        for (const key of ['positive', 'conditioning']) {
          if (isLinkRef(guider.inputs[key])) {
            const found = resolvePromptFieldOnNode(wf, guider.inputs[key][0]);
            if (found) return found;
          }
        }
      }
    }
  }

  for (const [id, node] of entries) {
    const title = String(node?._meta?.title || '');
    if (/negative/i.test(title)) continue;
    if (!TEXT_ENCODER_RE.test(String(node?.class_type || ''))) continue;
    const found = resolvePromptFieldOnNode(wf, id);
    if (found) return found;
  }
  return null;
}

function scanPlaceholders(obj) {
  const found = new Set();
  const walk = (val) => {
    if (typeof val === 'string') {
      const matches = val.match(
        /\{\{(JEWELRY_IMAGE|REFERENCE_IMAGE|PROMPT|NEGATIVE_PROMPT|WIDTH|HEIGHT|SEED)\}\}/g
      );
      if (matches) matches.forEach((m) => found.add(m));
    } else if (Array.isArray(val)) {
      val.forEach(walk);
    } else if (val && typeof val === 'object') {
      Object.values(val).forEach(walk);
    }
  };
  walk(obj);
  return Array.from(found);
}

export function analyzeComfyWorkflow(workflowInput) {
  const parsed = parseWorkflowObject(workflowInput);
  if (!parsed.ok) {
    return { valid: false, errorCode: parsed.errorCode, errorMessage: parsed.errorMessage, summary: null };
  }
  const obj = parsed.obj;
  if (Array.isArray(obj.nodes) && Array.isArray(obj.links)) {
    return {
      valid: false,
      errorCode: 'UI_FORMAT_NOT_API',
      errorMessage:
        'This file is ComfyUI UI format (nodes/links). Please re-export using Workflow → Export (API).',
      summary: null,
    };
  }
  const apiNodes = sortedEntries(obj).filter(
    ([, node]) =>
      node &&
      typeof node === 'object' &&
      typeof node.class_type === 'string' &&
      node.inputs &&
      typeof node.inputs === 'object'
  );
  if (apiNodes.length === 0) {
    return {
      valid: false,
      errorCode: 'NOT_API_FORMAT',
      errorMessage: 'No valid ComfyUI API nodes found (expected class_type + inputs map).',
      summary: null,
    };
  }

  const loadImageNodes = apiNodes
    .filter(([, n]) => n.class_type === 'LoadImage')
    .map(([id, n]) => ({ id, title: String(n?._meta?.title || `LoadImage #${id}`) }));
  const samplerCount = apiNodes.filter(([, n]) => SAMPLER_CLASSES.has(n.class_type)).length;
  const saveImageCount = apiNodes.filter(([, n]) => SAVE_IMAGE_CLASSES.has(n.class_type)).length;
  const positivePromptTarget = findPositivePromptTarget(obj);
  const placeholders = scanPlaceholders(obj);

  return {
    valid: true,
    errorCode: null,
    errorMessage: '',
    summary: {
      nodeCount: apiNodes.length,
      loadImageNodes,
      positivePromptTarget,
      samplerCount,
      saveImageCount,
      usesPlaceholders: placeholders.length > 0,
      placeholders,
    },
  };
}

function replacePlaceholdersDeep(val, rep) {
  if (typeof val === 'string') {
    if (val === '{{WIDTH}}') return rep.width;
    if (val === '{{HEIGHT}}') return rep.height;
    if (val === '{{SEED}}') return rep.seed;
    let out = val;
    out = out.replaceAll('{{JEWELRY_IMAGE}}', rep.jewelryFilename);
    out = out.replaceAll('{{REFERENCE_IMAGE}}', rep.referenceFilename);
    out = out.replaceAll('{{PROMPT}}', rep.prompt);
    out = out.replaceAll('{{NEGATIVE_PROMPT}}', rep.negativePrompt);
    out = out.replaceAll('{{WIDTH}}', String(rep.width));
    out = out.replaceAll('{{HEIGHT}}', String(rep.height));
    out = out.replaceAll('{{SEED}}', String(rep.seed));
    return out;
  }
  if (Array.isArray(val)) return val.map((item) => replacePlaceholdersDeep(item, rep));
  if (val && typeof val === 'object') {
    const next = {};
    for (const [k, v] of Object.entries(val)) next[k] = replacePlaceholdersDeep(v, rep);
    return next;
  }
  return val;
}

export function prepareComfyWorkflow(
  workflowInput,
  {
    jewelryFilename,
    referenceFilename,
    prompt,
    negativePrompt = DEFAULT_NEGATIVE_PROMPT,
    aspectRatio = '1:1',
    seed,
    steps,
    cfg,
    unetName,
    clipName,
    vaeName,
  }
) {
  const analysis = analyzeComfyWorkflow(workflowInput);
  if (!analysis.valid) throw new Error(analysis.errorMessage);
  const parsed = parseWorkflowObject(workflowInput);
  const { width, height } = computeComfyDimensions(aspectRatio);
  const numericSeed =
    typeof seed === 'number' && Number.isFinite(seed) && seed >= 0
      ? Math.floor(seed)
      : Math.floor(Math.random() * 2147483647);

  const phs = analysis.summary.placeholders;
  const wf = replacePlaceholdersDeep(deepClone(parsed.obj), {
    jewelryFilename: String(jewelryFilename || ''),
    referenceFilename: String(referenceFilename || ''),
    prompt: String(prompt || ''),
    negativePrompt: String(negativePrompt || DEFAULT_NEGATIVE_PROMPT),
    width,
    height,
    seed: numericSeed,
  });

  const entries = sortedEntries(wf);

  // Auto-assign LoadImage nodes if placeholders omitted
  if ((!phs.includes('{{JEWELRY_IMAGE}}') || !phs.includes('{{REFERENCE_IMAGE}}')) && analysis.summary.loadImageNodes.length > 0) {
    const loadNodes = analysis.summary.loadImageNodes;
    let jewelryId = null;
    let refId = null;
    for (const item of loadNodes) {
      if (!jewelryId && JEWELRY_TITLE_RE.test(item.title)) jewelryId = item.id;
      else if (!refId && REFERENCE_TITLE_RE.test(item.title)) refId = item.id;
    }
    const rest = loadNodes.map((n) => n.id).filter((id) => id !== jewelryId && id !== refId);
    if (!jewelryId && rest.length > 0) jewelryId = rest.shift();
    if (!refId && rest.length > 0) refId = rest.shift();

    if (!phs.includes('{{JEWELRY_IMAGE}}') && jewelryId && wf[jewelryId]?.inputs) {
      wf[jewelryId].inputs.image = String(jewelryFilename || '');
    }
    if (!phs.includes('{{REFERENCE_IMAGE}}') && refId && wf[refId]?.inputs) {
      wf[refId].inputs.image = String(referenceFilename || '');
    }
  }

  // Auto-inject positive prompt if {{PROMPT}} omitted
  if (!phs.includes('{{PROMPT}}')) {
    const target = findPositivePromptTarget(wf);
    if (target && wf[target.nodeId]?.inputs) {
      wf[target.nodeId].inputs[target.field] = String(prompt || '');
      if (Array.isArray(target.extraFields)) {
        for (const extra of target.extraFields) wf[target.nodeId].inputs[extra] = String(prompt || '');
      }
    }
  }

  // Seed + optional Steps / CFG / Model file overrides
  for (const [, node] of entries) {
    if (!node || typeof node !== 'object' || !node.inputs) continue;
    const ct = String(node.class_type || '');

    if (!phs.includes('{{SEED}}') && SEED_NODE_CLASSES.has(ct)) {
      if (typeof node.inputs.seed === 'number') node.inputs.seed = numericSeed;
      if (typeof node.inputs.noise_seed === 'number') node.inputs.noise_seed = numericSeed;
    }

    if (typeof steps === 'number' && Number.isFinite(steps) && steps > 0) {
      if ((ct === 'KSampler' || ct === 'KSamplerAdvanced' || ct === 'Flux2Scheduler') && typeof node.inputs.steps === 'number') {
        node.inputs.steps = Math.round(steps);
      }
    }

    if (typeof cfg === 'number' && Number.isFinite(cfg) && cfg > 0) {
      if ((ct === 'KSampler' || ct === 'CFGGuider') && typeof node.inputs.cfg === 'number') {
        node.inputs.cfg = Number(cfg);
      }
    }

    if (unetName && typeof unetName === 'string' && unetName.trim() && ct === 'UNETLoader' && typeof node.inputs.unet_name === 'string') {
      node.inputs.unet_name = unetName.trim();
    }
    if (clipName && typeof clipName === 'string' && clipName.trim() && ct === 'CLIPLoader' && typeof node.inputs.clip_name === 'string') {
      node.inputs.clip_name = clipName.trim();
    }
    if (vaeName && typeof vaeName === 'string' && vaeName.trim() && ct === 'VAELoader' && typeof node.inputs.vae_name === 'string') {
      node.inputs.vae_name = vaeName.trim();
    }
  }

  return { workflow: wf, seedUsed: numericSeed, width, height };
}

export function buildJewelryPrompt({
  mode,
  gender = 'female',
  placement = 'ear',
  sceneId = 'studio-white',
  formatRatio = '1:1',
  hoopThroughLobe = true,
  pieceLabel = 'fine jewelry piece',
  customNote = '',
}) {
  const sceneDescriptions = {
    'pure-white':
      'isolated and centered on the pure seamless crisp white e-commerce studio cyclorama sweep from Image 2 (#FFFFFF), balanced diffused softbox lighting, crisp gemstone clarity, and an ultra-subtle natural contact shadow underneath suitable for eBay/Etsy hero listings',
    'studio-white':
      'resting naturally on the clean minimalist warm alabaster matte pedestal from Image 2 in a luxury studio with softbox lighting and gentle contact shadow',
    'bust-stand':
      'draped naturally with realistic 3D gravity over the minimalist matte white porcelain jewelry neck bust stand from Image 2, curving behind both sides with soft shadow',
    'ear-stand':
      'mounted cleanly on the sculpted matte white ceramic ear display block from Image 2, with realistic piercing insertion shadow and balanced studio lighting',
    'elegant-black':
      'resting naturally on the satin-matte black obsidian stone plinth from Image 2 under a moody warm directional spotlight with delicate reflection and deep AO shadow',
    marble:
      'resting on polished white Carrara marble from Image 2 with subtle veining, realistic contact shadow, and sunlit architectural shadows',
    'skin-tones':
      'resting naturally on sculpted warm sandstone and draped champagne silk from Image 2 in diffused editorial light',
    nature:
      'resting on honed warm travertine stone from Image 2 with delicate sunlit olive-leaf shadow patterns and botanical depth',
  };

  const placementInstructions = {
    hand: [
      `Re-orient and fit the exact ring (${pieceLabel}) from Image 1 in authentic 3D perspective around the ring finger of the hand in Image 2.`,
      `Keep the gemstone and band scaled realistically to human finger proportions — do not make the ring oversized.`,
      `Wrap the band snugly around the finger circumference so the underside shank is completely occluded behind the finger.`,
      `Add subtle skin compression, natural cast shadow on the skin beneath the stone, and warm skin-tone reflections in polished metal.`,
      `Do NOT paste a flat circular sticker on top of the finger.`,
    ].join(' '),
    ear: hoopThroughLobe
      ? `Fit the exact earring (${pieceLabel}) from Image 1 worn naturally on the bare earlobe in Image 2, passing through the piercing hole with the rear arc occluded behind the earlobe and natural contact shadow.`
      : `Fit the exact earring (${pieceLabel}) from Image 1 worn flush and naturally on the bare earlobe in Image 2 with realistic scale, contact shadow, and matched skin lighting.`,
    neck: `Drape the exact necklace (${pieceLabel}) from Image 1 naturally across the collarbone and bare neckline in Image 2, curving behind both sides of the neck with realistic gravity, skin shadows, and metallic reflections.`,
    wrist: `Wrap the exact bracelet/bangle (${pieceLabel}) from Image 1 in authentic 3D perspective around the bare wrist in Image 2, occluding the rear arc behind the arm with soft contact shadow and natural reflections.`,
  };

  const extra = customNote && customNote.trim() ? ` Additional styling direction: ${customNote.trim()}.` : '';

  if (mode === 'model') {
    const modelDesc =
      gender === 'male' ? 'the male model hand/portrait in Image 2' : 'the female model hand/portrait in Image 2';
    return [
      `Image 1 is the exact ${pieceLabel} jewelry product photo. Image 2 is the target editorial model photograph.`,
      placementInstructions[placement] || placementInstructions.ear,
      `Preserve the exact skin pose, background, lighting direction, and composition of ${modelDesc}.`,
      `Preserve every diamond facet, prong count, gemstone cut, pavé detail, proportion, and exact metal tone from Image 1 identically.`,
      `Macro haute joaillerie campaign photography, natural depth of field, authentic skin texture, ${formatRatio} composition.${extra}`,
      `Generate a brand-new photorealistic editorial photograph combining Image 1 onto Image 2. Zero text, watermarks, or extra jewelry.`,
    ].join(' ');
  }

  return [
    `Image 1 is the exact ${pieceLabel} jewelry product photo. Image 2 is the target luxury studio backdrop.`,
    `Place the exact jewelry piece from Image 1 ${sceneDescriptions[sceneId] || sceneDescriptions['studio-white']}.`,
    `Preserve exact shape, metal tone, prongs, gemstones, and craftsmanship from Image 1 identically.`,
    `Macro studio lens clarity, realistic 3D contact shadows, ambient light wrap, ${formatRatio} composition.${extra}`,
    `Generate a brand-new photorealistic editorial photograph combining Image 1 onto Image 2. Zero text, watermarks, or extra jewelry.`,
  ].join(' ');
}
