/**
 * While an account is being deleted, another call could make the API set it up again. So every
 * request waits, in this tab and in every other open one, and goes on only once the API says
 * nothing was deleted.
 */
export type Deletion =
  | "none"
  /** Under way or finished in this tab, whose own dialog shows it. */
  | "here"
  | "elsewhere"
  /** It ended without a clear answer, in any tab. Only a reload gets out of this. */
  | "unsure"
  /** Another tab finished it: this one has to sign out. */
  | "gone";
type Message = "started" | "refused" | "unsure" | "done";

/** Longer than the deleting tab waits for an answer. Silence after that means it was closed. */
const silence = 75000;

let state: Deletion = "none";
let waiting: { promise: Promise<void>; go: () => void } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let tabs: BroadcastChannel | undefined;
const watchers = new Set<() => void>();

function set(next: Deletion) {
  state = next;
  clearTimeout(timer);
  if (next === "elsewhere") timer = setTimeout(() => set("unsure"), silence);
  if (next === "none") {
    waiting?.go();
    waiting = null;
  } else if (!waiting) {
    let go = () => {};
    const promise = new Promise<void>((resolve) => (go = resolve));
    waiting = { promise, go };
  }
  for (const watcher of watchers) watcher();
}

function listen() {
  if (tabs || typeof BroadcastChannel === "undefined") return;
  tabs = new BroadcastChannel("cheapseek-account-deletion");
  tabs.onmessage = ({ data }: MessageEvent<Message>) => {
    if (data === "done") set("gone");
    else if (state === "here" || state === "gone") return;
    else set(data === "started" ? "elsewhere" : data === "unsure" ? "unsure" : "none");
  };
}

/** Whether requests have to wait. */
export const onHold = () => waiting !== null;
/** Settles when requests may be sent. */
export async function clearToSend() {
  while (waiting) await waiting.promise;
}

/** This tab's step in a deletion, told to the other tabs. */
export function deletionStep(step: Message) {
  listen();
  // After "done" this tab is leaving, so its own requests keep waiting too.
  set(step === "refused" ? "none" : step === "unsure" ? "unsure" : "here");
  tabs?.postMessage(step);
}

export const deletionState = () => state;
export function watchDeletion(watcher: () => void) {
  listen();
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
}

// A try that ended without a clear answer is remembered past the reload that follows it.
const lostKey = "cheapseek-console:deletion-lost";
export function deletionLost() {
  try {
    return sessionStorage.getItem(lostKey) !== null;
  } catch {
    return false;
  }
}
export function rememberLost(lost: boolean) {
  try {
    if (lost) sessionStorage.setItem(lostKey, "1");
    else sessionStorage.removeItem(lostKey);
  } catch {
    /* Private browsing: a repeat is then judged on its own answer. */
  }
}
