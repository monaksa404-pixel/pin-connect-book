import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase, friendlyError } from "@/lib/supabase";
import { fmtWhen } from "@/lib/data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Review = {
  id: string;
  customer_name: string;
  rating: number;
  body: string;
  images: string[];
  status: "pending" | "approved" | "rejected";
  created_at: string;
};

export function ReviewsAdmin() {
  const qc = useQueryClient();
  const [page, setPage] = useState(0);
  const [addOpen, setAddOpen] = useState(false);
  const [edit, setEdit] = useState<Review | null>(null);
  const { data = [] } = useQuery({
    queryKey: ["admin-reviews"],
    queryFn: async () => {
      const { data, error } = await supabase.from("reviews").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data as Review[];
    },
  });
  const slice = data.slice(page * 10, page * 10 + 10);
  const pages = Math.max(1, Math.ceil(data.length / 10));
  const saveStatus = async (id: string, status: Review["status"]) => {
    const { error } = await supabase.from("reviews").update({ status }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["admin-reviews"] });
  };
  const remove = async (id: string) => {
    const { error } = await supabase.from("reviews").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    qc.invalidateQueries({ queryKey: ["admin-reviews"] });
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="space-y-3">
        {slice.map((r) => (
          <article key={r.id} className="rounded-3xl bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{r.customer_name}</p>
                <p className="text-xs text-[#9a5b78]">{fmtWhen(r.created_at)}</p>
                <p className="text-lg">{Array.from({ length: 5 }, (_, i) => <span key={i} className={i < Number(r.rating) ? "text-[#f5b400]" : "text-pink-200"}>{i < Number(r.rating) ? "★" : "☆"}</span>)}</p>
                <p className="text-sm font-semibold text-[#5c2344]">{ratingLabel(Number(r.rating))}</p>
              </div>
              <span className={`rounded-full px-2 py-1 text-xs font-semibold ${r.status === "approved" ? "bg-emerald-100 text-emerald-700" : r.status === "rejected" ? "bg-red-100 text-red-600" : "bg-amber-100 text-amber-700"}`}>{r.status}</span>
            </div>
            <p className="mt-2 text-sm">{r.body}</p>
            {r.images?.length > 0 && <div className="mt-2 flex gap-2">{r.images.map((src) => <a key={src} href={src} target="_blank" rel="noreferrer"><img src={src} alt="" className="h-14 w-14 rounded-lg object-cover" /></a>)}</div>}
            <div className="mt-3 flex flex-wrap gap-2">
              {r.status !== "approved" && <Button size="sm" onClick={() => saveStatus(r.id, "approved")}>Approve</Button>}
              {r.status !== "rejected" && <Button size="sm" variant="outline" onClick={() => saveStatus(r.id, "rejected")}>Reject</Button>}
              <Button size="sm" variant="outline" onClick={() => setEdit(r)}>Edit</Button>
              <Button size="sm" variant="destructive" onClick={() => remove(r.id)}>Delete</Button>
            </div>
          </article>
        ))}
        <div className="flex items-center justify-between text-sm">
          <p>Showing {data.length ? page * 10 + 1 : 0}–{Math.min(data.length, page * 10 + 10)} of {data.length} reviews</p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Prev</Button>
            <Button size="sm" variant="outline" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        </div>
      </div>
      <div>
        <Button className="rounded-full bg-[#ff4d94]" onClick={() => setAddOpen(true)}>Add Review Manually</Button>
      </div>
      {addOpen && <ReviewForm title="Add Review Manually" onClose={() => setAddOpen(false)} />}
      {edit && <ReviewForm title="Edit Review" review={edit} onClose={() => setEdit(null)} />}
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

function ReviewForm({ title, review, onClose }: { title: string; review?: Review; onClose: () => void }) {
  const qc = useQueryClient();
  const initial = review ? new Date(review.created_at) : new Date();
  const [name, setName] = useState(review?.customer_name ?? "");
  const [rating, setRating] = useState(review?.rating ?? 5);
  const [body, setBody] = useState(review?.body ?? "");
  const [date, setDate] = useState(initial.toISOString().slice(0, 10));
  const [time, setTime] = useState(initial.toTimeString().slice(0, 5));
  const [images, setImages] = useState<string[]>(review?.images ?? []);
  const [busy, setBusy] = useState(false);
  const upload = async (list: FileList | null) => {
    if (!list) return;
    const next = [...images];
    for (const file of Array.from(list).slice(0, 5 - next.length)) {
      const path = `reviews/admin/${Date.now()}-${file.name.replace(/[^a-z0-9.]/gi, "")}`;
      const up = await supabase.storage.from("media").upload(path, file);
      if (up.error) { toast.error(up.error.message); return; }
      next.push(supabase.storage.from("media").getPublicUrl(path).data.publicUrl);
    }
    setImages(next);
  };
  const save = async () => {
    if (name.trim().length < 2 || body.trim().length < 2) { toast.error("Enter the name and review."); return; }
    setBusy(true);
    const created_at = new Date(`${date}T${time}`).toISOString();
    const row = { customer_name: name.trim(), rating, body: body.trim(), images, created_at };
    const { error } = review
      ? await supabase.from("reviews").update(row).eq("id", review.id)
      : await supabase.from("reviews").insert({ ...row, status: "approved", source: "admin" });
    setBusy(false);
    if (error) { toast.error(friendlyError(error)); return; }
    toast.success(review ? "Review updated" : "Review added");
    qc.invalidateQueries({ queryKey: ["admin-reviews"] });
    onClose();
  };
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30">
      <div className="h-full w-full max-w-md overflow-y-auto bg-white p-5">
        <div className="flex items-center justify-between"><h2 className="text-xl font-semibold">{title}</h2><button type="button" onClick={onClose}>×</button></div>
        <div className="mt-4 space-y-3">
          <div><Label>Customer Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div><Label>Star Rating</Label><div className="mt-1 flex gap-1">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" onClick={() => setRating(n)} className={`text-3xl leading-none ${n <= rating ? "text-[#f5b400]" : "text-pink-200"}`}>★</button>)}</div><p className="mt-2 rounded-xl bg-[#fff0f6] px-3 py-2 text-sm font-semibold text-[#5c2344]">{ratingLabel(Number(rating))}</p></div>
          <div><Label>Review Text</Label><textarea value={body} onChange={(e) => setBody(e.target.value)} className="mt-1 h-28 w-full rounded-xl border p-3 text-sm" /></div>
          <div className="grid grid-cols-2 gap-2"><div><Label>Date</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div><div><Label>Time</Label><Input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></div></div>
          <div>
            <Label>Upload Images</Label>
            <input type="file" accept="image/*" multiple onChange={(e) => upload(e.target.files)} className="mt-1 text-sm" />
            <div className="mt-2 flex flex-wrap gap-2">
              {images.map((src) => (
                <span key={src} className="relative">
                  <img src={src} alt="" className="h-16 w-16 rounded-lg object-cover" />
                  <button type="button" className="absolute -right-1 -top-1 rounded-full bg-white px-1 text-xs" onClick={() => setImages(images.filter((x) => x !== src))}>×</button>
                </span>
              ))}
            </div>
          </div>
          <Button disabled={busy} onClick={save} className="w-full rounded-full bg-[#ff4d94]">{busy ? "Saving…" : review ? "Save" : "Add Review"}</Button>
        </div>
      </div>
    </div>
  );
}
