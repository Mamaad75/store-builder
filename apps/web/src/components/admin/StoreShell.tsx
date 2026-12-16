'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import ArticleOutlined from '@mui/icons-material/ArticleOutlined';
import HubOutlined from '@mui/icons-material/HubOutlined';
import CategoryOutlined from '@mui/icons-material/CategoryOutlined';
import DashboardOutlined from '@mui/icons-material/DashboardOutlined';
import GroupsOutlined from '@mui/icons-material/GroupsOutlined';
import HelpOutlineRounded from '@mui/icons-material/HelpOutlineRounded';
import SupportAgentOutlined from '@mui/icons-material/SupportAgentOutlined';
import RateReviewOutlined from '@mui/icons-material/RateReviewOutlined';
import EditNoteOutlined from '@mui/icons-material/EditNoteOutlined';
import AccountBalanceWalletOutlined from '@mui/icons-material/AccountBalanceWalletOutlined';
import WorkspacePremiumOutlined from '@mui/icons-material/WorkspacePremiumOutlined';
import CardGiftcardOutlined from '@mui/icons-material/CardGiftcardOutlined';
import GavelOutlined from '@mui/icons-material/GavelOutlined';
import HistoryRounded from '@mui/icons-material/HistoryRounded';
import LocalShippingOutlined from '@mui/icons-material/LocalShippingOutlined';
import CreditCardOutlined from '@mui/icons-material/CreditCardOutlined';
import SmsOutlined from '@mui/icons-material/SmsOutlined';
import LocalOfferOutlined from '@mui/icons-material/LocalOfferOutlined';
import CelebrationOutlined from '@mui/icons-material/CelebrationOutlined';
import type { Permission } from '@store-builder/shared/modules/access/permissions';
import { badgeText } from '@store-builder/shared/modules/orders/abandoned';
import { StoreAttentionProvider, ordersBadge, useStoreAttention } from './StoreAttention';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import PeopleAltOutlined from '@mui/icons-material/PeopleAltOutlined';
import Inventory2Outlined from '@mui/icons-material/Inventory2Outlined';
import MenuRounded from '@mui/icons-material/MenuRounded';
import MuiBadge from '@mui/material/Badge';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import PaletteOutlined from '@mui/icons-material/PaletteOutlined';
import RocketLaunchOutlined from '@mui/icons-material/RocketLaunchOutlined';
import SearchRounded from '@mui/icons-material/SearchRounded';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import LanguageOutlined from '@mui/icons-material/LanguageOutlined';
import StorefrontOutlined from '@mui/icons-material/StorefrontOutlined';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import AccountMenu from '@/components/AccountMenu';
import { color, radius, sidebar } from '@/theme/tokens';

export interface StoreShellProps {
  store: {
    id: string;
    name: string;
    status: 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED';
    logoUrl: string | null;
  };
  /** Public address when the store is live, else null. */
  liveUrl: string | null;
  /** What this person may do in the store (null = unknown: show everything; the API refuses what a role cannot do anyway). */
  permissions: readonly Permission[] | null;
  /** The signed-in person: the account menu sits at the top of the sidebar (the store admin has no platform top bar). */
  user: { name: string; username: string };
  children: ReactNode;
}

const STATUS = {
  DRAFT: { label: 'پیش‌نویس', color: 'default' },
  PUBLISHED: { label: 'منتشرشده', color: 'success' },
  UNPUBLISHED: { label: 'لغو انتشار', color: 'warning' },
} as const;

const SIDEBAR_WIDTH = 280;
const INK = sidebar.bg;

type Item = {
  label: string;
  href: string;
  icon: ReactNode;
  /** Active on this page (default: the path starts with href). */
  match?: (p: string) => boolean;
  /** A count badge read from the store's attention counts. */
  badge?: 'orders';
};
type Group = { id: string; label: string | null; items: Item[] };

/**
 * The store admin's information architecture: labelled groups, every page one click away (no hidden flyouts), the same structure in
 * the desktop sidebar and the phone drawer. Groups follow the merchant's mental model: daily work first, then catalogue, the site,
 * getting paid and shipping, money, the store's people and settings, help.
 */
function buildNav(base: string): Group[] {
  const item = (label: string, path: string, icon: ReactNode, match?: (p: string) => boolean): Item => ({ label, href: `${base}${path}`, icon, match });
  return [
    {
      id: 'daily',
      label: null,
      items: [
        item('داشبورد', '/dashboard', <DashboardOutlined />),
        { ...item('سفارش‌ها', '/orders', <ReceiptLongOutlined />), badge: 'orders' },
        item('مشتری‌ها', '/customers', <PeopleAltOutlined />),
      ],
    },
    {
      id: 'catalog',
      label: 'محصولات و فروش',
      items: [
        item('محصولات', '/products', <Inventory2Outlined />),
        item('دسته‌بندی‌ها', '/categories', <CategoryOutlined />),
        item('کدهای تخفیف', '/discounts', <LocalOfferOutlined />),
        item('کمپین‌ها و گردونه', '/campaigns', <CelebrationOutlined />),
        item('کانال‌های فروش', '/channels', <HubOutlined />),
      ],
    },
    {
      id: 'site',
      label: 'سایت و ظاهر',
      items: [
        item('ظاهر', '/appearance', <PaletteOutlined />),
        item('صفحه‌ها', '/pages', <ArticleOutlined />),
        item('وبلاگ', '/blog', <EditNoteOutlined />),
        item('نظرات', '/reviews', <RateReviewOutlined />),
        item('قوانین و اطلاعات', '/info-pages', <GavelOutlined />),
        item('انتشار', '/publish', <RocketLaunchOutlined />),
        item('دامنه‌ی اختصاصی', '/domain', <LanguageOutlined />),
      ],
    },
    {
      id: 'checkout',
      label: 'پرداخت و ارسال',
      items: [
        item('روش‌های پرداخت', '/payments', <CreditCardOutlined />),
        item('روش‌های ارسال', '/shipping', <LocalShippingOutlined />),
        item('پیامک سفارش', '/sms', <SmsOutlined />),
      ],
    },
    {
      id: 'finance',
      label: 'مالی و اشتراک',
      items: [
        item('اشتراک‌ها', '/billing', <WorkspacePremiumOutlined />),
        item('کیف پول', '/wallet', <AccountBalanceWalletOutlined />),
        item('دعوت از دوستان', '/referrals', <CardGiftcardOutlined />),
      ],
    },
    {
      id: 'manage',
      label: 'مدیریت فروشگاه',
      items: [
        item('تیم', '/team', <GroupsOutlined />),
        item('گزارش فعالیت‌ها', '/activity', <HistoryRounded />),
        item('تنظیمات', '', <SettingsOutlined />, (p) => p === base),
      ],
    },
    {
      id: 'help',
      label: 'راهنما',
      items: [
        item('راهنما و پشتیبانی', '/support', <HelpOutlineRounded />),
        item('درخواست پشتیبانی', '/tickets', <SupportAgentOutlined />),
      ],
    },
  ];
}

/** The permission a page needs to be useful (the API enforces it regardless; this only hides what would answer "forbidden"). */
const NAV_PERMISSION: Record<string, Permission> = {
  داشبورد: 'orders.view',
  'سفارش‌ها': 'orders.view',
  'مشتری‌ها': 'customers.view',
  'روش‌های ارسال': 'store.settings',
  'روش‌های پرداخت': 'store.settings',
  'کدهای تخفیف': 'discounts.manage',
  'کمپین‌ها و گردونه': 'discounts.manage',
  'پیامک سفارش': 'store.settings',
  نظرات: 'content.manage',
  'اشتراک‌ها': 'billing.manage',
  'کیف پول': 'billing.manage',
  'دعوت از دوستان': 'billing.manage',
  وبلاگ: 'content.manage',
  'قوانین و اطلاعات': 'store.settings',
  ظاهر: 'theme.switch',
  انتشار: 'publish',
  'دامنه‌ی اختصاصی': 'domain.manage',
  'کانال‌های فروش': 'store.settings',
  تیم: 'members.manage',
  'گزارش فعالیت‌ها': 'audit.view',
  تنظیمات: 'store.settings',
  'درخواست پشتیبانی': 'support.write',
};
const allowed = (label: string, permissions: readonly Permission[] | null) => permissions === null || !NAV_PERMISSION[label] || permissions.includes(NAV_PERMISSION[label]!);
/** Groups with the items this person may use; a group left empty disappears with its label. */
const visibleNav = (groups: Group[], permissions: readonly Permission[] | null): Group[] =>
  groups.map((g) => ({ ...g, items: g.items.filter((i) => allowed(i.label, permissions)) })).filter((g) => g.items.length > 0);

const isActive = (i: Item, pathname: string) => (i.match ? i.match(pathname) : pathname === i.href || pathname.startsWith(`${i.href}/`));

const rowSx = (active: boolean) => ({
  borderRadius: `${radius.md}px`,
  px: 1,
  py: 0.5,
  gap: 1.5,
  color: active ? sidebar.text : sidebar.textMuted,
  bgcolor: active ? sidebar.active : 'transparent',
  transition: 'background-color 150ms ease, color 150ms ease',
  '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
  '&:hover': { bgcolor: active ? sidebar.active : sidebar.hover, color: sidebar.text },
  '&.Mui-focusVisible': { outline: `3px solid ${sidebar.focus}`, outlineOffset: '-2px', bgcolor: sidebar.hover },
  '& .MuiListItemText-root': { m: 0 },
  '& .MuiListItemText-primary': { fontWeight: active ? 700 : 500, fontSize: 15 },
});

function IconTile({ active, children }: { active: boolean; children: ReactNode }) {
  return (
    <Box
      aria-hidden
      sx={{
        width: 32,
        height: 32,
        flexShrink: 0,
        borderRadius: `${radius.sm + 2}px`,
        display: 'grid',
        placeItems: 'center',
        color: active ? '#fff' : sidebar.textMuted,
        bgcolor: active ? sidebar.iconTileActive : sidebar.iconTile,
        boxShadow: active ? '0 6px 16px rgba(99,102,241,0.45)' : 'none',
        '& svg': { fontSize: 19 },
      }}
    >
      {children}
    </Box>
  );
}

function Sidebar({
  store,
  user,
  base,
  pathname,
  permissions,
  onNavigate,
}: {
  store: StoreShellProps['store'];
  user: StoreShellProps['user'];
  base: string;
  pathname: string;
  permissions: readonly Permission[] | null;
  onNavigate?: () => void;
}) {
  const nav = visibleNav(buildNav(base), permissions);
  const { attention } = useStoreAttention();
  return (
    <Box
      component='nav'
      aria-label='بخش‌های فروشگاه'
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: sidebar.bg,
        backgroundImage: `linear-gradient(180deg, ${sidebar.bgTop} 0%, ${sidebar.bg} 32%)`,
        color: sidebar.text,
      }}
    >
      <Box sx={{ px: 1.5, pt: 1.5, pb: 1.5, borderBottom: `1px solid ${sidebar.divider}` }}>
        <AccountMenu name={user.name} username={user.username} variant='sidebar' />
        <Box sx={{ mt: 1.25, p: 1.25, display: 'flex', alignItems: 'center', gap: 1.25, borderRadius: `${radius.md}px`, bgcolor: sidebar.group, border: `1px solid ${sidebar.groupBorder}` }}>
          <Avatar
            src={store.logoUrl ?? undefined}
            alt=''
            variant='rounded'
            sx={{ width: 36, height: 36, borderRadius: `${radius.sm + 2}px`, bgcolor: sidebar.iconTile, color: sidebar.text }}
          >
            {store.logoUrl ? null : <StorefrontOutlined fontSize='small' />}
          </Avatar>
          <Box sx={{ minWidth: 0 }}>
            <Typography noWrap sx={{ fontWeight: 700, color: sidebar.text, fontSize: 14.5, lineHeight: 1.5 }}>
              {store.name}
            </Typography>
            <Typography variant='caption' sx={{ color: sidebar.textMuted }}>
              پنل مدیریت فروشگاه
            </Typography>
          </Box>
        </Box>
      </Box>
      <Box sx={{ px: 1.5, py: 2, flex: 1, overflowY: 'auto', scrollbarWidth: 'thin', scrollbarColor: `${sidebar.groupBorder} transparent` }}>
        {nav.map((g) => {
          const labelId = `nav-group-${g.id}`;
          return (
            <Box key={g.id} sx={{ mb: 1.75 }}>
              {g.label && (
                <Typography id={labelId} sx={{ px: 1.25, mb: 0.75, fontSize: 12.5, fontWeight: 700, color: sidebar.groupLabel }}>
                  {g.label}
                </Typography>
              )}
              <List
                disablePadding
                aria-labelledby={g.label ? labelId : undefined}
                sx={{ p: 0.75, borderRadius: `${radius.lg}px`, bgcolor: sidebar.group, border: `1px solid ${sidebar.groupBorder}`, display: 'grid', gap: 0.25 }}
              >
                {g.items.map((i) => {
                  const active = isActive(i, pathname);
                  return (
                    <ListItem key={i.href} disablePadding>
                      <ListItemButton component={Link} href={i.href} onClick={onNavigate} aria-current={active ? 'page' : undefined} sx={rowSx(active)}>
                        <IconTile active={active}>{i.icon}</IconTile>
                        <ListItemText primary={i.label} />
                        {i.badge === 'orders' && <CountBadge n={ordersBadge(attention)} label='مورد تازه' />}
                      </ListItemButton>
                    </ListItem>
                  );
                })}
              </List>
            </Box>
          );
        })}
      </Box>
      <List sx={{ p: 1.5, borderTop: `1px solid ${sidebar.divider}` }}>
        <ListItem disablePadding>
          <ListItemButton component={Link} href='/dashboard' onClick={onNavigate} sx={rowSx(false)}>
            <IconTile active={false}>
              <ArrowBackRounded />
            </IconTile>
            <ListItemText primary='همهٔ فروشگاه‌ها' />
          </ListItemButton>
        </ListItem>
      </List>
    </Box>
  );
}

const srOnly = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const;

/** A red count pill after a menu label (nothing when zero); screen readers hear "، ۳ مورد تازه". */
function CountBadge({ n, label }: { n: number; label: string }) {
  if (n <= 0) return null;
  return (
    <>
      <Box
        component='span'
        aria-hidden
        data-testid='nav-badge'
        sx={{ minWidth: 22, height: 22, px: 0.75, borderRadius: `${radius.pill}px`, bgcolor: color.error, color: '#fff', fontSize: 12, fontWeight: 800, display: 'inline-grid', placeItems: 'center', lineHeight: 1, boxShadow: '0 0 0 2px rgba(185, 28, 28, 0.25)' }}
      >
        {badgeText(n)}
      </Box>
      <Box component='span' sx={srOnly}>
        ، {n.toLocaleString('fa-IR')} {label}
      </Box>
    </>
  );
}

/**
 * The store's admin area (`/dashboard/stores/<id>/…`): a dark sidebar with the store's sections, a top bar with product search and the
 * preview / live-store buttons, and the content on a soft background. On narrow screens the sidebar is a drawer behind the menu button.
 */
export default function StoreShell({
  store,
  user,
  liveUrl,
  permissions,
  children,
}: StoreShellProps) {
  const pathname = usePathname();
  const base = `/dashboard/stores/${encodeURIComponent(store.id)}`;
  const [drawer, setDrawer] = useState(false);
  const status = STATUS[store.status];
  const canSeeOrders = permissions === null || permissions.includes('orders.view');
  return (
    <StoreAttentionProvider storeId={store.id} enabled={canSeeOrders} pathname={pathname}>
    <Box
      sx={{
        display: 'flex',
        alignItems: 'flex-start',
        minHeight: '100vh',
        bgcolor: color.background,
      }}
    >
      <Box
        data-print='hide'
        sx={{
          display: { xs: 'none', md: 'block' },
          width: SIDEBAR_WIDTH,
          flexShrink: 0,
          alignSelf: 'stretch',
          bgcolor: INK,
        }}
      >
        {/* sticky: the dark column runs the full page height, the menu itself stays in view while scrolling */}
        <Box
          sx={{
            position: 'sticky',
            top: 0,
            height: '100vh',
            minHeight: 520,
          }}
        >
          <Sidebar store={store} user={user} base={base} pathname={pathname} permissions={permissions} />
        </Box>
      </Box>
      <Drawer
        data-print='hide'
        anchor='right'
        open={drawer}
        onClose={() => setDrawer(false)}
        keepMounted={false}
        sx={{ display: { md: 'none' } }}
        slotProps={{
          paper: { sx: { width: SIDEBAR_WIDTH, maxWidth: '86vw' } },
        }}
      >
        <Sidebar
          store={store}
          user={user}
          base={base}
          pathname={pathname}
          permissions={permissions}
          onNavigate={() => setDrawer(false)}
        />
      </Drawer>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box
          data-print='hide'
          sx={{
            position: 'sticky',
            top: 0,
            zIndex: 10,
            bgcolor: 'rgba(255,255,255,0.92)',
            backdropFilter: 'blur(8px)',
            borderBottom: '1px solid',
            borderColor: 'divider',
            px: { xs: 1.5, md: 3 },
            py: 1.25,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 1.5,
          }}
        >
          <MenuButton onClick={() => setDrawer(true)} />
          <Box
            component='form'
            role='search'
            action={`${base}/products`}
            data-testid='store-search'
            sx={{ flex: 1, maxWidth: 520, minWidth: { xs: '100%', sm: 200 }, order: { xs: 3, sm: 0 } }}
          >
            <TextField
              name='q'
              size='small'
              fullWidth
              placeholder='جستجو در محصولات'
              slotProps={{
                htmlInput: { 'aria-label': 'جستجو در محصولات', maxLength: 100 },
                input: {
                  startAdornment: (
                    <InputAdornment position='start'>
                      <SearchRounded fontSize='small' />
                    </InputAdornment>
                  ),
                  sx: { borderRadius: 3, bgcolor: color.surfaceMuted },
                },
              }}
            />
          </Box>
          <Box
            sx={{
              marginInlineStart: 'auto',
              display: 'flex',
              gap: 1,
              alignItems: 'center',
            }}
          >
            <Button
              component='a'
              href={`/preview/${encodeURIComponent(store.id)}`}
              target='_blank'
              rel='noopener'
              size='small'
              variant='outlined'
              endIcon={<OpenInNewRounded fontSize='small' />}
              sx={{
                borderRadius: 2.5,
                display: { xs: 'none', sm: 'inline-flex' },
              }}
            >
              پیش‌نمایش پیش‌نویس
            </Button>
            {liveUrl && (
              <Button
                component='a'
                href={liveUrl}
                target='_blank'
                rel='noopener'
                size='small'
                variant='contained'
                color='success'
                startIcon={<StorefrontOutlined fontSize='small' />}
                sx={{ borderRadius: 2.5 }}
              >
                مشاهدهٔ فروشگاه
              </Button>
            )}
          </Box>
        </Box>
        <Box
          data-testid='store-content'
          sx={{
            px: { xs: 2, md: 4 },
            py: { xs: 2.5, md: 4 },
            maxWidth: 1120,
            mx: 'auto',
          }}
        >
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1.5,
              flexWrap: 'wrap',
              mb: 3,
            }}
          >
            <Typography variant='h5' component='h1' sx={{ fontWeight: 800 }}>
              {store.name}
            </Typography>
            <Chip
              size='small'
              label={status.label}
              color={status.color}
              variant={store.status === 'DRAFT' ? 'outlined' : 'filled'}
            />
          </Box>
          {children}
        </Box>
      </Box>
    </Box>
    </StoreAttentionProvider>
  );
}

/** The phone menu button; a red dot when something waits in the orders (the count itself is in the menu). */
function MenuButton({ onClick }: { onClick: () => void }) {
  const { attention } = useStoreAttention();
  const n = ordersBadge(attention);
  return (
    <IconButton aria-label={n > 0 ? `باز کردن منو، ${n.toLocaleString('fa-IR')} مورد تازه در سفارش‌ها` : 'باز کردن منو'} onClick={onClick} sx={{ display: { md: 'none' } }}>
      <MuiBadge variant='dot' invisible={n === 0} sx={{ '& .MuiBadge-dot': { bgcolor: color.error } }}>
        <MenuRounded />
      </MuiBadge>
    </IconButton>
  );
}
