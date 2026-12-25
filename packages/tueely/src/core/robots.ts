/** Search engines, link previews, uptime checks and scripts, by what they call themselves. */
const ROBOT = /bot|crawl|spider|slurp|preview|scan|monitor|uptime|headless|lighthouse|facebookexternalhit|embedly|curl|wget|python|axios|node|go-http|java\/|http-?client/i;

/** Whether a User-Agent is a program's rather than a person's browser. */
export function isRobot(userAgent: string): boolean {
  return ROBOT.test(userAgent);
}
