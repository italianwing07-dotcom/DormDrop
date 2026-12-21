import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

type Client = SupabaseClient<Database>;
type Photo = { type: "existing"; url: string } | { type: "new"; file: File };
const bucket = "listing-images";

// Only handle files written by our uploader, in this project and this user's folder.
function ownedPath(url: string, owner: string, origin: string) {
  try {
    const parsed = new URL(url);
    const base = "/storage/v1/object/public/" + bucket + "/";
    if (parsed.origin !== origin || !parsed.pathname.startsWith(base)) return null;
    const path = decodeURIComponent(parsed.pathname.slice(base.length));
    const [folder, file, ...extra] = path.split("/");
    if (folder !== owner || extra.length || !/^[a-z0-9_-]+\.(?:jpe?g|gif|webp|png)$/i.test(file)) return null;
    return path;
  } catch {
    return null;
  }
}

export async function removeListingPhotos(client: Client, owner: string, urls: (string | null)[]) {
  try {
    const storage = client.storage.from(bucket);
    const origin = new URL(storage.getPublicUrl("example.jpg").data.publicUrl).origin;
    const paths = new Set<string>();
    for (const url of urls) {
      if (!url) continue;
      const path = ownedPath(url, owner, origin);
      if (path) paths.add(path);
    }
    if (!paths.size) return true;
    const { data, error } = await storage.remove([...paths]);
    return !error && data?.length === paths.size;
  } catch {
    return false;
  }
}

// A rejected photo upload happens before the listing write. Undo only this
// attempt's new uploads. Never remove an existing photo on a failed edit.
export async function uploadListingPhotos(client: Client, owner: string, photos: Photo[]) {
  const storage = client.storage.from(bucket);
  const urls: string[] = [];
  const uploaded: string[] = [];
  try {
    for (const photo of photos) {
      if (photo.type === "existing") {
        urls.push(photo.url);
        continue;
      }
      // Prepared stills are JPEGs. Avoid publishing the original filename.
      const extension = photo.file.type === "image/gif" ? "gif" : "jpg";
      const path = owner + "/" + crypto.randomUUID() + "." + extension;
      const { error } = await storage.upload(path, photo.file, { cacheControl: "3600", upsert: false });
      if (error) throw new Error("A photo could not be uploaded. Check your connection and try again.");
      const url = storage.getPublicUrl(path).data.publicUrl;
      urls.push(url);
      uploaded.push(url);
    }
    return { urls, uploaded };
  } catch (error) {
    if (uploaded.length) await removeListingPhotos(client, owner, uploaded);
    throw error;
  }
}
