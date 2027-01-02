// Plain-words reason a new login could not be made.
export function signUpErrorMessage(code: string | undefined): string {
  switch (code) {
    case "weak_password": return "That password is too easy to guess. Use a longer one with letters and numbers.";
    case "email_address_invalid": return "The sign-in service does not accept this email address. Ask for a link to another one.";
    case "over_email_send_rate_limit": case "over_request_rate_limit": return "Too many tries. Wait an hour, then open this link again.";
    case "email_address_not_authorized": return "The sign-in service could not send an email to this address. Tell the owner: “Confirm email” in Supabase needs changing.";
    case "signup_disabled": case "email_provider_disabled": return "New logins are turned off in Supabase. Tell the owner.";
    default: return "Could not create your login. Check your internet connection and try again.";
  }
}
