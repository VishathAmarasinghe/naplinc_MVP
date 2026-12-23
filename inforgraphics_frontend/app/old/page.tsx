import { redirect } from "next/navigation";

/** Legacy JSON grid editor retired in Phase R4 — canonical editor is `/`. */
export default function OldEditorRedirectPage() {
  redirect("/");
}
