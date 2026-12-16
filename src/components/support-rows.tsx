import { LinkRow } from "@/components/link-row";
import { SUPPORT_PHONE } from "@/constants";
import { callSupport, messageSupport } from "@/lib/links";

export function SupportRows({ message }: { message?: string }) {
  return (
    <>
      <LinkRow icon="logo-whatsapp" title="كلمنا واتساب" subtitle="مشكلة في طلب؟ بنرد بسرعة" onPress={() => messageSupport(message)} />
      <LinkRow icon="call" title="اتصل بينا" subtitle={SUPPORT_PHONE} onPress={callSupport} />
    </>
  );
}
