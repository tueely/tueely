// The home page. What's on it is the owner's to choose: see ../home.ts.
import { useLoaderData, type LoaderFunctionArgs, type MetaFunction } from "react-router";
import { getPageMeta } from "../../../server/index.js";
import { Markdown, type PageHandle } from "../../../ui/index.js";
import { LeadPost, PostRows } from "../../blog/ui.js";
import { FeaturedItems } from "../../catalog/ui.js";
import { EventTicket } from "../../events/ui.js";
import { PhotoAccordion } from "../../gallery/ui.js";
import { ServiceIndex } from "../../services/ui.js";
import { Hero } from "../hero.js";
import { homeData, type HomeData, type HomePart } from "../home-data.js";
import { HomeBlock, QuestionsBlock, ReviewsBlock, Rewards, Story, Today, Visit } from "../sections.js";

export const handle: PageHandle<HomeData> = { tueely: { header: "brand", footer: ({ parts }) => (parts[parts.length - 1]?.id === "visit" ? "short" : "full") } };

export async function loader({ context, request }: LoaderFunctionArgs) {
  const data = await homeData(context, request);
  return { ...data, meta: getPageMeta(context, request, data.hero.photo ? { image: data.hero.photo } : {}) };
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => loaderData?.meta ?? [];

export default function HomePage() {
  const { hero, parts } = useLoaderData<typeof loader>();
  return (
    <main>
      <Hero {...hero} />
      {parts.map((part) => (
        <Part key={part.id} part={part} />
      ))}
    </main>
  );
}

function Part({ part }: { readonly part: HomePart }) {
  switch (part.id) {
    case "today":
      return <Today facts={part.facts} />;
    case "featured":
      return (
        <HomeBlock id={part.id} title={part.title} link={part.link}>
          <FeaturedItems {...part.featured} />
        </HomeBlock>
      );
    case "services":
      return (
        <HomeBlock id={part.id} title={part.title} link={part.link}>
          <ServiceIndex services={part.services} />
        </HomeBlock>
      );
    case "story":
      return <Story story={part.story} />;
    case "events":
      return (
        <HomeBlock id={part.id} title={part.title} link={part.link} tone="ink">
          <div className="grid gap-4 lg:gap-5">
            {part.events.map((event) => (
              <EventTicket key={event.id} event={event} />
            ))}
          </div>
        </HomeBlock>
      );
    case "reviews":
      return <ReviewsBlock title={part.title} link={part.link} reviews={part.reviews} />;
    case "blog": {
      const [lead, ...rest] = part.posts;
      return (
        <HomeBlock id={part.id} title={part.title} link={part.link}>
          {lead ? <LeadPost post={lead} /> : null}
          {rest.length > 0 ? <PostRows posts={rest} className="mt-14 lg:mt-20" /> : null}
        </HomeBlock>
      );
    }
    case "loyalty":
      return <Rewards {...part.rewards} />;
    case "gallery":
      return (
        <HomeBlock id={part.id} title={part.title} link={part.link}>
          <PhotoAccordion photos={part.photos} />
        </HomeBlock>
      );
    case "faq":
      return (
        <QuestionsBlock title={part.title} link={part.link} items={part.faqs.map((faq) => ({ id: faq.id, question: faq.question, answer: <Markdown text={faq.answer} className="text-base!" /> }))} />
      );
    case "visit":
      return <Visit {...part.visit} />;
  }
}
