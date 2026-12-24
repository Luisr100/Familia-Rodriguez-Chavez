const CDN = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1";

export async function readReceipt(image, onProgress) {
  const mod = await import(`${CDN}/+esm`);
  const Tesseract = mod.default || mod;
  const report = (progress, label) => {
    if (onProgress) onProgress(Math.max(0, Math.min(1, progress || 0)), label);
  };
  report(0.04, "Preparando la lectura…");
  const worker = await Tesseract.createWorker("spa+eng", 1, {
    workerPath: `${CDN}/dist/worker.min.js`,
    corePath: "https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1/tesseract-core-simd-lstm.wasm.js",
    langPath: "https://tessdata.projectnaptha.com/4.0.0_fast",
    logger: (message) => {
      if (!message) return;
      if (message.status === "recognizing text") report(0.35 + (message.progress || 0) * 0.65, "Leyendo la factura…");
      else report(0.08 + (message.progress || 0) * 0.25, "Cargando el lector…");
    }
  });
  try {
    const result = await worker.recognize(image);
    return result?.data?.text || "";
  } finally {
    await worker.terminate();
  }
}
