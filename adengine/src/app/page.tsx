import Dashboard from "@/components/Dashboard";

export default async function Page({ searchParams }: PageProps<"/">) {
  const sp = await searchParams;
  return <Dashboard brandParam={typeof sp.brand === "string" ? sp.brand : ""} />;
}
