// The sample restaurant's own forms, and a few weeks of people sending them.
import type { ResolvedSite } from "../core/index.js";
import { formTables, type SampleForm, type SampleQuestion } from "./activity.js";
import type { SampleClock } from "./clock.js";
import { oneOf, person } from "./people.js";
import type { SampleTable } from "./sql.js";

const kid = (clock: SampleClock, index: number) => `${oneOf("Noor", "Eli", "Mila", "Otis", "Priya", "Sacha", "Bea", "Tomoko", "Ravi", "Juno")(clock)} ${person(index).name.split(" ").at(-1)}`;

const CAKE: readonly SampleQuestion[] = [
  { kind: "name", label: "Your name", isRequired: true },
  { kind: "email", label: "Email", isRequired: true, isHalf: true },
  { kind: "phone", label: "Phone", isHalf: true },
  { kind: "date", label: "When do you need it?", isRequired: true, isHalf: true, say: (clock) => clock.day(9 + Math.floor(clock.random() * 30)) },
  { kind: "number", label: "How many will it feed?", isRequired: true, isHalf: true, say: oneOf("8", "10", "12", "16", "20", "24") },
  { kind: "choice", label: "What's inside?", isRequired: true, options: ["Olive oil and lemon", "Chocolate and hazelnut", "Vanilla and strawberry", "Surprise us"], say: oneOf("Olive oil and lemon", "Chocolate and hazelnut", "Vanilla and strawberry", "Surprise us") },
  { kind: "text", label: "What should we write on it?", hint: "Up to about 25 letters fit.", say: oneOf("Well done, Mila!", "Welcome home, Nonna", "Sam and Jo", "Thank you, Dr. Okafor", "") },
  { kind: "choices", label: "Anyone who can't have something?", options: ["Nuts", "Gluten", "Eggs", "Dairy"], say: oneOf("", "", "Nuts", "Gluten", "Nuts, Eggs") },
  { kind: "long", label: "Anything else you have in mind?", say: oneOf("", "Strawberries if you can, or anything green.", "Nothing fancy. She likes figs.", "Could it have two tiers? We'll pick it up around noon.") },
  { kind: "file", label: "A photo of something you like" },
];

const CLUB: readonly SampleQuestion[] = [
  { kind: "heading", label: "Who's cooking", hint: "One form for each child, please." },
  { kind: "name", label: "Child's full name", isRequired: true, say: kid },
  { kind: "date", label: "Date of birth", isRequired: true, isHalf: true, say: (clock) => `${2015 + Math.floor(clock.random() * 4)}-0${1 + Math.floor(clock.random() * 9)}-1${Math.floor(clock.random() * 9)}` },
  { kind: "choice", label: "Which group", isRequired: true, isHalf: true, options: ["Saturday 10:00", "Saturday 13:00"], say: oneOf("Saturday 10:00", "Saturday 10:00", "Saturday 13:00") },
  { kind: "choice", label: "Have they cooked before?", options: ["Never", "They help at home", "They run the kitchen"], say: oneOf("Never", "They help at home", "They help at home", "They run the kitchen") },
  { kind: "heading", label: "How to reach you", hint: "A parent or guardian." },
  { kind: "name", label: "Your name", isRequired: true },
  { kind: "email", label: "Email", isRequired: true, isHalf: true },
  { kind: "phone", label: "Phone", isRequired: true, isHalf: true },
  { kind: "heading", label: "Keeping everyone safe", hint: "Only the people running the club see this." },
  { kind: "name", label: "Who else can we call?", isRequired: true, isHalf: true, say: (_, index) => person(index + 17).name },
  { kind: "phone", label: "Their phone number", isRequired: true, isHalf: true, say: (_, index) => person(index + 17).phone },
  { kind: "long", label: "Allergies, medicine, or anything that helps", isPrivate: true, say: oneOf("", "", "Allergic to walnuts. Carries an EpiPen in the front pocket of the blue bag.", "Shy at first. Give them a job and they're away.", "Mild asthma, inhaler in the bag.") },
  { kind: "heading", label: "Before you send it" },
  { kind: "agree", label: "Photos of my child cooking can go on the website and in the newsletter.", say: oneOf("Yes", "Yes", "") },
  { kind: "agree", label: "I've read the club's rules: aprons on, long hair tied back, and an adult picks them up.", isRequired: true, page: "events.index", say: () => "Yes" },
];

const VISIT: readonly SampleQuestion[] = [
  { kind: "choice", label: "All in all, how was it?", isRequired: true, options: ["Wonderful", "Good", "All right", "Not great"], say: oneOf("Wonderful", "Wonderful", "Good", "Good", "All right") },
  { kind: "long", label: "What did we get right?", say: oneOf("The burrata. And Kit, who remembered us from last year.", "We walked in with four kids at seven and nobody blinked.", "The crust, the light, the bread on the table.", "") },
  { kind: "long", label: "What could we do better?", say: oneOf("", "The table by the door gets a draught.", "More than one dessert without nuts, please.", "It took a while to get the bill.") },
  { kind: "name", label: "Your name", isHalf: true },
  { kind: "email", label: "Your email", hint: "Only if you'd like an answer.", isHalf: true },
];

const FORMS: readonly SampleForm[] = [
  { id: "form-cake", slug: "order-a-cake", title: "Order a cake", intro: "Tell us who it's for and what they like. We'll write back within a day with a drawing and a price.\n\nWe need five days, and a week in the summer.", questions: CAKE, button: "Ask for a cake", thanks: "Odile will write back within a day with a drawing and a price. Nothing is ordered until you say yes.", place: "footer", count: 9, notes: { 3: "Drawing sent. Waiting to hear about the two tiers." } },
  { id: "form-club", slug: "kids-kitchen-club", title: "Kids' kitchen club", intro: "Six Saturdays, eight to twelve years old, one long table. They make the dough, light nothing, and take home dinner. $180 for all six.", questions: CLUB, button: "Save a place", thanks: "We'll write within two days to say whether there's a place, and what to bring. You pay on the first Saturday.", place: "footer", count: 14, notes: { 5: "On the list for the 10:00 group. Paid." } },
  { id: "form-visit", slug: "how-was-it", title: "How was it?", intro: "Two minutes, and the whole kitchen reads it on Monday.", questions: VISIT, button: "Send it", thanks: "That helps. If you left your email, one of us will write back.", place: "none", count: 11, isNameless: true },
];

export const restaurantForms = (clock: SampleClock, site: ResolvedSite): SampleTable[] => formTables(clock, site, FORMS);
