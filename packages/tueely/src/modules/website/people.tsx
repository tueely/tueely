// The people behind the business: a photo each, or their initials.
import { Photo } from "../../ui/index.js";
import type { Person } from "./server.js";

export function People({ title, people, className }: { readonly title: string; readonly people: readonly Person[]; readonly className?: string }) {
  return (
    <section aria-labelledby="people-title" className={className}>
      <h2 id="people-title" className="display-md mb-8 lg:mb-10">
        {title}
      </h2>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-8">
        {people.map((person) => (
          <li key={person.id}>
            <Photo src={person.imageUrl} alt={person.name} name={person.name} className="aspect-[4/5] rounded-photo" />
            <h3 className="mt-4 text-lg font-bold leading-snug">{person.name}</h3>
            {person.role ? <p className="text-[0.9375rem] font-medium text-link">{person.role}</p> : null}
            {person.bio ? <p className="mt-2 text-pretty text-[0.9375rem] leading-relaxed text-muted-foreground">{person.bio}</p> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
