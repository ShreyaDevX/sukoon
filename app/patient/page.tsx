import { Suspense } from "react";
import type { Metadata } from "next";
import { CheckinCard } from "@/components/checkin-card";
import { PatientQuestionnaires } from "@/components/patient-questionnaires";
import { HomeFallback, ProfileHome } from "@/components/profile-home";

export const metadata: Metadata = { title: "Home · Sukoon" };

export default function PatientPage() {
  return (
    <Suspense fallback={<HomeFallback />}>
      <ProfileHome
        role="patient"
        blurb="How are you feeling today?"
      >
        <CheckinCard />
        <PatientQuestionnaires />
      </ProfileHome>
    </Suspense>
  );
}
