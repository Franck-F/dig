import AccountSettingsContent from '@/app/account/settings/AccountSettingsContent';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Paramètres communauté · Digizelle' };

/** Community settings stay inside the Community app shell and only show
 * Community profile plus account-wide security and privacy controls. */
export default function CommunitySettingsPage() {
  return <AccountSettingsContent settingsPath="/community/settings" scope="community" />;
}
