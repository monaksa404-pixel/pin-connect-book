import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Star, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useProfile } from "@/lib/profile";
import { supabase, friendlyError } from "@/lib/supabase";
import { fmtWhen } from "@/lib/data";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/reviews")({
  head: () => ({ meta: [{ title: "Reviews — The Beauty House" }] }),
  component: ReviewsPage,
});

type Review = {
  id: string;
  user_id: string | null;
  customer_name: string;
  rating: number;
  body: string;
  images: string[];
  status: string;
  created_at: string;
};

function ReviewsPage() {
  const { user } = useAuth();
  const { data: profile } = useProfile();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [thanks, setThanks] = useState(false);
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);

  const { data: reviews = [] } = useQuery({
    queryKey: ["reviews", user?.id],
    queryFn: async () => {
      let q = supabase.from("reviews").select("*").order("created_at", { ascending: false });
      q = user ? q.or(`status.eq.approved,user_id.eq.${user.id}`) : q.eq("status", "approved");
      const { data, error } = await q;
      if (error) throw error;
      return data as Review[];
    },
  });

  const approved = reviews.filter((r) => r.status === "approved");
  const avg = approved.length ? approved.reduce((s, r) => s + r.rating, 0) / approved.length : 0;
  const counts = [5, 4, 3, 2, 1].map((n) => approved.filter((r) => r.rating === n).length);

  const submit = async () => {
    if (!user) { navigate({ to: "/login", search: { redirect: "/reviews" } }); return; }
    if (body.trim().length < 2) { toast.error("Write your review."); return; }
    if (files.length > 5) { toast.error("You can upload up to 5 images."); return; }
    setBusy(true);
    try {
      const images: string[] = [];
      for (const file of files) {
        if (file.size > 5 * 1024 * 1024) throw new Error("Each image must be under 5 MB.");
        const path = `reviews/${user.id}/${Date.now()}-${file.name.replace(/[^a-z0-9.]/gi, "")}`;
        const up = await supabase.storage.from("media").upload(path, file);
        if (up.error) throw up.error;
        images.push(supabase.storage.from("media").getPublicUrl(path).data.publicUrl);
      }
      const { error } = await supabase.from("reviews").insert({
        user_id: user.id,
        customer_name: profile?.full_name || "Customer",
        rating,
        body: body.trim(),
        images,
        status: "pending",
        source: "customer",
      });
      if (error) throw error;
      setBody("");
      setFiles([]);
      setRating(5);
      setOpen(false);
      setThanks(true);
      qc.invalidateQueries({ queryKey: ["reviews"] });
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto min-h-screen max-w-3xl px-4 pb-32 pt-4">
      <h1 className="text-center font-display text-3xl font-semibold text-[#5c2344]">Customer Reviews</h1>
      <p className="text-center text-sm text-[#9a5b78]">Real Experiences from Our Valued Customers</p>
      <div className="mt-4 grid grid-cols-[auto_1fr] gap-4 rounded-3xl bg-white p-4 shadow-sm">
        <div>
          <p className="text-4xl font-bold text-[#3d2030]">{avg.toFixed(1)}</p>
          <Stars value={Math.round(avg)} />
          <p className="text-xs text-[#9a5b78]">({approved.length} Reviews)</p>
        </div>
        <div className="space-y-1">
          {counts.map((n, i) => (
            <div key={i} className="flex items-center gap-2 text-xs">
              <span className="w-3">{5 - i}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-pink-100"><span className="block h-full bg-[#ff4d94]" style={{ width: `${approved.length ? (n / approved.length) * 100 : 0}%` }} /></span>
              <span className="w-8 text-right">{approved.length ? Math.round((n / approved.length) * 100) : 0}%</span>
            </div>
          ))}
        </div>
      </div>
      <button type="button" onClick={() => user ? setOpen(true) : navigate({ to: "/login", search: { redirect: "/reviews" } })} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#ff4d94] font-semibold text-white">Write a Review</button>
      <div className="mt-4 space-y-3">
        {reviews.map((r) => (
          <article key={r.id} className="rounded-3xl bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <p className="font-semibold text-[#3d2030]">{r.customer_name}</p>
              <p className="text-xs text-[#9a5b78]">{fmtWhen(r.created_at)}</p>
            </div>
            <Stars value={Number(r.rating)} />
            <p className="mt-1 text-sm font-semibold text-[#5c2344]">{ratingLabel(Number(r.rating))}</p>
            <p className="mt-2 text-sm text-[#5c2344]">{r.body}</p>
            {r.images?.length > 0 && (
              <div className="mt-3 flex gap-2 overflow-x-auto">
                {r.images.map((src) => <button key={src} type="button" onClick={() => setPhoto(src)}><img src={src} alt="" className="h-16 w-16 rounded-xl object-cover" /></button>)}
              </div>
            )}
          </article>
        ))}
      </div>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5">
            <div className="flex items-center justify-between"><h2 className="text-xl font-semibold">Write a Review</h2><button type="button" onClick={() => setOpen(false)} aria-label="Close"><X /></button></div>
            <p className="mt-3 text-sm">Name</p>
            <p className="mt-1 rounded-xl bg-[#fff0f6] px-3 py-2 text-sm">{profile?.full_name || "Customer"}</p>
            <p className="mt-3 text-sm">Rating</p>
            <div className="mt-1 flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" onClick={() => setRating(n)}><Star className={`h-10 w-10 ${n <= rating ? "fill-[#f5b400] text-[#f5b400]" : "text-pink-200"}`} /></button>)}</div>
            <p className="mt-2 rounded-xl bg-[#fff0f6] px-3 py-2 text-sm font-semibold text-[#5c2344]">{ratingLabel(rating)}</p>
            <p className="mt-3 text-sm">Review</p>
            <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} className="mt-1 h-28 w-full rounded-xl border border-pink-100 p-3 text-sm" />
            <p className="mt-3 text-sm">Images</p>
            <input type="file" accept="image/*" multiple onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 5))} className="mt-1 text-sm" />
            <Button disabled={busy} onClick={submit} className="mt-4 h-11 w-full rounded-full bg-[#ff4d94]">{busy ? "Submitting…" : "Submit Review"}</Button>
          </div>
        </div>
      )}
      {photo && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4" onClick={() => setPhoto(null)}>
          <button type="button" className="absolute right-4 top-4 text-white" onClick={() => setPhoto(null)} aria-label="Close"><X /></button>
          <img src={photo} alt="" className="max-h-[85vh] max-w-full rounded-2xl object-contain" />
        </div>
      )}
      {thanks && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="relative w-full max-w-md rounded-3xl bg-white p-8 text-center">
            <button type="button" className="absolute right-4 top-4" onClick={() => setThanks(false)} aria-label="Close"><X /></button>
            <p className="text-xl font-semibold">Thank You for Reviewing Us! ❤️</p>
            <p className="mt-2 text-sm text-[#9a5b78]">We appreciate your feedback!</p>
          </div>
        </div>
      )}
    </div>
  );
}

function ratingLabel(n: number) {
  const labels: Record<number, string> = {
    1: "1 Star – Poor",
    2: "2 Stars – Fair",
    3: "3 Stars – Good",
    4: "4 Stars – Very Good",
    5: "5 Stars – Excellent",
  };
  const i = Math.min(5, Math.max(1, Math.round(Number(n)) || 1));
  return labels[i];
}

function Stars({ value }: { value: number }) {
  const n = Math.round(Number(value)) || 0;
  return (
    <p>
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} className={i < n ? "text-[#f5b400]" : "text-pink-200"}>{i < n ? "★" : "☆"}</span>
      ))}
    </p>
  );
}
