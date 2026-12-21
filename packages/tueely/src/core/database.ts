// The parts of Cloudflare D1 the package uses. Written out here instead of
// importing Cloudflare's types, so the package doesn't force a version of
// them on a site. A site's D1 binding has all of this.

export interface Database {
  prepare(query: string): Statement;
  /** Runs the statements in order as one transaction: all of them or none. */
  batch<T = Record<string, unknown>>(statements: Statement[]): Promise<Array<QueryResult<T>>>;
}

export interface Statement {
  bind(...values: unknown[]): Statement;
  all<T = Record<string, unknown>>(): Promise<QueryResult<T>>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<RunResult>;
}

export interface QueryResult<T> {
  readonly results: T[];
  readonly meta?: RunResult["meta"];
}

export interface RunResult {
  readonly meta?: {
    /** Rows the statement inserted, changed or deleted. */
    readonly changes?: number;
    readonly last_row_id?: number;
  };
}
