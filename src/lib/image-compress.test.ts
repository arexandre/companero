import { describe, expect, it } from "vitest";
import {
  computeTargetDimensions,
  estimateBase64ByteLength,
  shouldRunNextPass,
  TARGET_MAX_BYTES,
  validateInputImageFile
} from "./image-compress";

describe("image-compress — regras de redimensionamento e compressão", () => {
  it("redimensiona fotos grandes do iPhone mantendo proporção no teto de 1024px", () => {
    // Foto 4:3 de iPhone (4032 x 3024)
    expect(computeTargetDimensions(4032, 3024, 1024)).toEqual({
      width: 1024,
      height: 768
    });

    // Foto vertical (3024 x 4032)
    expect(computeTargetDimensions(3024, 4032, 1024)).toEqual({
      width: 768,
      height: 1024
    });

    // Foto já pequena não é ampliada
    expect(computeTargetDimensions(800, 600, 1024)).toEqual({
      width: 800,
      height: 600
    });
  });

  it("aciona segundo passe automaticamente quando ultrapassa 350 KB", () => {
    expect(shouldRunNextPass(TARGET_MAX_BYTES + 1, 0, 3)).toBe(true);
    expect(shouldRunNextPass(TARGET_MAX_BYTES, 0, 3)).toBe(false);
    expect(shouldRunNextPass(500_000, 2, 3)).toBe(false);
  });

  it("estima corretamente bytes de base64 e valida arquivos inválidos", () => {
    // "Companero" em base64 = "Q29tcGFuZXJv" (9 bytes)
    expect(estimateBase64ByteLength("Q29tcGFuZXJv")).toBe(9);
    expect(estimateBase64ByteLength("YQ==")).toBe(1);

    expect(validateInputImageFile({ type: "image/jpeg", size: 50000 })).toBeNull();
    expect(validateInputImageFile({ type: "", name: "IMG_1234.HEIC", size: 120000 })).toBeNull();
    expect(validateInputImageFile({ type: "application/pdf", name: "doc.pdf", size: 5000 })).not.toBeNull();
    expect(validateInputImageFile({ type: "image/jpeg", size: 0 })).not.toBeNull();
  });
});
