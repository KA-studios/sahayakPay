import { Tabs, usePathname, useRouter } from 'expo-router';
import {
  ChartNoAxesColumn,
  House,
  Mic,
  ShieldCheck,
  UserRound,
  Wallet,
} from 'lucide-react-native';
import { Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText } from '../../src/components/ui/AppText';
import { useTheme } from '../../src/theme/useTheme';

const TAB_ITEMS = [
  { name: 'index', href: '/(tabs)', key: 'nav.home', Icon: House },
  { name: 'wallet', href: '/(tabs)/wallet', key: 'nav.wallet', Icon: Wallet },
  { name: 'insights', href: '/(tabs)/insights', key: 'nav.insights', Icon: ChartNoAxesColumn },
  { name: 'shield', href: '/(tabs)/shield', key: 'nav.shield', Icon: ShieldCheck },
  { name: 'profile', href: '/(tabs)/profile', key: 'nav.profile', Icon: UserRound },
];

export default function TabsLayout() {
  const { t } = useTranslation();
  const { colors, spacing, radii, minTouchTarget } = useTheme();
  const { width } = useWindowDimensions();
  const router = useRouter();
  const pathname = usePathname();
  const isDesktopWeb = Platform.OS === 'web' && width >= 1024;

  return (
    <View style={[styles.shell, { backgroundColor: colors.backgroundDefault }]}>
      {isDesktopWeb ? (
        <View
          style={[
            styles.sidebar,
            {
              backgroundColor: colors.surfaceDefault,
              borderRightColor: colors.borderDefault,
              padding: spacing.md,
            },
          ]}
        >
          <View style={[styles.brandHeader, { marginBottom: spacing.lg }]}>
            <View style={[styles.brandBadge, { backgroundColor: colors.brandPrimary, borderRadius: radii.button }]}>
              <ShieldCheck size={18} color="#FFFFFF" />
            </View>
            <AppText variant="title" color={colors.brandPrimary} style={styles.brandText}>
              {t('app.name')}
            </AppText>
          </View>

          <View style={{ gap: spacing.xs, flex: 1 }}>
            {TAB_ITEMS.map(({ name, href, key, Icon }) => {
              const active =
                name === 'index'
                  ? pathname === '/' || pathname === '/(tabs)'
                  : pathname.endsWith(`/${name}`);
              return (
                <Pressable
                  key={name}
                  accessibilityRole="link"
                  accessibilityLabel={t(key)}
                  onPress={() => router.push(href)}
                  style={[
                    styles.sidebarItem,
                    {
                      minHeight: minTouchTarget,
                      borderRadius: radii.button,
                      paddingHorizontal: spacing.sm,
                      backgroundColor: active ? colors.brandSecondary : 'transparent',
                    },
                  ]}
                >
                  <Icon size={20} color={active ? colors.brandPrimary : colors.textSecondary} />
                  <AppText
                    variant="bodyLarge"
                    color={active ? colors.brandPrimary : colors.textPrimary}
                    style={[styles.sidebarLabel, active && styles.activeLabel]}
                  >
                    {t(key)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('nav.voice')}
            onPress={() => router.push('/voice')}
            style={[
              styles.voiceSidebarBtn,
              {
                minHeight: minTouchTarget,
                borderRadius: radii.button,
                backgroundColor: colors.brandPrimary,
                paddingHorizontal: spacing.md,
              },
            ]}
          >
            <Mic size={20} color="#FFFFFF" />
            <AppText variant="button" color="#FFFFFF" style={styles.voiceBtnText}>
              {t('nav.voice')}
            </AppText>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.content}>
        <Tabs
          screenOptions={{
            headerShown: false,
            tabBarActiveTintColor: colors.brandPrimary,
            tabBarInactiveTintColor: colors.textSecondary,
            tabBarStyle: isDesktopWeb
              ? { display: 'none' }
              : {
                  backgroundColor: colors.surfaceDefault,
                  borderTopColor: colors.borderDefault,
                  borderTopWidth: 1,
                  height: 64,
                  paddingBottom: 8,
                  paddingTop: 6,
                },
            tabBarLabelStyle: {
              fontSize: 12,
              fontWeight: '500',
            },
          }}
        >
          <Tabs.Screen
            name="index"
            options={{
              title: t('nav.home'),
              tabBarIcon: ({ color, size }) => <House color={color} size={size} />,
            }}
          />
          <Tabs.Screen
            name="wallet"
            options={{
              title: t('nav.wallet'),
              tabBarIcon: ({ color, size }) => <Wallet color={color} size={size} />,
            }}
          />
          <Tabs.Screen
            name="insights"
            options={{
              title: t('nav.insights'),
              tabBarIcon: ({ color, size }) => <ChartNoAxesColumn color={color} size={size} />,
            }}
          />
          <Tabs.Screen
            name="shield"
            options={{
              title: t('nav.shield'),
              tabBarIcon: ({ color, size }) => <ShieldCheck color={color} size={size} />,
            }}
          />
          <Tabs.Screen
            name="profile"
            options={{
              title: t('nav.profile'),
              tabBarIcon: ({ color, size }) => <UserRound color={color} size={size} />,
            }}
          />
        </Tabs>

        {!isDesktopWeb ? (
          <Pressable
            testID="voice-fab"
            accessibilityRole="button"
            accessibilityLabel={t('nav.voice')}
            onPress={() => router.push('/voice')}
            style={[
              styles.voiceFab,
              {
                backgroundColor: colors.brandPrimary,
                borderColor: colors.surfaceDefault,
              },
            ]}
          >
            <Mic size={24} color="#FFFFFF" />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    flexDirection: 'row',
  },
  sidebar: {
    width: 248,
    borderRightWidth: 1,
  },
  brandHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandBadge: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: {
    marginLeft: 10,
    fontWeight: '700',
  },
  sidebarItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sidebarLabel: {
    marginLeft: 12,
  },
  activeLabel: {
    fontWeight: '600',
  },
  voiceSidebarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceBtnText: {
    marginLeft: 8,
    fontWeight: '600',
  },
  content: {
    flex: 1,
  },
  voiceFab: {
    position: 'absolute',
    right: 20,
    bottom: 78,
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
