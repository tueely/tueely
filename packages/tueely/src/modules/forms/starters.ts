// Forms that are nearly there, for someone to start from. The words are the
// site's own, so a kind of business can have its own in its preset.
import type { ResolvedSite } from "../../core/index.js";
import { FORMS_VOCABULARY } from "./index.js";
import type { Question, QuestionKind } from "./questions.js";
import type { FormInput } from "./store.js";

export const STARTERS = ["joining", "helping", "feedback", "request", "empty"] as const;
export type Starter = (typeof STARTERS)[number];

type Part = Pick<Question, "kind"> & Partial<Question> & { /** The end of its wording key. */ readonly word: string };

const ask = (kind: QuestionKind, word: string, more: Partial<Question> = {}): Part => ({ kind, word, ...more });
const must = { isRequired: true };
const half = { isHalf: true };

const REACH = [ask("email", "core.email", { ...must, ...half }), ask("phone", "core.phone", half)];

const ASKS: Readonly<Record<Exclude<Starter, "empty">, readonly Part[]>> = {
  joining: [
    ask("heading", "who"),
    ask("name", "name", must),
    ask("date", "born", { ...must, ...half }),
    ask("service", "what", { ...must, ...half }),
    ask("choice", "before"),
    ask("heading", "reach"),
    ask("name", "parent", must),
    ask("email", "core.email", { ...must, ...half }),
    ask("phone", "core.phone", { ...must, ...half }),
    ask("address", "address"),
    ask("heading", "safe"),
    ask("name", "emergency", { ...must, ...half }),
    ask("phone", "emergencyPhone", { ...must, ...half }),
    ask("long", "know", { isPrivate: true }),
    ask("heading", "last"),
    ask("agree", "photos"),
    ask("agree", "agree", must),
  ],
  helping: [ask("name", "name", must), ...REACH, ask("choices", "what", must), ask("choices", "when"), ask("long", "about")],
  feedback: [ask("choice", "how", must), ask("long", "well"), ask("long", "better"), ask("name", "name", half), ask("email", "email", half)],
  request: [ask("name", "name", must), ...REACH, ask("long", "what", must), ask("date", "when", half), ask("text", "budget", half), ask("file", "picture")],
};

/** A form to start from, in the site's words. */
export function starterForm(site: Pick<ResolvedSite, "t">, starter: Starter): FormInput {
  const empty: FormInput = { title: site.t("forms.start.empty"), intro: "", questions: [], button: "", thanks: "", notify: "", reply: "", isOpen: false, closesOn: null, closedText: "", keepMonths: 0, place: "none" };
  if (starter === "empty") return empty;
  const word = (name: string) => (name.startsWith("core.") ? site.t(name) : site.t(`forms.starter.${starter}.${name}`));
  /** A hint or a list of choices, which most questions don't have. */
  const extra = (name: string) => (`forms.starter.${starter}.${name}` in FORMS_VOCABULARY ? word(name) : "");
  return {
    ...empty,
    title: word("title"),
    intro: word("intro"),
    button: word("button"),
    thanks: word("thanks"),
    questions: ASKS[starter].map(({ word: name, ...part }, index) => ({
      id: `q${index + 1}`,
      label: word(name),
      hint: extra(`${name}Hint`),
      isRequired: false,
      isHalf: false,
      isPrivate: false,
      options: extra(`${name}Options`).split("\n").filter(Boolean),
      href: "",
      ...part,
    })),
  };
}
