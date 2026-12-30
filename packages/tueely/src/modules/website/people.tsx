// The people behind the business, by team. With photos they're a grid of
// portraits. Many of them without photos are a list, where a short word
// about one and a page about another look right side by side; a handful are
// columns of words.
import { Photo, ReadMore } from "../../ui/index.js";
import type { Person } from "./server.js";

export interface PeopleData {
  /** One without a name when they aren't in teams. */
  readonly teams: readonly { readonly name: string; readonly people: readonly Person[] }[];
  readonly words: { readonly more: string; readonly less: string };
}

export function People({ people: { teams, words }, className }: { readonly people: PeopleData; readonly className?: string }) {
  const all = teams.flatMap((team) => team.people);
  const pictured = all.filter((person) => person.imageUrl).length;
  const isList = pictured * 2 < all.length && (all.length > 4 || all.some((person) => person.bio.length > 320));
  return (
    <div className={`grid gap-14 lg:gap-20 ${className ?? ""}`}>
      {teams.map((team) => (
        <div key={team.name}>
          {team.name ? <h3 className="display-md mb-7 lg:mb-9">{team.name}</h3> : null}
          {isList ? <PeopleList people={team.people} words={words} name={team.name ? "h4" : "h3"} hasPhotos={pictured > 0} /> : <Portraits people={team.people} words={words} name={team.name ? "h4" : "h3"} />}
        </div>
      ))}
    </div>
  );
}

interface TeamProps {
  readonly people: readonly Person[];
  readonly words: PeopleData["words"];
  /** The heading a name is: one below the team's. */
  readonly name: "h3" | "h4";
}

/** The photo, the name and the words of everyone in a row start at the same height, however long each is. */
function Portraits({ people, words, name: Name }: TeamProps) {
  const pictured = people.some((person) => person.imageUrl);
  const columns = pictured ? `grid-cols-2 md:grid-cols-3 ${people.length > 3 ? "lg:grid-cols-4" : ""}` : (["", "", "sm:grid-cols-2", "sm:grid-cols-3"][people.length] ?? "sm:grid-cols-2 lg:grid-cols-4");
  return (
    <ul className={`-mb-10 grid gap-x-4 sm:gap-x-6 lg:gap-x-8 ${columns}`}>
      {people.map((person) => (
        <li key={person.id} className={`grid grid-rows-subgrid content-start pb-10 ${pictured ? "row-span-3" : "row-span-2 border-t-2 border-foreground"}`}>
          {pictured ? <Photo src={person.imageUrl} alt={person.name} name={person.name} className="aspect-[4/5] rounded-photo" /> : null}
          <div className="mt-4">
            <Name className="text-lg font-bold leading-snug">{person.name}</Name>
            {person.role ? <p className="text-[0.9375rem] font-medium leading-snug text-link">{person.role}</p> : null}
          </div>
          <div className={`mt-2 ${pictured ? "" : "max-w-xl"}`}>{person.bio ? <ReadMore text={person.bio} limit={170} words={words} className="text-pretty text-[0.9375rem]! leading-relaxed! text-muted-foreground" /> : null}</div>
        </li>
      ))}
    </ul>
  );
}

function PeopleList({ people, words, name: Name, hasPhotos }: TeamProps & { readonly hasPhotos: boolean }) {
  return (
    <ul className="border-t-2 border-foreground">
      {people.map((person) => (
        <li key={person.id} className="grid gap-x-[clamp(2rem,6vw,6rem)] gap-y-3 border-b border-border py-6 sm:py-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
          <div className="flex items-start gap-4 sm:gap-5">
            {hasPhotos ? <Photo src={person.imageUrl} alt="" name={person.name} className="size-16 shrink-0 rounded-[min(var(--radius-photo),1rem)] sm:size-20" /> : null}
            <div className="min-w-0">
              <Name className="text-xl font-bold leading-snug sm:text-2xl">{person.name}</Name>
              {person.role ? <p className="mt-0.5 font-medium text-link">{person.role}</p> : null}
            </div>
          </div>
          {person.bio ? <ReadMore text={person.bio} limit={300} words={words} className="max-w-2xl text-base! text-muted-foreground" /> : null}
        </li>
      ))}
    </ul>
  );
}
