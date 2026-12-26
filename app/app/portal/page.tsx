import { NotConnected } from "@/components/not-connected";

export default function PortalHome() {
  return (
    <NotConnected title="No client selected">
      The client portal is not ready yet. Ads, approvals and reports will show here once client sign-in is built.
    </NotConnected>
  );
}
