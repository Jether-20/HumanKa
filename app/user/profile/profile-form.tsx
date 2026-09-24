"use client";

import Image from "next/image";
import { Info } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";
import { signUpSchema } from "@/lib/validators";

type ProfileUser = {
  firstName: string;
  middleName: string;
  lastName: string;
  username: string;
  birthdate: string;
  email: string;
  image: string | null;
};

const tabs = ["Profile", "Security"] as const;

function FieldHelp({ id, label, text }: { id: string; label: string; text: string }) {
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" aria-label={`About ${label}`} aria-describedby={id}
        onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onClick={() => setOpen(true)}
        onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}
        className="text-muted-foreground hover:text-foreground rounded-full p-1 outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <Info className="size-4" aria-hidden="true" />
      </button>
      <span id={id} role="tooltip" hidden={!open}
        className="bg-popover text-popover-foreground absolute top-full -left-12 z-20 mt-1 w-52 rounded-lg border px-3 py-2 text-xs font-normal shadow-md">
        {text}
      </span>
    </span>
  );
}

export function ProfileForm({ user }: { user: ProfileUser }) {
  const router = useRouter();
  const [tab, setTab] = useState<(typeof tabs)[number]>("Profile");
  const [firstName, setFirstName] = useState(user.firstName);
  const [middleName, setMiddleName] = useState(user.middleName);
  const [birthdate, setBirthdate] = useState(user.birthdate);
  const [lastName, setLastName] = useState(user.lastName);
  const [avatar, setAvatar] = useState(user.image);
  const [readingImage, setReadingImage] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const tabButtons = useRef<(HTMLButtonElement | null)[]>([]);

  function selectTab(next: (typeof tabs)[number]) {
    setTab(next);
    setMessage("");
    setError("");
  }

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? 1 : 1 - index;
    selectTab(tabs[next]);
    tabButtons.current[next]?.focus();
  }

  async function chooseAvatar(file?: File) {
    if (!file) return;
    setError("");
    setMessage("");
    if (!["image/jpeg", "image/png", "image/gif"].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setError("Choose a JPG, PNG or GIF image no larger than 2MB.");
      return;
    }
    setReadingImage(true);
    const url = URL.createObjectURL(file);
    try {
      // Store a small avatar in the existing image field, not the full upload.
      const source = new window.Image();
      source.src = url;
      await source.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Image processing unavailable");
      const side = Math.min(source.naturalWidth, source.naturalHeight);
      context.drawImage(source, (source.naturalWidth - side) / 2, (source.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
      setAvatar(canvas.toDataURL("image/webp", 0.85));
    } catch {
      setError("This image could not be opened. Please choose another image.");
    } finally {
      URL.revokeObjectURL(url);
      setReadingImage(false);
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!firstName.trim() || !lastName.trim()) {
      setError("Enter your first and last name.");
      return;
    }
    const parsedBirthdate = signUpSchema.shape.birthdate.safeParse(birthdate);
    if (!parsedBirthdate.success) {
      setError(parsedBirthdate.error.issues[0].message);
      return;
    }
    setPending(true);
    try {
      const result = await authClient.updateUser({
        firstName: firstName.trim(),
        middleName: middleName.trim(),
        birthdate: new Date(`${birthdate}T00:00:00.000Z`),
        lastName: lastName.trim(),
        name: [firstName.trim(), middleName.trim(), lastName.trim()].filter(Boolean).join(" "),
        image: avatar,
      });
      if (result.error) {
        setError(result.error.message ?? "Unable to save your profile.");
        return;
      }
      setFirstName(firstName.trim());
      setMiddleName(middleName.trim());
      setLastName(lastName.trim());
      setMessage("Your profile has been updated.");
      router.refresh();
    } catch {
      setError("Unable to save your profile. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const currentPassword = String(data.get("currentPassword") ?? "");
    const newPassword = String(data.get("newPassword") ?? "");
    setError("");
    setMessage("");
    if (newPassword !== data.get("confirmPassword")) {
      setError("The new passwords do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("Choose a password different from your current password.");
      return;
    }
    setPending(true);
    try {
      const result = await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true });
      if (result.error) {
        setError(result.error.message ?? "Unable to change your password.");
        return;
      }
      form.reset();
      setMessage("Password updated. Your other sessions have been signed out.");
    } catch {
      setError("Unable to change your password. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      <div role="tablist" aria-label="Account settings" className="bg-muted inline-flex gap-1 rounded-xl p-1">
        {tabs.map((name, index) => (
          <button key={name} ref={(node) => { tabButtons.current[index] = node; }}
            type="button" role="tab" id={`tab-${name}`} aria-controls={`panel-${name}`}
            aria-selected={tab === name} tabIndex={tab === name ? 0 : -1} disabled={pending || readingImage}
            onClick={() => selectTab(name)} onKeyDown={(event) => handleTabKey(event, index)}
            className={cn("rounded-lg px-4 py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50", tab === name ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
            {name}
          </button>
        ))}
      </div>

      <section role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} tabIndex={0}
        className="bg-card rounded-2xl border p-5 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-8">
        <h2 className="text-lg font-semibold">{tab}</h2>
        <p className="text-muted-foreground mt-2 text-sm">{tab === "Profile" ? "Update your personal information" : "Manage your password and account security"}</p>

        {tab === "Profile" ? (
          <form key="profile" onSubmit={saveProfile} className="mt-7 space-y-6">
            <fieldset disabled={pending || readingImage} className="space-y-6 disabled:opacity-70">
              <div className="flex flex-wrap items-center gap-5 border-b pb-7">
                <div className="bg-muted flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full text-xl font-semibold">
                  {avatar ? <Image src={avatar} alt="Your profile avatar" width={80} height={80} unoptimized className="size-full object-cover" /> : <span>{`${firstName.trim()[0] ?? ""}${lastName.trim()[0] ?? ""}`.toUpperCase() || "?"}</span>}
                </div>
                <div className="space-y-2">
                  <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/gif" aria-label="Choose avatar" className="hidden"
                    onChange={(event) => { void chooseAvatar(event.target.files?.[0]); event.target.value = ""; }} />
                  <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}>{readingImage ? "Preparing avatar…" : "Change avatar"}</Button>
                  <p className="text-muted-foreground text-xs">JPG, PNG or GIF. Max 2MB.</p>
                </div>
              </div>
              <div className="grid gap-6 sm:grid-cols-2">
                <div className="space-y-2">
                  <label htmlFor="firstName" className="text-sm font-medium">First name</label>
                  <Input id="firstName" name="firstName" autoComplete="given-name" required maxLength={100} value={firstName} onChange={(event) => setFirstName(event.target.value)} className="h-11 rounded-lg" />
                </div>
                <div className="space-y-2">
                  <label htmlFor="middleName" className="text-sm font-medium">Middle name <span className="text-muted-foreground text-xs font-normal">(optional)</span></label>
                  <Input id="middleName" name="middleName" autoComplete="additional-name" maxLength={100} value={middleName} onChange={(event) => setMiddleName(event.target.value)} className="h-11 rounded-lg" />
                </div>
                <div className="space-y-2">
                  <label htmlFor="lastName" className="text-sm font-medium">Last name</label>
                  <Input id="lastName" name="lastName" autoComplete="family-name" required maxLength={100} value={lastName} onChange={(event) => setLastName(event.target.value)} className="h-11 rounded-lg" />
                </div>
                <div className="space-y-2">
                  <label htmlFor="birthdate" className="text-sm font-medium">Date of birth</label>
                  <Input id="birthdate" name="birthdate" type="date" autoComplete="bday" required value={birthdate} onChange={(event) => setBirthdate(event.target.value)} className="h-11 rounded-lg" />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center gap-1">
                    <label htmlFor="username" className="text-sm font-medium">Username</label>
                    <FieldHelp id="username-help" label="username" text="Your username cannot be changed." />
                  </div>
                  <Input id="username" autoComplete="username" value={user.username} readOnly aria-describedby="username-help" className="h-11 cursor-not-allowed rounded-lg bg-muted/30 caret-transparent" />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center gap-1">
                    <label htmlFor="email" className="text-sm font-medium">Email</label>
                    <FieldHelp id="email-help" label="email" text="Your sign-in email cannot be changed here." />
                  </div>
                  <Input id="email" type="email" autoComplete="email" value={user.email} readOnly aria-describedby="email-help" className="h-11 cursor-not-allowed rounded-lg bg-muted/30 caret-transparent" />
                </div>
              </div>
              <div className="flex justify-end border-t pt-6"><Button type="submit">{pending ? "Saving…" : "Save changes"}</Button></div>
            </fieldset>
          </form>
        ) : (
          <form key="security" onSubmit={changePassword} className="mt-7 space-y-6">
            <fieldset disabled={pending} className="space-y-6 disabled:opacity-70">
              <input type="hidden" name="username" autoComplete="username" value={user.email} />
              <div className="max-w-xl space-y-2">
                <label htmlFor="currentPassword" className="text-sm font-medium">Current password</label>
                <Input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required className="h-11 rounded-lg" />
              </div>
              <div className="grid gap-6 sm:grid-cols-2">
                <div className="space-y-2">
                  <label htmlFor="newPassword" className="text-sm font-medium">New password</label>
                  <Input id="newPassword" name="newPassword" type="password" autoComplete="new-password" required minLength={8} maxLength={128} aria-describedby="password-help" className="h-11 rounded-lg" />
                  <p id="password-help" className="text-muted-foreground text-xs">Use 8–128 characters.</p>
                </div>
                <div className="space-y-2">
                  <label htmlFor="confirmPassword" className="text-sm font-medium">Confirm new password</label>
                  <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} maxLength={128} className="h-11 rounded-lg" />
                </div>
              </div>
              <p className="text-muted-foreground text-sm">Changing your password will sign you out of other devices.</p>
              <div className="flex justify-end border-t pt-6"><Button type="submit">{pending ? "Updating…" : "Update password"}</Button></div>
            </fieldset>
          </form>
        )}
        {error && <p role="alert" className="text-destructive mt-4 text-sm">{error}</p>}
        {message && <p role="status" className="text-brand mt-4 text-sm">{message}</p>}
      </section>
    </div>
  );
}
