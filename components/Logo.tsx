import { SITE_NAME } from "@/lib/site";

export default function Logo() {
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden className="tag-mark" />
      <span className="font-display text-xl font-extrabold tracking-tight">{SITE_NAME}</span>
    </span>
  );
}
