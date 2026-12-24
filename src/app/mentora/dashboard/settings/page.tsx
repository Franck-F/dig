import AccountSettingsContent from '@/app/account/settings/AccountSettingsContent';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Paramètres · Mentora' };

export default function MentoraSettingsPage() {
  return <AccountSettingsContent settingsPath="/mentora/dashboard/settings" />;
}
