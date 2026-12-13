import { router, useLocalSearchParams } from "expo-router";
import type { Id } from "@/convex/_generated/dataModel";
import { AddressForm } from "@/components/address-form";
import { useSpecialAddress } from "@/lib/special-orders";
import { showToast } from "@/lib/toast";

export default function NewAddress() {
  const { from, special } = useLocalSearchParams<{ from?: string; special?: Id<"specialOrders"> }>();
  const setSpecialAddress = useSpecialAddress();
  const checkout = from === "checkout";
  return (
    <AddressForm
      title={checkout ? "هنوصلك فين؟" : "عنوان جديد"}
      submitLabel={checkout ? "حفظ وكمل للطلب" : "حفظ"}
      onSaved={(addressId) => {
        router.back();
        if (special) return void setSpecialAddress(special, addressId);
        if (!checkout) showToast({ message: "اتحفظ العنوان، هنوصل طلبك للعنوان ده", icon: "location" });
      }}
    />
  );
}
