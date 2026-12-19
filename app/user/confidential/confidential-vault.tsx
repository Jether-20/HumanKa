"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Check, Copy, ExternalLink, Eye, EyeOff, KeyRound, Lock, Pencil, Plus, Search, ShieldCheck, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { mutateVault } from "@/lib/actions/vault";
import type { VaultEntry } from "@/lib/vault";
import { findLinks, splitLinks } from "@/lib/vault-links";

type Props = {
  state: "setup" | "locked" | "unlocked";
  entries: VaultEntry[];
  /** Time left in the idle window, measured on the server. */
  remainingMs: number;
  lockedMinutes: number;
};

/** Open-link buttons shown per entry; any further links are clickable once shown. */
const MAX_LINK_BUTTONS = 5;

/** A touch restarts the server's idle window at most once a minute. */
const TOUCH_INTERVAL_MS = 60_000;

function dateLabel(date: Date) {
  return new Intl.DateTimeFormat("en", { timeZone: "Asia/Manila", month: "short", day: "numeric", year: "numeric" }).format(date);
}

/**
 * Copies text without showing it. navigator.clipboard exists only in secure
 * contexts, so plain-HTTP LAN access falls back to a hidden textarea.
 */
async function copyText(text: string) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  try {
    if (!document.execCommand("copy")) throw new Error("Copy failed");
  } finally {
    area.remove();
  }
}

function Modal({ title, children, onClose, pending }: { title: string; children: React.ReactNode; onClose: () => void; pending: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby="vault-dialog-title" onCancel={(event) => { event.preventDefault(); if (!pending) onClose(); }} className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border bg-background p-6 text-foreground shadow-xl backdrop:bg-black/40">
      <h2 id="vault-dialog-title" className="mb-5 text-xl font-semibold">{title}</h2>
      {children}
    </dialog>
  );
}

function PasswordField({ name, label, autoFocus, autoComplete }: { name: string; label: string; autoFocus?: boolean; autoComplete: string }) {
  return (
    <label className="block space-y-2 text-sm font-medium">
      <span>{label}</span>
      <Input name={name} type="password" required minLength={8} maxLength={128} autoFocus={autoFocus} autoComplete={autoComplete} />
    </label>
  );
}

export function ConfidentialVault({ state, entries, remainingMs, lockedMinutes }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editor, setEditor] = useState<{ entry?: VaultEntry } | null>(null);
  const [deleting, setDeleting] = useState<VaultEntry | null>(null);
  const [changingPassword, setChangingPassword] = useState(false);
  const [query, setQuery] = useState("");
  const [revealed, setRevealed] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const busy = useRef(false);

  // Lock the page when the idle window ends. The cookie expires at the same
  // moment, so the refreshed page renders locked and no entry leaves the server.
  useEffect(() => {
    if (state !== "unlocked") return;
    let deadline = Date.now() + remainingMs;
    let lastTouch = Date.now();
    let timer = 0;
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => router.refresh(), Math.max(0, deadline - Date.now()) + 250);
    };
    const activity = () => {
      const now = Date.now();
      if (now - lastTouch < TOUCH_INTERVAL_MS || now >= deadline) return;
      lastTouch = now;
      const form = new FormData();
      form.set("operation", "touch");
      void mutateVault(form).then((result) => {
        if (result.ok) { deadline = now + 15 * 60_000; schedule(); }
      }).catch(() => {});
    };
    schedule();
    window.addEventListener("pointerdown", activity);
    window.addEventListener("keydown", activity);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", activity);
      window.removeEventListener("keydown", activity);
    };
  }, [state, remainingMs, router]);

  function run(operation: string, form = new FormData(), onSuccess?: () => void) {
    if (busy.current) return;
    busy.current = true;
    setError(""); setNotice("");
    form.set("operation", operation);
    startTransition(async () => {
      try {
        const result = await mutateVault(form);
        if (!result.ok) { setError(result.error); return; }
        setEditor(null); setDeleting(null); setChangingPassword(false);
        setNotice(result.message ?? "Changes saved.");
        onSuccess?.();
      } catch { setError("Could not connect. Please try again."); }
      finally { busy.current = false; }
    });
  }
  function submit(operation: string, extra: Record<string, string> = {}, onSuccess?: () => void) {
    return (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      for (const [key, value] of Object.entries(extra)) form.set(key, value);
      run(operation, form, onSuccess);
    };
  }

  const alert = error && !editor && !deleting && !changingPassword
    ? <p role="alert" className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">{error}</p>
    : null;
  const status = <p role="status" className={notice && !pending ? "text-sm text-primary" : "sr-only"}>{pending ? "Saving changes…" : notice}</p>;

  if (state !== "unlocked") {
    return (
      <div className="mx-auto max-w-md space-y-6 pt-6">
        <div className="text-center">
          <ShieldCheck className="mx-auto mb-4 size-10 text-primary" />
          <h1 className="text-2xl font-semibold tracking-tight">{state === "setup" ? "Set up your vault" : "Confidential vault"}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {state === "setup"
              ? "Choose a vault password. It is separate from your sign-in password and encrypts everything you save here."
              : "Enter your vault password to see your confidential information."}
          </p>
        </div>
        <form onSubmit={submit(state === "setup" ? "setup" : "unlock")} className="space-y-4 rounded-2xl border bg-card p-6">
          <PasswordField name="password" label="Vault password" autoFocus autoComplete={state === "setup" ? "new-password" : "current-password"} />
          {state === "setup" && <PasswordField name="confirmPassword" label="Confirm vault password" autoComplete="new-password" />}
          {lockedMinutes > 0 && !error && <p role="alert" className="text-sm text-destructive">Too many incorrect attempts. Try again in {lockedMinutes} {lockedMinutes === 1 ? "minute" : "minutes"}.</p>}
          {alert}
          <Button type="submit" className="w-full" disabled={pending}><Lock />{pending ? "Checking…" : state === "setup" ? "Create vault" : "Unlock"}</Button>
        </form>
        {state === "locked" && (
          <div className="text-center">
            <Button variant="link" disabled={pending} onClick={() => run("requestReset")}>Forgot vault password?</Button>
            <p className="text-xs text-muted-foreground">We’ll email you a link to choose a new one. Your entries are kept.</p>
          </div>
        )}
        {status}
      </div>
    );
  }

  const needle = query.trim().toLowerCase();
  const listed = needle ? entries.filter((entry) => entry.title.toLowerCase().includes(needle)) : entries;
  // Same list/detail pattern as Goals: the selection lives in ?entry=, and the
  // native History API updates useSearchParams without a server request.
  const requested = searchParams.get("entry");
  const selected = listed.find((entry) => entry.id === requested) ?? listed[0];
  const showDetailOnMobile = !!requested && selected?.id === requested;
  const links = selected ? findLinks(selected.content) : [];
  // An entry that is nothing but links already has Open buttons; anything else gets Copy.
  const copyable = !!selected && splitLinks(selected.content).some((part) => !("href" in part) && part.text.trim());
  async function copy(entry: VaultEntry) {
    try {
      await copyText(entry.content);
      setCopied(entry.id);
      window.setTimeout(() => setCopied((current) => (current === entry.id ? null : current)), 2000);
    } catch {
      setError("Could not copy. Show the entry and copy it manually.");
    }
  }
  function select(entryId: string | null) {
    setRevealed(null);
    setCopied(null);
    const params = new URLSearchParams(searchParams.toString());
    if (entryId) params.set("entry", entryId);
    else params.delete("entry");
    const search = params.toString();
    window.history.pushState(null, "", search ? `?${search}` : window.location.pathname);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-7">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Confidential</h1>
          <p className="mt-2 text-sm text-muted-foreground">Encrypted with your vault password. Locks after 15 minutes of inactivity.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={pending} onClick={() => { setError(""); setChangingPassword(true); }}><KeyRound />Change password</Button>
          <Button variant="outline" disabled={pending} onClick={() => run("lock")}><Lock />Lock</Button>
          <Button disabled={pending} onClick={() => { setError(""); setEditor({}); }}><Plus />New entry</Button>
        </div>
      </header>
      {alert}
      {status}
      {!entries.length ? (
        <div className="rounded-2xl border border-dashed px-6 py-16 text-center">
          <ShieldCheck className="mx-auto mb-4 size-9 text-primary" />
          <h2 className="font-semibold">Nothing saved yet</h2>
          <p className="mt-2 text-sm text-muted-foreground">Give your confidential information a title, then add the details.</p>
          <Button className="mt-5" onClick={() => setEditor({})}><Plus />Add your first entry</Button>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start">
          <aside aria-label="Confidential entries" className={`${showDetailOnMobile ? "hidden lg:flex" : "flex"} flex-col gap-3 lg:sticky lg:top-6`}>
            <label className="relative">
              <span className="sr-only">Search entries</span>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search titles…" className="pl-9" />
            </label>
            {!listed.length ? (
              <p className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">No entries match “{query.trim()}”.</p>
            ) : (
              <ul className="space-y-1.5 overflow-y-auto lg:max-h-[calc(100dvh-14rem)] lg:pr-1">
                {listed.map((entry) => {
                  const current = entry.id === selected?.id;
                  return (
                    <li key={entry.id}>
                      <button type="button" aria-current={current ? "true" : undefined} onClick={() => select(entry.id)} className={`w-full rounded-xl border p-3 text-left transition-colors ${current ? "border-primary/50 bg-primary/5" : "bg-card hover:bg-muted/40"}`}>
                        <span className="block truncate text-sm font-medium">{entry.title}</span>
                        <span className="mt-1 block text-xs text-muted-foreground">Updated {dateLabel(entry.updatedAt)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>
          <div className={showDetailOnMobile ? "space-y-3" : "hidden space-y-3 lg:block"}>
            <Button variant="ghost" size="sm" className="lg:hidden" onClick={() => select(null)}><ArrowLeft />All entries</Button>
            {selected ? (
              <article className="space-y-5 rounded-2xl border bg-card p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h2 className="min-w-0 flex-1 break-words text-xl font-semibold">{selected.title}</h2>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" title="Edit entry" aria-label={`Edit ${selected.title}`} disabled={pending} onClick={() => { setError(""); setEditor({ entry: selected }); }}><Pencil /></Button>
                    <Button variant="ghost" size="icon" title="Delete entry" aria-label={`Delete ${selected.title}`} disabled={pending} onClick={() => { setError(""); setDeleting(selected); }}><Trash2 className="text-destructive" /></Button>
                  </div>
                </div>
                <div className="rounded-xl border bg-muted/30 p-4">
                  {revealed === selected.id
                    ? <p className="whitespace-pre-wrap break-words font-mono text-sm">
                        {splitLinks(selected.content).map((part, index) => "href" in part
                          ? <a key={index} href={part.href} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4 hover:opacity-80">{part.text}</a>
                          : part.text)}
                      </p>
                    : <p className="select-none text-sm tracking-widest text-muted-foreground" aria-label="Hidden content">••••••••••••</p>}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" onClick={() => setRevealed(revealed === selected.id ? null : selected.id)}>
                      {revealed === selected.id ? <><EyeOff />Hide</> : <><Eye />Show</>}
                    </Button>
                    {copyable && (
                      // Copying needs the entry shown first, so the secret never leaves the page unseen.
                      <Button size="sm" disabled={revealed !== selected.id} title={revealed === selected.id ? "Copy entry" : "Show the entry to copy it"} onClick={() => void copy(selected)}>
                        {copied === selected.id ? <><Check />Copied</> : <><Copy />Copy</>}
                      </Button>
                    )}
                    {/* Opens in a new tab without revealing the content on screen. */}
                    {links.slice(0, MAX_LINK_BUTTONS).map((link, index) => (
                      <Button key={link} asChild size="sm">
                        <a href={link} target="_blank" rel="noopener noreferrer"><ExternalLink />{links.length === 1 ? "Open link" : `Open link ${index + 1}`}</a>
                      </Button>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">Created {dateLabel(selected.createdAt)} · Updated {dateLabel(selected.updatedAt)}</p>
                </div>
              </article>
            ) : <p className="rounded-2xl border border-dashed px-6 py-16 text-center text-sm text-muted-foreground">Select an entry to see it.</p>}
          </div>
        </div>
      )}
      {editor && (
        <Modal title={editor.entry ? "Edit entry" : "New entry"} onClose={() => setEditor(null)} pending={pending}>
          <form onSubmit={submit(editor.entry ? "edit" : "create", editor.entry ? { entryId: editor.entry.id } : {})} className="space-y-4">
            <label className="block space-y-2 text-sm font-medium">
              <span>Title</span>
              <Input name="title" required maxLength={200} autoFocus defaultValue={editor.entry?.title} placeholder="Bank account details" />
            </label>
            <label className="block space-y-2 text-sm font-medium">
              <span>Confidential information</span>
              <textarea name="content" required maxLength={10000} rows={6} defaultValue={editor.entry?.content} className="w-full rounded-md border bg-transparent px-3 py-2 font-mono text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            </label>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" disabled={pending} onClick={() => setEditor(null)}>Cancel</Button>
              <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
            </div>
          </form>
        </Modal>
      )}
      {deleting && (
        <Modal title="Delete entry permanently?" onClose={() => setDeleting(null)} pending={pending}>
          <p className="text-sm text-muted-foreground">“{deleting.title}” will be permanently deleted. This cannot be undone.</p>
          {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="outline" disabled={pending} onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="destructive" disabled={pending} onClick={() => { const form = new FormData(); form.set("entryId", deleting.id); run("delete", form, () => select(null)); }}>{pending ? "Deleting…" : "Delete permanently"}</Button>
          </div>
        </Modal>
      )}
      {changingPassword && (
        <Modal title="Change vault password" onClose={() => setChangingPassword(false)} pending={pending}>
          <form onSubmit={submit("changePassword")} className="space-y-4">
            <PasswordField name="currentPassword" label="Current vault password" autoFocus autoComplete="current-password" />
            <PasswordField name="password" label="New vault password" autoComplete="new-password" />
            <PasswordField name="confirmPassword" label="Confirm new vault password" autoComplete="new-password" />
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" disabled={pending} onClick={() => setChangingPassword(false)}>Cancel</Button>
              <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Change password"}</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
