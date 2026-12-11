import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Offline",
};

export default function Offline() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-semibold">You are offline</h1>
      <p>This page will work again once you are connected.</p>
      <p>
        If you need support now, call Tele-MANAS on{" "}
        <a className="font-semibold underline" href="tel:14416">
          14416
        </a>
        .
      </p>
    </main>
  );
}
