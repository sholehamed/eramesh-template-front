# Public signup and owner checkout

The Angular signup flow consumes published offers from `GET /api/public/plans`.
Both `/start/:plan` and `/start?plan=...` use the actual published catalog;
there is no mock catalog or payment gateway.

1. Choose a published plan and billing cycle.
2. Enter owner and business details (the workspace slug identifies the tenant).
3. Review the current catalog price, terms and CAPTCHA in the final
   review/payment step, then call
   `POST /api/public/signup/checkout`. A successful server receipt confirms
   only provisioning of the tenant, owner and main branch; subscription state
   remains `pending_activation`.
4. The receipt link initiates the existing same-origin BFF login on the
   server-confirmed workspace host with the fixed return path
   `/dashboard/subscription`. The workspace route still enforces the owner's
   live permissions.
5. The payment section appears before order history. The signup choice is
   highlighted with its own order action if still offered. The owner can
   select another current published offer if needed. A discount code can
   be submitted only during order creation; a payment code is redeemed
   against the pending order. Only server-verified settlement can activate
   a subscription. The pending order shows server-confirmed gross, discount
   and net amounts. No payment code or discount is retained during signup.
6. After verified active subscription status, an owner with website management
   permission can continue to the existing website editor. Publication remains
   an explicit operation, not a side effect of purchase.

The legacy `promoCode` request field is sent as null by the UI and is not
persisted or applied by current backend signup. Existing legacy database rows
are not rewritten. Discount and payment codes must be entered in checkout.

No arbitrary callback URL, automatic order, gateway integration, or optimistic
payment result is introduced. Production HTTPS/BFF and both-provider acceptance
remain separate deployment checks.

Known validation failures return to the relevant wizard step (expired offer,
owner details, business details or reserved/occupied workspace slug). The
final step invalidates used CAPTCHA values and fetches a new challenge after
a CAPTCHA rejection; rate limits require a deliberate retry. Unknown transport,
server, or receipt outcomes stop repeated submission, clear password and
CAPTCHA fields, and show a recovery screen with the requested address explicitly
marked unconfirmed. A payment/login link is still available only after a
verified provisioning receipt.
