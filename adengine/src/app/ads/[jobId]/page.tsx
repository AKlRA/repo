import Review from "@/components/Review";

export default async function Page({ params }: PageProps<"/ads/[jobId]">) {
  const { jobId } = await params;
  return <Review jobId={jobId} />;
}
