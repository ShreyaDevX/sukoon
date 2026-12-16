import { Suspense } from "react";
import type { Metadata } from "next";
import { CareTeam } from "@/components/care-team";
import { MedicinesCard } from "@/components/patient/medicines-card";
import { NextAppointment } from "@/components/patient/next-appointment";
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
        <CareTeam />
        <CheckinCard />
        <Suspense>
          <NextAppointment />
        </Suspense>
        <Suspense>
          <MedicinesCard />
        </Suspense>
        {/* Its own boundary, so the rest of home doesn't wait for it. */}
        <Suspense>
          <PatientQuestionnaires />
        </Suspense>
      </ProfileHome>
    </Suspense>
  );
}
