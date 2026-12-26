// The app's public address. Behind a host's front door the request itself says "localhost", so it is
// only used when no address is set. Render sets RENDER_EXTERNAL_URL by itself.
export function appOrigin(fallback: string): string {
  return new URL(process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || fallback).origin;
}
