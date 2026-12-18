import SettingsPage from "@/components/SettingsPage";

export default async function Page({ searchParams }: PageProps<"/settings">) {
  const sp = await searchParams;
  return <SettingsPage brandParam={typeof sp.brand === "string" ? sp.brand : ""} />;
}
