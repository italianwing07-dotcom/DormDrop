"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { SellerContactField } from "@/components/seller-contact-field";
import { removeListingPhotos, uploadListingPhotos } from "@/lib/supabase/listing-images";
import type { User } from "@supabase/supabase-js";
import { getBrowserSupabaseClient } from "@/lib/supabase/browser-client";
import { campusOptions } from "@/lib/campuses";
import { Field, Notice, buttonClass, inputClass, selectClass, textareaClass } from "@/components/ui";
import type { ListingCategory } from "@/lib/supabase/types";

import { prepareListingPhoto, PHOTO_ACCEPT } from "@/lib/listing-photos";
import { normalizeListingPrice } from "@/lib/listing-price";

type PhotoItem =
  | { id: string; type: "existing"; url: string }
  | { id: string; type: "new"; file: File; previewUrl: string };

function moveArrayItem<T>(items: T[], fromIndex: number, toIndex: number) {
  if (toIndex < 0 || toIndex >= items.length) {
    return items;
  }

  const reorderedItems = [...items];
  const [movedItem] = reorderedItems.splice(fromIndex, 1);

  if (!movedItem) {
    return items;
  }

  reorderedItems.splice(toIndex, 0, movedItem);

  return reorderedItems;
}

function makeNewPhoto(file: File): PhotoItem {
  return {
    id: crypto.randomUUID(),
    type: "new",
    file,
    previewUrl: URL.createObjectURL(file)
  };
}

function revokePhotoPreview(photo: PhotoItem) {
  if (photo.type === "new") {
    URL.revokeObjectURL(photo.previewUrl);
  }
}

export function CreateListingForm({ wanted = false }: { wanted?: boolean }) {
  const login = wanted ? "/login?next=%2Fcreate%3Fcategory%3DWanted" : "/login?next=/create";
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [isCheckingUser, setIsCheckingUser] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const photosRef = useRef<PhotoItem[]>([]);
  const preparing = useRef(false);
  const mounted = useRef(true);
  const [isPreparingPhotos, setIsPreparingPhotos] = useState(false);
  const [category, setCategory] = useState<ListingCategory>(wanted ? "Wanted" : "Free");

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      photosRef.current.forEach(revokePhotoPreview);
    };
  }, []);

  useEffect(() => {
    const supabase = getBrowserSupabaseClient();

    supabase.auth
      .getSession()
      .then(({ data }) => {
        setUser(data.session?.user ?? null);
      })
      .catch(() => {
        setUser(null);
      })
      .finally(() => {
        setIsCheckingUser(false);
      });
  }, []);

  async function handleImageChange(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (preparing.current || isSubmitting || !files.length) return;
    const slots = Math.max(0, 5 - photosRef.current.length);
    if (!slots) { setUploadError("You can upload up to 5 photos. Remove a photo before adding another."); return; }
    preparing.current = true;
    setIsPreparingPhotos(true);
    setUploadError(null);
    const prepared: PhotoItem[] = [];
    try {
      for (const file of files.slice(0, slots)) prepared.push(makeNewPhoto(await prepareListingPhoto(file)));
      if (!mounted.current) { prepared.forEach(revokePhotoPreview); return; }
      setPhotos((current) => [...current, ...prepared]);
      if (files.length > slots) setUploadError("Only the first available photo slots were added (5 photos maximum).");
    } catch (error) {
      prepared.forEach(revokePhotoPreview);
      if (mounted.current) setUploadError(error instanceof Error ? error.message : "We couldn't prepare these photos. Please try again.");
    } finally {
      preparing.current = false;
      if (mounted.current) setIsPreparingPhotos(false);
    }
  }

  function handleRemovePhoto(photoId: string) {
    if (preparing.current || isSubmitting) return;
    setPhotos((currentPhotos) => {
      const photoToRemove = currentPhotos.find((photo) => photo.id === photoId);

      if (photoToRemove) {
        revokePhotoPreview(photoToRemove);
      }

      return currentPhotos.filter((photo) => photo.id !== photoId);
    });
    setUploadError(null);
  }

  function handleMovePhoto(photoId: string, direction: -1 | 1) {
    if (preparing.current || isSubmitting) return;
    setPhotos((currentPhotos) => {
      const currentIndex = currentPhotos.findIndex((photo) => photo.id === photoId);

      return moveArrayItem(currentPhotos, currentIndex, currentIndex + direction);
    });
    setUploadError(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preparing.current || isSubmitting) return;
    const form = event.currentTarget;
    setError(null);
    setUploadError(null);
    setIsSubmitting(true);

    try {
      const supabase = getBrowserSupabaseClient();
      const {
        data: { session }
      } = await supabase.auth.getSession();
      const currentUser = session?.user ?? null;

      if (!currentUser) {
        router.push(login);
        return;
      }

      setUser(currentUser);

      const formData = new FormData(form);
      const price = normalizeListingPrice(formData.get("price"), category);
      const title = String(formData.get("title") ?? "").trim();
      const description = String(formData.get("description") ?? "").trim();
      if (!title || !description) throw new Error("Please add a title and description before saving.");
      setIsUploadingImage(photos.some((photo) => photo.type === "new"));
      const { urls, uploaded } = await uploadListingPhotos(supabase, currentUser.id, photos)
        .finally(() => setIsUploadingImage(false));
      const imageUrl = urls[0] ?? "";
      const payload = {
        user_id: currentUser.id,
        title,
        description,
        price,
        category,
        campus: String(formData.get("campus") ?? "").trim(),
        image_url: imageUrl,
        image_urls: urls,
        seller_email: formData.has("shareEmail") ? currentUser.email ?? null : null,
        sold: false
      };

      const { error: insertError, status } = await supabase.from("listings").insert(payload);

      if (insertError) {
        if (status >= 400 && status < 500 && uploaded.length) {
          await removeListingPhotos(supabase, currentUser.id, uploaded);
        }
        throw new Error("We could not confirm your post. Check your profile before trying again.");
      }

      router.push("/browse");
      router.refresh();
    } catch (caughtError) {
      const message =
        caughtError instanceof Error
          ? caughtError.message
          : String(caughtError);

      setError(message.includes("row-level security") ? "We couldn't save this listing. Please refresh, sign in again, and try once more." : message);
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isCheckingUser) {
    return (
      <div className="space-y-5 rounded-card border border-campus-border bg-campus-card p-4 shadow-card sm:p-6">
        <div className="h-44 rounded-card bg-campus-surface" />
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="h-12 rounded-ctl bg-campus-surface" />
          <div className="h-12 rounded-ctl bg-campus-surface" />
        </div>
        <div className="h-32 rounded-ctl bg-campus-surface" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="rounded-card border border-campus-border bg-campus-card p-6 shadow-card">
        <p className="text-sm font-semibold text-campus-danger">Login required</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight">Sign in to create a listing</h2>
        <p className="mt-3 text-sm leading-6 text-campus-muted">
          Use your .edu email to post an item, manage it and hear from buyers.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link className={buttonClass("primary")} href={login + "&mode=signup"}>Create account</Link>
          <Link className={buttonClass("secondary")} href={login}>Sign in</Link>
        </div>
      </div>
    );
  }

  return (
    <form
      className="space-y-5 rounded-card border border-campus-border bg-campus-card p-4 shadow-card sm:p-6"
      onSubmit={handleSubmit}
    >
      <div className="flex min-h-44 flex-col items-center justify-center rounded-card border-2 border-dashed border-campus-border bg-campus-paper p-4 text-center transition hover:border-campus-brand hover:bg-campus-surface sm:p-6">
        <span className="text-sm font-semibold text-campus-ink">Photos</span>
        <span className="mt-2 max-w-sm text-sm leading-relaxed text-campus-muted">
          {category === "Wanted" ? "A photo is optional. Add one if it helps explain what you need." : "Add up to 5 photos so buyers can see the condition."}
        </span>
        <button
          className={buttonClass("secondary", "md", "mt-4")}
          disabled={photos.length >= 5}
          onClick={() => imageInputRef.current?.click()}
          type="button"
        >
          Choose photos
        </button>
        <span className="mt-3 text-sm text-campus-muted">{photos.length} of 5 added</span>
        {photos.length > 0 ? (
          <div className="mt-4 grid w-full max-w-xl grid-cols-1 gap-3 min-[380px]:grid-cols-2 sm:grid-cols-3">
            {photos.map((photo, index) => {
              const imageUrl = photo.type === "existing" ? photo.url : photo.previewUrl;

              return (
                <div className="relative overflow-hidden rounded-ctl" key={photo.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- blob: preview URLs cannot go through the image optimizer */}
                  <img
                    alt={"Selected listing preview " + (index + 1)}
                    className="aspect-[4/3] w-full object-cover"
                    src={imageUrl}
                  />
                  <div className="absolute inset-x-2 top-2 flex flex-wrap justify-end gap-1">
                    {index === 0 ? (
                      <span className="rounded-ctl bg-campus-brand px-2 py-1 text-xs font-bold text-white shadow-sm">
                        Cover
                      </span>
                    ) : null}
                    <button
                      className="min-h-8 rounded-ctl bg-campus-card/95 px-2.5 py-1 text-xs font-bold text-campus-ink shadow-sm transition hover:bg-campus-surface disabled:opacity-50"
                      disabled={index === 0}
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        handleMovePhoto(photo.id, -1);
                      }}
                      type="button"
                    >
                      Left
                    </button>
                    <button
                      className="min-h-8 rounded-ctl bg-campus-card/95 px-2.5 py-1 text-xs font-bold text-campus-ink shadow-sm transition hover:bg-campus-surface disabled:opacity-50"
                      disabled={index === photos.length - 1}
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        handleMovePhoto(photo.id, 1);
                      }}
                      type="button"
                    >
                      Right
                    </button>
                    <button
                      className="min-h-8 rounded-ctl bg-campus-card/95 px-2.5 py-1 text-xs font-bold text-campus-danger shadow-sm transition hover:bg-campus-danger hover:text-white"
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        handleRemovePhoto(photo.id);
                      }}
                      type="button"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
        {isPreparingPhotos ? <p role="status" className="mt-3 text-sm font-semibold text-campus-brand">Preparing photos…</p> : null}
        <p className="mt-2 text-xs text-campus-muted">Up to 5 photos, 20 MB each. iPhone photos are converted and large photos are compressed automatically.</p>
        {isUploadingImage ? (
          <span className="mt-3 text-sm font-semibold text-campus-brand">
            Uploading image...
          </span>
        ) : null}
        <input
          accept={PHOTO_ACCEPT}
          disabled={isPreparingPhotos || isSubmitting}
          className="sr-only"
          multiple
          name="images"
          onChange={handleImageChange}
          ref={imageInputRef}
          type="file"
        />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field htmlFor="title" hint="What the item is, in a few words." label="Listing title" required>
          <input
            className={inputClass}
            id="title"
            maxLength={120}
            name="title"
            placeholder={category === "Wanted" ? "Looking for a desk lamp" : "Mini fridge, 3.2 cu ft"}
            required
            type="text"
          />
        </Field>
        <Field htmlFor="campus" label="Campus" required>
          <select
            className={selectClass}
            defaultValue=""
            id="campus"
            name="campus"
            required
          >
            <option disabled value="">
              Choose campus
            </option>
            {campusOptions.map((campus) => (
              <option key={campus} value={campus}>
                {campus}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field htmlFor="category" label="Category" required>
          <select
            className={selectClass}
            id="category"
            name="category"
            onChange={(event) => setCategory(event.target.value as ListingCategory)}
            required
            value={category}
          >
            <option>Free</option>
            <option>For Sale</option>
            <option>Wanted</option>
          </select>
        </Field>
        {category === "For Sale" ? (
          <Field htmlFor="price" hint="Dollars. Enter 10 or 10.50." label="Price" required>
            <input
              className={inputClass}
              id="price"
              inputMode="decimal"
              name="price"
              placeholder="10.00"
              required
              type="text"
            />
          </Field>
        ) : (
          <div className="flex items-end">
            <p className="pb-3 text-sm text-campus-muted">
              {category === "Free"
                ? "Free items do not need a price."
                : "Wanted posts are requests, so they do not have a price."}
            </p>
          </div>
        )}
      </div>

      <Field
        htmlFor="description"
        hint="Condition, pickup notes, and anything a student should know. Avoid sharing your room number here."
        label="Description"
        required
      >
        <textarea
          className={textareaClass}
          id="description"
          maxLength={2000}
          name="description"
          placeholder={category === "Wanted" ? "A small adjustable lamp for my desk. I can pick it up on campus." : "Used it for two years, cools fast, pickup any evening this week."}
          required
        />
      </Field>

      <SellerContactField />

      {error ? <Notice title="Could not post this listing">{error}</Notice> : null}

      {uploadError ? <Notice title="Photo upload problem">{uploadError}</Notice> : null}

      <button
        className={buttonClass("primary", "lg", "w-full sm:w-auto")}
        disabled={isSubmitting || isPreparingPhotos}
        type="submit"
      >
        {isSubmitting ? "Saving listing..." : "Save listing"}
      </button>
    </form>
  );
}
