"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { healthMetricsInput } from "@/lib/security/validate";

export async function saveHealthMetrics(input: {
  date: string;
  calories?: number;
  protein?: number;
  steps?: number;
  sleep?: number;
  carbs?: number;
  fat?: number;
  fiber?: number;
}) {
  const p = healthMetricsInput.parse(input);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("unauthenticated");

  await supabase.from("health_metrics").upsert(
    {
      user_id: user.id,
      date: p.date,
      calories: p.calories ?? null,
      protein: p.protein ?? null,
      steps: p.steps ?? null,
      sleep: p.sleep ?? null,
      carbs: p.carbs ?? null,
      fat: p.fat ?? null,
      fiber: p.fiber ?? null,
      source: "manual",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,date" },
  );
  revalidatePath("/health");
}
