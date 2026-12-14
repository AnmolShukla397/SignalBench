import React, { useEffect, useRef, useState, useId } from "react";
const Feedback = React.createContext("");
let csrf = "";
export async function api(path, method = "GET", data) {
  const response = await fetch("/api" + path, {
    method,
    credentials: "same-origin",
    headers: {
      ...(data ? { "Content-Type": "application/json" } : {}),
      ...(method !== "GET" ? { "x-csrf-token": csrf } : {}),
    },
    ...(data ? { body: JSON.stringify(data) } : {}),
  });
  const value = await response.json();
  if (!response.ok) {
    const e = new Error(value.error || "The request could not be completed.");
    e.status = response.status;
    throw e;
  }
  return value;
}
export const time = (value) =>
  new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
export const date = (value) =>
  new Date(
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? value + "T12:00:00"
      : value,
  ).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
export const money = (paise) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(paise / 100);
export const num = (value) => new Intl.NumberFormat().format(value);
export const Mark = () => (
  <svg
    className="brand-mark"
    viewBox="0 0 32 32"
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
  >
    <path d="M4 4h10v10H4ZM18 4h10v10H18ZM4 18h10v10H4ZM18 18h10v10H18ZM21 22l2 2 4-6" />
  </svg>
);
export function Field({ label, children, hint }) {
  const id = useId();
  return (
    <label className="field" htmlFor={id}>
      <span id={id + "-label"}>{label}</span>
      {React.cloneElement(children, {
        id,
        "aria-labelledby": id + "-label",
        ...(hint ? { "aria-describedby": id + "-hint" } : {}),
      })}
      {hint && <small id={id + "-hint"}>{hint}</small>}
    </label>
  );
}
export function Dialog({ title, children, onClose, className = "" }) {
  const ref = useRef(null),
    id = useId(),
    error = React.useContext(Feedback);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
      if (el.open) el.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={"dialog " + className}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const r = ref.current.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            onClose();
        }
      }}
    >
      <div className="dialog-heading">
        <h2 id={id}>{title}</h2>
        <button
          className="close-button"
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
        >
          ×
        </button>
      </div>
      {error && (
        <p className="dialog-error" role="alert">
          {error}
        </p>
      )}
      {children}
    </dialog>
  );
}
export function Empty({ title, children, onAction, label }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      <p>{children}</p>
      {onAction && (
        <button className="primary" onClick={onAction}>
          {label}
        </button>
      )}
    </div>
  );
}
export function ErrorNotice({ message, onDismiss, onRetry }) {
  return message ? (
    <div className="error-notice" role="alert">
      <span>{message}</span>
      <div>
        {onRetry && <button onClick={onRetry}>Retry</button>}
        <button onClick={onDismiss} aria-label="Dismiss message">
          Dismiss
        </button>
      </div>
    </div>
  ) : null;
}
export function Root({ config, landing: Landing, children }) {
  const [account, setAccount] = useState(null),
    [records, setRecords] = useState([]),
    [loading, setLoading] = useState(true),
    [screen, setScreen] = useState("home"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const lock = useRef(false);
  useEffect(() => {
    document.title = config.name + " · " + config.tagline;
    api("/me")
      .then(async (session) => {
        csrf = session.csrf;
        setAccount(session.account);
        setRecords((await api("/records")).records);
      })
      .catch((e) => {
        if (e.status !== 401) setError(e.message);
      })
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 4500);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    if (
      account ||
      screen !== "home" ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const targets = document.querySelectorAll(
      ".public-nav,.hero-copy>*,.tech-story>h2,.tech-story>p,.tech-story article,.public-footer>*,.story-section h2,.story-section p,.story-section article,.path-limit>*,.loop-proof>div>*,.focus-machine>*,.stone-mini-steps article,.allocation-method h2,.allocation-method article,.exercise-close>*,.rill-story section>h2,.rill-story article,.cash-method h2,.cash-method article,.daymark-close>*,.veil-method article,.veil-closing>*,.thermal-method article,.thermal-ending>*,.signal-method article,.signal-closing>*",
    );
    let order = 0;
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.style.setProperty(
              "--reveal-delay",
              (order++ % 3) * 60 + "ms",
            );
            entry.target.classList.add("reveal-seen");
            observer.unobserve(entry.target);
          }
        }),
      { threshold: 0.08 },
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [account, screen, loading]);
  async function refresh() {
    try {
      setRecords((await api("/records")).records);
      setError("");
    } catch (e) {
      setError(e.message);
      if (e.status === 401) {
        setAccount(null);
        setScreen("login");
      }
    }
  }
  async function run(fn) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      return await fn();
    } catch (e) {
      setError(e.message);
      if (e.status === 409) await refresh().then(() => setError(e.message));
      if (e.status === 401) {
        setAccount(null);
        setScreen("login");
      }
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function authenticate(mode, data) {
    return run(async () => {
      const value = await api("/" + mode, "POST", data || {});
      csrf = value.csrf;
      setAccount(value.account);
      setRecords((await api("/records")).records);
      setScreen("home");
      setNotice(
        mode === "demo"
          ? "A separate sample workspace is ready."
          : "Your workspace is ready.",
      );
      return true;
    });
  }
  async function create(data) {
    return run(async () => {
      const value = await api("/records", "POST", data);
      setRecords((r) => [value.record, ...r]);
      setNotice(config.saved || "Record saved.");
      return value.record;
    });
  }
  async function act(record, action, data = {}) {
    return run(async () => {
      const value = await api("/records/" + record.id + "/actions", "POST", {
        ...data,
        version: record.version,
        action,
        requestId: crypto.randomUUID(),
      });
      setRecords((r) => r.map((v) => (v.id === record.id ? value.record : v)));
      setNotice("Change saved.");
      return value.record;
    });
  }
  async function remove(record) {
    return run(async () => {
      await api("/records/" + record.id, "DELETE", { version: record.version });
      setRecords((r) => r.filter((v) => v.id !== record.id));
      setNotice("Record deleted.");
      return true;
    });
  }
  async function exportData(format = "csv") {
    return run(async () => {
      const res = await fetch("/api/export?format=" + format, {
        credentials: "same-origin",
      });
      if (!res.ok) {
        const error = new Error(
          res.status === 401
            ? "Your session expired. Please sign in again."
            : "Export failed. Please try again.",
        );
        error.status = res.status;
        throw error;
      }
      const blob = await res.blob(),
        url = URL.createObjectURL(blob),
        a = document.createElement("a");
      a.href = url;
      a.download =
        config.id + (format === "json" ? "-backup.json" : "-records.csv");
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice("Export downloaded.");
      return true;
    });
  }
  async function logout() {
    return run(async () => {
      await api("/logout", "POST", {});
      csrf = "";
      setAccount(null);
      setRecords([]);
      setScreen("home");
      setNotice("You are signed out.");
      return true;
    });
  }
  const ws = {
    account,
    records,
    busy,
    error,
    setError,
    notice,
    refresh,
    create,
    act,
    remove,
    exportData,
    logout,
    setAccount,
    run,
    setNotice,
  };
  if (loading)
    return (
      <div className={"opening " + config.id} role="status">
        <Mark variant={config.id} />
        <p>Opening {config.name}…</p>
      </div>
    );
  return (
    <Feedback.Provider value={error}>
      <div className={"product " + config.id}>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <ErrorNotice
          message={error}
          onDismiss={() => setError("")}
          onRetry={account ? refresh : undefined}
        />
        {account ? (
          children(ws)
        ) : screen === "home" ? (
          <Landing
            busy={busy}
            onDemo={() => authenticate("demo")}
            onLogin={() => setScreen("login")}
            onSignup={() => setScreen("signup")}
          />
        ) : (
          <Auth
            config={config}
            mode={screen}
            busy={busy}
            onBack={() => {
              setError("");
              setScreen("home");
            }}
            onSwitch={() => {
              setError("");
              setScreen(screen === "login" ? "signup" : "login");
            }}
            onSubmit={(data) => authenticate(screen, data)}
          />
        )}
        <div
          role="status"
          aria-live="polite"
          className={"toast " + (notice ? "toast-visible" : "")}
        >
          {notice}
        </div>
      </div>
    </Feedback.Provider>
  );
}
function Auth({ config, mode, busy, onSubmit, onSwitch, onBack }) {
  const [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [show, setShow] = useState(false);
  return (
    <main id="main" className="auth-page">
      <button className="auth-back" onClick={onBack}>
        Back to {config.name}
      </button>
      <section className="auth-story">
        <Mark variant={config.id} />
        <p>{config.name}</p>
        <h1>
          {mode === "signup"
            ? config.signupTitle || "A place for your work."
            : config.loginTitle || "Pick up where you left off."}
        </h1>
        <p>{config.tagline}</p>
      </section>
      <form
        className="auth-form"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit({ name, email, password });
        }}
      >
        <h2>{mode === "signup" ? "Create your workspace" : "Sign in"}</h2>
        <p>
          {mode === "signup"
            ? "Your records stay in your own account."
            : "Use the account you created here."}
        </p>
        {mode === "signup" && (
          <Field label="Your name">
            <input
              required
              minLength="2"
              maxLength="80"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
        )}
        <Field label="Email address">
          <input
            required
            type="email"
            maxLength="254"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field
          label="Password"
          hint={mode === "signup" ? "At least 8 characters." : ""}
        >
          <input
            required
            minLength={mode === "signup" ? 8 : undefined}
            maxLength="128"
            type={show ? "text" : "password"}
            autoComplete={
              mode === "signup" ? "new-password" : "current-password"
            }
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <label className="check">
          <input
            type="checkbox"
            checked={show}
            onChange={(e) => setShow(e.target.checked)}
          />
          Show password
        </label>
        <button className="primary" disabled={busy}>
          {busy ? "Opening…" : mode === "signup" ? "Create account" : "Sign in"}
        </button>
        <button type="button" className="text-action" onClick={onSwitch}>
          {mode === "signup"
            ? "Already registered? Sign in"
            : "Need an account? Create one"}
        </button>
      </form>
    </main>
  );
}
export function Profile({ ws, config }) {
  const [open, setOpen] = useState(false),
    [name, setName] = useState(ws.account.name);
  return (
    <>
      <button
        className="profile-trigger"
        onClick={() => setOpen(true)}
        aria-label="Open your profile"
      >
        <span className="avatar">{ws.account.name.charAt(0)}</span>
        <span>{ws.account.demo ? "Sample workspace" : ws.account.name}</span>
      </button>
      {open && (
        <Dialog title="Your workspace" onClose={() => setOpen(false)}>
          <p className="muted">
            {ws.account.demo
              ? "This sample workspace is separate from other visitors. Create an account to keep a workspace you can sign back into."
              : ws.account.email}
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await ws.run(async () => {
                const v = await api("/profile", "PATCH", { name });
                ws.setAccount(v.account);
                ws.setNotice("Profile updated.");
                return true;
              });
              if (ok) setOpen(false);
            }}
          >
            <Field label="Workspace name">
              <input
                required
                maxLength="80"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <div className="dialog-actions">
              <button className="primary" disabled={ws.busy}>
                Save name
              </button>
              <button
                type="button"
                onClick={() => ws.exportData("json")}
                disabled={ws.busy}
              >
                Download backup
              </button>
            </div>
          </form>
          <div className="signout-row">
            <span>Signed in to {config.name}</span>
            <button onClick={ws.logout} disabled={ws.busy}>
              Sign out
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
export function Footer({ config }) {
  const [legal, setLegal] = useState(null);
  return (
    <>
      <footer className="public-footer">
        <strong>{config.name}</strong>
        <div>
          <button onClick={() => setLegal("Privacy")}>Privacy</button>
          <button onClick={() => setLegal("About the data")}>
            About the data
          </button>
          <a href={config.source} target="_blank" rel="noreferrer">
            Why this matters
          </a>
        </div>
        <span>Every prediction deserves a closer look.</span>
      </footer>
      {legal && (
        <Dialog title={legal} onClose={() => setLegal(null)}>
          {legal === "Privacy" ? (
            <>
              <p>
                Your account and records are stored on the app’s server. Other
                accounts cannot read your workspace. Passwords are hashed;
                session cookies keep you signed in.
              </p>
              {config.privacyNote && <p>{config.privacyNote}</p>}
              <p>
                No analytics, advertising or third-party AI providers receive
                your workspace data. The sample workspace uses invented data.
                Download a JSON backup from your profile.
              </p>
              <p>
                Use the product for information you are authorized to record. A
                public service deployment needs an identified operator,
                retention policy and contact details.
              </p>
            </>
          ) : (
            <>
              <p>{config.dataNote}</p>
              <p>
                Example workspaces use invented technical data. Results are
                calculated from the saved input using the documented engine
                rules. Review the limitations before making release or
                operational decisions.
              </p>
            </>
          )}
        </Dialog>
      )}
    </>
  );
}
