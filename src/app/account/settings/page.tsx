import AccountSettingsContent from './AccountSettingsContent';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Paramètres · Digizelle' };

export default function AccountSettingsPage() {
  return <AccountSettingsContent settingsPath="/account/settings" />;
}
