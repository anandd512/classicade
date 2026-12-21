/** Site-wide facts shown in the footer and legal pages. Set CONTACT_EMAIL before launch. */
export const SITE_NAME = 'Classicade';
/** Support address for players and legal notices (empty: the contact link is hidden). */
export const CONTACT_EMAIL = import.meta.env.VITE_CONTACT_EMAIL ?? '';
/** Who operates the service, as it should appear in the terms and privacy policy. */
export const OPERATOR = import.meta.env.VITE_OPERATOR_NAME ?? 'the Classicade team';
