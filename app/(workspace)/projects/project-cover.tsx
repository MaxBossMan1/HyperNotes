"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import type { Project } from "../../../lib/notes";
import { saveProjectCover } from "./actions";

async function prepareCover(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Choose a JPEG, PNG or WebP image.");
  }
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 960 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image processing is unavailable.");
    context.fillStyle = "#222428";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.65, 0.45]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
      if (blob && blob.size <= 327680) return new File([blob], "cover.jpg", { type: "image/jpeg" });
    }
    throw new Error("Choose a smaller image.");
  } finally {
    image.close();
  }
}

export function ProjectCover({ project }: { project: Project }) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function change(file: File | null) {
    setPending(true);
    setMessage("");
    try {
      const cover = file && await prepareCover(file);
      const error = await saveProjectCover(project.id, project.cover_version ?? null, cover);
      setMessage(error ?? (file ? "Photo saved." : "Photo removed."));
    } catch (error) {
      setMessage(error instanceof Error && error.message.startsWith("Choose") ? error.message : "Could not save the photo. Try another image.");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="mt-2">
      {project.cover_version && (
        <Image unoptimized src={`/projects/${project.id}/cover?v=${project.cover_version}`} alt={`Cover for ${project.title}`}
          width={960} height={480} className="mb-2 max-h-52 w-full rounded-lg bg-zinc-900 object-contain" />
      )}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden
        aria-label={`Photo for ${project.title}`}
        onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void change(file); }} />
      <button type="button" className="note-button" disabled={pending} onClick={() => input.current?.click()}>
        {project.cover_version ? "Change photo" : "Add photo"}
      </button>
      {project.cover_version && <button type="button" className="note-button ml-2" disabled={pending} onClick={() => void change(null)}>Remove photo</button>}
      {(pending || message) && <span role="status" className="ml-2 text-sm text-zinc-400">{pending ? "Saving…" : message}</span>}
    </div>
  );
}
