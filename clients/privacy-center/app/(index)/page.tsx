"use server";

import { headers } from "next/headers";

import {
  getPageMetadata,
  getPrivacyCenterEnvironmentCached,
} from "~/app/server-utils";
import HomePage from "~/components/HomePage";
import LoadServerEnvironmentIntoStores from "~/components/LoadServerEnvironmentIntoStores";
import PageLayout from "~/components/PageLayout";
import { NextSearchParams } from "~/types/next";

export const generateMetadata = getPageMetadata;

/**
 * Renders the home page for the privacy center.
 * This is a server component that will fetch all the necessary data for the Privacy Center and
 * stores by using the LoadServerEnvironmentIntoStores component.
 *
 * @returns The rendered home page.
 */
const Home = async ({ searchParams }: { searchParams: NextSearchParams }) => {
  // Get request host for dynamic API URL construction
  const headersList = await headers();
  const requestHost = headersList.get("host");

  const serverEnvironment = await getPrivacyCenterEnvironmentCached({
    searchParams,
    requestHost: requestHost || undefined,
  });

  return (
    <LoadServerEnvironmentIntoStores serverEnvironment={serverEnvironment}>
      <PageLayout>
        <HomePage />
      </PageLayout>
    </LoadServerEnvironmentIntoStores>
  );
};
export default Home;
