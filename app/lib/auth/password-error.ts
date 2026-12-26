// Plain-words reason a password sign-in failed. Supabase gives the same answer for an unknown
// email and a wrong password, and this keeps it that way.
export function passwordErrorMessage(code: string | undefined): string {
  switch (code) {
    case "invalid_credentials": return "That email and password do not match. Check both and try again.";
    case "email_not_confirmed": return "This account is not confirmed yet. Confirm it in Supabase, under Authentication > Users.";
    case "over_request_rate_limit": return "Too many tries. Wait a few minutes, then try again.";
    case "email_provider_disabled": return "Email sign-in is turned off in Supabase.";
    default: return "Could not sign you in. Check your internet connection and try again.";
  }
}
