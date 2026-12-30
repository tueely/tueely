// The forms for a person and for a question: on the pages that have them
// all, and over any page that shows them.
import { useEffect, useId, type ReactNode } from "react";
import { useFetcher } from "react-router";
import { AdminDialog, DialogBody, DialogFoot, fillWords, PhotoField, useAdminWords } from "../../admin/index.js";
import { Button, Field, Input, Notice, Switch, TextArea } from "../../ui/index.js";
import type { WEBSITE_VOCABULARY } from "./index.js";
import type { Faq, Person } from "./server.js";

type WordsUnder<Prefix extends string> = Readonly<Record<Extract<keyof typeof WEBSITE_VOCABULARY, `${Prefix}${string}`>, string>>;

export interface PersonFieldsProps {
  readonly person: Person | null;
  /** The team a new one is in. */
  readonly team?: string;
  /** The teams there are, to choose from. */
  readonly teams: readonly string[];
  readonly words: WordsUnder<"website.person.">;
}

export function PersonFields({ person, team = "", teams, words }: PersonFieldsProps) {
  const list = useId();
  return (
    <>
      <Field label={words["website.person.name"]}>{(ids) => <Input {...ids} name="name" defaultValue={person?.name ?? ""} required maxLength={80} />}</Field>
      <Field label={words["website.person.role"]}>{(ids) => <Input {...ids} name="role" defaultValue={person?.role ?? ""} maxLength={80} />}</Field>
      <Field label={words["website.person.team"]} hint={words["website.person.teamHint"]}>
        {(ids) => <Input {...ids} name="team" defaultValue={person?.team ?? team} list={list} maxLength={80} />}
      </Field>
      <Choices id={list} of={teams} />
      <Field label={words["website.person.bio"]} hint={words["website.person.bioHint"]}>
        {(ids) => <TextArea {...ids} name="bio" defaultValue={person?.bio ?? ""} maxLength={5000} rows={5} />}
      </Field>
      <PhotoField name="image" label={words["website.person.photo"]} current={person?.imageUrl ?? null} shape="aspect-square" className="max-w-56" />
      <Switch name="isVisible" value="1" defaultChecked={person?.isVisible ?? true} label={words["website.person.visible"]} className="max-w-md" />
    </>
  );
}

export interface FaqFieldsProps {
  readonly faq: Faq | null;
  /** What a new one is about, and whether it's on the home page. */
  readonly topic?: string;
  readonly isFeatured?: boolean;
  /** The topics there are, to choose from. */
  readonly topics: readonly string[];
  readonly words: WordsUnder<"website.faq.">;
}

export function FaqFields({ faq, topic = "", isFeatured = false, topics, words }: FaqFieldsProps) {
  const list = useId();
  return (
    <>
      <Field label={words["website.faq.question"]}>{(ids) => <Input {...ids} name="question" defaultValue={faq?.question ?? ""} required maxLength={200} />}</Field>
      <Field label={words["website.faq.answer"]}>{(ids) => <TextArea {...ids} name="answer" defaultValue={faq?.answer ?? ""} required maxLength={4000} rows={5} />}</Field>
      <Field label={words["website.faq.topic"]} hint={words["website.faq.topicHint"]}>
        {(ids) => <Input {...ids} name="topic" list={list} defaultValue={faq?.topic ?? topic} maxLength={60} />}
      </Field>
      <Choices id={list} of={topics} />
      <div className="grid max-w-md gap-4">
        <Switch name="isVisible" value="1" defaultChecked={faq?.isVisible ?? true} label={words["website.faq.visible"]} />
        <Switch name="isFeatured" value="1" defaultChecked={faq?.isFeatured ?? isFeatured} label={words["website.faq.featured"]} />
      </div>
    </>
  );
}

function Choices({ id, of }: { readonly id: string; readonly of: readonly string[] }) {
  return (
    <datalist id={id}>
      {of.map((choice) => (
        <option key={choice} value={choice} />
      ))}
    </datalist>
  );
}

interface EntryDialogProps {
  readonly title: string;
  /** The page of the admin that saves it. */
  readonly address: string;
  /** null for a new one. */
  readonly id: string | null;
  readonly remove: { readonly label: string; readonly question: string };
  readonly children: ReactNode;
  readonly onClose: () => void;
  /** After it's saved or deleted. */
  readonly onSaved: () => void;
}

/** One of them, changed over the page it's on. That page, and what's typed in it, stay as they are. */
function EntryDialog({ title, address, id, remove, children, onClose, onSaved }: EntryDialogProps) {
  const fetcher = useFetcher<{ readonly ok: boolean; readonly message?: string }>();
  const word = useAdminWords();
  const { state, data } = fetcher;
  const busy = state !== "idle";
  useEffect(() => {
    if (state === "idle" && data?.ok) onSaved();
    // Once for each answer.
  }, [state, data]);
  return (
    <AdminDialog title={title} onClose={onClose}>
      <fetcher.Form method="post" action={address} encType="multipart/form-data">
        {id ? <input type="hidden" name="id" value={id} /> : null}
        <DialogBody>
          {data && !data.ok && !busy ? <Notice tone="danger">{data.message ?? word("core.error.text")}</Notice> : null}
          {children}
        </DialogBody>
        <DialogFoot>
          <Button name="intent" value="save" disabled={busy}>
            {word("core.admin.save")}
          </Button>
          {id ? (
            <Button
              name="intent"
              value="delete"
              tone="ghost"
              formNoValidate
              disabled={busy}
              className="text-danger"
              onClick={(event) => {
                if (!window.confirm(remove.question)) event.preventDefault();
              }}
            >
              {remove.label}
            </Button>
          ) : null}
        </DialogFoot>
      </fetcher.Form>
    </AdminDialog>
  );
}

type DialogProps = Pick<EntryDialogProps, "address" | "onClose" | "onSaved">;

export function PersonDialog({ person, team, teams, words, ...dialog }: PersonFieldsProps & DialogProps) {
  return (
    <EntryDialog {...dialog} id={person?.id ?? null} title={person?.name ?? words["website.person.add"]} remove={{ label: words["website.person.delete"], question: fillWords(words["website.person.deleteConfirm"], { name: person?.name ?? "" }) }}>
      <PersonFields person={person} teams={teams} words={words} {...(team ? { team } : {})} />
    </EntryDialog>
  );
}

export function FaqDialog({ faq, topic, isFeatured, topics, words, ...dialog }: FaqFieldsProps & DialogProps) {
  return (
    <EntryDialog {...dialog} id={faq?.id ?? null} title={words[faq ? "website.faq.edit" : "website.faq.add"]} remove={{ label: words["website.faq.delete"], question: words["website.faq.deleteConfirm"] }}>
      <FaqFields faq={faq} topics={topics} words={words} {...(topic ? { topic } : {})} {...(isFeatured ? { isFeatured } : {})} />
    </EntryDialog>
  );
}
