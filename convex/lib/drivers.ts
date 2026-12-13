import { normalizePhone } from "./phone";

export const MAX_DRIVER_NAME = 40;

type DriverCheck = { kind: "ok"; name: string; phone: string } | { kind: "bad"; field: "name" | "phone"; message: string };

export function checkDriver(typed: { name: string; phone: string }): DriverCheck {
  const name = typed.name.trim();
  if (name.length < 2) return { kind: "bad", field: "name", message: "اكتب اسم المندوب" };
  if (name.length > MAX_DRIVER_NAME) return { kind: "bad", field: "name", message: `الاسم لازم يكون ${MAX_DRIVER_NAME} حرف بالكتير` };
  const phone = normalizePhone(typed.phone);
  if (phone === null) return { kind: "bad", field: "phone", message: "رقم الموبايل غير صحيح" };
  return { kind: "ok", name, phone };
}
