import ResponsiveShell from "@/components/layout/ResponsiveShell";
import { getCinemaCatalog } from "@/lib/supabase";

// ISR: auditorium layouts are regenerated at most once per hour.
export const revalidate = 3600;

export default async function HomePage() {
  const catalog = await getCinemaCatalog();
  return <ResponsiveShell catalog={catalog} />;
}
