import {
  classifyFailure,
  type FilePlan,
  percent,
  planFile,
  RETRY_DELAYS_S,
  secondsLeft,
  sessionFailure,
  UPLOAD_CHUNK_BYTES,
  UPLOAD_CONCURRENCY,
  type UploadFailure,
  uploadFailure,
  uploadSpeed,
} from "@/domains/model-registry/lib/model-upload";
import {
  UploadAbortedError,
  type UploadApi,
  type UploadCompleteStep,
  UploadRequestError,
  type UploadSession,
  type UploadTarget,
} from "@/domains/model-registry/lib/model-uploads";
import type { RegistryProblem } from "@/foundation/model-reference/registry-models";

/**
 * Runs one upload session: uploads its files over tus, a few at a time, with
 * resume and retries; completes it; and follows the server's completion until
 * it publishes or fails. Plain TypeScript with an injected API and clock, so
 * the orchestration is tested without a browser or server; React reads it
 * through `useModelUploadTask`.
 */

export type UploadTaskPhase =
  | "uploading"
  | "paused"
  | "completing"
  | "completed"
  | "failed"
  | "cancelling"
  | "cancelled";

type FileState = "waiting" | "uploading" | "retrying" | "done";

export type FileProgress = {
  path: string;
  size: number;
  sent: number;
  state: FileState;
};

export type UploadFailureStage = "upload" | "complete" | "cancel";

export type UploadTaskState = {
  phase: UploadTaskPhase;
  id: string;
  name: string;
  version: string;
  files: FileProgress[];
  totalBytes: number;
  sentBytes: number;
  percent: number;
  /** Bytes per second, null until it can be measured. */
  speed: number | null;
  /** Null when it cannot be estimated. */
  secondsLeft: number | null;
  /** The server's completion progress while completing. */
  completion: {
    step?: UploadCompleteStep;
    hashBytes: number;
    hashedBytes: number;
  } | null;
  result: {
    name: string;
    version: string;
    warnings: RegistryProblem[];
  } | null;
  failure: { stage: UploadFailureStage; failure: UploadFailure } | null;
  /** A file request is waiting to be retried. */
  retrying: boolean;
  /** Nothing is sent now: every file still to go waits for a busy or slow
   * server, or for a retry. */
  waiting: boolean;
};

/** A counting semaphore; waiters are served in arrival order. */
export class UploadLimiter {
  private active = 0;
  private waiters: Array<() => void> = [];

  constructor(private readonly max: number) {}

  /** Resolves with an idempotent release function once a slot is free. */
  async acquire(signal?: AbortSignal): Promise<() => void> {
    if (signal?.aborted) throw new UploadAbortedError();

    if (this.active < this.max) {
      this.active += 1;
    } else {
      await new Promise<void>((resolve, reject) => {
        const waiter = () => {
          signal?.removeEventListener("abort", onAbort);
          resolve();
        };
        const onAbort = () => {
          this.waiters = this.waiters.filter((w) => w !== waiter);
          reject(new UploadAbortedError());
        };
        this.waiters.push(waiter);
        signal?.addEventListener("abort", onAbort, { once: true });
      });
    }

    let released = false;
    return () => {
      if (released) return;
      released = true;
      // Hand the slot straight to the next waiter.
      const next = this.waiters.shift();
      if (next) next();
      else this.active -= 1;
    };
  }
}

// Browsers allow 6 connections per host; keep half free for the UI's own
// requests.
const tabLimiter = new UploadLimiter(UPLOAD_CONCURRENCY);

export type UploadTaskDeps = {
  api: UploadApi;
  /** Caps concurrent file uploads across tasks; defaults to a tab-wide one. */
  limiter?: UploadLimiter;
  now?: () => number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  chunkBytes?: number;
  concurrency?: number;
  retryDelaysS?: number[];
  pollMs?: number;
  /** How long progress updates are batched before listeners hear of them. */
  progressThrottleMs?: number;
};

const defaultSleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new UploadAbortedError());
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new UploadAbortedError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });

const SPEED_WINDOW_MS = 5000;
/** Completing again after `upload_incomplete` re-uploads what is missing; more
 * than a couple of rounds means something else is writing the session. */
const MAX_INCOMPLETE_ROUNDS = 2;
/** How long status reads may lag behind a complete before it is asked again.
 * Sessions created by older servers can read stale through another replica
 * on NFS for about a minute. */
const STALE_RECOMPLETE_MS = 90_000;
/** Status reads in a row that may answer `storage_slow`. After a server dies
 * mid-complete, NFS can hold the session for its lease time (90 seconds by
 * default); each such answer takes the server's 5-second deadline plus the
 * poll interval, so this rides out about seven minutes. */
const MAX_SLOW_READS = 60;
/** How long a file waits without progress on servers busy with other uploads
 * before it fails. Another tab's files keep their server slots until they
 * finish, which for a large model can take hours. */
const MAX_WAIT_MS = 6 * 60 * 60 * 1000;
/** The wait when a busy server names none. */
const DEFAULT_WAIT_S = 5;

export type SessionReadDeps = {
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  retryDelaysS?: number[];
};

/**
 * Reads a session's status before deciding what to do with it: on opening the
 * upload dialog and on resume. A slow or busy server is waited out per its
 * `Retry-After` within the same limits as the upload's own reads; other
 * retryable failures follow the retry delays. Aborting `signal` stops the
 * wait with `UploadAbortedError`.
 */
export async function readSession(
  api: UploadApi,
  target: UploadTarget,
  id: string,
  signal?: AbortSignal,
  { sleep = defaultSleep, retryDelaysS = RETRY_DELAYS_S }: SessionReadDeps = {},
): Promise<UploadSession> {
  let misses = 0;
  let slow = 0;
  let waitedMs = 0;

  for (;;) {
    try {
      const session = await api.get(target, id, signal);
      if (signal?.aborted) throw new UploadAbortedError();
      return session;
    } catch (err) {
      if (err instanceof UploadAbortedError || signal?.aborted) {
        throw new UploadAbortedError();
      }

      const kind = classifyFailure(err);
      const waitMs =
        ((err as UploadRequestError).retryAfterS ?? DEFAULT_WAIT_S) * 1000;

      if (
        err instanceof UploadRequestError &&
        err.reason === "storage_slow" &&
        slow < MAX_SLOW_READS
      ) {
        slow += 1;
        await sleep(waitMs, signal);
        continue;
      }
      if (kind === "wait" && waitedMs < MAX_WAIT_MS) {
        waitedMs += waitMs;
        await sleep(waitMs, signal);
        continue;
      }
      if (kind === "retry" && misses < retryDelaysS.length) {
        await sleep(retryDelaysS[misses] * 1000, signal);
        misses += 1;
        continue;
      }
      throw err;
    }
  }
}

/** Stops the upload workers and hands the session to another state. */
class SessionEvent extends Error {
  constructor(readonly event: "completing" | "completed" | "gone") {
    super(event);
  }
}

export class ModelUploadTask {
  readonly target: UploadTarget;
  private readonly files: File[];
  private readonly api: UploadApi;
  private readonly now: () => number;
  private readonly sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
  private readonly chunkBytes: number;
  private readonly concurrency: number;
  private readonly limiter: UploadLimiter;
  private readonly retryDelays: number[];
  private readonly pollMs: number;
  private readonly throttleMs: number;

  private state: UploadTaskState;
  private listeners = new Set<() => void>();
  private abort = new AbortController();
  private samples: [number, number][] = [];
  private emitTimer: ReturnType<typeof setTimeout> | null = null;
  private retryingFiles = 0;
  /** Waits for a busy or slow server in progress. */
  private serverWaits = 0;
  /** Tab upload slots this task holds. */
  private heldSlots = 0;
  private incompleteRounds = 0;
  /** When the complete this task follows started, as the server said. */
  private completeStartedAt: string | null = null;

  /**
   * `files` are the picked files in the session's manifest order. A session
   * whose files are all in full needs none.
   */
  constructor(
    target: UploadTarget,
    session: UploadSession,
    files: File[],
    deps: UploadTaskDeps,
  ) {
    this.target = target;
    this.files = files;
    this.api = deps.api;
    this.now = deps.now ?? Date.now;
    this.sleep = deps.sleep ?? defaultSleep;
    this.chunkBytes = deps.chunkBytes ?? UPLOAD_CHUNK_BYTES;
    this.concurrency = deps.concurrency ?? UPLOAD_CONCURRENCY;
    this.limiter = deps.limiter ?? tabLimiter;
    this.retryDelays = deps.retryDelaysS ?? RETRY_DELAYS_S;
    this.pollMs = deps.pollMs ?? 2000;
    this.throttleMs = deps.progressThrottleMs ?? 250;

    const totalBytes = session.files.reduce((n, f) => n + f.size, 0);

    this.state = {
      phase: "uploading",
      id: session.id,
      name: session.name,
      version: session.version,
      files: [],
      totalBytes,
      sentBytes: 0,
      percent: 0,
      speed: null,
      secondsLeft: null,
      completion: null,
      result: null,
      failure: null,
      retrying: false,
      waiting: false,
    };
    this.applyFiles(session);
  }

  getState = (): UploadTaskState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Whether the task still has work running or waiting for the user. */
  get active(): boolean {
    return ["uploading", "completing", "cancelling"].includes(this.state.phase);
  }

  /** Starts, or resumes from where the server stands. */
  start(session?: UploadSession): Promise<void> {
    return this.run(session);
  }

  pause(): void {
    if (this.state.phase !== "uploading") return;
    this.abort.abort();
    this.update({ phase: "paused", speed: null, secondsLeft: null });
  }

  resume(): Promise<void> {
    if (this.state.phase !== "paused" && this.state.phase !== "failed") {
      return Promise.resolve();
    }
    return this.run();
  }

  /** Completes again after a failed or interrupted complete. */
  completeAgain(force = false): Promise<void> {
    if (this.state.phase !== "failed") return Promise.resolve();
    this.abort = new AbortController();
    return this.complete(this.abort.signal, force);
  }

  /** Stops the transfer and deletes the session with what it holds. Refused
   * by the server while the session is completing. */
  async cancel(): Promise<void> {
    if (
      ["completing", "completed", "cancelling", "cancelled"].includes(
        this.state.phase,
      )
    ) {
      return;
    }
    const previous = this.state.phase;

    this.abort.abort();
    this.update({ phase: "cancelling", speed: null, secondsLeft: null });

    try {
      await this.api.remove(
        this.target,
        this.state.id,
        this.state.files.length,
      );
      this.update({ phase: "cancelled", failure: null });
    } catch (err) {
      const kind = classifyFailure(err);

      if (kind === "gone") {
        this.update({ phase: "cancelled", failure: null });
        return;
      }
      if (kind === "busy" && (await this.completingElsewhere())) {
        // Someone else started the complete meanwhile; follow it.
        this.abort = new AbortController();
        this.update({ phase: "completing", failure: null });
        await this.poll(this.abort.signal);
        return;
      }
      this.update({
        phase: previous === "failed" ? "failed" : "paused",
        failure: { stage: "cancel", failure: uploadFailure(err) },
      });
    }
  }

  private async run(session?: UploadSession): Promise<void> {
    this.abort.abort();
    this.abort = new AbortController();
    const signal = this.abort.signal;

    this.samples = [];
    this.update({ phase: "uploading", failure: null, retrying: false });

    try {
      const current =
        session ??
        (await readSession(this.api, this.target, this.state.id, signal, {
          sleep: (ms, s) => this.waitForServer(ms, s),
          retryDelaysS: this.retryDelays,
        }));

      if (signal.aborted) return;
      if (current.phase !== "uploading" && current.phase !== "failed") {
        this.applySession(current, "complete");
        if (current.phase === "completing") await this.poll(signal);
        return;
      }

      this.applyFiles(current);
      await this.uploadAll(current, signal);
      if (signal.aborted) return;
      await this.complete(signal);
    } catch (err) {
      await this.handleStop(err, signal, "upload");
    }
  }

  private async handleStop(
    err: unknown,
    signal: AbortSignal,
    stage: UploadFailureStage,
  ): Promise<void> {
    // Aborted by the user (pause, cancel) or superseded by a newer run. An
    // abort the workers did themselves, to stop on another worker's error,
    // keeps the signal current and the phase unchanged.
    if (
      err instanceof UploadAbortedError ||
      signal !== this.abort.signal ||
      !["uploading", "completing"].includes(this.state.phase)
    ) {
      return;
    }

    const event =
      err instanceof SessionEvent
        ? err.event
        : (() => {
            const kind = classifyFailure(err);
            return kind === "completed" || kind === "gone" ? kind : null;
          })();

    if (event === "gone") {
      this.fail(stage, {
        kind: "gone",
        detail: err instanceof Error ? err.message : "",
        problems: [],
        references: [],
      });
      return;
    }
    if (event) {
      // The session is completing or published; its reads may still lag.
      this.abort = new AbortController();
      this.update({
        phase: "completing",
        failure: null,
        completion: this.state.completion ?? { hashBytes: 0, hashedBytes: 0 },
      });
      await this.poll(this.abort.signal);
      return;
    }

    this.fail(stage, uploadFailure(err));
  }

  private holdSlot(release: () => void): () => void {
    this.heldSlots += 1;
    if (this.state.waiting) this.update({});
    let held = true;
    return () => {
      if (!held) return;
      held = false;
      this.heldSlots -= 1;
      release();
    };
  }

  private async waitForServer(ms: number, signal?: AbortSignal) {
    this.serverWaits += 1;
    this.update({});
    try {
      await this.sleep(ms, signal);
    } finally {
      this.serverWaits -= 1;
      this.update({});
    }
  }

  private fail(stage: UploadFailureStage, failure: UploadFailure): void {
    this.abort.abort();
    this.update({
      phase: "failed",
      failure: { stage, failure },
      speed: null,
      secondsLeft: null,
      retrying: false,
    });
  }

  /** Whether the server says the session no longer exists. */
  private async sessionGone(): Promise<boolean> {
    try {
      await this.api.get(this.target, this.state.id);
      return false;
    } catch (err) {
      return classifyFailure(err) === "gone";
    }
  }

  /** Whether the session's status says a complete is running or done. */
  private async completingElsewhere(): Promise<boolean> {
    try {
      const session = await this.api.get(this.target, this.state.id);
      return session.phase === "completing" || session.phase === "completed";
    } catch {
      return false;
    }
  }

  private async uploadAll(
    session: UploadSession,
    signal: AbortSignal,
  ): Promise<void> {
    const queue = session.files
      .filter((f) => planFile(f) !== "done")
      .map((f) => ({ index: f.index, plan: planFile(f) }));
    const workers = Array.from(
      { length: Math.min(this.concurrency, queue.length) },
      async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          await this.uploadFile(next.index, next.plan, signal);
        }
      },
    );

    try {
      await Promise.all(workers);
    } catch (err) {
      // Stop the other workers; the first error decides what happens.
      this.abort.abort();
      throw err;
    }
  }

  private async uploadFile(
    index: number,
    initial: FilePlan,
    signal: AbortSignal,
  ): Promise<void> {
    const entry = this.state.files[index];
    const file = this.files[index];
    let plan = initial;
    let attempt = 0;
    let lastFailedAt = -1;
    // Waits are counted against bytes the server confirmed: a refused PATCH
    // still reports some upload progress before its answer.
    let confirmed = 0;
    let waitedMs = 0;
    let waitedAt = -1;

    this.setFile(index, { state: "uploading" });

    for (;;) {
      // The slot is held per attempt and freed before a retry backoff.
      const release = this.holdSlot(await this.limiter.acquire(signal));

      try {
        let offset = 0;

        if (plan === "create") {
          await this.api.createFile(
            this.target,
            this.state.id,
            { path: entry.path, size: entry.size },
            signal,
          );
          plan = "resume";
        } else {
          offset = await this.api.fileOffset(
            this.target,
            this.state.id,
            index,
            signal,
          );
        }
        confirmed = offset;
        this.setFile(index, { sent: offset, state: "uploading" });

        while (offset < entry.size) {
          const start = offset;
          const end = Math.min(entry.size, start + this.chunkBytes);

          offset = await this.api.patchFile(
            this.target,
            this.state.id,
            index,
            start,
            file.slice(start, end),
            signal,
            (sent) => this.setFile(index, { sent: start + sent }, false),
          );
          confirmed = offset;
          this.setFile(index, { sent: offset });
        }

        this.setFile(index, { sent: entry.size, state: "done" });
        return;
      } catch (err) {
        if (err instanceof UploadAbortedError || signal.aborted) throw err;

        const kind = classifyFailure(err);

        if (kind === "completed" || kind === "gone") {
          throw new SessionEvent(kind);
        }
        if (kind === "busy" && (await this.completingElsewhere())) {
          throw new SessionEvent("completing");
        }
        if (
          err instanceof UploadRequestError &&
          err.reason === "ERR_UPLOAD_NOT_FOUND" &&
          (await this.sessionGone())
        ) {
          throw new SessionEvent("gone");
        }
        if (kind === "fatal") throw err;

        if (kind === "wait") {
          if (confirmed > waitedAt) waitedMs = 0;
          waitedAt = confirmed;
        }
        if (kind === "wait" && waitedMs < MAX_WAIT_MS) {
          // Still uploading as far as the user is concerned; the slot goes to
          // another file meanwhile, as in a retry backoff.
          const ms =
            ((err as UploadRequestError).retryAfterS ?? DEFAULT_WAIT_S) * 1000;
          release();
          await this.waitForServer(ms, signal);
          waitedMs += ms;
          continue;
        }

        // Progress since the last failure earns a fresh set of retries.
        const sent = this.state.files[index].sent;
        if (sent > lastFailedAt) attempt = 0;
        lastFailedAt = sent;

        if (attempt >= this.retryDelays.length) throw err;

        if (kind === "resync") {
          plan = "resume";
          attempt += 1;
          continue;
        }

        release();
        this.setFile(index, { state: "retrying" });
        this.retryingFiles += 1;
        this.update({ retrying: true });
        try {
          await this.sleep(this.retryDelays[attempt] * 1000, signal);
        } finally {
          this.retryingFiles -= 1;
          this.update({ retrying: this.retryingFiles > 0 });
        }
        attempt += 1;
        // A file whose create failed may or may not exist now; the server's
        // answer to a second create (`ERR_UPLOAD_EXISTS`) settles it.
      } finally {
        release();
      }
    }
  }

  private async complete(signal: AbortSignal, force = false): Promise<void> {
    this.update({
      phase: "completing",
      failure: null,
      speed: null,
      secondsLeft: 0,
      completion: { hashBytes: 0, hashedBytes: 0 },
    });

    let attempt = 0;

    for (;;) {
      try {
        const session = await this.api.complete(
          this.target,
          this.state.id,
          force,
          this.state.files.length,
        );
        if (signal.aborted) return;
        // The answer to complete is authoritative; status reads through other
        // replicas can lag behind it on NFS.
        this.completeStartedAt = session.completion?.started_at ?? null;
        this.applySession(session, "complete");
        break;
      } catch (err) {
        if (err instanceof UploadAbortedError || signal.aborted) return;

        if (
          err instanceof UploadRequestError &&
          err.reason === "upload_incomplete" &&
          this.incompleteRounds < MAX_INCOMPLETE_ROUNDS
        ) {
          // A file lost bytes the client counted as sent; upload what is missing.
          this.incompleteRounds += 1;
          await this.run();
          return;
        }

        const kind = classifyFailure(err);

        if (kind === "completed") break;
        // Busy: another complete runs (complete again answers with it), or a
        // lock outlived a replica; either way asking again settles it.
        if (
          (kind === "retry" || kind === "busy") &&
          attempt < this.retryDelays.length
        ) {
          try {
            await this.sleep(this.retryDelays[attempt] * 1000, signal);
          } catch {
            return;
          }
          attempt += 1;
          continue;
        }

        await this.handleStop(err, signal, "complete");
        return;
      }
    }

    if (this.state.phase === "completing") await this.poll(signal);
  }

  /** Reads the session until its complete ends. */
  private async poll(signal: AbortSignal): Promise<void> {
    let misses = 0;
    let slow = 0;
    let stale = 0;

    while (this.state.phase === "completing" && !signal.aborted) {
      try {
        await this.sleep(this.pollMs, signal);
        const session = await this.api.get(this.target, this.state.id);
        if (signal.aborted) return;
        misses = 0;
        slow = 0;

        if (this.isStale(session)) {
          // Ask again once the lag should be over: complete is idempotent and
          // answers with the running or finished complete.
          stale += 1;
          if (stale * this.pollMs >= STALE_RECOMPLETE_MS) {
            stale = 0;
            const answer = await this.api.complete(
              this.target,
              this.state.id,
              false,
              this.state.files.length,
            );
            if (signal.aborted) return;
            this.completeStartedAt = answer.completion?.started_at ?? null;
            this.applySession(answer, "complete");
          }
          continue;
        }
        stale = 0;
        this.applySession(session, "complete");
      } catch (err) {
        if (err instanceof UploadAbortedError || signal.aborted) return;
        if (
          err instanceof UploadRequestError &&
          err.reason === "storage_slow" &&
          slow < MAX_SLOW_READS
        ) {
          slow += 1;
          continue;
        }
        if (
          classifyFailure(err) === "retry" &&
          misses < this.retryDelays.length
        ) {
          misses += 1;
          continue;
        }
        await this.handleStop(err, signal, "complete");
        return;
      }
    }
  }

  /**
   * A status read that predates the complete this task started or followed:
   * still uploading, or the outcome of an earlier complete. Published is never
   * stale.
   */
  private isStale(session: UploadSession): boolean {
    if (session.phase === "completed" || session.phase === "completing") {
      return false;
    }
    if (session.phase === "uploading") return true;

    const started = session.completion?.started_at;
    return (
      !!this.completeStartedAt && !!started && started < this.completeStartedAt
    );
  }

  private applySession(
    session: UploadSession,
    stage: UploadFailureStage,
  ): void {
    switch (session.phase) {
      case "completing":
        this.update({
          phase: "completing",
          completion: {
            step: session.completion?.step,
            hashBytes: session.completion?.hash_bytes ?? 0,
            hashedBytes: session.completion?.hashed_bytes ?? 0,
          },
        });
        break;
      case "completed":
        this.applyFiles(session);
        this.update({
          phase: "completed",
          completion: null,
          failure: null,
          result: {
            name: session.result?.name ?? session.name,
            version: session.result?.version ?? session.version,
            warnings: session.result?.warnings ?? [],
          },
        });
        break;
      case "failed":
        this.applyFiles(session);
        this.update({
          phase: "failed",
          completion: null,
          failure: { stage, failure: sessionFailure(session) },
        });
        break;
      default:
        this.applyFiles(session);
    }
  }

  private applyFiles(session: UploadSession): void {
    const files = session.files.map((f) => ({
      path: f.path,
      size: f.size,
      sent: f.complete ? f.size : f.offset,
      state: (f.complete ? "done" : "waiting") as FileState,
    }));

    this.state = { ...this.state, files };
    this.recount(true);
  }

  private setFile(
    index: number,
    patch: Partial<FileProgress>,
    immediate = true,
  ): void {
    const files = this.state.files.slice();
    files[index] = { ...files[index], ...patch };
    this.state = { ...this.state, files };
    this.recount(immediate);
  }

  private recount(immediate: boolean): void {
    const sentBytes = this.state.files.reduce((n, f) => n + f.sent, 0);
    const now = this.now();

    if (this.state.phase === "uploading") {
      this.samples.push([now, sentBytes]);
      while (
        this.samples.length > 2 &&
        now - this.samples[0][0] > SPEED_WINDOW_MS
      ) {
        this.samples.shift();
      }
    }

    const speed =
      this.state.phase === "uploading" ? uploadSpeed(this.samples) : null;

    this.state = this.withWaiting({
      ...this.state,
      sentBytes,
      percent: percent(sentBytes, this.state.totalBytes),
      speed,
      secondsLeft:
        this.state.phase === "uploading"
          ? secondsLeft(this.state.totalBytes - sentBytes, speed)
          : this.state.secondsLeft,
    });
    this.emit(immediate);
  }

  private update(patch: Partial<UploadTaskState>): void {
    this.state = this.withWaiting({ ...this.state, ...patch });
    this.emit(true);
  }

  private withWaiting(state: UploadTaskState): UploadTaskState {
    const waiting =
      state.phase === "uploading" &&
      this.heldSlots === 0 &&
      this.serverWaits + this.retryingFiles > 0;
    return waiting === state.waiting ? state : { ...state, waiting };
  }

  private emit(immediate: boolean): void {
    if (!immediate) {
      this.emitTimer ??= setTimeout(() => {
        this.emitTimer = null;
        this.notify();
      }, this.throttleMs);
      return;
    }
    if (this.emitTimer) {
      clearTimeout(this.emitTimer);
      this.emitTimer = null;
    }
    this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}
