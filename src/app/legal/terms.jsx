import LegalArticle from '../../components/LegalArticle';

export default function TermsScreen() {
  return <LegalArticle
    title="Terms of Service"
    intro="By creating a DateMate account, you agree to use the service respectfully and lawfully. DateMate is for adults aged 18 and over."
    sections={[
      { title: 'Eligibility and account security', body: 'You must be at least 18, provide accurate account information, and keep your sign-in credentials private. You are responsible for activity on your account. Do not impersonate another person or create accounts to evade a safety decision.' },
      { title: 'Respectful use', body: 'Do not harass, threaten, exploit, scam, or publish unlawful, hateful, or intimate content without consent. Do not use DateMate to solicit money or sensitive personal information. You may report profiles or messages and block members at any time.' },
      { title: 'Profiles and messages', body: 'You retain rights to content you submit and grant DateMate permission to store and display it to operate the service according to your privacy settings. Do not upload content you do not have permission to share.' },
      { title: 'Safety and account actions', body: 'DateMate may review reports and restrict accounts that violate these terms. Blocking prevents further interaction through the app. Online interactions carry risk; use good judgment when meeting someone in person.' },
      { title: 'Service availability', body: 'The service may change or be unavailable during maintenance. DateMate is provided without a guarantee that a match, response, or relationship will result.' },
    ]}
  />;
}
