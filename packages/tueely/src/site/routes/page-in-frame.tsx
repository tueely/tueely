// The same as page.tsx, on a site whose root layout has the package's
// ErrorBoundary: what goes wrong on a page shows where the page would be, and
// the header and footer around it stay.
export { default, loader } from "./page.js";
export { PageMessage as ErrorBoundary } from "../message.js";
