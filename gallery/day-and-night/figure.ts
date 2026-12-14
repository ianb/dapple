// Acorn Lane: a busy picture-book street. Every townsperson idles; click one
// and it performs its little act, sometimes setting off a neighbor.
import type { AcceptsDecl, DeepReadonly, Drawing, Msg, PointerMsg, ParamValues, ParamsDecl, RootDrawing, UpdateTools, DrawTools } from "@ianb/dapple";
import type { Id, Time } from "./things-tea.js";
import { CHAIN, H, IDS, TIMES, W, act, boxOf, hit } from "./things-tea.js";
import { paintTown } from "./town-tea.js";
import { field } from "./night-tea.js";
import * as A from "./actors-tea.js";
import * as S from "./folk-tea.js";

const params = {
  reset: { type: "button" },
} as const satisfies ParamsDecl;

export const accepts = { time: "always", pointer: ["down", "hover"], html: ["press"], params } as const satisfies AcceptsDecl;

export const size = { width: W, height: H };

interface Cue {
  readonly id: Id;
  readonly at: number;
}

export interface Model {
  readonly tick: number;
  readonly hover: Id | "";
  readonly start: Readonly<Record<Id, number>>;
  readonly queue: readonly Cue[];
  readonly bloom: number;
  readonly time: Time;
  readonly rain: boolean;
}

function fresh(tick: number, u: UpdateTools<typeof accepts>): Model {
  // every act "started" long ago, so none is playing
  return {
    tick,
    hover: "",
    start: u.record(IDS, () => -100_000),
    queue: [],
    bloom: 0,
    time: "morning",
    rain: false,
  };
}

export function init(u: UpdateTools<typeof accepts>): Model {
  return fresh(0, u);
}

/** Start an act on `id` at tick `at` unless it is already playing; queue its chain reactions. */
function begin(model: DeepReadonly<Model>, id: Id, at: number): Model {
  if (act({ tick: at, start: model.start }, id) !== null) return model;
  const chained = (CHAIN[id] ?? []).map((c) => ({
    id: c.id,
    at: at + c.delay,
  }));
  return {
    ...model,
    start: { ...model.start, [id]: at },
    queue: [...model.queue, ...chained],
    bloom: id === "window" ? Math.min(3, model.bloom + 1) : model.bloom,
  };
}

function advance(model: DeepReadonly<Model>, tick: number): Model {
  const due = model.queue.filter((c) => c.at <= tick);
  const rest = model.queue.filter((c) => c.at > tick);
  return due.reduce<Model>((m, c) => begin(m, c.id, tick), {
    ...model,
    tick,
    queue: rest,
  });
}

function onPointer(model: DeepReadonly<Model>, msg: PointerMsg, u: UpdateTools<typeof accepts>): Model {
  switch (msg.phase) {
    case "move": {
      const id = hit(model, msg.x, msg.y) ?? "";
      return id === model.hover ? model : { ...model, hover: id };
    }
    case "down": {
      const id = hit(model, msg.x, msg.y);
      if (id === null) return model;
      const at = model.tick + 1;
      if (act({ tick: at, start: model.start }, id) !== null) {
        u.handled(`${id} (busy)`);
        return model;
      }
      u.handled(id);
      return begin(model, id, at);
    }
    case "up":
      return model;
    case "leave":
      return model.hover === "" ? model : { ...model, hover: "" };
  }
}

/** A press on one of the buttons over the drawing: a time of day, or rain on and off. */
function onButton(model: DeepReadonly<Model>, key: string, u: UpdateTools<typeof accepts>): Model {
  const time = TIMES.find((t) => key === `time-${t}`);
  if (time !== undefined) {
    u.handled(time);
    return { ...model, time };
  }
  if (key !== "rain") return model;
  u.handled(model.rain ? "rain off" : "rain on");
  return { ...model, rain: !model.rain };
}

export function update(
  model: DeepReadonly<Model>,
  msg: Msg<typeof accepts>,
  u: UpdateTools<typeof accepts>,
): Model {
  switch (msg.type) {
    case "tick":
      return advance(model, msg.tick);
    case "pointer":
      return onPointer(model, msg, u);
    case "html":
      return onButton(model, msg.event === "press" ? msg.key : "", u);
    case "button":
      if (msg.name !== "reset") return model;
      u.handled("reset");
      // Reset sets everyone back; the time and the rain stay as chosen.
      return { ...fresh(model.tick, u), time: model.time, rain: model.rain };
  }
}

export function draw(
  d: DrawTools,
  model: DeepReadonly<Model>,
  _p: ParamValues<typeof params>,
): RootDrawing {
  const out: Drawing[] = [];
  const { time } = model;
  const night = time === "night";
  const s: A.Scene = { ...model, night, evening: time !== "morning" };
  out.push(d.use(d.symbol({ key: `town-${time}`, width: d.width, height: d.height }, () => paintTown(d, time)), 0, 0));
  S.warm(d);
  // back to front
  const folk: Drawing[] = [
    A.chimney(d, s),
    A.flag(d, s),
    A.clockHands(d, s),
    A.windowAndGoat(d, s),
    A.owl(d, s),
    A.cat(d, s),
    A.painter(d, s),
    A.baker(d, s),
    A.mailCarrier(d, s),
    A.mailbox(d, s),
    A.hydrant(d, s),
    A.lamp(d, s),
    A.bucket(d, s),
    A.dog(d, s),
    A.grocer(d, s),
    A.duck(d, s),
    A.pigeons(d, s),
    A.snail(d, s),
    A.manhole(d, s),
    A.bus(d, s),
  ];
  // rain dims the street, under the lights
  const wet = model.rain ? d.rect(0, 0, W, H, { fill: "rgba(90,100,130,0.25)" }) : null;
  if (time === "morning") out.push(folk, wet);
  else {
    // the folk take the same light as the street around them, then the lights go on over them
    const lt = act(model, "lamp");
    const lamp = lt !== null && lt < 0.15 && Math.floor(lt * 60) % 2 === 1 ? 0.25 : 1;
    const w = act(model, "window");
    const goat = w !== null && w > 0.04 && w < 0.94 ? 1 : 0;
    out.push(d.group({ effects: field(time, lamp, goat), isolate: true }, folk), wet);
    out.push(A.lightsOver(d, s));
  }
  if (model.rain) out.push(A.rain(d, model.tick, time));
  const label = (t: Time): string => t[0]?.toUpperCase() + t.slice(1);
  out.push(d.buttons("controls", { x: W - 12, y: 12, corner: "top-right" }, [
    ...TIMES.map((t) => ({ key: `time-${t}`, label: label(t), pressed: model.time === t })),
    { key: "rain", label: "Rain", pressed: model.rain },
  ]));
  out.push(A.bubbles(d, s));
  out.push(A.hoverGlint(d, s));
  d.cursor(model.hover === "" ? "default" : "pointer");
  for (const id of IDS) {
    const b = boxOf(model, id);
    out.push(d.debugBox(id, b.x, b.y, b.w, b.h));
  }
  return out;
}
