import { c as __toESM, n as require_react, t as require_jsx_runtime } from "./jsx-runtime-r3GV460C.js";
import { g as motion, i as supabase, r as useSeo, s as SPRING } from "./seo-CAvn4BXd.js";
import { a as isHttpDownloadUrl, c as Loader, d as isRenderableImageRef, f as PageWrapper, i as splitImageUrlInput, l as withReviewedContent, n as parseTextList, o as parseDownloadLinks, r as serializeImageList, s as Screenshot, t as notifyCatalogueChanged } from "../entry-server.js";
//#region src/components/PublishingChecklist.tsx
var import_jsx_runtime = require_jsx_runtime();
function PublishingChecklist({ title, description, author, baseGame, platform, features }) {
	const words = description.trim().split(/\s+/).filter(Boolean).length;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("aside", {
		className: "rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-neutral-400",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
				className: "font-semibold text-white",
				children: "Before publishing"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-2",
				children: "Use a clear game title and an original description: explain the setting, the changes from the base game, release progress and any known limitations. Credit the creator and check the download source. State whether the release is a patch for a base game the player owns or a standalone fan game. PokéSmith does not host or distribute complete game images that contain copyrighted game data."
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "mt-2",
				children: [
					"Description: ",
					words,
					" words. There is no Google word-count requirement; useful, accurate detail matters more than length."
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("ul", {
				className: "mt-2 list-disc space-y-1 pl-5",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: title.trim() ? "Game title entered" : "Add the game title" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: author.trim() && baseGame.trim() && platform.trim() ? "Creator, base game and platform entered" : "Add the creator, base game and platform" }),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("li", { children: features.some((f) => f.trim()) ? "Feature list entered — verify it against the release" : "Add specific, verified features" })
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-3",
				children: "After publishing, the live sitemap and page HTML update automatically within the cache window (up to five minutes). Google chooses when to crawl and index the page. Keep the title stable after publication to preserve its URL."
			})
		]
	});
}
//#endregion
//#region src/components/ContentReviewQueue.tsx
var import_react = /* @__PURE__ */ __toESM(require_react(), 1);
/** Editorial triage only: this is not a Google quality score or approval test. */
function ContentReviewQueue({ entries, onEdit }) {
	const [expanded, setExpanded] = (0, import_react.useState)(false);
	const descriptions = /* @__PURE__ */ new Map();
	const normalize = (text) => text.trim().toLowerCase().replace(/\s+/g, " ");
	for (const entry of entries) {
		const text = normalize(entry.description || "");
		if (text) descriptions.set(text, (descriptions.get(text) || 0) + 1);
	}
	const queue = entries.map((entry) => {
		const text = normalize(entry.description || "");
		const words = text.split(/\s+/).filter(Boolean).length;
		return {
			entry,
			reasons: [
				!text ? "Missing description" : words < 100 ? `Brief description (${words} words)` : "",
				(descriptions.get(text) || 0) > 1 ? "Description reused on another listing" : "",
				!entry.author?.trim() ? "Missing creator credit" : "",
				!entry.platform?.trim() ? "Missing platform" : "",
				!entry.status?.trim() ? "Missing release status" : ""
			].filter(Boolean),
			words
		};
	}).filter((row) => row.reasons.length).sort((a, b) => b.reasons.length - a.reasons.length || a.words - b.words);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "mb-8 rounded-xl border border-white/10 bg-white/[0.03] p-5 sm:p-6",
		"aria-labelledby": "content-review-heading",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-wrap items-center justify-between gap-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "type-overline text-brand-400",
					children: "Editorial workbench"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h2", {
					id: "content-review-heading",
					className: "mt-2 font-display text-xl font-semibold text-white",
					children: [queue.length, " listings to review"]
				})] }), !!queue.length && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					className: "btn-ghost",
					onClick: () => setExpanded(!expanded),
					"aria-expanded": expanded,
					"aria-controls": "content-review-list",
					children: expanded ? "Show fewer" : "Show all listings"
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-3 max-w-3xl text-sm leading-relaxed text-neutral-400",
				children: "Start with missing or repeated information. For short descriptions, check whether the reader can understand the setting, what changes, release progress and known limitations. Add source-checked detail in your own words; do not pad the page to reach a word count."
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-2 text-xs leading-relaxed text-neutral-500",
				children: "The 100-word flag is a local review aid, not an AdSense requirement. Passing these checks does not verify originality, file permissions, or approval."
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ul", {
				id: "content-review-list",
				className: "mt-5 divide-y divide-white/10",
				children: (expanded ? queue : queue.slice(0, 5)).map(({ entry, reasons }) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
					className: "flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "min-w-0",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "font-semibold text-neutral-200",
							children: entry.title || "Untitled listing"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-1 text-sm text-neutral-400",
							children: reasons.join(" · ")
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						onClick: () => onEdit(entry),
						className: "btn-ghost shrink-0 self-start",
						"aria-label": `Edit ${entry.title || "untitled listing"}`,
						children: "Improve listing"
					})]
				}, entry.id))
			}),
			!queue.length && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-3 text-sm text-neutral-400",
				children: "No automated flags. Continue checking the accuracy, originality and sources of each release."
			})
		]
	});
}
//#endregion
//#region src/pages/Admin.tsx
var emptyDownloadFields = () => [{
	name: "Download 1",
	url: ""
}];
/** Always keep at least one (possibly blank) field so the form never renders
* an empty list the user cannot fill in. */
var withBlankField = (fields) => fields.length > 0 ? fields : emptyDownloadFields();
/** PostgREST/Postgres errors carry a string `code`; plain Errors do not. */
var errorCode = (error) => error && typeof error === "object" && "code" in error ? String(error.code ?? "") : void 0;
/** True when a Supabase error means the required column does not exist yet. */
var isMissingColumnError = (error) => {
	const code = errorCode(error);
	return code === "42703" || code === "PGRST204";
};
/** Self-diagnosing SQL hint shown when the download_links migration hasn't run. */
var MISSING_DOWNLOAD_LINKS_SQL = "\n\nThe download_links column is missing. Run this in Supabase → SQL Editor:\nALTER TABLE public.hacks ADD COLUMN IF NOT EXISTS download_links jsonb NOT NULL DEFAULT '[]'::jsonb;";
function DownloadFields({ fields, idPrefix, onChange, onAdd, onRemove }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "mt-5 space-y-3",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "type-overline text-neutral-500",
				children: "External release sources"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "text-xs leading-relaxed text-neutral-500",
				children: "Public button labels show each destination host so visitors can see where a link opens."
			}),
			fields.map((field, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "grid gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-4",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
					htmlFor: `${idPrefix}-${index}-url`,
					className: "block text-sm text-neutral-300",
					children: [
						"External source ",
						index + 1,
						" URL ",
						index === 0 ? "(required)" : "(optional)",
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							id: `${idPrefix}-${index}-url`,
							type: "url",
							inputMode: "url",
							value: field.url,
							onChange: (event) => onChange(index, event.target.value),
							placeholder: "https://...",
							className: "input mt-2"
						})
					]
				}), fields.length > 1 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					type: "button",
					onClick: () => onRemove(index),
					"aria-label": `Remove download button ${index + 1}`,
					className: "text-sm text-red-400 underline hover:text-red-300 mt-2 justify-self-end sm:col-span-2",
					children: ["Remove Download ", index + 1]
				})]
			}, index)),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
				type: "button",
				onClick: onAdd,
				className: "text-sm text-brand-400 underline hover:text-brand-300 mt-2",
				children: "+ Add Download Button"
			})
		]
	});
}
function Admin() {
	useSeo({
		title: "Admin",
		robots: "noindex, nofollow"
	});
	const [loading, setLoading] = (0, import_react.useState)(true);
	const [activeTab, setActiveTab] = (0, import_react.useState)("hack");
	const [publishNotice, setPublishNotice] = (0, import_react.useState)("");
	const [loadError, setLoadError] = (0, import_react.useState)("");
	const showPublishReminder = (action, resource = "other") => {
		const verb = action === "deleted" ? "Deleted" : "Saved";
		setPublishNotice(resource === "hacks" ? `${verb} in Supabase. The public hacks catalogue refreshes automatically; reload any catalogue page that was already open.` : `${verb} in Supabase. Run npm run deploy:cloudflare locally to publish the updated catalogue.`);
	};
	const [hacks, setHacks] = (0, import_react.useState)([]);
	const [cheats, setCheats] = (0, import_react.useState)([]);
	const [emulators, setEmulators] = (0, import_react.useState)([]);
	const [hacksCount, setHacksCount] = (0, import_react.useState)(0);
	const [cheatsCount, setCheatsCount] = (0, import_react.useState)(0);
	const [emulatorsCount, setEmulatorsCount] = (0, import_react.useState)(0);
	const [title, setTitle] = (0, import_react.useState)("");
	const [author, setAuthor] = (0, import_react.useState)("");
	const [baseGame, setBaseGame] = (0, import_react.useState)("");
	const [platform, setPlatform] = (0, import_react.useState)("");
	const [status, setStatus] = (0, import_react.useState)("");
	const [rating, setRating] = (0, import_react.useState)(0);
	const [description, setDescription] = (0, import_react.useState)("");
	const [coverFile, setCoverFile] = (0, import_react.useState)(null);
	const [coverUrl, setCoverUrl] = (0, import_react.useState)("");
	const [downloadLinks, setDownloadLinks] = (0, import_react.useState)(emptyDownloadFields);
	const [screenshots, setScreenshots] = (0, import_react.useState)([""]);
	const [features, setFeatures] = (0, import_react.useState)([""]);
	const [editingHack, setEditingHack] = (0, import_react.useState)(null);
	const [editTitle, setEditTitle] = (0, import_react.useState)("");
	const [editAuthor, setEditAuthor] = (0, import_react.useState)("");
	const [editBaseGame, setEditBaseGame] = (0, import_react.useState)("");
	const [editPlatform, setEditPlatform] = (0, import_react.useState)("");
	const [editStatus, setEditStatus] = (0, import_react.useState)("");
	const [editRating, setEditRating] = (0, import_react.useState)(0);
	const [editDescription, setEditDescription] = (0, import_react.useState)("");
	const [editDownloadLinks, setEditDownloadLinks] = (0, import_react.useState)(emptyDownloadFields);
	const [editCoverUrl, setEditCoverUrl] = (0, import_react.useState)("");
	const [editCoverFile, setEditCoverFile] = (0, import_react.useState)(null);
	const [editScreenshots, setEditScreenshots] = (0, import_react.useState)([""]);
	const [editFeatures, setEditFeatures] = (0, import_react.useState)([""]);
	const [cheatTitle, setCheatTitle] = (0, import_react.useState)("");
	const [cheatGame, setCheatGame] = (0, import_react.useState)("");
	const [cheatCode, setCheatCode] = (0, import_react.useState)("");
	const [cheatDesc, setCheatDesc] = (0, import_react.useState)("");
	const [emuName, setEmuName] = (0, import_react.useState)("");
	const [emuPlatform, setEmuPlatform] = (0, import_react.useState)("");
	const [emuDesc, setEmuDesc] = (0, import_react.useState)("");
	const HACK_COLUMNS = "id, created_at, title, author, description, base_game, platform, status, rating, cover_image, download_link, download_links, screenshots, features";
	const CHEAT_COLUMNS = "id, created_at, title, game, code, description";
	const EMULATOR_COLUMNS = "id, created_at, name, platform, description";
	async function fetchAll() {
		const [hacksResult, cheatsResult, emulatorsResult] = await Promise.all([
			supabase.from("hacks").select(HACK_COLUMNS).order("created_at", { ascending: false }),
			supabase.from("cheats").select(CHEAT_COLUMNS),
			supabase.from("emulators").select(EMULATOR_COLUMNS)
		]);
		const failures = [
			["hacks", hacksResult.error],
			["cheats", cheatsResult.error],
			["emulators", emulatorsResult.error]
		].flatMap(([table, error]) => error ? [`${table} (${error.message})`] : []);
		if (isMissingColumnError(hacksResult.error)) {
			setLoadError("The hacks table is missing the download_links column. Run this in Supabase → SQL Editor:\nALTER TABLE public.hacks ADD COLUMN IF NOT EXISTS download_links jsonb NOT NULL DEFAULT '[]'::jsonb;");
			return false;
		}
		if (failures.length > 0) {
			setLoadError(`Could not load admin records: ${failures.join("; ")}`);
			return false;
		}
		const hacksData = hacksResult.data ?? [];
		const cheatsData = cheatsResult.data ?? [];
		const emuData = emulatorsResult.data ?? [];
		setHacks(hacksData.map((row) => withReviewedContent(row)));
		setCheats(cheatsData);
		setEmulators(emuData);
		setHacksCount(hacksData.length);
		setCheatsCount(cheatsData.length);
		setEmulatorsCount(emuData.length);
		setLoadError("");
		return true;
	}
	(0, import_react.useEffect)(() => {
		const init = async () => {
			try {
				const { data, error } = await supabase.auth.getUser();
				if (error) throw error;
				if (!data.user) {
					window.location.href = "/login";
					return;
				}
				await fetchAll();
			} catch (error) {
				setLoadError(error instanceof Error ? error.message : "The admin data could not be loaded.");
			} finally {
				setLoading(false);
			}
		};
		init();
	}, []);
	const deleteItem = async (table, id) => {
		if (!confirm("Delete this item?")) return;
		const { data, error } = await supabase.from(table).delete().eq("id", id).select("id").maybeSingle();
		if (error) {
			alert(error.message);
			return;
		}
		if (!data) {
			alert("Nothing was deleted. The record may no longer exist, or your account may not have permission to delete it.");
			return;
		}
		if (table === "hacks") {
			setHacks(hacks.filter((h) => h.id !== id));
			setHacksCount(hacksCount - 1);
			notifyCatalogueChanged();
		} else if (table === "cheats") {
			setCheats(cheats.filter((c) => c.id !== id));
			setCheatsCount(cheatsCount - 1);
		} else if (table === "emulators") {
			setEmulators(emulators.filter((e) => e.id !== id));
			setEmulatorsCount(emulatorsCount - 1);
		}
		showPublishReminder("deleted", table === "hacks" ? "hacks" : "other");
	};
	const parseList = (val) => {
		const parsed = parseTextList(val);
		return parsed.length > 0 ? parsed : [""];
	};
	const prepareScreenshots = (list, label) => {
		const { valid, invalid } = splitImageUrlInput(list);
		if (invalid.length > 0) alert(`${label}: skipped ${invalid.length} entr${invalid.length === 1 ? "y" : "ies"} that is not a valid image URL:\n\n` + invalid.slice(0, 3).join("\n"));
		return serializeImageList(valid);
	};
	const removeAt = (list, setList, index) => {
		const next = list.filter((_, i) => i !== index);
		setList(next.length > 0 ? next : [""]);
	};
	const collectDownloadLinks = (fields, requireFirst = false) => {
		const cleaned = fields.map((field, index) => ({
			name: field.name.trim() || `Download ${index + 1}`,
			url: field.url.trim()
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
	const openEdit = (hack) => {
		setEditingHack(hack);
		setEditTitle(hack.title || "");
		setEditAuthor(hack.author || "");
		setEditBaseGame(hack.base_game || "");
		setEditPlatform(hack.platform || "");
		setEditStatus(hack.status || "");
		setEditRating(hack.rating || 0);
		setEditDescription(hack.description || "");
		setEditDownloadLinks(withBlankField([...parseDownloadLinks(hack.download_links, hack.download_link), {
			name: "",
			url: ""
		}]));
		setEditCoverUrl(hack.cover_image || "");
		setEditCoverFile(null);
		setEditScreenshots(parseList(hack.screenshots));
		setEditFeatures(parseList(hack.features));
	};
	const saveEdit = async () => {
		if (!editingHack) return;
		if (!editTitle.trim() || !editDescription.trim()) {
			alert("A game title and description are required.");
			return;
		}
		const links = collectDownloadLinks(editDownloadLinks);
		if (!links) return;
		const typedCover = editCoverUrl.trim();
		if (!editCoverFile && typedCover !== "" && !isRenderableImageRef(typedCover)) {
			alert("Cover image URL must start with https:// (or choose a file instead)");
			return;
		}
		const payload = {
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
			features: editFeatures.filter((f) => f.trim() !== "")
		};
		try {
			if (editCoverFile) {
				const coverPath = `covers/${Date.now()}-${editCoverFile.name}`;
				const { error: uploadError } = await supabase.storage.from("hacks").upload(coverPath, editCoverFile, { cacheControl: "31536000" });
				if (uploadError) {
					alert(`Cover upload failed ❌ (${uploadError.message})`);
					console.error(uploadError);
					return;
				}
				payload.cover_image = supabase.storage.from("hacks").getPublicUrl(coverPath).data.publicUrl;
			} else if (typedCover !== (editingHack.cover_image || "")) payload.cover_image = typedCover;
			let updateError = null;
			let updatedRow = null;
			try {
				const result = await supabase.from("hacks").update(payload).eq("id", editingHack.id).select("id").maybeSingle();
				updateError = result.error;
				updatedRow = result.data;
			} catch (e) {
				updateError = e;
			}
			if (updateError) {
				alert(`Update failed ❌ (${updateError.message})` + (isMissingColumnError(updateError) ? MISSING_DOWNLOAD_LINKS_SQL : ""));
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
			setHacks(hacks.map((h) => h.id === editingHack.id ? {
				...h,
				...payload
			} : h));
			notifyCatalogueChanged();
			showPublishReminder("saved", "hacks");
		} catch (err) {
			console.error(err);
			alert("Update failed ❌");
		}
	};
	const handleScreenshotChange = (index, value) => {
		const updated = [...screenshots];
		updated[index] = value;
		setScreenshots(updated);
	};
	const handleEditScreenshotChange = (index, value) => {
		const updated = [...editScreenshots];
		updated[index] = value;
		setEditScreenshots(updated);
	};
	const handleFeatureChange = (index, value) => {
		const updated = [...features];
		updated[index] = value;
		setFeatures(updated);
	};
	const handleEditFeatureChange = (index, value) => {
		const updated = [...editFeatures];
		updated[index] = value;
		setEditFeatures(updated);
	};
	const uploadHack = async () => {
		if (!title.trim() || !description.trim()) {
			alert("Add a game title and an original description before publishing.");
			return;
		}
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
		try {
			let resolvedCover = typedCover;
			if (coverFile) {
				const coverPath = `covers/${Date.now()}-${coverFile.name}`;
				let uploadError = null;
				try {
					uploadError = (await supabase.storage.from("hacks").upload(coverPath, coverFile, { cacheControl: "31536000" })).error;
				} catch (e) {
					uploadError = e;
				}
				if (uploadError) {
					alert(`Cover upload failed ❌ (${uploadError.message})`);
					console.error(uploadError);
					return;
				}
				resolvedCover = supabase.storage.from("hacks").getPublicUrl(coverPath).data.publicUrl;
			}
			let insertError = null;
			try {
				const result = await supabase.from("hacks").insert({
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
					features: features.filter((f) => f.trim() !== "")
				}).select("id").maybeSingle();
				insertError = result.error;
				if (!insertError && !result.data) insertError = /* @__PURE__ */ new Error("Supabase did not return a created hack record.");
			} catch (e) {
				insertError = e;
			}
			if (insertError) {
				alert(`Could not save the game listing ❌ (${insertError.message})` + (isMissingColumnError(insertError) ? MISSING_DOWNLOAD_LINKS_SQL : ""));
				console.error(insertError);
				return;
			}
			alert("Hack saved. The public catalogue is refreshing automatically.");
			setTitle("");
			setAuthor("");
			setBaseGame("");
			setPlatform("");
			setStatus("");
			setRating(0);
			setDescription("");
			setCoverFile(null);
			setCoverUrl("");
			setDownloadLinks(emptyDownloadFields());
			setScreenshots([""]);
			setFeatures([""]);
			setHacksCount((count) => count + 1);
			fetchAll();
			notifyCatalogueChanged();
			showPublishReminder("saved", "hacks");
		} catch (err) {
			console.error(err);
			alert("Could not save the game listing ❌");
		}
	};
	const addCheat = async () => {
		let cheatError = null;
		try {
			const result = await supabase.from("cheats").insert({
				title: cheatTitle,
				game: cheatGame,
				code: cheatCode,
				description: cheatDesc
			}).select("id").maybeSingle();
			cheatError = result.error;
			if (!cheatError && !result.data) cheatError = /* @__PURE__ */ new Error("Supabase did not return a created cheat record.");
		} catch (e) {
			cheatError = e;
		}
		if (cheatError) {
			alert(`Failed ❌ (${cheatError.message})`);
			return;
		}
		alert("Cheat added ✅");
		setCheatTitle("");
		setCheatGame("");
		setCheatCode("");
		setCheatDesc("");
		setCheatsCount((count) => count + 1);
		fetchAll();
		showPublishReminder("saved");
	};
	const addEmu = async () => {
		let emuError = null;
		try {
			const result = await supabase.from("emulators").insert({
				name: emuName,
				platform: emuPlatform,
				description: emuDesc
			}).select("id").maybeSingle();
			emuError = result.error;
			if (!emuError && !result.data) emuError = /* @__PURE__ */ new Error("Supabase did not return a created emulator record.");
		} catch (e) {
			emuError = e;
		}
		if (emuError) {
			alert(`Failed ❌ (${emuError.message})`);
			return;
		}
		alert("Emulator added ✅");
		setEmuName("");
		setEmuPlatform("");
		setEmuDesc("");
		setEmulatorsCount((count) => count + 1);
		fetchAll();
		showPublishReminder("saved");
	};
	if (loading) return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "flex flex-col items-center justify-center gap-3 py-32",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Loader, {}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
			className: "font-mono text-[11px] tracking-[0.3em] text-neutral-500 uppercase",
			children: "Loading admin…"
		})]
	});
	const inputCls = "input mt-2";
	const labelCls = "type-overline mt-5 mb-1.5 block text-neutral-500";
	const btnCls = "rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-oncolor transition duration-300 hover:bg-brand-600 hover:shadow-glow-sm active:translate-y-px";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PageWrapper, { children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "mx-auto max-w-6xl px-6 py-10",
		children: [
			loadError && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				role: "alert",
				className: "mb-6 rounded-lg border border-rose-400/30 bg-rose-500/10 p-4 text-sm text-rose-200",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", { children: ["Admin data request failed: ", loadError] })
			}),
			publishNotice && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				role: "status",
				className: "mb-6 rounded-lg border border-brand/30 bg-brand/5 p-4 text-sm text-neutral-300",
				children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: publishNotice })
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
						className: "eyebrow",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "h-px w-8 bg-brand/70",
							"aria-hidden": "true"
						}), "Control center"]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
						className: "mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl",
						children: "Admin Panel"
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "mt-1 font-mono text-[11px] tracking-widest text-neutral-500 uppercase",
						children: [
							hacks.length,
							" hacks · ",
							cheats.length,
							" cheats · ",
							emulators.length,
							" emulators"
						]
					})
				] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
					onClick: async () => {
						await supabase.auth.signOut();
						window.location.href = "/";
					},
					className: "rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-neutral-300 transition hover:border-white/40 hover:bg-white/10",
					children: "Logout"
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "mb-8 inline-flex rounded-xl border border-white/10 bg-ink-900/80 p-1",
				children: [
					"hack",
					"cheat",
					"emulator"
				].map((tab) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
					onClick: () => setActiveTab(tab),
					"aria-pressed": activeTab === tab,
					className: `relative rounded-lg px-5 py-2 text-sm font-semibold tracking-wide transition-colors duration-300 ${activeTab === tab ? "text-white" : "text-neutral-400 hover:text-white"}`,
					children: [activeTab === tab && /* @__PURE__ */ (0, import_jsx_runtime.jsx)(motion.span, {
						layoutId: "admin-tab-pill",
						"aria-hidden": "true",
						className: "absolute inset-0 -z-10 rounded-lg bg-brand shadow-glow-sm",
						transition: SPRING
					}), tab.toUpperCase()]
				}, tab))
			}),
			activeTab === "hack" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ContentReviewQueue, {
					entries: hacks,
					onEdit: openEdit
				}),
				editingHack && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/80 py-10 backdrop-blur-sm",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(motion.div, {
						initial: {
							opacity: 0,
							y: 18,
							scale: .99
						},
						animate: {
							opacity: 1,
							y: 0,
							scale: 1
						},
						transition: {
							duration: .35,
							ease: [
								.22,
								1,
								.36,
								1
							]
						},
						className: "mx-4 w-full max-w-2xl rounded-2xl border border-white/10 bg-ink-850 p-6 shadow-panel sm:p-8",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mb-5 border-b border-white/10 pb-4",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "font-mono text-[10px] tracking-[0.3em] text-brand-400 uppercase",
									children: "Edit record"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h2", {
									className: "mt-1.5 font-display text-xl font-bold text-white",
									children: ["Edit: ", editingHack.title]
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: labelCls,
								children: "Title"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: editTitle,
								onChange: (e) => setEditTitle(e.target.value),
								className: inputCls
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: labelCls,
								children: "Author"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: editAuthor,
								onChange: (e) => setEditAuthor(e.target.value),
								className: inputCls
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: labelCls,
								children: "Base Game"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: editBaseGame,
								onChange: (e) => setEditBaseGame(e.target.value),
								className: inputCls
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: labelCls,
								children: "Platform"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: editPlatform,
								onChange: (e) => setEditPlatform(e.target.value),
								className: inputCls
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: labelCls,
								children: "Status"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
								value: editStatus,
								onChange: (e) => setEditStatus(e.target.value),
								className: inputCls,
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "",
										children: "Select status"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "completed",
										children: "Completed"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "beta",
										children: "Beta"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
										value: "demo",
										children: "Demo"
									})
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: labelCls,
								children: "Rating (0-5)"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								type: "number",
								min: 0,
								max: 5,
								step: .5,
								value: editRating,
								onChange: (e) => setEditRating(parseFloat(e.target.value)),
								className: inputCls
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: labelCls,
								children: "Description"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(PublishingChecklist, {
								title: editTitle,
								description: editDescription,
								author: editAuthor,
								baseGame: editBaseGame,
								platform: editPlatform,
								features: editFeatures
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
								value: editDescription,
								onChange: (e) => setEditDescription(e.target.value),
								rows: 4,
								className: inputCls
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: labelCls,
								children: "Cover Image"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "flex items-start gap-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "min-w-0 flex-1",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											value: editCoverUrl,
											onChange: (e) => setEditCoverUrl(e.target.value),
											placeholder: "Cover image URL — https://drive.google.com/file/d/…",
											className: "input"
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											type: "file",
											accept: "image/*",
											onChange: (e) => setEditCoverFile(e.target.files?.[0] || null),
											className: "mt-2 block w-full text-sm text-gray-300\r\n                          file:mr-4 file:py-2 file:px-4 file:rounded file:border-0\r\n                          file:text-sm file:font-semibold file:bg-red-500 file:text-oncolor\r\n                          hover:file:bg-red-600 cursor-pointer"
										}),
										editCoverFile ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
											className: "text-green-400 text-sm mt-1",
											children: [
												"New file selected: ",
												editCoverFile.name,
												" (replaces the cover on save)"
											]
										}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
											className: "mt-1 font-mono text-[10px] text-neutral-500",
											children: "Leave unchanged to keep the current cover image."
										})
									]
								}), editCoverUrl.trim() !== "" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Screenshot, {
									src: editCoverUrl,
									alt: "Cover preview",
									variant: "preview",
									unavailableLabel: "Cover unavailable"
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "h-20 w-32 shrink-0 rounded-lg border border-dashed border-white/10 bg-white/[0.02]",
									"aria-hidden": "true"
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(DownloadFields, {
								fields: editDownloadLinks,
								idPrefix: "edit-download",
								onChange: (index, value) => setEditDownloadLinks((current) => current.map((field, i) => i === index ? {
									...field,
									url: value
								} : field)),
								onAdd: () => setEditDownloadLinks((current) => [...current, {
									name: "",
									url: ""
								}]),
								onRemove: (index) => setEditDownloadLinks((current) => withBlankField(current.filter((_, i) => i !== index)))
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: labelCls,
								children: "Features"
							}),
							editFeatures.map((f, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
								value: f,
								onChange: (e) => handleEditFeatureChange(i, e.target.value),
								placeholder: `Feature ${i + 1}`,
								className: inputCls
							}, i)),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								onClick: () => setEditFeatures([...editFeatures, ""]),
								className: "text-blue-400 text-sm mt-1 hover:underline",
								children: "+ Add Feature"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
								className: labelCls,
								children: "Screenshots (URLs)"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mb-1 font-mono text-[10px] leading-relaxed text-neutral-500",
								children: "Google Drive images only render when the file is shared publicly: open the file, click Share, and set General access to “Anyone with the link”."
							}),
							editScreenshots.map((s, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-2 flex items-start gap-3",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "min-w-0 flex-1",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											value: s,
											onChange: (e) => handleEditScreenshotChange(i, e.target.value),
											placeholder: `Screenshot URL ${i + 1} — https://drive.google.com/file/d/…`,
											className: "input"
										})
									}),
									s.trim() !== "" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Screenshot, {
										src: s,
										alt: `Screenshot ${i + 1} preview`,
										variant: "preview"
									}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
										className: "h-20 w-32 shrink-0 rounded-lg border border-dashed border-white/10 bg-white/[0.02]",
										"aria-hidden": "true"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										onClick: () => removeAt(editScreenshots, setEditScreenshots, i),
										className: "shrink-0 rounded-lg border border-white/15 px-3 py-2 text-sm text-neutral-400 transition hover:border-rose-400/40 hover:bg-rose-500/10 hover:text-rose-300",
										children: "Remove"
									})
								]
							}, i)),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								onClick: () => setEditScreenshots([...editScreenshots, ""]),
								className: "text-blue-400 text-sm mt-1 hover:underline",
								children: "+ Add Screenshot"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "mt-6 flex gap-3",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									onClick: saveEdit,
									className: btnCls,
									children: "Save Changes"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									onClick: () => setEditingHack(null),
									className: "rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-neutral-300 transition duration-300 hover:border-white/40 hover:bg-white/10",
									children: "Cancel"
								})]
							})
						]
					})
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h2", {
					className: "mb-4 font-display text-xl font-bold text-white",
					children: [
						"Existing Hacks (",
						hacks.length,
						")"
					]
				}),
				hacks.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mb-4 text-neutral-500",
					children: "No hacks yet."
				}),
				hacks.map((h) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
					className: "glass group mb-3 rounded-xl p-4 transition-[border-color,background-color] duration-300 hover:border-white/20 hover:bg-white/[0.04]",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-start justify-between gap-4",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "min-w-0 flex-1",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "font-semibold text-white",
									children: h.title
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "mt-0.5 text-sm text-neutral-400",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-neutral-500",
											children: "Author:"
										}),
										" ",
										h.author
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-400",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-neutral-500",
												children: "Base:"
											}),
											" ",
											h.base_game
										] }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-neutral-500",
												children: "Platform:"
											}),
											" ",
											h.platform
										] }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-neutral-500",
												children: "Status:"
											}),
											" ",
											h.status
										] }),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
											/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
												className: "text-neutral-500",
												children: "Rating:"
											}),
											" ",
											h.rating,
											"/5"
										] })
									]
								}),
								Array.isArray(h.features) && h.features.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "mt-1.5 text-sm text-neutral-400",
									children: [
										/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
											className: "text-neutral-500",
											children: "Features:"
										}),
										" ",
										h.features.join(", ")
									]
								})
							]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex shrink-0 gap-2",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								onClick: () => openEdit(h),
								className: "rounded-lg border border-sky-400/30 bg-sky-400/10 px-3 py-1.5 text-sm font-medium text-sky-300 transition hover:bg-sky-400/20",
								children: "Edit"
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								onClick: () => deleteItem("hacks", h.id),
								className: "rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-sm font-medium text-rose-300 transition hover:bg-rose-500/20",
								children: "Delete"
							})]
						})]
					})
				}, h.id)),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					className: "mt-12 mb-2 font-display text-xl font-bold text-white",
					children: "Add a game listing"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "panel p-6",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: labelCls,
							children: "Title"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: title,
							placeholder: "e.g. Pokemon Radical Red",
							onChange: (e) => setTitle(e.target.value),
							className: inputCls
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: labelCls,
							children: "Author"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: author,
							placeholder: "Hack creator name",
							onChange: (e) => setAuthor(e.target.value),
							className: inputCls
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: labelCls,
							children: "Base Game"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: baseGame,
							placeholder: "e.g. FireRed",
							onChange: (e) => setBaseGame(e.target.value),
							className: inputCls
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: labelCls,
							children: "Platform"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: platform,
							placeholder: "e.g. GBA",
							onChange: (e) => setPlatform(e.target.value),
							className: inputCls
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: labelCls,
							children: "Status"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("select", {
							value: status,
							onChange: (e) => setStatus(e.target.value),
							className: inputCls,
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "",
									children: "Select status"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "completed",
									children: "Completed"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "beta",
									children: "Beta"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("option", {
									value: "demo",
									children: "Demo"
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: labelCls,
							children: "Rating (0-5)"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							type: "number",
							min: 0,
							max: 5,
							step: .5,
							value: rating,
							onChange: (e) => setRating(parseFloat(e.target.value)),
							className: inputCls
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: labelCls,
							children: "Description"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(PublishingChecklist, {
							title,
							description,
							author,
							baseGame,
							platform,
							features
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
							value: description,
							placeholder: "Describe the hack...",
							onChange: (e) => setDescription(e.target.value),
							rows: 4,
							className: inputCls
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: labelCls,
							children: "Cover Image"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-start gap-3",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0 flex-1",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										value: coverUrl,
										onChange: (e) => setCoverUrl(e.target.value),
										placeholder: "Cover image URL (optional) — https://drive.google.com/file/d/…",
										className: "input"
									}),
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										type: "file",
										accept: "image/*",
										onChange: (e) => setCoverFile(e.target.files?.[0] || null),
										className: "mt-2 block w-full text-sm text-gray-300\r\n                      file:mr-4 file:py-2 file:px-4 file:rounded file:border-0\r\n                      file:text-sm file:font-semibold file:bg-red-500 file:text-oncolor\r\n                      hover:file:bg-red-600 cursor-pointer"
									}),
									coverFile && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
										className: "text-green-400 text-sm mt-1",
										children: [
											"Selected: ",
											coverFile.name,
											" (this file is used instead of the URL)"
										]
									})
								]
							}), coverUrl.trim() !== "" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Screenshot, {
								src: coverUrl,
								alt: "Cover preview",
								variant: "preview",
								unavailableLabel: "Cover unavailable"
							}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
								className: "h-20 w-32 shrink-0 rounded-lg border border-dashed border-white/10 bg-white/[0.02]",
								"aria-hidden": "true"
							})]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(DownloadFields, {
							fields: downloadLinks,
							idPrefix: "new-download",
							onChange: (index, value) => setDownloadLinks((current) => current.map((field, i) => i === index ? {
								...field,
								url: value
							} : field)),
							onAdd: () => setDownloadLinks((current) => [...current, {
								name: "",
								url: ""
							}]),
							onRemove: (index) => setDownloadLinks((current) => withBlankField(current.filter((_, i) => i !== index)))
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: labelCls,
							children: "Features"
						}),
						features.map((f, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: f,
							onChange: (e) => handleFeatureChange(i, e.target.value),
							placeholder: `Feature ${i + 1} e.g. "Physical/Special Split"`,
							className: inputCls
						}, i)),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							onClick: () => setFeatures([...features, ""]),
							className: "text-blue-400 text-sm mt-1 hover:underline",
							children: "+ Add Feature"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: labelCls,
							children: "Screenshots (URLs)"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mb-1 font-mono text-[10px] leading-relaxed text-neutral-500",
							children: "Google Drive images only render when the file is shared publicly: open the file, click Share, and set General access to “Anyone with the link”."
						}),
						screenshots.map((s, i) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-2 flex items-start gap-3",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "min-w-0 flex-1",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										value: s,
										onChange: (e) => handleScreenshotChange(i, e.target.value),
										placeholder: `Screenshot URL ${i + 1} — https://drive.google.com/file/d/…`,
										className: "input"
									})
								}),
								s.trim() !== "" ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Screenshot, {
									src: s,
									alt: `Screenshot ${i + 1} preview`,
									variant: "preview"
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "h-20 w-32 shrink-0 rounded-lg border border-dashed border-white/10 bg-white/[0.02]",
									"aria-hidden": "true"
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									onClick: () => removeAt(screenshots, setScreenshots, i),
									className: "shrink-0 rounded-lg border border-white/15 px-3 py-2 text-sm text-neutral-400 transition hover:border-rose-400/40 hover:bg-rose-500/10 hover:text-rose-300",
									children: "Remove"
								})
							]
						}, i)),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							onClick: () => setScreenshots([...screenshots, ""]),
							className: "text-blue-400 text-sm mt-1 hover:underline",
							children: "+ Add Screenshot"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							onClick: uploadHack,
							className: `${btnCls} mt-6 w-full`,
							children: "Save game listing"
						})
					]
				})
			] }),
			activeTab === "cheat" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h2", {
					className: "mb-4 font-display text-xl font-bold text-white",
					children: [
						"Existing Cheats (",
						cheats.length,
						")"
					]
				}),
				cheats.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "mb-4 text-neutral-500",
					children: "No cheats yet."
				}),
				cheats.map((c) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "glass group mb-3 flex flex-wrap items-start justify-between gap-4 rounded-xl p-4 transition-[border-color,background-color] duration-300 hover:border-white/20 hover:bg-white/[0.04]",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "min-w-0",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "font-semibold text-white",
								children: c.title
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "mt-0.5 text-sm text-neutral-400",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-neutral-500",
										children: "Game:"
									}),
									" ",
									c.game
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "mt-1 text-sm text-neutral-400",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-neutral-500",
										children: "Description:"
									}),
									" ",
									c.description
								]
							})
						]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						onClick: () => deleteItem("cheats", c.id),
						className: "shrink-0 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-sm font-medium text-rose-300 transition hover:bg-rose-500/20",
						children: "Delete"
					})]
				}, c.id)),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					className: "mt-10 mb-2 font-display text-xl font-bold text-white",
					children: "Add Cheat"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "panel p-6",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: labelCls,
							children: "Title"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: cheatTitle,
							placeholder: "Cheat name",
							onChange: (e) => setCheatTitle(e.target.value),
							className: inputCls
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: labelCls,
							children: "Game"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: cheatGame,
							placeholder: "e.g. FireRed",
							onChange: (e) => setCheatGame(e.target.value),
							className: inputCls
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: labelCls,
							children: "Cheat Code"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
							value: cheatCode,
							placeholder: "Enter cheat code...",
							onChange: (e) => setCheatCode(e.target.value),
							rows: 3,
							className: inputCls
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: labelCls,
							children: "Description"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
							value: cheatDesc,
							placeholder: "What does this cheat do?",
							onChange: (e) => setCheatDesc(e.target.value),
							rows: 2,
							className: inputCls
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							onClick: addCheat,
							className: `${btnCls} mt-6 w-full`,
							children: "Add Cheat"
						})
					]
				})
			] }),
			activeTab === "emulator" && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h2", {
					className: "mb-4 font-display text-xl font-bold text-white",
					children: [
						"Existing Emulators (",
						emulators.length,
						")"
					]
				}),
				emulators.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "panel mb-6 flex flex-col items-center gap-3 px-6 py-12 text-center",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
						className: "text-3xl",
						"aria-hidden": "true",
						children: "🚧"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
						className: "text-neutral-400",
						children: [
							"No emulators yet — add the first one below and it will appear on the",
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "font-medium text-neutral-200",
								children: " Emulators"
							}),
							" page straight away."
						]
					})]
				}),
				emulators.map((e) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "glass group mb-3 flex flex-wrap items-start justify-between gap-4 rounded-xl p-4 transition-[border-color,background-color] duration-300 hover:border-white/20 hover:bg-white/[0.04]",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "min-w-0",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "font-semibold text-white",
								children: e.name
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "mt-0.5 text-sm text-neutral-400",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-neutral-500",
										children: "Platform:"
									}),
									" ",
									e.platform
								]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
								className: "mt-1 text-sm text-neutral-400",
								children: [
									/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-neutral-500",
										children: "Description:"
									}),
									" ",
									e.description
								]
							})
						]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						onClick: () => deleteItem("emulators", e.id),
						className: "shrink-0 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-sm font-medium text-rose-300 transition hover:bg-rose-500/20",
						children: "Delete"
					})]
				}, e.id)),
				/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					className: "mt-10 mb-2 font-display text-xl font-bold text-white",
					children: "Add Emulator"
				}),
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "panel p-6",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: labelCls,
							children: "Name"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: emuName,
							placeholder: "e.g. mGBA",
							onChange: (e) => setEmuName(e.target.value),
							className: inputCls
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: labelCls,
							children: "Platform"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							value: emuPlatform,
							placeholder: "e.g. GBA",
							onChange: (e) => setEmuPlatform(e.target.value),
							className: inputCls
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("label", {
							className: labelCls,
							children: "Description"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
							value: emuDesc,
							placeholder: "Describe the emulator...",
							onChange: (e) => setEmuDesc(e.target.value),
							rows: 3,
							className: inputCls
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							onClick: addEmu,
							className: `${btnCls} mt-6 w-full`,
							children: "Add Emulator"
						})
					]
				})
			] })
		]
	}) });
}
//#endregion
export { Admin as default };
