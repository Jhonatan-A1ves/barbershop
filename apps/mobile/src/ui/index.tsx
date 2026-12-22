import { duration, format, radius, space, type as typeScale } from '@barbershop/shared';
import * as Haptics from 'expo-haptics';
import type { LucideIcon } from 'lucide-react-native';
import { ArrowLeft, CircleAlert } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useEffect, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text as RNText,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Animated, {
  FadeIn,
  SlideInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, useWide } from './theme';

export * from './theme';

const fonts = {
  500: 'Manrope_500Medium',
  600: 'Manrope_600SemiBold',
  700: 'Manrope_700Bold',
  800: 'Manrope_800ExtraBold',
} as const;
type Tone = 'text' | 'muted' | 'gold' | 'dangerText' | 'successText' | 'warningText' | 'onGold';

export function Text({
  variant = 'body',
  weight,
  tone = 'text',
  style,
  center,
  children,
  ...rest
}: {
  variant?: keyof typeof typeScale;
  weight?: keyof typeof fonts;
  tone?: Tone;
  style?: StyleProp<TextStyle>;
  center?: boolean;
  children: ReactNode;
  numberOfLines?: number;
  accessibilityRole?: 'header' | 'alert';
  accessibilityLiveRegion?: 'polite';
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  const w = weight ?? (variant === 'hero' || variant === 'title' ? 800 : variant === 'heading' ? 700 : 500);
  return (
    <RNText
      maxFontSizeMultiplier={1.6}
      style={[
        typeScale[variant],
        { fontFamily: fonts[w], color: colors[tone], textAlign: center ? 'center' : undefined, fontVariant: ['tabular-nums'] },
        style,
      ]}
      {...rest}
    >
      {children}
    </RNText>
  );
}

export const haptic = {
  tap: () => Platform.OS !== 'web' && void Haptics.selectionAsync(),
  success: () => Platform.OS !== 'web' && void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  error: () => Platform.OS !== 'web' && void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
};

export function Button({
  title,
  onPress,
  kind = 'primary',
  loading,
  disabled,
  icon: Icon,
  style,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  icon?: LucideIcon;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const off = disabled || loading;
  const tone: Tone = kind === 'primary' ? 'onGold' : kind === 'danger' ? 'dangerText' : 'text';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: loading }}
      disabled={off}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={({ pressed }) => [
        {
          minHeight: 52,
          borderRadius: radius.md,
          paddingHorizontal: space.lg,
          flexDirection: 'row',
          gap: space.xs,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: off ? 0.45 : pressed ? 0.78 : 1,
        },
        kind === 'primary' && { backgroundColor: colors.gold },
        (kind === 'secondary' || kind === 'danger') && { borderWidth: 1, borderColor: colors.borderStrong },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={colors[tone]} /> : Icon ? <Icon size={19} color={colors[tone]} /> : null}
      <Text weight={700} tone={tone}>
        {title}
      </Text>
    </Pressable>
  );
}

export function IconButton({
  icon: Icon,
  label,
  onPress,
  badge,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  badge?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surface,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Icon size={20} color={colors.text} />
      {badge ? (
        <View
          style={{
            position: 'absolute',
            top: 10,
            right: 11,
            width: 9,
            height: 9,
            borderRadius: 5,
            backgroundColor: colors.gold,
            borderWidth: 1.5,
            borderColor: colors.surface,
          }}
        />
      ) : null}
    </Pressable>
  );
}

export function Field({
  label,
  error,
  hint,
  ref,
  ...input
}: TextInputProps & { label: string; error?: string; hint?: string; ref?: Ref<ComponentRef<typeof TextInput>> }) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text variant="small" weight={600} tone="muted">
        {label}
      </Text>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        selectionColor={colors.gold}
        maxFontSizeMultiplier={1.4}
        {...input}
        onFocus={(e) => (setFocused(true), input.onFocus?.(e))}
        onBlur={(e) => (setFocused(false), input.onBlur?.(e))}
        style={[
          {
            minHeight: 54,
            borderRadius: radius.md,
            borderWidth: 1.5,
            borderColor: error ? colors.danger : focused ? colors.gold : colors.border,
            backgroundColor: colors.surface,
            color: colors.text,
            paddingHorizontal: space.md,
            fontSize: 17,
            fontFamily: fonts[600],
          },
          Platform.OS === 'web' && ({ outlineStyle: 'none' } as object),
          input.style,
        ]}
      />
      {error ? (
        <Text variant="small" tone="dangerText" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="small" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

export function Badge({
  label,
  tone = 'muted',
}: {
  label: string;
  tone?: 'muted' | 'gold' | 'successText' | 'warningText' | 'dangerText';
}) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        backgroundColor: tone === 'gold' ? colors.goldSoft : colors.elevated,
        borderRadius: radius.sm,
        paddingHorizontal: 8,
        paddingVertical: 3,
        alignSelf: 'flex-start',
      }}
    >
      <Text variant="small" weight={700} tone={tone}>
        {label}
      </Text>
    </View>
  );
}

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const { colors } = useTheme();
  return (
    <View
      accessible={false}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.elevated,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text weight={800} tone="gold" style={{ fontSize: size * 0.36, lineHeight: size * 0.5 }}>
        {format.initials(name)}
      </Text>
    </View>
  );
}

export function Skeleton({
  height,
  width = '100%',
  round = radius.md,
}: {
  height: number;
  width?: ViewStyle['width'];
  round?: number;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (!reduced) pulse.value = withRepeat(withTiming(0.45, { duration: 800 }), -1, true);
  }, [pulse, reduced]);
  const animated = useAnimatedStyle(() => ({ opacity: pulse.value }));
  return (
    <Animated.View
      accessibilityLabel="Carregando"
      style={[{ height, width, borderRadius: round, backgroundColor: colors.surface }, animated]}
    />
  );
}

export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: space.xs, paddingVertical: space.xxl, paddingHorizontal: space.lg }}>
      <Icon size={30} color={colors.gold} strokeWidth={1.6} />
      <Text variant="heading" center style={{ marginTop: 4 }}>
        {title}
      </Text>
      <Text tone="muted" center style={{ maxWidth: 320 }}>
        {text}
      </Text>
      {action ? <View style={{ marginTop: space.sm }}>{action}</View> : null}
    </View>
  );
}
export const ErrorState = ({ error, retry }: { error: Error; retry: () => void }) => (
  <EmptyState
    icon={CircleAlert}
    title="Não carregou"
    text={error.message}
    action={<Button kind="secondary" title="Tentar de novo" onPress={retry} />}
  />
);

/** Tela rolável padrão: área segura, largura máxima, cabeçalho e atualização por gesto. */
export function Screen({
  title,
  back,
  right,
  children,
  footer,
  refresh,
  maxWidth = 560,
  tabs,
}: {
  title?: string;
  back?: boolean;
  right?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  refresh?: () => Promise<unknown>;
  maxWidth?: number;
  tabs?: boolean;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const column: ViewStyle = { width: '100%', maxWidth, alignSelf: 'center', paddingHorizontal: 20 };
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[
          column,
          { flexGrow: 1, paddingTop: space.sm, paddingBottom: space.xl + (tabs || footer ? 0 : insets.bottom), gap: space.lg },
        ]}
        refreshControl={
          refresh ? (
            <RefreshControl
              tintColor={colors.gold}
              colors={[colors.gold]}
              refreshing={refreshing}
              onRefresh={() => (setRefreshing(true), void refresh().finally(() => setRefreshing(false)))}
            />
          ) : undefined
        }
      >
        {title || back ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 }}>
            {back ? (
              <IconButton
                icon={ArrowLeft}
                label="Voltar"
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              />
            ) : null}
            {title ? (
              <Text variant={back ? 'heading' : 'title'} accessibilityRole="header" style={{ flex: 1 }}>
                {title}
              </Text>
            ) : null}
            {right}
          </View>
        ) : null}
        {children}
      </ScrollView>
      {footer ? (
        <View style={[column, { paddingTop: space.sm, paddingBottom: Math.max(insets.bottom, space.md) }]}>{footer}</View>
      ) : null}
    </SafeAreaView>
  );
}

export function Sheet({
  open,
  onClose,
  children,
  label,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  label: string;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const wide = useWide();
  return (
    <Modal visible={open} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View
        entering={reduced ? undefined : FadeIn.duration(duration.fast)}
        style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: wide ? 'center' : 'flex-end', alignItems: 'center' }}
      >
        <Pressable
          accessibilityLabel="Fechar"
          onPress={onClose}
          style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
        />
        <Animated.View
          accessibilityViewIsModal
          accessibilityLabel={label}
          entering={reduced ? undefined : SlideInDown.duration(duration.base)}
          style={{
            width: '100%',
            maxWidth: 480,
            backgroundColor: colors.surface,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            borderBottomLeftRadius: wide ? radius.xl : 0,
            borderBottomRightRadius: wide ? radius.xl : 0,
            padding: space.lg,
            paddingBottom: space.lg + insets.bottom,
            gap: space.md,
          }}
        >
          {children}
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={{ flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.md, padding: 4 }}
    >
      {options.map((o) => (
        <Pressable
          key={o.value}
          accessibilityRole="tab"
          accessibilityState={{ selected: o.value === value }}
          onPress={() => (haptic.tap(), onChange(o.value))}
          style={{
            flex: 1,
            minHeight: 40,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 9,
            backgroundColor: o.value === value ? colors.elevated : 'transparent',
          }}
        >
          <Text variant="small" weight={700} tone={o.value === value ? 'text' : 'muted'}>
            {o.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Row({
  title,
  subtitle,
  right,
  icon: Icon,
  onPress,
  last,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  icon?: LucideIcon;
  onPress?: () => void;
  last?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        minHeight: 60,
        paddingVertical: 10,
        borderBottomWidth: last ? 0 : 1,
        borderBottomColor: colors.border,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {Icon ? <Icon size={20} color={colors.muted} strokeWidth={1.8} /> : null}
      <View style={{ flex: 1, gap: 1 }}>
        <Text weight={600}>{title}</Text>
        {subtitle ? (
          <Text variant="small" tone="muted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </Pressable>
  );
}
