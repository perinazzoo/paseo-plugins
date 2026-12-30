import { usePaseo, type WorkspaceRef } from "@getpaseo/plugin/client";
import { useEffect, useState } from "react";
import { selectServiceSummary, type ScriptLike, type ServiceSummary } from "../shared/display";
import { pullRequestHint, samePullRequest, type PullRequestHint, type PullRequestLike } from "../shared/pull-request";

/** What the host knows about a workspace beyond its snapshot: its pull request and running service. */
export interface WorkspaceRuntime {
  pr: PullRequestHint | null;
  service: ServiceSummary | null;
}

const EMPTY: WorkspaceRuntime = { pr: null, service: null };

interface Descriptor {
  githubRuntime?: { pullRequest?: PullRequestLike | null } | null;
  scripts?: readonly ScriptLike[];
}

function read(descriptor: Descriptor | null | undefined): WorkspaceRuntime {
  if (!descriptor) return EMPTY;
  return { pr: pullRequestHint(descriptor.githubRuntime?.pullRequest), service: selectServiceSummary(descriptor.scripts) };
}

function same(a: WorkspaceRuntime, b: WorkspaceRuntime): boolean {
  return (
    samePullRequest(a.pr, b.pr) &&
    a.service?.name === b.service?.name &&
    a.service?.unhealthy === b.service?.unhealthy
  );
}

/**
 * Read from the host's workspace record (`githubRuntime.pullRequest`, `scripts`), the same source
 * as Paseo's sidebar, and kept current by the workspace updates the app already receives.
 */
export function useWorkspaceRuntime(reference: WorkspaceRef): WorkspaceRuntime {
  const paseo = usePaseo();
  const [runtime, setRuntime] = useState<WorkspaceRuntime>(EMPTY);
  useEffect(() => {
    const handle = paseo.workspaces.ref(reference);
    let alive = true;
    const take = (descriptor: Descriptor | null | undefined) => {
      const next = read(descriptor);
      if (alive) setRuntime((current) => (same(current, next) ? current : next));
    };
    const cached = handle.current();
    if (cached) take(cached);
    else void handle.refresh().then(take, () => undefined);
    const unsubscribe = handle.subscribe((update) => {
      if (update.kind === "upsert") take(update.workspace);
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [paseo, reference]);
  return runtime;
}
