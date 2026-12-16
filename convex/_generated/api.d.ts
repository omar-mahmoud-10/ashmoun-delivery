/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as addresses from "../addresses.js";
import type * as admin from "../admin.js";
import type * as adminCatalog from "../adminCatalog.js";
import type * as adminSpecialOrders from "../adminSpecialOrders.js";
import type * as auth from "../auth.js";
import type * as catalog from "../catalog.js";
import type * as crons from "../crons.js";
import type * as delivery from "../delivery.js";
import type * as home from "../home.js";
import type * as http from "../http.js";
import type * as lib_analytics from "../lib/analytics.js";
import type * as lib_delivery from "../lib/delivery.js";
import type * as lib_deliveryArea from "../lib/deliveryArea.js";
import type * as lib_drivers from "../lib/drivers.js";
import type * as lib_files from "../lib/files.js";
import type * as lib_home from "../lib/home.js";
import type * as lib_hours from "../lib/hours.js";
import type * as lib_orderKeys from "../lib/orderKeys.js";
import type * as lib_orderStatus from "../lib/orderStatus.js";
import type * as lib_orders from "../lib/orders.js";
import type * as lib_payment from "../lib/payment.js";
import type * as lib_phone from "../lib/phone.js";
import type * as lib_pricing from "../lib/pricing.js";
import type * as lib_search from "../lib/search.js";
import type * as lib_session from "../lib/session.js";
import type * as lib_sms from "../lib/sms.js";
import type * as lib_specialOrderThread from "../lib/specialOrderThread.js";
import type * as lib_specialOrders from "../lib/specialOrders.js";
import type * as lib_updateOrder from "../lib/updateOrder.js";
import type * as migrations from "../migrations.js";
import type * as orders from "../orders.js";
import type * as payments from "../payments.js";
import type * as push from "../push.js";
import type * as ratings from "../ratings.js";
import type * as reorder from "../reorder.js";
import type * as seed from "../seed.js";
import type * as specialOrders from "../specialOrders.js";
import type * as users from "../users.js";
import type * as verificationCodes from "../verificationCodes.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  addresses: typeof addresses;
  admin: typeof admin;
  adminCatalog: typeof adminCatalog;
  adminSpecialOrders: typeof adminSpecialOrders;
  auth: typeof auth;
  catalog: typeof catalog;
  crons: typeof crons;
  delivery: typeof delivery;
  home: typeof home;
  http: typeof http;
  "lib/analytics": typeof lib_analytics;
  "lib/delivery": typeof lib_delivery;
  "lib/deliveryArea": typeof lib_deliveryArea;
  "lib/drivers": typeof lib_drivers;
  "lib/files": typeof lib_files;
  "lib/home": typeof lib_home;
  "lib/hours": typeof lib_hours;
  "lib/orderKeys": typeof lib_orderKeys;
  "lib/orderStatus": typeof lib_orderStatus;
  "lib/orders": typeof lib_orders;
  "lib/payment": typeof lib_payment;
  "lib/phone": typeof lib_phone;
  "lib/pricing": typeof lib_pricing;
  "lib/search": typeof lib_search;
  "lib/session": typeof lib_session;
  "lib/sms": typeof lib_sms;
  "lib/specialOrderThread": typeof lib_specialOrderThread;
  "lib/specialOrders": typeof lib_specialOrders;
  "lib/updateOrder": typeof lib_updateOrder;
  migrations: typeof migrations;
  orders: typeof orders;
  payments: typeof payments;
  push: typeof push;
  ratings: typeof ratings;
  reorder: typeof reorder;
  seed: typeof seed;
  specialOrders: typeof specialOrders;
  users: typeof users;
  verificationCodes: typeof verificationCodes;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  posthog: import("@posthog/convex/events-only/_generated/component.js").ComponentApi<"posthog">;
};
