/**
 * Sign-in codes go out through Azure Communication Services Email, using its free Azure
 * Managed Domain sender (DoNotReply@<guid>.azurecomm.net). Locally, with ACS not
 * configured, the code is printed to the server console.
 */
import { isProduction } from '../config';
import { CODE_TTL_MINUTES } from './otp';

let client: { beginSend: (msg: unknown) => Promise<{ pollUntilDone: () => Promise<unknown> }> } | null = null;

async function getClient() {
  if (!client) {
    const { EmailClient } = await import('@azure/communication-email');
    client = new EmailClient(process.env.ACS_CONNECTION_STRING!) as unknown as typeof client;
  }
  return client!;
}

export function messageFor(code: string) {
  const subject = `${code} is your Classicade sign-in code`;
  const plainText = [
    `Your Classicade sign-in code is ${code}.`,
    '',
    `It expires in ${CODE_TTL_MINUTES} minutes and can be used once.`,
    '',
    "If you didn't ask for this, you can ignore this email. Nobody can sign in without the code.",
  ].join('\n');
  // `code` is always exactly six digits (see otp.ts), so it's safe to interpolate.
  const html = `<div style="font-family:Segoe UI,Helvetica,Arial,sans-serif;max-width:440px;margin:0 auto;padding:24px;color:#141828">
  <p style="font-size:18px;margin:0 0 4px"><strong>Classicade</strong></p>
  <p style="margin:16px 0 8px">Your sign-in code is</p>
  <p style="font-size:32px;font-weight:700;letter-spacing:8px;margin:0 0 16px">${code}</p>
  <p style="margin:0 0 16px">It expires in ${CODE_TTL_MINUTES} minutes and can be used once.</p>
  <p style="color:#6b7390;font-size:13px;margin:0">If you didn't ask for this, you can ignore this email. Nobody can sign in without the code.</p>
</div>`;
  return { subject, plainText, html };
}

/** True only for local development: no email service is configured and we're not on Azure.
 * Then the code is shown on screen (and in the console) instead of being emailed. */
export const showsCodeLocally = () => !isProduction && !(process.env.ACS_CONNECTION_STRING && process.env.ACS_SENDER_ADDRESS);

export async function sendSignInCode(email: string, code: string) {
  if (!(process.env.ACS_CONNECTION_STRING && process.env.ACS_SENDER_ADDRESS)) {
    if (isProduction) throw new Error('ACS_CONNECTION_STRING / ACS_SENDER_ADDRESS are not configured');
    console.log(`[auth] (dev) sign-in code for ${email}: ${code}`);
    return;
  }
  // beginSend resolves once ACS accepts the message; delivery is tracked in the background.
  const poller = await (await getClient()).beginSend({
    senderAddress: process.env.ACS_SENDER_ADDRESS,
    content: messageFor(code),
    recipients: { to: [{ address: email }] },
  });
  poller.pollUntilDone().catch((err: Error) => console.error('[auth] sign-in email delivery failed:', err.message));
}
