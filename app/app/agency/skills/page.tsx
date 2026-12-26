import { redirect } from "next/navigation";

// Agents and skills share one page now.
export default function SkillsPage() {
  redirect("/agency/agents");
}
