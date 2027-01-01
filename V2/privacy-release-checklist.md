# HarderBPM V2: privacy release checklist

This is a technical and policy preparation checklist, not a legal compliance certification.
Keep the preview noindex and do not activate any optional tracking, ad network or affiliate
integration until the applicable items have been resolved. No production changes are authorised.

## Before public V2 release

- Verify and add the operator's legal identity (controller), public working business privacy contact,
  and any DPO contact if applicable. The current website and its policy do not identify a verified
  privacy contact. Do not publish a personal address or private email without the owner's decision.
- Confirm actual Cloudflare Pages/Workers processing, logs and retention, contract/DPA and
  international transfer safeguards. Document legal basis for infrastructure security/delivery and
  aggregate station-problem reporting. Map independent third-party stream providers and link to available policies.
- Test the D1 report schema and preview/production binding separately. Set automatic deletion
  (90 days proposed; actual period to be approved) and verify it runs. Store station, categories,
  submission ID and timestamp only; no IP, user profile, or identifying free text. Confirm
  hosting logs separately and document access controls and actual retention. No fake delivery success.
- Provide practical rights-request handling, identity verification where proportionate and response
  procedures. Confirm complaint route and applicable regional notices; review the planned approach
  to children, age-restricted events and advertising.
- Update the notice and verify all privacy links from homepage, event list and detail pages. Publish
  only the confirmed text; remove the preview callout and noindex only on approved release.
- The legacy root homepage currently loads the Google tag before a visitor chooses consent,
  even though Google Consent Mode defaults to denied. Denied storage is not the same as blocking
  every Google request. Do not copy that old code or policy assertion into V2. Resolve legacy
  consent and withdrawal behaviour with the owner as part of the production migration.

## Before optional tracking or monetisation

1. Inventory each provider, cookie or browser-storage key, purpose, duration, personal data and
   recipients, controller/processor role, legal basis, applicable contract and transfers. Inspect
   network traffic both before and after each consent choice.
2. Install a real consent-management platform with optional categories off until valid permission;
   decline and accept should be equally accessible. A persistent privacy-settings link must allow
   changes/withdrawal as easily as granting consent and propagate withdrawal to affected providers.
   No blocking core radio/event functionality for refusal. Record demonstrable consent appropriately.
3. For Google publisher revenue use AdSense (Google Ads is advertiser-side). Verify eligibility,
   regional requirements, ads.txt, approved providers, any Google consent-mode integration and
   settings for children/age restrictions. Google requires certified TCF-compatible CMP for publisher
   ads in EEA/UK/Switzerland. Don't assume non-personalised ads are tracking-free.
4. Prefer locally served direct banners without external trackers. Clearly disclose paid placements
   near them. If third-party creatives, campaign measurement, sponsor embeds or pixels use optional
   storage/tracking, block them before applicable consent and document actual providers and data
   sharing. Aggregate reporting is preferred.
5. Affiliate links need a prominent commission disclosure near each applicable link and truthful
   ticket-seller distinction, with sponsored links marked appropriately. A static referral code and
   optional tracking scripts are different; review what each programme actually collects. Confirm
   partner contracts and cookies, attribution windows, access/retention, withdrawal mechanisms
   and eligible markets. No tracking integration or account enrolment has been performed.
6. Re-check actual tracking, disclosures and provider agreements when adding newsletters, accounts,
   contact forms, sales, social/video embeds or other new functions. Don't publish assertions about
   mechanisms that are still only plans.

### Primary reference sources (checked 1 January 2027)

- GDPR (especially Articles 5–7, 12–14, 15–22, 44–49):
  https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng/
- Dutch DPA: cookie banner principles and withdrawal:
  https://autoriteitpersoonsgegevens.nl/themas/internet-slimme-apparaten/cookies/vuistregels-heldere-cookiebanners
  https://autoriteitpersoonsgegevens.nl/documenten/normuitleg-ap-over-intrekken-van-toestemming-bij-cookiebanners
- Dutch DPA complaint route:
  https://autoriteitpersoonsgegevens.nl/en/submitting-a-tip-off-or-a-complaint-to-the-ap
- Cloudflare privacy:
  https://www.cloudflare.com/privacypolicy/
- Google publisher consent requirements:
  https://support.google.com/adsense/answer/13554116?hl=en
  https://support.google.com/adsense/answer/16918505?hl=en
- Google partner data processing:
  https://policies.google.com/technologies/partner-sites?hl=en
- ACM paid result transparency:
  https://www.acm.nl/nl/verkoop-aan-consumenten/reclame-en-verleiden/online-beinvloeden/volgorde-van-zoekresultaten

Consult qualified legal advice where necessary, especially once the specific providers, settings,
data transfer and markets are settled.

## Device-only remembered radio station (V2)

- The station chooser offers a separate, unchecked “Remember last station on this device” option. Only after the listener enables it, the browser stores a single `harderbpm-v2-last-station` localStorage record (station name, expiry and format version); no identifier, browsing history, cookie, analytics or server transmission.
- The preference expires 90 days after enabling or choosing a different station; cleanup occurs when the site is next opened. Disabling it removes the record. Browser storage can also be cleared by the visitor. A remembered station is preselected but does not play until an explicit visitor action. Failure to access localStorage must not affect core radio.
- Disclose this functional preference in the privacy/cookie notice and keep it separate from optional analytics/advertising. The [Dutch DPA cookie guidance](https://autoriteitpersoonsgegevens.nl/themas/internet-slimme-apparaten/cookies) distinguishes functional storage from tracking; the setting explicitly requests this feature. Confirm applicability for the intended markets before release.

## Report email delivery

- Verify the fixed operator-owned Gmail recipient in Cloudflare Email Service;
  use a restricted Email Sending token as a server-side secret, not a Gmail
  password or browser-side credential. Verify sender domain and delivery before
  launch. Do not change existing DNS without approval.
- The anonymous report and provider delivery status are retained in private D1.
  Mail copies contain station, issue labels, timestamp and report ID; confirm
  retention for the designated Gmail mailbox as well as D1. Audit failed or
  ambiguous delivery before resending. No public mailbox address or secret is
  included in repository content.
