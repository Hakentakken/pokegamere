import PublishingChecklist from "../components/PublishingChecklist";
import ContentReviewQueue from "../components/ContentReviewQueue";
import TopListsAdminTab from "../components/TopListsAdminTab";
import { withReviewedContent } from "../lib/catalogueContent";
import { saveHackListing } from "../lib/hackUpload";
import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { supabase } from "../lib/supabase";
import PageWrapper from "../components/PageWrapper";
import Loader from "../components/Loader";
import Screenshot from "../components/Screenshot";
import { parseTextList, serializeImageList, splitImageUrlInput } from "../lib/imageList";
import { DRIVE_PUBLIC_HINT, isRenderableImageRef } from "../lib/imageUrl";
import { SPRING } from "../lib/motion";
import { isHttpDownloadUrl, parseDownloadLinks, type DownloadLinkOption } from "../lib/downloadLinks";
import { useSeo } from "../lib/seo";
import type { PublicHack } from "../lib/catalogue";

type AdminId = string | number;
type AdminCheat = { id: AdminId; created_at?: string; title: string; game: string; code: string; description: string };
type AdminEmulator = { id: AdminId; created_at?: string; name: string; platform: string; description: string };

const COVER_IMAGE_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};
const MAX_COVER_FILE_SIZE = 5 * 1024 * 1024;

function coverUploadPath(file: File): string | null {
  const extension = COVER_IMAGE_EXTENSIONS[file.type.toLowerCase()];
  if (!extension || file.size > MAX_COVER_FILE_SIZE) return null;
  const baseName = file.name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/\.[^.]*$/, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64) || "cover";
  return `covers/${Date.now()}-${crypto.randomUUID()}-${baseName}.${extension}`;
}

const emptyDownloadFields = (): DownloadLinkOption[] => [
  { name: "Download 1", url: "" },
];

/** Always keep at least one (possibly blank) field so the form never renders
 * an empty list the user cannot fill in. */
const withBlankField = (fields: DownloadLinkOption[]): DownloadLinkOption[] =>
  fields.length > 0 ? fields : emptyDownloadFields();

/** PostgREST/Postgres errors carry a string `code`; plain Errors do not. */
const errorCode = (error: unknown): string | undefined =>
  error && typeof error === "object" && "code" in error
    ? String((error as { code?: unknown }).code ?? "")
    : undefined;

/** True when a Supabase error means the required column does not exist yet. */
const isMissingColumnError = (error: unknown): boolean => {
  const code = errorCode(error);
  return code === "42703" || code === "PGRST204";
};

/** Self-diagnosing SQL hint shown when the download_links migration hasn't run. */
const MISSING_DOWNLOAD_LINKS_SQL =
  "\n\nThe download_links column is missing. Run this in Supabase → SQL Editor:\nALTER TABLE public.hacks ADD COLUMN IF NOT EXISTS download_links jsonb NOT NULL DEFAULT '[]'::jsonb;";

type DownloadFieldsProps = {
  fields: DownloadLinkOption[];
  idPrefix: string;
  onChange: (index: number, field: keyof DownloadLinkOption, value: string) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
};

function DownloadFields({ fields, idPrefix, onChange, onAdd, onRemove }: DownloadFieldsProps) {
  return (
    <div className="mt-5 space-y-3">
      <p className="type-overline text-neutral-500">External release sources</p>
      <p className="text-xs leading-relaxed text-neutral-500">
        Give each download button a name visitors will see. Leave it blank to use Download 1, Download 2, and so on.
      </p>
      {fields.map((field, index) => (
        <div key={index} className="grid gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-4">
          <label htmlFor={`${idPrefix}-${index}-name`} className="block text-sm text-neutral-300">
            Button name {index + 1} (optional)
            <input
              id={`${idPrefix}-${index}-name`}
              type="text"
              value={field.name}
              onChange={(event) => onChange(index, "name", event.target.value)}
              placeholder={`Download ${index + 1}`}
              className="input mt-2"
            />
          </label>
          <label htmlFor={`${idPrefix}-${index}-url`} className="block text-sm text-neutral-300">
            External source {index + 1} URL {index === 0 ? "(required)" : "(optional)"}
            <input
              id={`${idPrefix}-${index}-url`}
              type="url"
              inputMode="url"
              value={field.url}
              onChange={(event) => onChange(index, "url", event.target.value)}
              placeholder="https://..."
              className="input mt-2"
            />
          </label>
          {fields.length > 1 && (
            <button
              type="button"
              onClick={() => onRemove(index)}
              aria-label={`Remove download button ${index + 1}`}
              className="text-sm text-red-400 underline hover:text-red-300 mt-2 justify-self-end sm:col-span-2"
            >
              Remove Download {index + 1}
            </button>
          )}
        </div>
      ))}
      <button
        type="button"
        onClick={onAdd}
        className="text-sm text-brand-400 underline hover:text-brand-300 mt-2"
      >
        + Add Download Button
      </button>
    </div>
  );
}

export default function Admin() {
  useSeo({
    title: "Admin",
    robots: "noindex, nofollow",
  });
  const [loading, setLoading] = useState(true);
  const [ownerVerified, setOwnerVerified] = useState(false);
  const [savingHack, setSavingHack] = useState(false);
  const savingHackRef = useRef(false);
  const [activeTab, setActiveTab] = useState("hack");
  const [publishNotice, setPublishNotice] = useState("");
  const [loadError, setLoadError] = useState("");

  const showPublishReminder = (action: "saved" | "deleted") => {
    const verb = action === "deleted" ? "Deleted" : "Saved";
    setPublishNotice(`${verb} in Supabase. Public pages use a bundled catalogue; run npm run deploy:cloudflare:refresh locally or use the GitHub Actions refresh workflow once it is enabled.`);
  };

  const [hacks, setHacks] = useState<PublicHack[]>([]);
  const [cheats, setCheats] = useState<AdminCheat[]>([]);
  const [emulators, setEmulators] = useState<AdminEmulator[]>([]);
  const [hacksCount, setHacksCount] = useState(0);
  const [cheatsCount, setCheatsCount] = useState(0);
  const [emulatorsCount, setEmulatorsCount] = useState(0);
  const [topListsCount, setTopListsCount] = useState<number | null>(null);

  // 🔥 HACK FORM
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [baseGame, setBaseGame] = useState("");
  const [platform, setPlatform] = useState("");
  const [status, setStatus] = useState("");
  const [rating, setRating] = useState(0);
  const [description, setDescription] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverUrl, setCoverUrl] = useState("");
  const [downloadLinks, setDownloadLinks] = useState<DownloadLinkOption[]>(emptyDownloadFields);
  const [screenshots, setScreenshots] = useState<string[]>([""]);
  const [features, setFeatures] = useState<string[]>([""]);

  // ✏️ EDIT STATE
  const [editingHack, setEditingHack] = useState<PublicHack | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAuthor, setEditAuthor] = useState("");
  const [editBaseGame, setEditBaseGame] = useState("");
  const [editPlatform, setEditPlatform] = useState("");
  const [editStatus, setEditStatus] = useState("");
  const [editRating, setEditRating] = useState(0);
  const [editDescription, setEditDescription] = useState("");
  const [editDownloadLinks, setEditDownloadLinks] = useState<DownloadLinkOption[]>(emptyDownloadFields);
  const [editCoverUrl, setEditCoverUrl] = useState("");
  const [editCoverFile, setEditCoverFile] = useState<File | null>(null);
  const [editScreenshots, setEditScreenshots] = useState<string[]>([""]);
  const [editFeatures, setEditFeatures] = useState<string[]>([""]);

  // 🧩 CHEAT
  const [cheatTitle, setCheatTitle] = useState("");
  const [cheatGame, setCheatGame] = useState("");
  const [cheatCode, setCheatCode] = useState("");
  const [cheatDesc, setCheatDesc] = useState("");

  // 🎮 EMULATOR
  //
  // The live `emulators` table is `id, name, platform, description, created_at`
  // and has no `download_link` column. The schema is not ours to change, so no
  // link is collected or written here — the previous code probed that missing
  // column on every mount, which always failed with `42703`.
  const [emuName, setEmuName] = useState("");
  const [emuPlatform, setEmuPlatform] = useState("");
  const [emuDesc, setEmuDesc] = useState("");

  const HACK_COLUMNS =
    "id, created_at, title, author, description, base_game, platform, status, rating, cover_image, download_link, download_links, screenshots, features";
  const CHEAT_COLUMNS = "id, created_at, title, game, code, description";
  const EMULATOR_COLUMNS = "id, created_at, name, platform, description";

  async function fetchAll() {
    const [hacksResult, cheatsResult, emulatorsResult] = await Promise.all([
      supabase.from("hacks").select(HACK_COLUMNS).order("created_at", { ascending: false }),
      supabase.from("cheats").select(CHEAT_COLUMNS),
      supabase.from("emulators").select(EMULATOR_COLUMNS),
    ]);
    const failures = ([
      ["hacks", hacksResult.error],
      ["cheats", cheatsResult.error],
      ["emulators", emulatorsResult.error],
    ] as const).flatMap(([table, error]) => error ? [`${table} (${error.message})`] : []);

    if (isMissingColumnError(hacksResult.error)) {
      setLoadError(
        "The hacks table is missing the download_links column. Run this in Supabase → SQL Editor:\n" +
        "ALTER TABLE public.hacks ADD COLUMN IF NOT EXISTS download_links jsonb NOT NULL DEFAULT '[]'::jsonb;",
      );
      return false;
    }

    if (failures.length > 0) {
      setLoadError(`Could not load admin records: ${failures.join("; ")}`);
      return false;
    }

    const hacksData = hacksResult.data ?? [];
    const cheatsData = cheatsResult.data ?? [];
    const emuData = emulatorsResult.data ?? [];
    setHacks(hacksData.map((row) => withReviewedContent(row as PublicHack)));
    setCheats(cheatsData as AdminCheat[]);
    setEmulators(emuData as AdminEmulator[]);
    setHacksCount(hacksData.length);
    setCheatsCount(cheatsData.length);
    setEmulatorsCount(emuData.length);
    setLoadError("");
    return true;
  }

  // 🔐 AUTH
  useEffect(() => {
    const init = async () => {
      try {
        const { data, error } = await supabase.auth.getUser();
        if (error) throw error;
        if (!data.user || !data.user.email_confirmed_at || data.user.id !== "b7e46c33-d53d-40fb-bd86-5df51a7cc1a4") {
          window.location.replace("/login");
          return;
        }
        setOwnerVerified(true);
        await fetchAll();
      } catch (error) {
        setLoadError(error instanceof Error ? error.message : "The admin data could not be loaded.");
      } finally {
        setLoading(false);
      }
    };
    init();
  }, []);

  // 📦 FETCH
  //
  // Explicit column lists, each verified against the live schema. `select("*")`
  // was pulling every column of every hack — including the entire `screenshots`
  // payload — into a table that only renders a handful of fields.
  // ❌ DELETE
  const deleteItem = async (table: string, id: AdminId) => {
    if (!confirm("Delete this item?")) return;
    const { data, error } = await supabase.from(table).delete().eq("id", id).select("id").maybeSingle();
    if (error) { alert(error.message); return; }
    if (!data) {
      alert("Nothing was deleted. The record may no longer exist, or your account may not have permission to delete it.");
      return;
    }
    // Remove item from local state instead of full refetch
    if (table === 'hacks') {
      setHacks(hacks.filter(h => h.id !== id));
      setHacksCount(hacksCount - 1);
      showPublishReminder("deleted");
    } else if (table === 'cheats') {
      setCheats(cheats.filter(c => c.id !== id));
      setCheatsCount(cheatsCount - 1);
      showPublishReminder("deleted");
    } else if (table === 'emulators') {
      setEmulators(emulators.filter(e => e.id !== id));
      setEmulatorsCount(emulatorsCount - 1);
      showPublishReminder("deleted");
    }
  };

  // 🔧 PARSE LIST COLUMNS — shared codec (src/lib/imageList.ts) understands real
  // JS arrays, JSON text, the legacy double-encoded values and `{url1,url2}`
  // literals, so existing records keep working with no database migration.
  const parseList = (val: unknown): string[] => {
    const parsed = parseTextList(val);
    return parsed.length > 0 ? parsed : [""];
  };

  // 🔧 SCREENSHOT SAVE PREP — stores a canonical JSON array and reports anything
  // that is not a usable image link, instead of silently saving junk that would
  // render as a broken tile on the public page.
  const prepareScreenshots = (list: string[], label: string): string => {
    const { valid, invalid } = splitImageUrlInput(list);
    if (invalid.length > 0) {
      alert(
        `${label}: skipped ${invalid.length} entr${invalid.length === 1 ? "y" : "ies"} that is not a valid image URL:\n\n` +
          invalid.slice(0, 3).join("\n")
      );
    }
    return serializeImageList(valid);
  };

  const removeAt = (list: string[], setList: (next: string[]) => void, index: number) => {
    const next = list.filter((_, i) => i !== index);
    setList(next.length > 0 ? next : [""]);
  };

  const collectDownloadLinks = (fields: DownloadLinkOption[], requireFirst = false): DownloadLinkOption[] | null => {
    const cleaned = fields.map((field, index) => ({
      name: field.name.trim() || `Download ${index + 1}`,
      url: field.url.trim(),
    }));
    if (cleaned.some(({ url }) => url && !isHttpDownloadUrl(url))) {
      alert("Download links must be valid http:// or https:// URLs.");
      return null;
    }
    
    const links = cleaned.filter(({ url }) => url);
    if (requireFirst && links.length === 0) {
      alert("Add a download link.");
      return null;
    }
    return links;
  };

  // ✏️ OPEN EDIT — parses every stored list encoding + loads the current cover
  const openEdit = (hack: PublicHack) => {
    setEditingHack(hack);
    setEditTitle(hack.title || "");
    setEditAuthor(hack.author || "");
    setEditBaseGame(hack.base_game || "");
    setEditPlatform(hack.platform || "");
    setEditStatus(hack.status || "");
    setEditRating(hack.rating || 0);
    setEditDescription(hack.description || "");
    const savedDownloads = parseDownloadLinks(hack.download_links, hack.download_link);
    setEditDownloadLinks(withBlankField([...savedDownloads, { name: "", url: "" }]));
    setEditCoverUrl(hack.cover_image || "");
    setEditCoverFile(null);
    setEditScreenshots(parseList(hack.screenshots));
    setEditFeatures(parseList(hack.features));
  };

  // 💾 SAVE EDIT
  const saveEdit = async () => {
    if (!editingHack) return;
    if (!editTitle.trim() || !editDescription.trim()) { alert("A game title and description are required."); return; }

    const links = collectDownloadLinks(editDownloadLinks);
    if (!links) return;

    const typedCover = editCoverUrl.trim();
    if (!editCoverFile && typedCover !== "" && !isRenderableImageRef(typedCover)) {
      alert("Cover image URL must start with https:// (or choose a file instead)");
      return;
    }
    const editCoverPath = editCoverFile ? coverUploadPath(editCoverFile) : null;
    if (editCoverFile && !editCoverPath) {
      alert("Choose a JPEG, PNG, WebP, or AVIF cover image no larger than 5 MB.");
      return;
    }

    const payload: Record<string, unknown> = {
      title: editTitle,
      author: editAuthor,
      base_game: editBaseGame,
      platform: editPlatform,
      status: editStatus,
      rating: editRating,
      description: editDescription,
      download_link: links[0]?.url || "",
      download_links: links,
      screenshots: prepareScreenshots(editScreenshots, "Screenshots"),
      features: editFeatures.filter((f) => f.trim() !== ""),
    };

    try {
      // A newly picked file replaces the cover; an untouched field leaves the
      // stored cover image exactly as it is.
      if (editCoverFile) {
        const { error: uploadError } = await supabase.storage
          .from("hacks")
          .upload(editCoverPath!, editCoverFile, { cacheControl: "31536000", contentType: editCoverFile.type, upsert: false });
        if (uploadError) {
          alert(`Cover upload failed ❌ (${uploadError.message})`);
          console.error(uploadError);
          return;
        }
        payload.cover_image = supabase.storage
          .from("hacks")
          .getPublicUrl(editCoverPath!).data.publicUrl;
      } else if (typedCover !== (editingHack.cover_image || "")) {
        payload.cover_image = typedCover;
      }

      let updateError: Error | null = null;
      let updatedRow: { id: AdminId } | null = null;
      try {
        const result = await supabase.from("hacks").update(payload).eq("id", editingHack.id).select("id").maybeSingle();
        updateError = result.error;
        updatedRow = result.data;
      } catch (e) {
        updateError = e as Error;
      }

      if (updateError) {
        alert(
          `Update failed ❌ (${updateError.message})` +
          (isMissingColumnError(updateError) ? MISSING_DOWNLOAD_LINKS_SQL : ""),
        );
        console.error(updateError);
        return;
      }
      if (!updatedRow) {
        alert("Nothing was updated. The record may no longer exist, or your account may not have permission to update it.");
        return;
      }

      alert("Hack updated ✅");
      setEditingHack(null);
      setEditCoverFile(null);
      // Update the hack in local state instead of full refetch
      const updatedHack = hacks.map(h => h.id === editingHack.id ? { ...h, ...payload } : h);
      setHacks(updatedHack);
      showPublishReminder("saved");
    } catch (err) {
      console.error(err);
      alert("Update failed ❌");
    }
  };

  // 🆕 SCREENSHOT HANDLERS
  const handleScreenshotChange = (index: number, value: string) => {
    const updated = [...screenshots];
    updated[index] = value;
    setScreenshots(updated);
  };

  const handleEditScreenshotChange = (index: number, value: string) => {
    const updated = [...editScreenshots];
    updated[index] = value;
    setEditScreenshots(updated);
  };

  // 🆕 FEATURES HANDLERS
  const handleFeatureChange = (index: number, value: string) => {
    const updated = [...features];
    updated[index] = value;
    setFeatures(updated);
  };

  const handleEditFeatureChange = (index: number, value: string) => {
    const updated = [...editFeatures];
    updated[index] = value;
    setEditFeatures(updated);
  };

  // 🚀 ADD GAME LISTING
  const uploadHack = async () => {
    if (savingHackRef.current) return;
    if (!title.trim() || !description.trim()) { alert("Add a game title and an original description before publishing."); return; }
    const links = collectDownloadLinks(downloadLinks, true);
    if (!links) return;
    const typedCover = coverUrl.trim();

    if (!coverFile && !typedCover) {
      alert("Add a cover image (upload a file or paste an image URL)");
      return;
    }
    if (!coverFile && !isRenderableImageRef(typedCover)) {
      alert("Cover image URL must start with https:// (or choose a file instead)");
      return;
    }
    const uploadPath = coverFile ? coverUploadPath(coverFile) : null;
    if (coverFile && !uploadPath) {
      alert("Choose a JPEG, PNG, WebP, or AVIF cover image no larger than 5 MB.");
      return;
    }
    savingHackRef.current = true;
    setSavingHack(true);
    try {
      // An uploaded file wins; otherwise the pasted URL is stored as-is.
      let resolvedCover = typedCover;
      if (coverFile) {
        let uploadError: Error | null = null;
        try {
          const result = await supabase.storage.from("hacks").upload(uploadPath!, coverFile, {
            cacheControl: "31536000", contentType: coverFile.type, upsert: false,
          });
          uploadError = result.error;
        } catch (e) {
          uploadError = e as Error;
        }
        if (uploadError) {
          const timedOut = uploadError.name === "TimeoutError" || uploadError.name === "AbortError";
          alert(timedOut
            ? "Cover upload timed out before Supabase confirmed the result. Check the Storage bucket before retrying."
            : `Cover upload failed ❌ (${uploadError.message})`);
          console.error(uploadError);
          return;
        }
        resolvedCover = supabase.storage
          .from("hacks")
          .getPublicUrl(uploadPath!).data.publicUrl;
      }

      let insertError: Error | null = null;
      let insertedHack: { id: string; created_at: string } | null = null;
      const listingPayload = {
        title,
        author,
        base_game: baseGame,
        platform,
        status,
        rating,
        description,
        cover_image: resolvedCover,
        download_link: links[0].url,
        download_links: links,
        screenshots: prepareScreenshots(screenshots, "Screenshots"),
        features: features.filter((f) => f.trim() !== ""),
      };
      try {
        insertedHack = await saveHackListing(supabase, listingPayload);
      } catch (e) {
        insertError = e as Error;
      }

      if (insertError) {
        const timedOut = insertError.name === "TimeoutError" || insertError.name === "AbortError";
        alert(timedOut
          ? "Supabase did not confirm the save before the timeout. It may still have been saved; check Existing Hacks before retrying."
          : `Could not save the game listing ❌ (${insertError.message})` +
            (isMissingColumnError(insertError) ? MISSING_DOWNLOAD_LINKS_SQL : ""));
        console.error(insertError);
        return;
      }

      if (!insertedHack) {
        alert("Supabase did not confirm the created game ID; public cache invalidation was skipped.");
        return;
      }

      const savedHack = withReviewedContent({ ...listingPayload, ...insertedHack } as PublicHack);
      alert("Hack saved.");
      setTitle(""); setAuthor(""); setBaseGame(""); setPlatform("");
      setStatus(""); setRating(0); setDescription(""); setCoverFile(null);
      setCoverUrl(""); setDownloadLinks(emptyDownloadFields()); setScreenshots([""]); setFeatures([""]);
      setHacks((current) => [savedHack, ...current]);
      setHacksCount((count) => count + 1);
      showPublishReminder("saved");
    } catch (err) {
      console.error(err);
      alert("Could not save the game listing ❌");
    } finally {
      savingHackRef.current = false;
      setSavingHack(false);
    }
  };

  // 🧩 ADD CHEAT
  const addCheat = async () => {
    let cheatError: Error | null = null;
    let insertedCheat: AdminCheat | null = null;
    try {
      const result = await supabase.from("cheats").insert({
        title: cheatTitle,
        game: cheatGame,
        code: cheatCode,
        description: cheatDesc,
      }).select("id,created_at").maybeSingle();
      cheatError = result.error;
      if (!cheatError && !result.data) cheatError = new Error("Supabase did not return a created cheat record.");
      if (!cheatError && result.data) {
        insertedCheat = {
          id: result.data.id,
          created_at: result.data.created_at,
          title: cheatTitle,
          game: cheatGame,
          code: cheatCode,
          description: cheatDesc,
        };
      }
    } catch (e) {
      cheatError = e as Error;
    }

    if (cheatError) {
      alert(`Failed ❌ (${cheatError.message})`);
      return;
    }
    alert("Cheat added ✅");
    setCheatTitle(""); setCheatGame(""); setCheatCode(""); setCheatDesc("");
    if (insertedCheat) setCheats((current) => [insertedCheat, ...current]);
    setCheatsCount((count) => count + 1);
    showPublishReminder("saved");
  };

  // 🎮 ADD EMULATOR
  const addEmu = async () => {
    // Only the columns that exist are written.
    let emuError: Error | null = null;
    let insertedEmulator: AdminEmulator | null = null;
    try {
      const result = await supabase.from("emulators").insert({
        name: emuName,
        platform: emuPlatform,
        description: emuDesc,
      }).select("id,created_at").maybeSingle();
      emuError = result.error;
      if (!emuError && !result.data) emuError = new Error("Supabase did not return a created emulator record.");
      if (!emuError && result.data) {
        insertedEmulator = {
          id: result.data.id,
          created_at: result.data.created_at,
          name: emuName,
          platform: emuPlatform,
          description: emuDesc,
        };
      }
    } catch (e) {
      emuError = e as Error;
    }

    if (emuError) {
      alert(`Failed ❌ (${emuError.message})`);
      return;
    }
    alert("Emulator added ✅");
    setEmuName(""); setEmuPlatform(""); setEmuDesc("");
    if (insertedEmulator) setEmulators((current) => [insertedEmulator, ...current]);
    setEmulatorsCount((count) => count + 1);
    showPublishReminder("saved");
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-32">
        <Loader />
        <p className="font-mono text-[11px] tracking-[0.3em] text-neutral-500 uppercase">
          Loading admin…
        </p>
      </div>
    );
  }

  if (!ownerVerified) {
    return <p role="alert" className="shell py-24">{loadError || "Admin sign-in required."}</p>;
  }

  // ---- SHARED INPUT STYLES ----
  const inputCls = "input mt-2";
  const labelCls = "type-overline mt-5 mb-1.5 block text-neutral-500";
  const btnCls = "rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-oncolor transition duration-300 hover:bg-brand-600 hover:shadow-glow-sm active:translate-y-px";

  return (
    <PageWrapper>
      <div className="mx-auto max-w-6xl px-6 py-10">
        {loadError && <div role="alert" className="mb-6 rounded-lg border border-rose-400/30 bg-rose-500/10 p-4 text-sm text-rose-200">
          <p>Admin data request failed: {loadError}</p>
        </div>}
        {publishNotice && <div role="status" className="mb-6 rounded-lg border border-brand/30 bg-brand/5 p-4 text-sm text-neutral-300">
          <p>{publishNotice}</p>
        </div>}

        {/* HEADER */}
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <span className="eyebrow">
              <span className="h-px w-8 bg-brand/70" aria-hidden="true" />
              Control center
            </span>
            <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Admin Panel
            </h1>
            <p className="mt-1 font-mono text-[11px] tracking-widest text-neutral-500 uppercase">
              {hacks.length} hacks · {cheats.length} cheats · {emulators.length} emulators
              {topListsCount !== null ? ` · ${topListsCount} top lists` : ""}
            </p>
          </div>
          <button
            onClick={async () => {
              await supabase.auth.signOut();
              window.location.href = "/";
            }}
            className="rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-neutral-300 transition hover:border-white/40 hover:bg-white/10"
          >
            Logout
          </button>
        </div>

        {/* TABS */}
        <div className="mb-8 inline-flex flex-wrap rounded-xl border border-white/10 bg-ink-900/80 p-1">
          {[
            { key: "hack", label: "HACK" },
            { key: "top-lists", label: "TOP 5/10" },
            { key: "cheat", label: "CHEAT" },
            { key: "emulator", label: "EMULATOR" },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              aria-pressed={activeTab === tab.key}
              className={`relative rounded-lg px-5 py-2 text-sm font-semibold tracking-wide transition-colors duration-300 ${
                activeTab === tab.key ? "text-white" : "text-neutral-400 hover:text-white"
              }`}
            >
              {activeTab === tab.key && (
                <motion.span
                  layoutId="admin-tab-pill"
                  aria-hidden="true"
                  className="absolute inset-0 -z-10 rounded-lg bg-brand shadow-glow-sm"
                  transition={SPRING}
                />
              )}
              {tab.label}
            </button>
          ))}
        </div>

        {/* ================= TOP 5/10 ================= */}
        {activeTab === "top-lists" && (
          <TopListsAdminTab onCountChange={setTopListsCount} />
        )}

        {/* ================= HACKS ================= */}
        {activeTab === "hack" && (
          <>
            <ContentReviewQueue entries={hacks} onEdit={openEdit} />
            {/* EDIT MODAL */}
            {editingHack && (
              <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/80 py-10 backdrop-blur-sm">
                <motion.div
                  initial={{ opacity: 0, y: 18, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                  className="mx-4 w-full max-w-2xl rounded-2xl border border-white/10 bg-ink-850 p-6 shadow-panel sm:p-8"
                >
                  <div className="mb-5 border-b border-white/10 pb-4">
                    <span className="font-mono text-[10px] tracking-[0.3em] text-brand-400 uppercase">
                      Edit record
                    </span>
                    <h2 className="mt-1.5 font-display text-xl font-bold text-white">
                      Edit: {editingHack.title}
                    </h2>
                  </div>

                  <label className={labelCls}>Title</label>
                  <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className={inputCls} />

                  <label className={labelCls}>Author</label>
                  <input value={editAuthor} onChange={(e) => setEditAuthor(e.target.value)} className={inputCls} />

                  <label className={labelCls}>Base Game</label>
                  <input value={editBaseGame} onChange={(e) => setEditBaseGame(e.target.value)} className={inputCls} />

                  <label className={labelCls}>Platform</label>
                  <input value={editPlatform} onChange={(e) => setEditPlatform(e.target.value)} className={inputCls} />

                  <label className={labelCls}>Status</label>
                  <select value={editStatus} onChange={(e) => setEditStatus(e.target.value)} className={inputCls}>
                    <option value="">Select status</option>
                    <option value="completed">Completed</option>
                    <option value="beta">Beta</option>
                    <option value="demo">Demo</option>
                  </select>

                  <label className={labelCls}>Rating (0-5)</label>
                  <input type="number" min={0} max={5} step={0.5} value={editRating}
                    onChange={(e) => setEditRating(parseFloat(e.target.value))} className={inputCls} />

                  <label className={labelCls}>Description</label>
                  <PublishingChecklist title={editTitle} description={editDescription} author={editAuthor} baseGame={editBaseGame} platform={editPlatform} features={editFeatures} />
                  <textarea value={editDescription} onChange={(e) => setEditDescription(e.target.value)}
                    rows={4} className={inputCls} />

                  <label className={labelCls}>Cover Image</label>
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <input value={editCoverUrl}
                        onChange={(e) => setEditCoverUrl(e.target.value)}
                        placeholder="Cover image URL — https://drive.google.com/file/d/…"
                        className="input" />
                      <input type="file" accept="image/jpeg,image/png,image/webp,image/avif"
                        onChange={(e) => setEditCoverFile(e.target.files?.[0] || null)}
                        className="mt-2 block w-full text-sm text-gray-300
                          file:mr-4 file:py-2 file:px-4 file:rounded file:border-0
                          file:text-sm file:font-semibold file:bg-red-500 file:text-oncolor
                          hover:file:bg-red-600 cursor-pointer" />
                      {editCoverFile ? (
                        <p className="text-green-400 text-sm mt-1">
                          New file selected: {editCoverFile.name} (replaces the cover on save)
                        </p>
                      ) : (
                        <p className="mt-1 font-mono text-[10px] text-neutral-500">
                          Leave unchanged to keep the current cover image.
                        </p>
                      )}
                    </div>
                    {editCoverUrl.trim() !== "" ? (
                      <Screenshot src={editCoverUrl} alt="Cover preview" variant="preview"
                        unavailableLabel="Cover unavailable" />
                    ) : (
                      <div className="h-20 w-32 shrink-0 rounded-lg border border-dashed border-white/10 bg-white/[0.02]"
                        aria-hidden="true" />
                    )}
                  </div>

                  <DownloadFields
                    fields={editDownloadLinks}
                    idPrefix="edit-download"
                    onChange={(index, fieldName, value) => setEditDownloadLinks((current) =>
                      current.map((field, i) => i === index ? { ...field, [fieldName]: value } : field)
                    )}
                    onAdd={() => setEditDownloadLinks((current) => [...current, { name: "", url: "" }])}
                    onRemove={(index) => setEditDownloadLinks((current) =>
                      withBlankField(current.filter((_, i) => i !== index))
                    )}
                  />

                  <label className={labelCls}>Features</label>
                  {editFeatures.map((f, i) => (
                    <input key={i} value={f}
                      onChange={(e) => handleEditFeatureChange(i, e.target.value)}
                      placeholder={`Feature ${i + 1}`} className={inputCls} />
                  ))}
                  <button onClick={() => setEditFeatures([...editFeatures, ""])}
                    className="text-blue-400 text-sm mt-1 hover:underline">
                    + Add Feature
                  </button>

                  <label className={labelCls}>Screenshots (URLs)</label>
                  <p className="mb-1 font-mono text-[10px] leading-relaxed text-neutral-500">
                    {DRIVE_PUBLIC_HINT}
                  </p>
                  {editScreenshots.map((s, i) => (
                    <div key={i} className="mt-2 flex items-start gap-3">
                      <div className="min-w-0 flex-1">
                        <input value={s}
                          onChange={(e) => handleEditScreenshotChange(i, e.target.value)}
                          placeholder={`Screenshot URL ${i + 1} — https://drive.google.com/file/d/…`}
                          className="input" />
                      </div>
                      {s.trim() !== "" ? (
                        <Screenshot src={s} alt={`Screenshot ${i + 1} preview`} variant="preview" />
                      ) : (
                        <div className="h-20 w-32 shrink-0 rounded-lg border border-dashed border-white/10 bg-white/[0.02]"
                          aria-hidden="true" />
                      )}
                      <button onClick={() => removeAt(editScreenshots, setEditScreenshots, i)}
                        className="shrink-0 rounded-lg border border-white/15 px-3 py-2 text-sm text-neutral-400 transition hover:border-rose-400/40 hover:bg-rose-500/10 hover:text-rose-300">
                        Remove
                      </button>
                    </div>
                  ))}
                  <button onClick={() => setEditScreenshots([...editScreenshots, ""])}
                    className="text-blue-400 text-sm mt-1 hover:underline">
                    + Add Screenshot
                  </button>

                  <div className="mt-6 flex gap-3">
                    <button onClick={saveEdit} className={btnCls}>Save Changes</button>
                    <button onClick={() => setEditingHack(null)}
                      className="rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-neutral-300 transition duration-300 hover:border-white/40 hover:bg-white/10">
                      Cancel
                    </button>
                  </div>
                </motion.div>
              </div>
            )}

            {/* EXISTING HACKS LIST */}
            <h2 className="mb-4 font-display text-xl font-bold text-white">Existing Hacks ({hacks.length})</h2>
            {hacks.length === 0 && (
              <p className="mb-4 text-neutral-500">No hacks yet.</p>
            )}
            {hacks.map((h) => (
              <div key={h.id} className="glass group mb-3 rounded-xl p-4 transition-[border-color,background-color] duration-300 hover:border-white/20 hover:bg-white/[0.04]">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-white">{h.title}</p>
                    <p className="mt-0.5 text-sm text-neutral-400">
                      <span className="text-neutral-500">Author:</span> {h.author}
                    </p>
                    <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-400">
                      <span>
                        <span className="text-neutral-500">Base:</span> {h.base_game}
                      </span>
                      <span>
                        <span className="text-neutral-500">Platform:</span> {h.platform}
                      </span>
                      <span>
                        <span className="text-neutral-500">Status:</span> {h.status}
                      </span>
                      <span>
                        <span className="text-neutral-500">Rating:</span> {h.rating}/5
                      </span>
                    </p>
                    {Array.isArray(h.features) && h.features.length > 0 && (
                      <p className="mt-1.5 text-sm text-neutral-400">
                        <span className="text-neutral-500">Features:</span>{" "}
                        {h.features.join(", ")}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button onClick={() => openEdit(h)}
                      className="rounded-lg border border-sky-400/30 bg-sky-400/10 px-3 py-1.5 text-sm font-medium text-sky-300 transition hover:bg-sky-400/20">
                      Edit
                    </button>
                    <button onClick={() => deleteItem("hacks", h.id)}
                      className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-sm font-medium text-rose-300 transition hover:bg-rose-500/20">
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}

            {/* ADD A GAME LISTING */}
            <h2 className="mt-12 mb-2 font-display text-xl font-bold text-white">Add a game listing</h2>
            <div className="panel p-6">

              <label className={labelCls}>Title</label>
              <input value={title} placeholder="e.g. Pokemon Radical Red"
                onChange={(e) => setTitle(e.target.value)} className={inputCls} />

              <label className={labelCls}>Author</label>
              <input value={author} placeholder="Hack creator name"
                onChange={(e) => setAuthor(e.target.value)} className={inputCls} />

              <label className={labelCls}>Base Game</label>
              <input value={baseGame} placeholder="e.g. FireRed"
                onChange={(e) => setBaseGame(e.target.value)} className={inputCls} />

              <label className={labelCls}>Platform</label>
              <input value={platform} placeholder="e.g. GBA"
                onChange={(e) => setPlatform(e.target.value)} className={inputCls} />

              <label className={labelCls}>Status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
                <option value="">Select status</option>
                <option value="completed">Completed</option>
                <option value="beta">Beta</option>
                <option value="demo">Demo</option>
              </select>

              <label className={labelCls}>Rating (0-5)</label>
              <input type="number" min={0} max={5} step={0.5} value={rating}
                onChange={(e) => setRating(parseFloat(e.target.value))} className={inputCls} />

              <label className={labelCls}>Description</label>
              <PublishingChecklist title={title} description={description} author={author} baseGame={baseGame} platform={platform} features={features} />
              <textarea value={description} placeholder="Describe the hack..."
                onChange={(e) => setDescription(e.target.value)} rows={4} className={inputCls} />

              <label className={labelCls}>Cover Image</label>
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <input value={coverUrl}
                    onChange={(e) => setCoverUrl(e.target.value)}
                    placeholder="Cover image URL (optional) — https://drive.google.com/file/d/…"
                    className="input" />
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/avif"
                    onChange={(e) => setCoverFile(e.target.files?.[0] || null)}
                    className="mt-2 block w-full text-sm text-gray-300
                      file:mr-4 file:py-2 file:px-4 file:rounded file:border-0
                      file:text-sm file:font-semibold file:bg-red-500 file:text-oncolor
                      hover:file:bg-red-600 cursor-pointer" />
                  {coverFile && (
                    <p className="text-green-400 text-sm mt-1">
                      Selected: {coverFile.name} (this file is used instead of the URL)
                    </p>
                  )}
                </div>
                {coverUrl.trim() !== "" ? (
                  <Screenshot src={coverUrl} alt="Cover preview" variant="preview"
                    unavailableLabel="Cover unavailable" />
                ) : (
                  <div className="h-20 w-32 shrink-0 rounded-lg border border-dashed border-white/10 bg-white/[0.02]"
                    aria-hidden="true" />
                )}
              </div>

              <DownloadFields
                fields={downloadLinks}
                idPrefix="new-download"
                onChange={(index, fieldName, value) => setDownloadLinks((current) =>
                  current.map((field, i) => i === index ? { ...field, [fieldName]: value } : field)
                )}
                onAdd={() => setDownloadLinks((current) => [...current, { name: "", url: "" }])}
                onRemove={(index) => setDownloadLinks((current) =>
                  withBlankField(current.filter((_, i) => i !== index))
                )}
              />

              <label className={labelCls}>Features</label>
              {features.map((f, i) => (
                <input key={i} value={f}
                  onChange={(e) => handleFeatureChange(i, e.target.value)}
                  placeholder={`Feature ${i + 1} e.g. "Physical/Special Split"`}
                  className={inputCls} />
              ))}
              <button onClick={() => setFeatures([...features, ""])}
                className="text-blue-400 text-sm mt-1 hover:underline">
                + Add Feature
              </button>

              <label className={labelCls}>Screenshots (URLs)</label>
              <p className="mb-1 font-mono text-[10px] leading-relaxed text-neutral-500">
                {DRIVE_PUBLIC_HINT}
              </p>
              {screenshots.map((s, i) => (
                <div key={i} className="mt-2 flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <input value={s}
                      onChange={(e) => handleScreenshotChange(i, e.target.value)}
                      placeholder={`Screenshot URL ${i + 1} — https://drive.google.com/file/d/…`}
                      className="input" />
                  </div>
                  {s.trim() !== "" ? (
                    <Screenshot src={s} alt={`Screenshot ${i + 1} preview`} variant="preview" />
                  ) : (
                    <div className="h-20 w-32 shrink-0 rounded-lg border border-dashed border-white/10 bg-white/[0.02]"
                      aria-hidden="true" />
                  )}
                  <button onClick={() => removeAt(screenshots, setScreenshots, i)}
                    className="shrink-0 rounded-lg border border-white/15 px-3 py-2 text-sm text-neutral-400 transition hover:border-rose-400/40 hover:bg-rose-500/10 hover:text-rose-300">
                    Remove
                  </button>
                </div>
              ))}
              <button onClick={() => setScreenshots([...screenshots, ""])}
                className="text-blue-400 text-sm mt-1 hover:underline">
                + Add Screenshot
              </button>

                <button onClick={uploadHack} disabled={savingHack} aria-busy={savingHack} className={`${btnCls} mt-6 w-full disabled:cursor-wait disabled:opacity-60`}>
                  {savingHack ? "Saving game listing…" : "Save game listing"}
              </button>
            </div>
          </>
        )}

        {/* ================= CHEATS ================= */}
        {activeTab === "cheat" && (
          <>
            <h2 className="mb-4 font-display text-xl font-bold text-white">Existing Cheats ({cheats.length})</h2>
            {cheats.length === 0 && <p className="mb-4 text-neutral-500">No cheats yet.</p>}
            {cheats.map((c) => (
              <div key={c.id} className="glass group mb-3 flex flex-wrap items-start justify-between gap-4 rounded-xl p-4 transition-[border-color,background-color] duration-300 hover:border-white/20 hover:bg-white/[0.04]">
                <div className="min-w-0">
                  <p className="font-semibold text-white">{c.title}</p>
                  <p className="mt-0.5 text-sm text-neutral-400">
                    <span className="text-neutral-500">Game:</span> {c.game}
                  </p>
                  <p className="mt-1 text-sm text-neutral-400">
                    <span className="text-neutral-500">Description:</span> {c.description}
                  </p>
                </div>
                <button onClick={() => deleteItem("cheats", c.id)}
                  className="shrink-0 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-sm font-medium text-rose-300 transition hover:bg-rose-500/20">
                  Delete
                </button>
              </div>
            ))}

            <h2 className="mt-10 mb-2 font-display text-xl font-bold text-white">Add Cheat</h2>
            <div className="panel p-6">
              <label className={labelCls}>Title</label>
              <input value={cheatTitle} placeholder="Cheat name"
                onChange={(e) => setCheatTitle(e.target.value)} className={inputCls} />

              <label className={labelCls}>Game</label>
              <input value={cheatGame} placeholder="e.g. FireRed"
                onChange={(e) => setCheatGame(e.target.value)} className={inputCls} />

              <label className={labelCls}>Cheat Code</label>
              <textarea value={cheatCode} placeholder="Enter cheat code..."
                onChange={(e) => setCheatCode(e.target.value)} rows={3} className={inputCls} />

              <label className={labelCls}>Description</label>
              <textarea value={cheatDesc} placeholder="What does this cheat do?"
                onChange={(e) => setCheatDesc(e.target.value)} rows={2} className={inputCls} />

              <button onClick={addCheat} className={`${btnCls} mt-6 w-full`}>
                Add Cheat
              </button>
            </div>
          </>
        )}

        {/* ================= EMULATORS ================= */}
        {activeTab === "emulator" && (
          <>
            <h2 className="mb-4 font-display text-xl font-bold text-white">Existing Emulators ({emulators.length})</h2>
            {/* Explicit zero-row state: the table ships empty, so say so plainly
                rather than rendering an unexplained blank list. */}
            {emulators.length === 0 && (
              <div className="panel mb-6 flex flex-col items-center gap-3 px-6 py-12 text-center">
                <span className="text-3xl" aria-hidden="true">
                  🚧
                </span>
                <p className="text-neutral-400">
                  No emulators yet — add the first one below and it will appear on the
                  <span className="font-medium text-neutral-200"> Emulators</span> page straight away.
                </p>
              </div>
            )}
            {emulators.map((e) => (
              <div key={e.id} className="glass group mb-3 flex flex-wrap items-start justify-between gap-4 rounded-xl p-4 transition-[border-color,background-color] duration-300 hover:border-white/20 hover:bg-white/[0.04]">
                <div className="min-w-0">
                  <p className="font-semibold text-white">{e.name}</p>
                  <p className="mt-0.5 text-sm text-neutral-400">
                    <span className="text-neutral-500">Platform:</span> {e.platform}
                  </p>
                  <p className="mt-1 text-sm text-neutral-400">
                    <span className="text-neutral-500">Description:</span> {e.description}
                  </p>
                </div>
                <button onClick={() => deleteItem("emulators", e.id)}
                  className="shrink-0 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-sm font-medium text-rose-300 transition hover:bg-rose-500/20">
                  Delete
                </button>
              </div>
            ))}

            <h2 className="mt-10 mb-2 font-display text-xl font-bold text-white">Add Emulator</h2>
            <div className="panel p-6">
              <label className={labelCls}>Name</label>
              <input value={emuName} placeholder="e.g. mGBA"
                onChange={(e) => setEmuName(e.target.value)} className={inputCls} />

              <label className={labelCls}>Platform</label>
              <input value={emuPlatform} placeholder="e.g. GBA"
                onChange={(e) => setEmuPlatform(e.target.value)} className={inputCls} />

              <label className={labelCls}>Description</label>
              <textarea value={emuDesc} placeholder="Describe the emulator..."
                onChange={(e) => setEmuDesc(e.target.value)} rows={3} className={inputCls} />

              <button onClick={addEmu} className={`${btnCls} mt-6 w-full`}>
                Add Emulator
              </button>
            </div>
          </>
        )}

      </div>
    </PageWrapper>
  );
}
