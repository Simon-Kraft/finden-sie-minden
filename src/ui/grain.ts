// Generates a small noise tile once and exposes it as CSS variable --grain (paper texture).
export function installPaperGrain() {
  try {
    const size = 140;
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const img = ctx.createImageData(size, size);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 90 + Math.random() * 90;
      img.data[i] = v;
      img.data[i + 1] = v * 0.85;
      img.data[i + 2] = v * 0.6;
      img.data[i + 3] = Math.random() * 38;
    }
    ctx.putImageData(img, 0, 0);
    document.documentElement.style.setProperty("--grain", `url(${c.toDataURL("image/png")})`);
  } catch {
    /* ignore */
  }
}
