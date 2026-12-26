// Plain-words reason a sign-in link was not sent. Detail is for local setup only: on a live
// site it would tell strangers which emails have accounts.
const GENERIC = "Could not send the link. Try again.";

const REASONS: Record<string, string> = {
  otp_disabled: "This email is not in your Supabase project's Users list. Add it under Authentication > Users, then try again.",
  user_not_found: "This email is not in your Supabase project's Users list. Add it under Authentication > Users, then try again.",
  over_email_send_rate_limit: "Too many emails were requested. Wait before trying again.",
  over_request_rate_limit: "Too many tries. Wait a few minutes, then try again.",
  email_address_not_authorized: "Supabase's built-in email only sends to members of your Supabase team. Use the email you log in to Supabase with.",
  email_address_invalid: "Supabase did not accept this email address. Check the spelling.",
  email_provider_disabled: "Email sign-in is turned off in Supabase, under Authentication > Sign In / Providers.",
};

export function otpErrorMessage(code: string | undefined, showDetail: boolean): string {
  if (!showDetail) return GENERIC;
  return REASONS[code ?? ""] ?? `${GENERIC} (Reason: ${code ?? "unknown"})`;
}
