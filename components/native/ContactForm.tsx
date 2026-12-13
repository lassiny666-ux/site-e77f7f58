"use client";

// The contact form: the platform's contract surface (data-shipsite-contact,
// name/message/e-mail fields, a status line) posting to the site's own
// Worker, which stores the message in D1 and answers. Every word comes from
// lib/ui-strings.ts as props; the client bundle carries no copy of its own.

import { useState, type FormEvent } from "react";
import type { UiStrings } from "@/lib/ui-strings";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ContactForm({ strings }: { strings: UiStrings }) {
  const [status, setStatus] = useState<{ ok?: boolean; text: string }>({ text: "" });
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();
    const name = String(data.get("name") ?? "").trim();
    if (!EMAIL_RE.test(email)) {
      setStatus({ ok: false, text: strings.contactEmailInvalid });
      return;
    }
    if (!message) {
      setStatus({ ok: false, text: strings.contactMessageRequired });
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: name || undefined, email, message, path: window.location.pathname }),
      });
      const body = (await response.json().catch(() => ({}))) as { ok?: boolean };
      if (response.ok && body.ok) {
        setStatus({ ok: true, text: strings.contactOk });
        form.reset();
      } else {
        setStatus({ ok: false, text: strings.contactFail });
      }
    } catch {
      setStatus({ ok: false, text: strings.contactFail });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="contact-form" data-shipsite-contact noValidate onSubmit={onSubmit}>
      <div className="ss-fields">
        <div className="ss-field">
          <label className="ss-field-label" htmlFor="contact-name">{strings.contactName}</label>
          <div className="ss-field-control">
            <input id="contact-name" name="name" type="text" autoComplete="name" />
          </div>
        </div>
        <div className="ss-field">
          <label className="ss-field-label" htmlFor="contact-email">{strings.contactEmail}</label>
          <div className="ss-field-control">
            <input id="contact-email" name="email" type="email" autoComplete="email" required />
          </div>
        </div>
        <div className="ss-field ss-field-span">
          <label className="ss-field-label" htmlFor="contact-message">{strings.contactMessage}</label>
          <div className="ss-field-control">
            <textarea id="contact-message" name="message" rows={6} required />
          </div>
        </div>
      </div>
      <div className="ss-action">
        <button className="ss-primary" type="submit" disabled={busy} aria-busy={busy}>
          {busy ? strings.contactSending : strings.contactSend}
        </button>
      </div>
      <p
        className="ss-hint contact-status"
        data-shipsite-status
        role="status"
        aria-live="polite"
        data-ok={status.ok === true ? "" : undefined}
        data-error={status.ok === false ? "" : undefined}
      >
        {status.text}
      </p>
    </form>
  );
}
