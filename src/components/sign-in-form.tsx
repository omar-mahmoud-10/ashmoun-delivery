import Ionicons from "@expo/vector-icons/Ionicons";
import { useAuthActions } from "@convex-dev/auth/react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState, type ComponentRef, type PropsWithChildren } from "react";
import { Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import Animated, { css, Easing, FadeInLeft, FadeInRight, LayoutAnimationConfig, useReducedMotion } from "react-native-reanimated";
import { api } from "@/convex/_generated/api";
import { normalizePhone, toLatinDigits } from "@/convex/lib/phone";
import { posthog } from "@/lib/analytics";
import { errorMessage } from "@/lib/errors";
import { useNow } from "@/lib/use-now";
import { colors, fonts, radius, space } from "@/theme";
import { AppText } from "./app-text";
import { Button } from "./button";
import { Dots } from "./dots";
import { Sheet } from "./sheet";
import { TextField, webNoOutline } from "./text-field";

const CODE_LENGTH = 6;
const RESEND_AFTER_S = 60;
const STEP_COUNT = 3;
const CODE_MAX_AGE_MS = 10 * 60_000;
const easeOut = Easing.bezier(0.23, 1, 0.32, 1);

export function SignInForm({ ordering }: { ordering: boolean }) {
  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  return (
    <Sheet>
      <LayoutAnimationConfig skipEntering>
        {!isAuthenticated ? (
          <PhoneCodeForm ordering={ordering} />
        ) : me?.name === "" ? (
          <NameForm ordering={ordering} />
        ) : (
          <Dots color={colors.primary} size={8} />
        )}
      </LayoutAnimationConfig>
    </Sheet>
  );
}

type Sent = { phone: string; sentAt: number };
type Step = { kind: "phone"; sent?: Sent } | ({ kind: "code"; resent: boolean } & Sent);

const SENT_KEY = "sign-in-sent";
// A phone browser can reload the page while the customer is away reading the message.
let lastSent = Platform.OS === "web" ? storedSent() : null;

function storedSent(): Sent | null {
  const stored: unknown = JSON.parse(sessionStorage.getItem(SENT_KEY) ?? "null");
  if (typeof stored !== "object" || stored === null || !("phone" in stored) || !("sentAt" in stored)) return null;
  const { phone, sentAt } = stored;
  return typeof phone === "string" && typeof sentAt === "number" ? { phone, sentAt } : null;
}

function rememberSent(sent: Sent | null) {
  lastSent = sent;
  if (Platform.OS !== "web") return;
  if (sent) sessionStorage.setItem(SENT_KEY, JSON.stringify(sent));
  else sessionStorage.removeItem(SENT_KEY);
}

function live(sent: Sent | null | undefined) {
  return sent && Date.now() - sent.sentAt < CODE_MAX_AGE_MS ? sent : undefined;
}

function parsePhone(input: string) {
  return normalizePhone(input) ?? normalizePhone(`0${input}`);
}

function phoneDigits(input: string) {
  const digits = toLatinDigits(input).replace(/\D/g, "").replace(/^(00)?20/, "");
  return digits.length <= (digits.startsWith("0") ? 11 : 10) ? digits : null;
}

// Isolated left-to-right, or the RTL line would reverse the digit groups.
function spaced(phone: string) {
  return `⁦${phone.slice(0, 3)} ${phone.slice(3, 7)} ${phone.slice(7)}⁩`;
}

function PhoneCodeForm({ ordering }: { ordering: boolean }) {
  const { signIn } = useAuthActions();
  const [step, setStep] = useState<Step>(() => {
    const sent = live(lastSent);
    return sent ? { kind: "code", ...sent, resent: false } : { kind: "phone" };
  });
  const [phone, setPhone] = useState(() => live(lastSent)?.phone.slice(1) ?? "");
  const [phoneFocused, setPhoneFocused] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function send(normalized: string) {
    setError(null);
    setSubmitting(true);
    try {
      await signIn("phone", { phone: normalized });
      const sent = { phone: normalized, sentAt: Date.now() };
      rememberSent(sent);
      setCode("");
      setStep({ kind: "code", ...sent, resent: step.kind === "code" });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSubmitting(false);
    }
  }

  function requestCode() {
    if (submitting) return;
    const normalized = parsePhone(phone);
    if (!normalized) return setError("رقم الموبايل غير صحيح");
    const sent = step.kind === "phone" ? live(step.sent) : undefined;
    if (sent?.phone === normalized) return setStep({ kind: "code", ...sent, resent: false });
    void send(normalized);
  }

  async function verify(sentTo: string, value: string) {
    if (submitting || value.length !== CODE_LENGTH) return;
    setError(null);
    setSubmitting(true);
    try {
      await signIn("phone", { phone: sentTo, code: value });
      rememberSent(null);
      posthog?.capture("signed in", { ordering });
    } catch (e) {
      setError(errorMessage(e, "الكود غلط أو انتهى، جرب تاني أو اطلب كود جديد"));
      setCode("");
      setSubmitting(false);
    }
  }

  if (step.kind === "phone") {
    const reuse = live(step.sent)?.phone === parsePhone(phone);
    return (
      <StepView step={1} back={step.sent !== undefined}>
        <View>
          <AppText variant="title">ادخل برقم موبايلك</AppText>
          <AppText tone="muted">
            {ordering ? "هنبعتلك كود في رسالة ونكمل طلبك على طول." : "هنبعتلك كود من 6 أرقام في رسالة. مفيش كلمة مرور."}
          </AppText>
        </View>
        <View style={[styles.phoneField, phoneFocused && styles.focused, error !== null && styles.invalid]}>
          <View style={styles.countryCode}>
            <AppText variant="subtitle" style={styles.ltr}>
              +20
            </AppText>
          </View>
          <TextInput
            accessibilityLabel="رقم الموبايل"
            placeholder="10 xxxx xxxx"
            placeholderTextColor={colors.placeholder}
            cursorColor={colors.primary}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            autoFocus
            value={phone}
            onChangeText={(text) => {
              const digits = phoneDigits(text);
              if (digits === null) return;
              setError(null);
              setPhone(digits);
            }}
            onFocus={() => setPhoneFocused(true)}
            onBlur={() => setPhoneFocused(false)}
            onSubmitEditing={requestCode}
            style={[styles.phoneInput, webNoOutline]}
          />
        </View>
        {error ? <ErrorLine message={error} /> : null}
        <Button label={reuse ? "كمل بالكود اللي وصلك" : "ابعتلي الكود"} busy={submitting && "بنبعت الكود"} onPress={requestCode} />
      </StepView>
    );
  }

  return (
    <StepView step={2}>
      <View>
        <AppText variant="title">اكتب الكود</AppText>
        <View style={styles.sentTo}>
          <AppText tone="muted">بعتناه على {spaced(step.phone)}</AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="تعديل الرقم"
            onPress={() => {
              setError(null);
              setStep({ kind: "phone", sent: { phone: step.phone, sentAt: step.sentAt } });
            }}
            hitSlop={12}
            style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
            <AppText variant="caption" tone="primaryInk" style={styles.bold}>
              تعديل
            </AppText>
          </Pressable>
        </View>
      </View>
      <CodeBoxes
        value={code}
        invalid={error !== null}
        onChangeText={(text) => {
          const digits = toLatinDigits(text).replace(/\D/g, "").slice(0, CODE_LENGTH);
          setError(null);
          setCode(digits);
          if (digits.length === CODE_LENGTH) void verify(step.phone, digits);
        }}
      />
      {submitting ? <Dots color={colors.primary} size={8} /> : null}
      {error ? <ErrorLine message={error} /> : null}
      {step.resent && !error ? (
        <AppText variant="caption" tone="muted" style={styles.center}>
          بعتنا كود جديد
        </AppText>
      ) : null}
      <Resend sentAt={step.sentAt} disabled={submitting} onPress={() => void send(step.phone)} />
    </StepView>
  );
}

function StepView({ step, back = false, children }: PropsWithChildren<{ step: number; back?: boolean }>) {
  const reduceMotion = useReducedMotion();
  const slide = back ? FadeInRight : FadeInLeft;
  const form = useRef<ComponentRef<typeof View>>(null);

  // On web, Reanimated hides an entering view until its animation starts, and a browser can't focus a hidden field.
  useEffect(() => {
    const element: unknown = form.current;
    if (Platform.OS !== "web" || !(element instanceof HTMLElement)) return;
    const focusField = () => element.querySelector("input")?.focus();
    focusField();
    if (element.contains(document.activeElement)) return;
    element.addEventListener("animationstart", focusField, { once: true });
    return () => element.removeEventListener("animationstart", focusField);
  }, [step]);

  return (
    <View ref={form} style={styles.form}>
      <View accessible accessibilityLabel={`خطوة ${step} من ${STEP_COUNT}`} style={styles.dots}>
        {Array.from({ length: STEP_COUNT }, (_, i) => (
          <View key={i} style={[styles.dot, i + 1 < step && styles.dotDone, i + 1 === step && styles.dotCurrent]} />
        ))}
      </View>
      <Animated.View
        key={step}
        entering={reduceMotion ? undefined : slide.duration(240).easing(easeOut)}
        style={styles.form}>
        {children}
      </Animated.View>
    </View>
  );
}

function CodeBoxes({ value, invalid, onChangeText }: { value: string; invalid: boolean; onChangeText: (text: string) => void }) {
  const [focused, setFocused] = useState(false);
  const reduceMotion = useReducedMotion();
  const active = Math.min(value.length, CODE_LENGTH - 1);
  return (
    <View style={styles.boxes}>
      {Array.from({ length: CODE_LENGTH }, (_, i) => {
        const current = focused && i === active;
        return (
          <View key={i} style={[styles.box, current && styles.boxCurrent, invalid && styles.invalid]}>
            {value[i] ? (
              <AppText style={styles.digit}>{value[i]}</AppText>
            ) : current ? (
              <Animated.View style={[boxMotion.caret, !reduceMotion && boxMotion.blink]} />
            ) : null}
          </View>
        );
      })}
      <TextInput
        accessibilityLabel="الكود"
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete={Platform.select({ android: "sms-otp", default: "one-time-code" })}
        autoFocus
        caretHidden
        value={value}
        selection={{ start: value.length, end: value.length }}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[StyleSheet.absoluteFill, styles.hiddenInput, webNoOutline]}
      />
    </View>
  );
}

function ErrorLine({ message }: { message: string }) {
  return (
    <View style={styles.error} accessibilityLiveRegion="polite">
      <Ionicons name="alert-circle" size={18} color={colors.danger} />
      <AppText variant="caption" tone="dangerInk" style={styles.flex}>
        {message}
      </AppText>
    </View>
  );
}

function Resend({ sentAt, disabled, onPress }: { sentAt: number; disabled: boolean; onPress: () => void }) {
  const now = useNow(1000);
  const left = Math.min(RESEND_AFTER_S, Math.max(0, RESEND_AFTER_S - Math.floor((now - sentAt) / 1000)));
  if (left > 0) {
    return (
      <AppText variant="caption" tone="muted" style={styles.center}>
        ابعت تاني بعد {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
      </AppText>
    );
  }
  return <Button kind="secondary" label="ابعت الكود تاني" disabled={disabled} onPress={onPress} />;
}

function NameForm({ ordering }: { ordering: boolean }) {
  const saveName = useMutation(api.users.setName);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    if (submitting) return;
    if (name.trim().length < 2) return setError("اكتب اسمك");
    setError(null);
    setSubmitting(true);
    try {
      await saveName({ name });
    } catch (e) {
      setError(errorMessage(e));
      setSubmitting(false);
    }
  }

  return (
    <StepView step={3}>
      <View>
        <AppText variant="title">اسمك إيه؟</AppText>
        <AppText tone="muted">مرة واحدة بس، عشان المندوب يعرف يسأل عليك.</AppText>
      </View>
      <TextField
        label="الاسم"
        placeholder="اكتب اسمك"
        autoComplete="name"
        textContentType="name"
        autoFocus
        maxLength={50}
        value={name}
        onChangeText={(text) => {
          setError(null);
          setName(text);
        }}
        onSubmitEditing={submit}
      />
      {error ? <ErrorLine message={error} /> : null}
      <Button label={ordering ? "كمل للعنوان" : "كمل"} busy={submitting && "بنحفظ"} onPress={submit} />
    </StepView>
  );
}

const BOX_SIZE = 50;

const styles = StyleSheet.create({
  form: { gap: space.lg },
  flex: { flex: 1 },
  bold: { fontFamily: fonts.bold },
  center: { alignSelf: "center", textAlign: "center" },
  ltr: { writingDirection: "ltr" },
  pressed: { opacity: 0.6 },
  dots: { flexDirection: "row", gap: space.xs },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.border },
  dotDone: { backgroundColor: colors.primary, opacity: 0.45 },
  dotCurrent: { width: 20, backgroundColor: colors.primary },
  phoneField: {
    writingDirection: "ltr",
    flexDirection: "row",
    alignItems: "stretch",
    minHeight: 54,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  countryCode: {
    justifyContent: "center",
    paddingHorizontal: space.lg,
    borderRightWidth: 1,
    borderRightColor: colors.border,
    backgroundColor: colors.background,
  },
  phoneInput: {
    flex: 1,
    paddingHorizontal: space.lg,
    fontFamily: fonts.semibold,
    fontSize: 18,
    color: colors.ink,
    textAlign: "left",
    writingDirection: "ltr",
  },
  focused: { borderColor: colors.primary },
  invalid: { borderColor: colors.danger },
  sentTo: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm },
  edit: {
    minHeight: 28,
    justifyContent: "center",
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
  },
  boxes: { writingDirection: "ltr", flexDirection: "row", justifyContent: "space-between", gap: space.sm },
  box: {
    flex: 1,
    maxWidth: BOX_SIZE,
    height: BOX_SIZE + 6,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  boxCurrent: { borderColor: colors.primary, boxShadow: `0 0 0 3px ${colors.primarySoft}` },
  digit: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 34, writingDirection: "ltr" },
  hiddenInput: { opacity: 0, color: "transparent" },
  error: { flexDirection: "row", alignItems: "center", gap: space.xs },
});

const boxMotion = css.create({
  caret: { width: 2, height: 24, borderRadius: 1, backgroundColor: colors.primary },
  blink: {
    animationName: { "0%": { opacity: 1 }, "50%": { opacity: 1 }, "51%": { opacity: 0 }, "100%": { opacity: 0 } },
    animationDuration: "1s",
    animationIterationCount: "infinite",
    animationTimingFunction: "linear",
  },
});
