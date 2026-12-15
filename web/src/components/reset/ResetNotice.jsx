// Where this browser's password reset request stands (D81). Shown before login on the login
// page, the forgot-password page and in the header bell; it is the only notification a visitor
// who is not logged in ever sees.
import { useQuery } from '@tanstack/react-query';
import { Check, Copy, MessageCircle } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getPublicSettings } from '../../api/catalog.js';
import { clearResetRequest, useResetRequest } from '../../auth/resetRequest.js';
import { waLink } from '../orders/contact.js';
import { Button, buttonClass } from '../ui/Button.jsx';

// A waiting request can be asked again after a day (D85): if nothing came by then, the email or
// phone number was probably typed wrong. Before that, the shop may simply not have answered yet.
const ASK_AGAIN_AFTER = 24 * 60 * 60 * 1000;

const when = (iso) =>
  new Intl.DateTimeFormat('en-PK', { weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(
    new Date(iso)
  );

function CopyButton({ text }) {
  const [copied, setCopied] = useState(null); // null, 'yes' or 'no'
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied('yes');
    } catch {
      setCopied('no'); // not allowed on plain http: copy it by hand
    }
  }
  return (
    <>
      <Button variant="secondary" onClick={copy}>
        {copied === 'yes' ? (
          <Check className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Copy className="h-4 w-4" aria-hidden="true" />
        )}
        {copied === 'yes' ? 'Copied' : 'Copy'}
      </Button>
      {copied === 'no' && (
        <p className="w-full text-sm text-muted">Could not copy. Please copy it by hand.</p>
      )}
    </>
  );
}

// onAskAgain: what "Ask again" does (default: open the forgot-password page with an empty form).
// showLogin: false on the login page itself.
export function ResetNotice({ onAskAgain, showLogin = true }) {
  const navigate = useNavigate();
  const { request, status, tempPassword, shownUntil, loading, error } = useResetRequest();
  const settings = useQuery({ queryKey: ['catalog', 'settings'], queryFn: getPublicSettings });
  if (!request) return null;

  const whatsapp = settings.data?.support_whatsapp;
  const message = `Hello, please reset my NUST FRUITA password. My request code is ${request.code}.`;
  const askAgain = () => {
    clearResetRequest();
    if (onAskAgain) onAskAgain();
    else navigate('/forgot-password');
  };
  const again = (
    <Button variant="secondary" onClick={askAgain}>
      Ask again
    </Button>
  );
  const remove = (
    <Button variant="ghost" onClick={clearResetRequest}>
      Remove this message
    </Button>
  );

  let title;
  let body;
  let actions;
  if (loading) {
    body = <p className="text-sm text-muted">Checking your reset request…</p>;
  } else if (!status) {
    title = 'Could not check your reset request';
    body = <p className="mt-2 text-sm text-muted">{error?.message} Try again in a moment.</p>;
  } else if (status === 'PENDING') {
    title = 'Waiting for the shop';
    body = (
      <>
        <p className="mt-2 text-sm text-muted">
          Send this code to the shop on WhatsApp, from the phone number on your account:
        </p>
        <p className="mt-3 font-mono text-3xl font-bold tracking-[0.3em] text-ink">
          {request.code}
        </p>
        <p className="mt-3 text-sm text-muted">
          Your temporary password appears here once the shop resets it. No need to refresh.
        </p>
        <p className="mt-3 text-sm text-muted">
          {Date.now() >= request.askedAt + ASK_AGAIN_AFTER
            ? 'Still nothing after a day? You may have typed a wrong email or phone number. Check them and ask again.'
            : `Typed a wrong email or phone number? You can ask again from ${when(
                new Date(request.askedAt + ASK_AGAIN_AFTER).toISOString()
              )}.`}
        </p>
      </>
    );
    actions = whatsapp && (
      <a
        href={`${waLink(whatsapp)}?text=${encodeURIComponent(message)}`}
        target="_blank"
        rel="noreferrer"
        className={buttonClass('primary')}
      >
        <MessageCircle className="h-4 w-4" aria-hidden="true" />
        WhatsApp the shop
      </a>
    );
    if (Date.now() >= request.askedAt + ASK_AGAIN_AFTER) {
      actions = (
        <>
          {actions}
          {again}
        </>
      );
    }
  } else if (status === 'APPROVED') {
    title = 'Your password was reset';
    body = (
      <>
        <p className="mt-2 text-sm text-muted">Your temporary password:</p>
        <p className="mt-2 select-all break-all font-mono text-2xl font-bold tracking-wider text-ink">
          {tempPassword}
        </p>
        <p className="mt-3 text-sm text-muted">
          Log in with it now, then choose your own password. It shows on this device until{' '}
          {when(shownUntil)}.
        </p>
      </>
    );
    actions = (
      <>
        <CopyButton text={tempPassword} />
        {showLogin && (
          <Link to="/login" className={buttonClass('primary')}>
            Log in
          </Link>
        )}
      </>
    );
  } else if (status === 'REJECTED') {
    title = 'The shop did not reset your password';
    body = (
      <p className="mt-2 text-sm text-muted">
        If you asked for it, message the shop on WhatsApp to find out why.
      </p>
    );
    actions = (
      <>
        {again}
        {remove}
      </>
    );
  } else if (status === 'EXPIRED') {
    title = 'This reset request has expired';
    body = (
      <p className="mt-2 text-sm text-muted">
        It was not answered or picked up in time. You can ask again.
      </p>
    );
    actions = (
      <>
        {again}
        {remove}
      </>
    );
  } else {
    title = 'This reset request is closed';
    body = (
      <p className="mt-2 text-sm text-muted">
        You logged in, asked again, or the shop reset your password another way.
      </p>
    );
    actions = remove;
  }

  return (
    <div role="status" className="rounded-card border border-line bg-surface p-5 text-ink">
      {title && <p className="font-semibold">{title}</p>}
      {body}
      {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
