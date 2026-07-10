"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { journalEntryInput } from "@/lib/security/validate";

const uuid = z.string().uuid();

async function authed() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("unauthenticated");
  return { supabase, userId: user.id };
}

export async function addJournalEntry(input: { date: string; title?: string; mood?: string; text: string }) {
  const parsed = journalEntryInput.parse(input);
  const { supabase, userId } = await authed();
  const now = new Date();
  const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  await supabase.from("journal_entries").insert({
    user_id: userId,
    date: parsed.date,
    time,
    title: parsed.title || "Untitled entry",
    mood: parsed.mood ?? null,
    text: parsed.text,
  });
  revalidatePath("/write");
}

export async function deleteJournalEntry(id: string) {
  const eid = uuid.parse(id);
  const { supabase } = await authed();
  await supabase.from("journal_entries").delete().eq("id", eid);
  revalidatePath("/write");
}
