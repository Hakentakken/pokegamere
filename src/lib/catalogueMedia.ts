import { parseImageList, serializeImageList } from "./imageList";

type MediaRow = {
  id: string;
  cover_image?: string | null;
  screenshots?: unknown;
};

const PETALBURG_DYNASTY_ID = "4c72466f-d55f-4231-b793-c364a1466f3f";
const PETALBURG_LEGACY_HOST = "https://petalburgdynasty.com/images/";
const PETALBURG_REPOSITORY = "https://raw.githubusercontent.com/mogawinch/Pokemon-Petalburg-Dynasty/main";
const PETALBURG_COVER = `${PETALBURG_REPOSITORY}/title.png`;
const PETALBURG_SCREENSHOTS = [
  "01-the-handover.png",
  "02-the-desk.png",
  "03-the-shop.png",
  "04-the-season.png",
  "05-the-standings.png",
  "06-the-leader-card.png",
  "07-a-challenger-arrives.png",
  "08-match-their-team.png",
  "09-the-battle.png",
  "10-the-guide.png",
].map((filename) => `${PETALBURG_REPOSITORY}/screenshots/${filename}`);

/**
 * Replace this listing's old official-site image URLs with the image paths
 * published in the creator's repository README. This is source guarded, so
 * later media edits made in the admin panel take precedence automatically.
 */
export function withCreatorHostedMedia<T extends MediaRow>(row: T): T {
  if (row.id !== PETALBURG_DYNASTY_ID) return row;

  const coverIsLegacy = row.cover_image?.toLowerCase().startsWith(PETALBURG_LEGACY_HOST);
  const screenshots = parseImageList(row.screenshots);
  const galleryHasLegacy = screenshots.some((url) => url.toLowerCase().startsWith(PETALBURG_LEGACY_HOST));
  if (!coverIsLegacy && !galleryHasLegacy) return row;

  const nextScreenshots = galleryHasLegacy
    ? [...new Set([
        ...screenshots.filter((url) => !url.toLowerCase().startsWith(PETALBURG_LEGACY_HOST)),
        ...PETALBURG_SCREENSHOTS,
      ])]
    : screenshots;

  return {
    ...row,
    ...(coverIsLegacy ? { cover_image: PETALBURG_COVER } : {}),
    ...(galleryHasLegacy ? { screenshots: serializeImageList(nextScreenshots) } : {}),
  };
}
