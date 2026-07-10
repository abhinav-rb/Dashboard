import "server-only";
import { createClient } from "@/lib/supabase/server";
import { todayKey } from "./home";

export interface JournalEntryRow {
  id: string;
  date: string;
  time: string;
  title: string;
  mood: string | null;
  text: string;
}

export interface JournalData {
  date: string;
  today: string;
  isToday: boolean;
  entries: JournalEntryRow[];
  history: { id: string; date: string; time: string; title: string; mood: string | null }[];
}

export async function getJournal(dateArg?: string): Promise<JournalData | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", user.id).single();
  const today = todayKey(profile?.timezone ?? "UTC");
  const date = dateArg && /^\d{4}-\d{2}-\d{2}$/.test(dateArg) ? dateArg : today;

  const [{ data: entries }, { data: history }] = await Promise.all([
    supabase.from("journal_entries").select("id, date, time, title, mood, text").eq("date", date).order("time", { ascending: false }),
    supabase.from("journal_entries").select("id, date, time, title, mood").order("date", { ascending: false }).order("time", { ascending: false }).limit(24),
  ]);

  return {
    date,
    today,
    isToday: date === today,
    entries: entries ?? [],
    history: history ?? [],
  };
}
