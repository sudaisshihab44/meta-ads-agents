"use client";

import { useActionState } from "react";
import { addAdsAction, addBusinessAction, addCompetitorAction, deleteBusinessAction, deleteCompetitorAction, removeAdAction, switchBusinessAction, renameBusinessAction, updateCompetitorAction, type FormState } from "@/app/agency/actions";

const IDLE: FormState = { status: "idle", message: "", values: {} };
const FIELD = "field";
const LABEL = "label";
const HINT = "hint";

function Submit({ pending, children }: { pending: boolean; children: string }) {
  return (
    <button type="submit" disabled={pending} className="btn self-start">
      {pending ? "Saving…" : children}
    </button>
  );
}

function Message({ state }: { state: FormState }) {
  return (
    <p role={state.status === "error" ? "alert" : "status"} className={`text-sm ${state.status === "error" ? "text-[var(--bad)]" : "text-[var(--good)]"}`}>
      {state.message}
    </p>
  );
}

export function BusinessForm({ suggested }: { suggested: string }) {
  const [state, action, pending] = useActionState(addBusinessAction, IDLE);
  return (
    <form action={action} className="flex max-w-md flex-col gap-3">
      <div>
        <label htmlFor="business-name" className={LABEL}>Business name</label>
        <input id="business-name" name="name" required maxLength={100} defaultValue={state.values.name ?? suggested} className={FIELD} />
      </div>
      <Submit pending={pending}>Save and add numbers</Submit>
      <Message state={state} />
    </form>
  );
}

export function SwitchBusinessForm({ business }: { business: { id: string; name: string } }) {
  const [state, action, pending] = useActionState(switchBusinessAction, IDLE);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="clientId" value={business.id} />
      <button type="submit" disabled={pending} aria-label={`Use ${business.name}`} className="btn">{pending ? "Switching…" : "Use this one"}</button>
      {state.status === "error" && <Message state={state} />}
    </form>
  );
}

const SUMMARY = "cursor-pointer text-sm text-[var(--muted)] underline";

function DeleteForm({ what, item, warning, submit }: { what: string; item: { id: string; name: string }; warning: string; submit: (state: FormState, form: FormData) => Promise<FormState> }) {
  const [state, action, pending] = useActionState(submit, IDLE);
  const id = `delete-${item.id}`;
  return (
    <details className="mt-4">
      <summary className={SUMMARY}>Delete this {what}</summary>
      <form action={action} className="panel mt-3 flex max-w-lg flex-col gap-3 p-5">
        <input type="hidden" name="id" value={item.id} />
        <p className="text-sm">{warning}</p>
        <div>
          <label htmlFor={id} className={`${LABEL} break-words`}>Type {item.name} to confirm</label>
          <input id={id} name="typedName" required autoComplete="off" defaultValue={state.values.typedName} className={FIELD} />
        </div>
        <button type="submit" disabled={pending} className="min-h-11 self-start rounded-lg border border-[var(--bad)] px-4 font-semibold text-[var(--bad)] disabled:opacity-60">
          {pending ? "Deleting…" : `Delete ${what}`}
        </button>
        <Message state={state} />
      </form>
    </details>
  );
}

export function DeleteBusinessForm({ business }: { business: { id: string; name: string } }) {
  return <DeleteForm what="business" item={business} submit={deleteBusinessAction}
    warning="This deletes its profit numbers, competitors, saved ads and loaded Meta results from Control. It cannot be undone. Ads on Meta are not touched." />;
}

export function DeleteCompetitorForm({ competitor, ads }: { competitor: { id: string; name: string }; ads: number }) {
  return <DeleteForm what="competitor" item={competitor} submit={deleteCompetitorAction}
    warning={`This deletes the competitor${ads ? ` and ${ads} saved ${ads === 1 ? "ad" : "ads"}, with any scores and labels` : ""}. It cannot be undone.`} />;
}

export function RenameBusinessForm({ business }: { business: { id: string; name: string } }) {
  const [state, action, pending] = useActionState(renameBusinessAction, IDLE);
  const id = `rename-${business.id}`;
  return (
    <details className="mt-8">
      <summary className={SUMMARY}>Rename the business</summary>
      <form action={action} className="panel mt-3 flex max-w-lg flex-col gap-3 p-5">
        <input type="hidden" name="clientId" value={business.id} />
        <div>
          <label htmlFor={id} className={LABEL}>New name</label>
          <input id={id} name="name" required maxLength={100} autoComplete="off" defaultValue={state.values.name ?? business.name} className={FIELD} />
        </div>
        <Submit pending={pending}>Save name</Submit>
        <Message state={state} />
      </form>
    </details>
  );
}

export function EditCompetitorForm({ competitor, countries }: { competitor: { id: string; name: string; pageId: string; country: string }; countries: { code: string; name: string }[] }) {
  const [state, action, pending] = useActionState(updateCompetitorAction, IDLE);
  const id = `edit-${competitor.id}`;
  const v = state.values;
  const country = v.country ?? competitor.country;
  return (
    <details className="mt-8">
      <summary className={SUMMARY}>Edit this competitor</summary>
      <form action={action} className="panel mt-3 flex max-w-lg flex-col gap-4 p-5">
        <input type="hidden" name="competitorId" value={competitor.id} />
        <div>
          <label htmlFor={`${id}-name`} className={LABEL}>Competitor name</label>
          <input id={`${id}-name`} name="name" required maxLength={100} autoComplete="off" defaultValue={v.name ?? competitor.name} className={FIELD} />
        </div>
        <div>
          <label htmlFor={`${id}-country`} className={LABEL}>Country their ads run in</label>
          <select key={country} id={`${id}-country`} name="country" required defaultValue={country} className={FIELD}>
            {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-page`} className={LABEL}>Ad Library address or page ID</label>
          <input id={`${id}-page`} name="page" required autoComplete="off" defaultValue={v.page ?? competitor.pageId} className={FIELD} />
        </div>
        <Submit pending={pending}>Save changes</Submit>
        <Message state={state} />
      </form>
    </details>
  );
}

export function CompetitorForm({ countries }: { countries: { code: string; name: string }[] }) {
  const [state, action, pending] = useActionState(addCompetitorAction, IDLE);
  const v = state.values;
  return (
    <form action={action} className="grid max-w-3xl gap-4 md:grid-cols-2">
      <div>
        <label htmlFor="competitor-name" className={LABEL}>Competitor name</label>
        <input id="competitor-name" name="name" required maxLength={100} defaultValue={v.name} className={FIELD} />
      </div>
      <div>
        <label htmlFor="competitor-country" className={LABEL}>Country their ads run in</label>
        <select key={`l-${v.country ?? ""}`} id="competitor-country" name="country" required defaultValue={v.country ?? ""} className={FIELD}>
          <option value="">Choose a country</option>
          {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="competitor-page" className={LABEL}>Ad Library address or page ID</label>
        <input id="competitor-page" name="page" required defaultValue={v.page} aria-describedby="page-hint" className={FIELD} />
        <p id="page-hint" className={HINT}>
          In the <a className="link" href="https://www.facebook.com/ads/library/" target="_blank" rel="noreferrer">Meta Ad Library</a>, search for the competitor and pick their page. Then copy the whole address from the top of the browser.
        </p>
      </div>
      <div className="flex flex-col gap-3 md:col-span-2">
        <Submit pending={pending}>Add competitor</Submit>
        <Message state={state} />
      </div>
    </form>
  );
}

export function PasteAdsForm({ competitorId }: { competitorId: string }) {
  const [state, action, pending] = useActionState(addAdsAction, IDLE);
  return (
    <form action={action} className="flex max-w-3xl flex-col gap-4">
      <input type="hidden" name="competitorId" value={competitorId} />
      <div>
        <label htmlFor={`${competitorId}-text`} className={LABEL}>Paste their ads</label>
        <textarea id={`${competitorId}-text`} name="text" required rows={12} maxLength={100000} defaultValue={state.values.text} aria-describedby={`${competitorId}-hint`} className={FIELD} />
        <p id={`${competitorId}-hint`} className={HINT}>
          Copy ads straight from the Ad Library, including the Library ID and &quot;Started running on&quot; lines. If you type ads yourself, put --- on its own line between them. Up to 50 at a time.
        </p>
      </div>
      <div className="max-w-xs">
        <label htmlFor={`${competitorId}-date`} className={LABEL}>Start date, if the text has none</label>
        <input id={`${competitorId}-date`} name="fallbackDate" type="date" defaultValue={state.values.fallbackDate} className={FIELD} />
      </div>
      <Submit pending={pending}>Save ads</Submit>
      <Message state={state} />
    </form>
  );
}

export function RemoveAdForm({ adId, number }: { adId: string; number: number }) {
  const [state, action, pending] = useActionState(removeAdAction, IDLE);
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-[var(--muted)] underline" aria-label={`Remove ad ${number}`}>Remove</summary>
      <form action={action} className="mt-2 flex flex-wrap items-center gap-3">
        <input type="hidden" name="adId" value={adId} />
        <span>This deletes the saved ad, with any score and labels.</span>
        <button type="submit" disabled={pending} className="rounded-lg min-h-11 border border-[var(--bad)] px-4 font-semibold text-[var(--bad)] disabled:opacity-60">
          {pending ? "Deleting…" : "Delete ad"}
        </button>
        {state.status === "error" && <Message state={state} />}
      </form>
    </details>
  );
}
