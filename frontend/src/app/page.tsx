import { redirect } from "next/navigation";

import {
  LandingPage,
} from "@/features/landing/landing-page";

import {
  getOptionalUser,
} from "@/lib/server/current-user";

interface HomePageProps {
  searchParams: Promise<{
    login?: string | string[];
  }>;
}

export default async function HomePage({
  searchParams,
}: HomePageProps) {
  const user = await getOptionalUser();

  if (user) {
    redirect("/dashboard");
  }

  const params = await searchParams;

  return (
    <LandingPage
      initialLoginOpen={params.login === "1"}
    />
  );
}
