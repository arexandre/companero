export const MAX_IMAGE_SIDE_PRIMARY = 1024;
export const MAX_IMAGE_SIDE_SECONDARY = 896;
export const MAX_IMAGE_SIDE_TERTIARY = 768;
export const JPEG_QUALITY_PRIMARY = 0.78;
export const JPEG_QUALITY_SECONDARY = 0.65;
export const JPEG_QUALITY_TERTIARY = 0.55;
export const TARGET_MAX_BYTES = 350 * 1024; // 350 KB
export const HARD_MAX_BASE64_CHARS = 1_500_000; // ~1.1 MB

export type CompressedImageResult = {
  mimeType: "image/jpeg";
  base64: string;
  previewDataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
};

export type Dimensions = {
  width: number;
  height: number;
};

/**
 * Calcula dimensões proporcionais limitando o maior lado a `maxSide` sem ampliar imagens menores.
 */
export function computeTargetDimensions(
  width: number,
  height: number,
  maxSide: number = MAX_IMAGE_SIDE_PRIMARY
): Dimensions {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    throw new Error("Dimensões de imagem inválidas.");
  }

  const safeMax = Math.max(64, Math.round(maxSide));
  const longest = Math.max(width, height);
  if (longest <= safeMax) {
    return { width: Math.round(width), height: Math.round(height) };
  }

  const scale = safeMax / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale))
  };
}

/**
 * Estima o tamanho real em bytes de uma string base64 (sem o prefixo data:...).
 */
export function estimateBase64ByteLength(base64: string): number {
  const clean = base64.trim();
  if (!clean) return 0;
  const padding = clean.endsWith("==") ? 2 : clean.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
}

/**
 * Define os passos de compressão progressiva (1º passe 1024px q=0.78; 2º passe 896px q=0.65 se >350KB).
 */
export const COMPRESSION_PASSES: ReadonlyArray<{
  maxSide: number;
  quality: number;
}> = [
  { maxSide: MAX_IMAGE_SIDE_PRIMARY, quality: JPEG_QUALITY_PRIMARY },
  { maxSide: MAX_IMAGE_SIDE_SECONDARY, quality: JPEG_QUALITY_SECONDARY },
  { maxSide: MAX_IMAGE_SIDE_TERTIARY, quality: JPEG_QUALITY_TERTIARY }
];

export function shouldRunNextPass(
  sizeBytes: number,
  passIndex: number,
  totalPasses: number = COMPRESSION_PASSES.length
): boolean {
  return sizeBytes > TARGET_MAX_BYTES && passIndex < totalPasses - 1;
}

export function validateInputImageFile(file: {
  type?: string;
  size?: number;
  name?: string;
}): string | null {
  if (!file || typeof file.size !== "number" || file.size <= 0) {
    return "Essa foto parece estar vazia. Tente selecionar outra imagem.";
  }

  const mime = (file.type || "").toLowerCase();
  const name = (file.name || "").toLowerCase();
  const looksLikeImageByExt = /\.(jpe?g|png|webp|heic|heif|avif|gif)$/.test(name);

  if (mime && !mime.startsWith("image/") && !looksLikeImageByExt) {
    return "Esse arquivo não parece uma foto válida. Escolha uma imagem da câmera ou fototeca.";
  }

  return null;
}

function loadImageElement(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new Error(
          "Não consegui abrir essa foto no navegador. Tente tirar novamente ou escolher outra da fototeca."
        )
      );
    img.src = objectUrl;
  });
}

function renderToJpegDataUrl(
  img: HTMLImageElement,
  width: number,
  height: number,
  quality: number
): string {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Não foi possível preparar a imagem para análise.");
    }
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    // Libera memória de backing store imediatamente (essencial no Safari iOS)
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Redimensiona e comprime uma foto capturada no iPhone via Canvas antes do envio para /api/analyze.
 * Garante revogação do ObjectURL em bloco `finally` para evitar vazamento de memória no Safari iOS.
 */
export async function compressImageFile(
  file: File
): Promise<CompressedImageResult> {
  const validationError = validateInputImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const naturalWidth = img.naturalWidth || img.width;
    const naturalHeight = img.naturalHeight || img.height;

    if (!naturalWidth || !naturalHeight) {
      throw new Error(
        "Não consegui ler as dimensões dessa foto. Tente novamente com outra imagem."
      );
    }

    let finalResult: CompressedImageResult | null = null;

    for (let i = 0; i < COMPRESSION_PASSES.length; i += 1) {
      const pass = COMPRESSION_PASSES[i];
      const { width, height } = computeTargetDimensions(
        naturalWidth,
        naturalHeight,
        pass.maxSide
      );
      const dataUrl = renderToJpegDataUrl(img, width, height, pass.quality);
      const commaIdx = dataUrl.indexOf(",");
      const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : "";
      const sizeBytes = estimateBase64ByteLength(base64);

      if (!base64 || sizeBytes === 0) {
        throw new Error(
          "Não foi possível comprimir essa foto. Tente tirar outra com boa iluminação."
        );
      }

      finalResult = {
        mimeType: "image/jpeg",
        base64,
        previewDataUrl: dataUrl,
        width,
        height,
        sizeBytes
      };

      if (!shouldRunNextPass(sizeBytes, i, COMPRESSION_PASSES.length)) {
        break;
      }
    }

    if (!finalResult || finalResult.base64.length > HARD_MAX_BASE64_CHARS) {
      throw new Error(
        "Essa foto ficou grande demais mesmo após otimizar. Tente tirar um pouco mais de perto ou recortar."
      );
    }

    return finalResult;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
