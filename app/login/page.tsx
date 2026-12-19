import type { Metadata } from "next";

import LoginPage from "@/components/Login";

export const metadata: Metadata = {
	title: "Your account | Kinora",
};

export default function Page() {
	return <LoginPage />;
}
