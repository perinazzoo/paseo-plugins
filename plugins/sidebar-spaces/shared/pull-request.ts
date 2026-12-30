/** A workspace's change request, as Paseo's sidebar badge shows it. */
export interface PullRequestHint {
  url: string;
  number: number;
  state: "open" | "merged" | "closed";
  checks?: readonly { status: string }[];
  checksStatus?: string;
}

/** The fields of `githubRuntime.pullRequest` the badge reads. */
export interface PullRequestLike {
  url?: string | null;
  number?: number;
  state?: string;
  isMerged?: boolean;
  checks?: readonly { status: string }[] | null;
  checksStatus?: string | null;
}

/**
 * Mirrors Paseo's `selectPrHintFromStatus`: the number comes from the URL (GitHub `/pull/N`,
 * Gitea `/pulls/N`, GitLab `/-/merge_requests/N`), and any state but open or merged reads as closed.
 */
export function pullRequestHint(pr: PullRequestLike | null | undefined): PullRequestHint | null {
  if (!pr?.url) return null;
  const match = /\/(?:pull|pulls|merge_requests)\/(\d+)(?:[/?#]|$)/.exec(pr.url);
  const number = match ? Number.parseInt(match[1]!, 10) : pr.number;
  if (number === undefined || !Number.isFinite(number)) return null;
  const state = pr.isMerged || pr.state === "merged" ? "merged" : pr.state === "open" ? "open" : "closed";
  return {
    url: pr.url,
    number,
    state,
    ...(pr.checks ? { checks: pr.checks.map((check) => ({ status: check.status })) } : {}),
    ...(pr.checksStatus ? { checksStatus: pr.checksStatus } : {}),
  };
}

const checksKey = (hint: PullRequestHint) => `${hint.checksStatus ?? ""}|${(hint.checks ?? []).map((check) => check.status).join(",")}`;

export function samePullRequest(a: PullRequestHint | null, b: PullRequestHint | null): boolean {
  return (
    a === b ||
    (!!a && !!b && a.url === b.url && a.number === b.number && a.state === b.state && checksKey(a) === checksKey(b))
  );
}
