# توصيل بركة السبع — Birket El Sab Delivery

Order-delivery app for the city of Birket El Sab (Menoufia). Customers order from local shops and pay in cash, by cash wallet or by InstaPay. Admins run orders, payments, drivers, delivery settings and menus from the same app.

The customer flow: anyone can browse shops and fill a cart; sign-in (phone, then a 6-digit code, then a name the first time) is asked at checkout, the address only when ordering, and placing an order opens its tracking page. Customers can add a note to each dish, rate each shop in a delivered order and order it again.

Expo SDK 58 (Expo Router, TypeScript), Convex (database, functions, auth), and EAS (builds and updates). The app is Arabic-only and right-to-left.

## MVP rules
- **Payment:** the order's total decides when it is paid. Admins set the limit (500 EGP at first) and the wallet number and InstaPay address that receive the money under طرق الدفع, and can refuse either method per shop. While neither account is on, every order is cash on delivery.
  - **Below the limit:** cash, cash wallet or InstaPay when the driver arrives. Whoever delivers the order records how it was really paid.
  - **At the limit or above:** a transfer right after ordering. The customer says which number or address sent it, and an admin who finds the money confirms the order. Until then the order can't be confirmed or leave with a driver. When less money arrives, the order keeps it and asks the customer for the rest. An admin can also record a transfer the customer never reported, and the customer can switch between wallet and InstaPay until money is on its way. A cart whose shops share no transfer method can't be ordered.
  - **Refunds:** when a paid order is cancelled, returned or loses a shop, the dashboard shows what to send back and to whom until an admin records it. Money moves outside the app, in the wallet and InstaPay apps.
- **Delivery area:** one area, one fee (10 EGP in the seed). The area is the city boundary from OpenStreetMap, in `convex/lib/deliveryArea.ts`. An address pinned outside it can't be saved or ordered to; an address without a pin isn't checked, so staff cancel the rare order from outside. The area line is `DELIVERY_AREA` in `src/constants.ts`.
- **Delivery settings:** the fee, a fee for each extra shop in an order, the minutes a driver needs (15 in the seed) and a switch that pauses all ordering. Admins edit them under Delivery settings. Tracking shows the expected arrival: the slowest shop's preparation minutes plus the delivery minutes, counted from when the order is confirmed.
- **Support:** one number, `SUPPORT_PHONE` in `src/constants.ts`, takes calls and WhatsApp messages from the Home help button, the account tab and the order page. While it is empty, the button and those rows stay hidden.
- **Several shops per order:** the cart can hold items from any number of shops, and one driver collects them all. The delivery fee is the base fee plus the extra-shop fee for every shop after the first. Until the order leaves with the driver, an admin can remove a shop that can't prepare its part: its items come off, the totals are recalculated and the customer gets a push.
- **Order statuses:** تم الإنشاء → مؤكد → مع المندوب → تم التسليم / مرتجع. An order can also be cancelled (ملغي) before it reaches the driver. Customers can cancel only while the order is still تم الإنشاء.
- **Shop hours:** shops open and close automatically from their weekly hours in Cairo time. Admins can also pause a shop.
- **Special orders ("اطلب أي حاجة"):** customers ask for anything outside the catalog in a chat, with text, up to 4 photos or a voice note. Staff accept and pick a driver in one step, and the request opens in the driver's WhatsApp chat. The driver buys it and phones in the price; typing that price adds the normal delivery fee, sends the order on its way and tells the customer how much cash to prepare. While the driver has the order, an admin can correct a mistyped price, and the customer is told the new total. Customers never approve a price and can cancel only until staff accept. The service has its own weekly hours and pause, under مواعيد الطلبات الخاصة, and stays closed until an admin saves them. The seed opens it every day. Pausing delivery closes it too.

## Run locally
The backend runs on your machine, so testing uses none of the Convex plan's monthly allowance:
```sh
pnpm install
pnpm exec convex deployment create erensafty:ashmoun-delivery:local --select   # writes .env.local
pnpm exec convex dev            # leave it running, and use a second terminal for the rest
pnpm exec convex env list --deployment dev --include-values | pnpm exec convex env set   # copies the auth keys from the shared dev backend
pnpm exec convex run seed:run   # delivery settings, drivers, the demo catalog and Home banners and sections (skips what exists)
pnpm start                      # press w for web, or open a dev build
```

Each checkout gets its own empty backend. The Android emulator reaches it, and Metro, through the ports in `EXPO_PUBLIC_CONVEX_URL` and `pnpm start`:
```sh
adb reverse tcp:3210 tcp:3210
adb reverse tcp:8081 tcp:8081
```

The shared dev backend serves the `preview` builds and the hosted web preview.

Convex Auth needs these deployment env vars: `JWT_PRIVATE_KEY`, `JWKS` and `SITE_URL`. See https://labs.convex.dev/auth/setup.

The demo catalog and Home content live in `convex/seed.ts`, and their photos and promo banners in `seed/images/`. The seed downloads the photos from this repo on GitHub, so they must be pushed first. A deployment that has a catalog but an empty Home gets only the Home banners and sections. To replace an existing catalog, which deletes its shops, menus, Home banners and sections, and their photos:
```sh
pnpm exec convex run seed:run '{"replace": true}'            # photos from main
pnpm exec convex run seed:run '{"replace": true, "ref": "my-branch"}'
```

Home shows a category's cut-out picture, or its photo when it has none. To add the demo cut-outs to a catalog seeded before they existed, without changing anything else:
```sh
pnpm exec convex run seed:addCutouts
```

Demo photos are WebP, at most 1000 px wide for banners, 800 px for shops and categories and 640 px for products, because Convex's free plan allows 1 GB of downloads a month across every deployment. To swap the larger JPEGs on a deployment seeded before that, without touching anything else:
```sh
pnpm exec convex run migrations:shrinkDemoPhotos
```

### Make an admin
Sign up in the app, then run:
```sh
pnpm exec convex run admin:promote '{"phone":"01xxxxxxxxx"}'
```
Admins get "لوحة التحكم" under حسابي.

### Password reset codes
No SMS provider is connected yet. `convex/lib/sms.ts` writes each reset code to the Convex logs (Dashboard → Logs, search `sms:not-configured`). Swap in a real provider there.

## Checks
```sh
pnpm typecheck
pnpm lint
pnpm test        # vitest + convex-test
```

## CI
GitHub Actions in `.github/workflows/ci.yml`, on Blacksmith runners: `blacksmith-4vcpu-ubuntu-2404` for checks and deploy, `blacksmith-2vcpu-ubuntu-2404` for bundle:
- **Every PR and push to `main`:** typecheck (with generated typed routes), lint and tests. PRs also bundle Android in a parallel job; on `main` the deploy's bundle covers it. `node_modules` is cached by lockfile, and Metro's cache carries over between commits.
- **Push to `main`, once the checks pass:** the Android fingerprint decides what ships. When no downloadable `preview` build has it (the native layer changed), the runner builds the APK with `eas build --local` and adds it to EAS, where testers install it from the build page. When an earlier `preview` build has it, `eas update` publishes to channel `preview`. A newer push cancels a running deploy.
- **Push to `main`, once the checks pass, in parallel:** the web app is exported with the `preview` environment and deployed to EAS Hosting under the `preview` alias, https://ashmoun-delivery--preview.expo.app. The production site, https://ashmoun-delivery.expo.app, stays a manual `eas deploy --prod`.
- The `EXPO_TOKEN` secret belongs to the Expo robot `github-ci-ashmoun-delivery`.

## EAS
- **Project:** `@mohamed_safty/ashmoun-delivery`.
- **Build profiles (`eas.json`):**
  - `development`: dev client;
  - `preview`: internal Android APK and iOS ad-hoc;
  - `production`: store builds.
- **`EXPO_PUBLIC_CONVEX_URL`:** an EAS environment variable. `development` and `preview` point at the Convex dev deployment; `production` points at the production deployment.
- **Runtime version:** the fingerprint (`runtimeVersion.policy` in `app.json`), so an update reaches only builds with the same native layer.

```sh
pnpm dlx eas-cli build -p android --profile preview   # installable APK
pnpm dlx eas-cli update --channel preview --environment preview   # over-the-air JS update
```

iOS builds and store submission need an Apple Developer account. Play Store submission needs a Google Play Console account.

## Production backend
The production Convex deployment lives in the same Convex project. It has its own auth keys and seed data.

```sh
pnpm exec convex deploy                                        # push functions + schema after backend changes
pnpm exec convex run --prod admin:promote '{"phone":"01xxxxxxxxx"}'
pnpm exec convex env list --prod                               # JWT_PRIVATE_KEY, JWKS, SITE_URL
```

Run `convex deploy` before publishing an EAS build or update that depends on new backend functions.

## Analytics
Usage goes to PostHog EU Cloud, project [403772](https://eu.posthog.com/project/403772). With no token set, the app and the backend send nothing.

- **From the app:** when it opens or goes to the background, screens by route pattern, `shop viewed`, `dish added to cart` and `signed in`.
- **From Convex:** `order placed` and `order status changed`, for cart and special orders, under the customer's user id.
- **Never sent:** names, phone numbers, addresses, pins, notes, chat messages, photos and voice notes. Keep it that way when adding an event.
- Every event carries `environment`, and admins carry `is_admin`, so reports can leave out testing and the team.

| Where | Variables |
| --- | --- |
| App: `.env.local`, or an EAS environment | `EXPO_PUBLIC_POSTHOG_PROJECT_TOKEN`, `EXPO_PUBLIC_POSTHOG_ENVIRONMENT` |
| Backend: `convex env set` | `POSTHOG_PROJECT_TOKEN`, `POSTHOG_ENVIRONMENT` |

The environment is `development`, `preview` or `production`.

## Privacy pages
GitHub Pages serves `docs/` from `main`: the [privacy policy](https://ashmoun-delivery.github.io/ashmoun-delivery/privacy/) and the [delete-account page](https://ashmoun-delivery.github.io/ashmoun-delivery/delete-account/). Google Play links to both. When the app collects or shares something new, update the policy and its date in the same PR.

## Push notifications
Every admin status change sends an Expo push to the customer's devices, and so does a staff reply in a special order. New orders of both kinds and customer messages push to admins. Fifteen minutes after a send, the backend reads Expo's delivery receipts: it forgets devices that are gone, and any other failure shows as a failed `push:checkReceipts` in the Convex logs.

Push needs a dev or preview build, on a phone or on an Android emulator with Google Play. Android goes through the Firebase project `ashmoun-delivery-b6e95`: `google-services.json` is in the repo (it holds no secret), and the FCM V1 service account key is on EAS (`eas credentials`).
