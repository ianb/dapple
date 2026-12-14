// The round 20 revisit. The CPU test checks eviction and quad identity for
// the same sequence of scenes that the GPU test compares by pixels.
import { openTextMeasurer } from "../../src/device/open.js";
import { SceneRecorder } from "../../src/scene/recorder/view.js";

export async function glyphScenes() {
  const rec = new SceneRecorder({ width: 520, height: 200 }, { text: await openTextMeasurer() });
  const style = { fill: "#12284b", halo: "#eec85b" };
  const start = rec.record((v) => {
    const label = (y: number) => v.text("Ag yj 01345 • Powderhorn", { x: 15.25, y }, { ...style, fontSize: 26 });
    return [
      v.background("#fff"), label(8), v.group({ translate: [14, 54], rotate: 6 }, label(0)),
      v.place(v.picture({ key: "letters" }, () => label(0)), 15, 145),
    ];
  }).scene;
  const rows = ["ABCDEFGHIJKLMN", "OPQRSTUVWXYZ", "abcdefghijklmno", "pqrstuvwxyz0123"];
  const churn = Array.from({ length: 24 }, (_, i) => rec.record((v) => [
    v.background("#fff"),
    ...rows.map((s, j) => v.text(s, { x: 10 + (i % 4) / 4, y: 2 + j * 49 }, { ...style, fontSize: 36 + i * 0.4375 })),
  ]).scene);
  return { start, churn };
}
