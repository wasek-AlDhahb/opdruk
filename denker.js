/* Rekent de lichaamspunten uit op een aparte draad. Zo blijven beeld, geluid en knoppen vlot op tragere telefoons (vooral Android).
   Een klassieke worker: MediaPipe laadt zijn wasm met importScripts. */
let model;
onmessage = async ({ data: d }) => {
  if (d.wasm) {
    try {
      const { PoseLandmarker } = await import('./lib/vision.mjs');
      model = await PoseLandmarker.createFromOptions({ wasmLoaderPath: d.lader, wasmBinaryPath: URL.createObjectURL(d.wasm) }, { ...d.opties, baseOptions: { modelAssetBuffer: new Uint8Array(d.taak), delegate: 'CPU' } });
      postMessage({ klaar: true });
    } catch (e) { postMessage({ mis: String(e) }); }
    return;
  }
  let uit = null;
  try { const r = model.detectForVideo(d.beeld, d.ts); uit = { landmarks: r.landmarks, worldLandmarks: r.worldLandmarks }; } catch { }
  d.beeld.close(); postMessage({ ts: d.ts, uit });
};
