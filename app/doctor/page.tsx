import { Suspense } from "react";
import type { Metadata } from "next";
import { HomeFallback, ProfileHome } from "@/components/profile-home";

export const metadata: Metadata = { title: "Dashboard · Sukoon" };

export default function DoctorPage() {
  return (
    <Suspense fallback={<HomeFallback />}>
      <ProfileHome
        role="psychiatrist"
        blurb="Your patient list and charts will live here soon."
      />
    </Suspense>
  );
}
