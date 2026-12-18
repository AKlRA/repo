import Activity from "@/components/Activity";

export default async function Page({ searchParams }: PageProps<"/activity">) {
  const sp = await searchParams;
  return <Activity brandParam={typeof sp.brand === "string" ? sp.brand : ""} />;
}
