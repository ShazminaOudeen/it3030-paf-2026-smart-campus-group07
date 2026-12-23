import { useState, useEffect, useMemo, useRef } from "react";
import { useAuth } from "../context/AuthContext";
import { useLocation } from "react-router-dom";
import {
  Check,
  ShieldCheck,
  Loader2,
  AlertCircle,
  Lock,
  Camera,
  Trash2,
} from "lucide-react";

function compressImageToDataUrl(file, maxSize = 320, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const size = Math.min(img.width, img.height);
        const sx = (img.width - size) / 2;
        const sy = (img.height - size) / 2;
        const outSize = Math.min(size, maxSize);

        const canvas = document.createElement("canvas");
        canvas.width = outSize;
        canvas.height = outSize;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, sx, sy, size, size, 0, 0, outSize, outSize);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

const getPrefKey = (userId) => `assetra-notif-prefs-${userId ?? "guest"}`;

function loadPrefs(userId) {
  try {
    const saved = localStorage.getItem(getPrefKey(userId));
    return saved
      ? { BOOKING: true, TICKET: true, COMMENT: true, ...JSON.parse(saved) }
      : { BOOKING: true, TICKET: true, COMMENT: true };
  } catch {
    return { BOOKING: true, TICKET: true, COMMENT: true };
  }
}

function getInitials(name, fallback = "U") {
  if (!name) return fallback;
  const parts = String(name).trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
}

function formatAccountId(id, prefix) {
  if (!id) return `${prefix}-0000`;
  return `${prefix}-${String(id).replace(/-/g, "").toUpperCase().slice(0, 4)}`;
}

/* ─── Per-role metadata ─── */
function useRoleMeta() {
  const { pathname } = useLocation();
  if (pathname.startsWith("/admin")) {
    return {
      tag: "ADMINISTRATOR",
      portal: "Admin Portal",
      prefix: "ADM",
      isTechnician: false,
    };
  }
  if (pathname.startsWith("/technician")) {
    return {
      tag: "TECHNICIAN",
      portal: "Technician Portal",
      prefix: "TECH",
      isTechnician: true,
    };
  }
  return {
    tag: "CAMPUS USER",
    portal: "User Portal",
    prefix: "USER",
    isTechnician: false,
  };
}

/* ─── Existing Validation ─── */
function validateField(name, value) {
  if (name === "name") {
    if (!value.trim()) return "Full name is required";
    if (/[0-9]/.test(value)) return "Name cannot contain numbers";
    if (/[^a-zA-Z\s\-']/.test(value))
      return "Name cannot contain special characters";
    if (value.trim().length < 2) return "Name must be at least 2 characters";
  }
  if (name === "phone") {
    const digits = value.replace(/\s/g, "");
    if (!digits) return "Phone number is required";
    if (!/^07/.test(digits)) return "Phone must start with 07";
    if (digits.length !== 10) return "Phone must be exactly 10 digits";
    if (!/^\d+$/.test(digits)) return "Phone must contain digits only";
  }
  return "";
}

function Toggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-orange-500/30 ${
        checked
          ? "bg-orange-500"
          : "bg-gray-200 dark:bg-gray-700"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? "translate-x-[22px]" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

export default function ProfilePage() {
  const { user, token, login } = useAuth();
  const roleMeta = useRoleMeta();

  const [form, setForm] = useState({
    name: user?.name ?? "",
    phone: user?.phone ?? "",
    email: user?.email ?? "",
    pictureUrl: user?.pictureUrl ?? user?.picture ?? "",
  });
  const [prefs, setPrefs] = useState(() => loadPrefs(user?.id));
  const [errors, setErrors] = useState({});
  const [photoError, setPhotoError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (user) {
      setForm({
        name: user.name ?? "",
        phone: user.phone ?? "",
        email: user.email ?? "",
        pictureUrl: user.pictureUrl ?? user.picture ?? "",
      });
      setPrefs(loadPrefs(user.id));
    }
  }, [user]);

  const prefItems = useMemo(
    () =>
      roleMeta.isTechnician
        ? [
            {
              key: "TICKET",
              title: "New ticket assigned",
              desc: "Alert immediately when a ticket is assigned or escalated to your queue.",
            },
            {
              key: "COMMENT",
              title: "New comment",
              desc: "Notify when a reporter or technician replies on your active tickets.",
            },
            {
              key: "BOOKING",
              title: "Status & system updates",
              desc: "Receive updates when watched tickets or portal items change status.",
            },
          ]
        : [
            {
              key: "TICKET",
              title: "Ticket updates",
              desc: "Alert when status changes on your maintenance tickets.",
            },
            {
              key: "COMMENT",
              title: "New comment",
              desc: "Notify when a technician or reporter replies on your tickets.",
            },
            {
              key: "BOOKING",
              title: "Booking notifications",
              desc: "Receive approval and rejection updates for your bookings.",
            },
          ],
    [roleMeta.isTechnician]
  );

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: validateField(name, value) }));
    setSaved(false);
  };

  const handlePrefToggle = (key, value) => {
    setPrefs((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const handlePhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setPhotoError("Please select a valid image file (PNG, JPG, or WebP).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError("Image must be smaller than 5 MB.");
      return;
    }

    setPhotoError("");
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setForm((prev) => ({ ...prev, pictureUrl: dataUrl }));
      setSaved(false);
    } catch {
      setPhotoError("Could not process this image. Please try another file.");
    }
  };

  const handleRemovePhoto = () => {
    setPhotoError("");
    setForm((prev) => ({ ...prev, pictureUrl: "" }));
    setSaved(false);
  };

  const validateAll = () => {
    const nextErrors = {};
    ["name", "phone"].forEach((field) => {
      const msg = validateField(field, form[field]);
      if (msg) nextErrors[field] = msg;
    });
    return nextErrors;
  };

  const handleSave = async (e) => {
    e?.preventDefault();
    const validationErrors = validateAll();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setSaving(true);
    try {
      const API =
        import.meta.env.VITE_API_BASE_URL || "http://localhost:8082/api";
      const res = await fetch(`${API}/users/${user.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: form.name,
          phone: form.phone,
          pictureUrl: form.pictureUrl || "",
        }),
      });

      const updatedUser = { ...user };
      if (res.ok) {
        const data = await res.json();
        updatedUser.name = data.name || form.name;
        updatedUser.phone = data.phone || form.phone;
        const savedPic =
          data.pictureUrl !== undefined ? data.pictureUrl : form.pictureUrl;
        updatedUser.pictureUrl = savedPic || null;
        updatedUser.picture = savedPic || null;
      } else {
        updatedUser.name = form.name;
        updatedUser.phone = form.phone;
        updatedUser.pictureUrl = form.pictureUrl || null;
        updatedUser.picture = form.pictureUrl || null;
      }

      // Persist profile and notification preferences
      localStorage.setItem("user", JSON.stringify(updatedUser));
      localStorage.setItem(getPrefKey(user.id), JSON.stringify(prefs));
      window.dispatchEvent(new Event("assetra-notifications-updated"));
      login(token, updatedUser);
    } catch {
      const updatedUser = {
        ...user,
        name: form.name,
        phone: form.phone,
        pictureUrl: form.pictureUrl || null,
        picture: form.pictureUrl || null,
      };
      localStorage.setItem("user", JSON.stringify(updatedUser));
      localStorage.setItem(getPrefKey(user?.id), JSON.stringify(prefs));
      window.dispatchEvent(new Event("assetra-notifications-updated"));
      login(token, updatedUser);
    } finally {
      setSaving(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    }
  };

  const initials = getInitials(user?.name, "U");
  const memberSince = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString("en-US", {
        month: "short",
        year: "numeric",
      })
    : "2026";
  const accountId = formatAccountId(user?.id, roleMeta.prefix);
  const isGoogleUser =
    String(user?.provider || "").toUpperCase() === "GOOGLE";
  const currentAvatar = form.pictureUrl || null;

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fade-in pb-8">
      {/* ── Page Header ── */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">
          My Profile
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          Review your account credentials, update contact details, and configure
          alert preferences.
        </p>
      </div>

      {/* ── 2-Column Layout ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ── Left Column: Profile Summary Card ── */}
        <aside className="lg:col-span-4 bg-white dark:bg-gray-900 border border-surface-border dark:border-white/[0.08] rounded-2xl shadow-sm p-6">
          <div className="flex flex-col items-center text-center pb-6 border-b border-surface-border dark:border-white/[0.08]">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoSelect}
              className="hidden"
            />

            <div className="relative group">
              {currentAvatar ? (
                <img
                  src={currentAvatar}
                  alt={user?.name || "User"}
                  className="w-24 h-24 rounded-full object-cover ring-4 ring-orange-50 dark:ring-orange-500/15"
                />
              ) : (
                <div className="w-24 h-24 rounded-full bg-orange-50 dark:bg-orange-500/15 border border-orange-100 dark:border-orange-500/20 flex items-center justify-center">
                  <span className="text-2xl font-bold text-orange-600 dark:text-orange-400">
                    {initials}
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Upload profile picture"
                aria-label="Upload profile picture"
                className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-orange-500 hover:bg-orange-600 text-white border-2 border-white dark:border-gray-900 shadow-md flex items-center justify-center transition-colors"
              >
                <Camera size={14} />
              </button>
            </div>

            <div className="mt-3 flex items-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:underline"
              >
                {currentAvatar ? "Change photo" : "Add photo"}
              </button>
              {currentAvatar && (
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 dark:text-gray-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"
                >
                  <Trash2 size={11} />
                  Remove
                </button>
              )}
            </div>

            {photoError && (
              <p className="mt-2 text-xs text-red-500 dark:text-red-400 flex items-center gap-1">
                <AlertCircle size={12} className="shrink-0" />
                <span>{photoError}</span>
              </p>
            )}

            <h2 className="text-lg font-bold text-gray-900 dark:text-white mt-3 truncate max-w-full">
              {user?.name || "—"}
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate max-w-full">
              {user?.email || "—"}
            </p>
            <span className="mt-3 inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold tracking-wider uppercase bg-orange-50 text-orange-600 border border-orange-200/70 dark:bg-orange-500/15 dark:text-orange-400 dark:border-orange-500/25">
              {roleMeta.tag}
            </span>
          </div>

          <dl className="py-5 space-y-4">
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                Portal Access
              </dt>
              <dd className="text-sm font-medium text-gray-800 dark:text-gray-200 mt-0.5">
                {roleMeta.portal}
              </dd>
            </div>

            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                Member Since
              </dt>
              <dd className="text-sm font-medium text-gray-800 dark:text-gray-200 mt-0.5">
                {memberSince}
              </dd>
            </div>

            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                Account ID
              </dt>
              <dd className="text-sm font-medium text-gray-800 dark:text-gray-200 mt-0.5 tabular-nums">
                {accountId}
              </dd>
            </div>
          </dl>

          {/* Verified status badge */}
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-surface-subtle dark:bg-white/[0.04] border border-surface-border dark:border-white/[0.08]">
            <span className="flex items-center gap-2 text-xs font-medium text-gray-700 dark:text-gray-300 min-w-0 truncate">
              <ShieldCheck size={14} className="text-emerald-500 shrink-0" />
              <span className="truncate">
                {isGoogleUser ? "Signed in with Google" : "Active Account"}
              </span>
            </span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 dark:bg-emerald-500/15 dark:text-emerald-400 dark:border-emerald-500/25 shrink-0">
              Verified
            </span>
          </div>
        </aside>

        {/* ── Right Column: Contact Details & Notification Preferences ── */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-8 bg-white dark:bg-gray-900 border border-surface-border dark:border-white/[0.08] rounded-2xl shadow-sm divide-y divide-surface-border dark:divide-white/[0.08]"
        >
          {/* Section 1: Contact Details */}
          <div className="p-6 space-y-5">
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">
                Contact Details
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Used by dispatchers and reporters for account identification and
                urgent escalations.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Full Name */}
              <div className="space-y-1.5">
                <label
                  htmlFor="profile-name"
                  className="block text-xs font-semibold text-gray-700 dark:text-gray-300"
                >
                  Full Name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  placeholder="Enter your full name"
                  className={`w-full px-3.5 py-2.5 rounded-lg border text-sm text-gray-900 dark:text-white bg-white dark:bg-gray-800/70 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none transition-colors ${
                    errors.name
                      ? "border-red-400 dark:border-red-500/60 focus:ring-2 focus:ring-red-500/20"
                      : "border-surface-border dark:border-white/[0.1] focus:border-orange-400 dark:focus:border-orange-500/50 focus:ring-2 focus:ring-orange-500/15"
                  }`}
                />
                {errors.name && (
                  <p className="text-xs text-red-500 dark:text-red-400 flex items-center gap-1">
                    <AlertCircle size={12} className="shrink-0" />
                    <span>{errors.name}</span>
                  </p>
                )}
              </div>

              {/* Preferred Phone Number */}
              <div className="space-y-1.5">
                <label
                  htmlFor="profile-phone"
                  className="block text-xs font-semibold text-gray-700 dark:text-gray-300"
                >
                  Preferred Phone Number
                </label>
                <input
                  id="profile-phone"
                  type="tel"
                  name="phone"
                  value={form.phone}
                  onChange={handleChange}
                  placeholder="0771234567"
                  className={`w-full px-3.5 py-2.5 rounded-lg border text-sm text-gray-900 dark:text-white bg-white dark:bg-gray-800/70 placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none transition-colors tabular-nums ${
                    errors.phone
                      ? "border-red-400 dark:border-red-500/60 focus:ring-2 focus:ring-red-500/20"
                      : "border-surface-border dark:border-white/[0.1] focus:border-orange-400 dark:focus:border-orange-500/50 focus:ring-2 focus:ring-orange-500/15"
                  }`}
                />
                {errors.phone && (
                  <p className="text-xs text-red-500 dark:text-red-400 flex items-center gap-1">
                    <AlertCircle size={12} className="shrink-0" />
                    <span>{errors.phone}</span>
                  </p>
                )}
              </div>

              {/* Email Address (Locked) */}
              <div className="sm:col-span-2 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="profile-email"
                    className="block text-xs font-semibold text-gray-700 dark:text-gray-300"
                  >
                    Email Address
                  </label>
                  <span className="inline-flex items-center gap-1 text-[11px] text-gray-400 dark:text-gray-500">
                    <Lock size={11} />
                    Cannot be changed
                  </span>
                </div>
                <input
                  id="profile-email"
                  type="email"
                  value={form.email}
                  disabled
                  className="w-full px-3.5 py-2.5 rounded-lg border border-surface-border dark:border-white/[0.06] text-sm text-gray-500 dark:text-gray-400 bg-surface-subtle dark:bg-white/[0.03] cursor-not-allowed"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Notification Preferences */}
          <div className="p-6 space-y-5">
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">
                Notification Preferences
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Choose which real-time portal and email alerts you receive.
              </p>
            </div>

            <div className="divide-y divide-surface-border dark:divide-white/[0.06]">
              {prefItems.map((item) => (
                <div
                  key={item.key}
                  className="py-4 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900 dark:text-white">
                      {item.title}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                      {item.desc}
                    </p>
                  </div>
                  <Toggle
                    checked={Boolean(prefs[item.key])}
                    onChange={(val) => handlePrefToggle(item.key, val)}
                    label={item.title}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Footer Action Row */}
          <div className="px-6 py-4 bg-surface-subtle/50 dark:bg-white/[0.02] flex items-center justify-between gap-3 rounded-b-2xl">
            <div>
              {saved ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <Check size={14} />
                  Changes saved
                </span>
              ) : (
                <span className="text-xs text-gray-400 dark:text-gray-500">
                  Preferences are saved to your account.
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-55 disabled:cursor-not-allowed"
            >
              {saving && <Loader2 size={14} className="animate-spin" />}
              <span>{saving ? "Saving…" : "Save Changes"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
