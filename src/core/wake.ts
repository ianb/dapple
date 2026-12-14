import { SketchUsageError } from "./errors.js";
import type { InputsDecl, ParamsDecl, ParamValues, Wake } from "./tea.js";

type Params = ParamValues<ParamsDecl>;
type Query = (model: unknown, params: Params) => Wake;

/** Absolute positions, including the tick still available after a batch of inputs. */
export class Schedule {
  readonly mode: NonNullable<InputsDecl["time"]>;
  readonly #query: Query | undefined;
  #previous: { model: unknown; params: Params } | undefined;
  #wake: Wake;

  constructor(inputs: InputsDecl | undefined, query: Query | undefined) {
    this.mode = inputs === undefined ? "always" : inputs.time ?? "none";
    this.#query = query;
    this.#wake = this.mode === "always" ? "next" : "never";
  }

  get wake(): Wake { return this.#wake; }

  due(position: number): number {
    return this.#wake === "never" ? Infinity : this.#wake === "next" ? position : this.#wake.at;
  }

  /** Validate even a cached alarm: returning the same model can't rearm a spent deadline. */
  refresh({ model, params }: { model: unknown; params: Params }, position: number): void {
    if (!this.#query) return;
    if (!this.#previous || !Object.is(this.#previous.model, model) || this.#previous.params !== params) {
      const answer: unknown = this.#query(model, params);
      if (answer === "never" || answer === "next") this.#wake = answer;
      else if (answer !== null && typeof answer === "object" && Object.keys(answer).length === 1 && "at" in answer && typeof answer.at === "number" && Number.isSafeInteger(answer.at)) {
        this.#wake = Object.freeze({ at: answer.at });
      } else throw new SketchUsageError({ detail: 'wake must return "never", "next" or { at: an absolute safe integer tick }' });
      this.#previous = { model, params };
    }
    if (typeof this.#wake === "object" && this.#wake.at < position) {
      throw new SketchUsageError({ detail: `wake returned stale alarm at tick ${this.#wake.at}. The next available tick is ${position}. Return "never", "next" or a new deadline.` });
    }
  }
}
