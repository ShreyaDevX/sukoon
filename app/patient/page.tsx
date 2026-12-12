import { Suspense } from "react";
import type { Metadata } from "next";
import { HomeFallback, ProfileHome } from "@/components/profile-home";

export const metadata: Metadata = { title: "Home · Sukoon" };

export default function PatientPage() {
  return (
    <Suspense fallback={<HomeFallback />}>
      <ProfileHome
        role="patient"
        blurb="Your daily check-ins will live here soon."
      />
    </Suspense>
  );
}
