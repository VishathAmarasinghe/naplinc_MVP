import { redirect } from 'next/navigation';

/** Legacy URL — scratch editor now lives under post-generation */
export default function TextPostLegacyRedirectPage() {
  redirect('/content-creation/post-generation/from-scratch');
}
