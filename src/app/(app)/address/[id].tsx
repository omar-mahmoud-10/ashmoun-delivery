import { useMutation, useQuery } from "convex/react";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator } from "react-native";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { AddressForm } from "@/components/address-form";
import { AppText } from "@/components/app-text";
import { Sheet } from "@/components/sheet";
import { errorMessage } from "@/lib/errors";
import { useSpecialAddress } from "@/lib/special-orders";
import { showToast } from "@/lib/toast";
import { colors } from "@/theme";

export default function EditAddress() {
  const { id, special } = useLocalSearchParams<{ id: string; special?: Id<"specialOrders"> }>();
  const setSpecialAddress = useSpecialAddress();
  const addresses = useQuery(api.addresses.mine);
  const remove = useMutation(api.addresses.remove);
  const restore = useMutation(api.addresses.restore);
  const address = addresses?.find((a) => a._id === id);

  async function onDelete({ _id, _creationTime, userId, ...fields }: Doc<"addresses">) {
    router.back();
    try {
      await remove({ addressId: _id });
    } catch (e) {
      return showToast({ message: errorMessage(e), icon: "alert-circle", tone: "error" });
    }
    showToast({
      message: "اتمسح العنوان",
      icon: "trash",
      action: {
        label: "تراجع",
        onPress: () =>
          void restore(fields).catch((e: unknown) => showToast({ message: errorMessage(e), icon: "alert-circle", tone: "error" })),
      },
    });
  }

  if (addresses === undefined) {
    return (
      <Sheet>
        <ActivityIndicator color={colors.primary} />
      </Sheet>
    );
  }
  if (address === undefined) {
    return (
      <Sheet>
        <AppText variant="title">العنوان ده مش موجود</AppText>
      </Sheet>
    );
  }
  return (
    <AddressForm
      key={address._id}
      title="تعديل العنوان"
      address={address}
      submitLabel="حفظ"
      onSaved={(addressId) => {
        router.back();
        if (special) return void setSpecialAddress(special, addressId);
        showToast({ message: "اتعدل العنوان", icon: "pencil" });
      }}
      onDelete={() => void onDelete(address)}
    />
  );
}
